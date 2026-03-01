import { z } from "zod";
import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, protectedProcedure, router } from "./_core/trpc";
import { notifyOwner } from "./_core/notification";
import {
  getLatestSignals,
  getSignalsByTicker,
  saveQuantSignal,
  saveExecutionLog,
  getRecentExecutionLogs,
  getLatestStrategyMetrics,
  saveStrategyMetrics,
  getStrategies,
  saveStrategy,
  deleteStrategy,
  updateStrategyStatus,
  getStrategyById,
} from "./db";
import { generateSignalForAsset } from "./aiSignalEngine";
import { CustomStrategyEngine } from "./CustomStrategyEngine";
import { BacktestEngine } from "./BacktestEngine";
import { validateSignal, getRiskRules, shouldRandomlyBlock } from "./riskEngine";
import { TRACKED_ASSETS, getAllCurrentPrices, generateHistoricalData } from "./marketData";
import { addExecutionLog, getExecutionLogBuffer } from "./wsServer";
import { broadcast } from "./wsServer";

// ─── Quant Router ─────────────────────────────────────────────────────────────

const quantRouter = router({
  // Get all tracked assets with current prices
  getAssets: publicProcedure.query(() => {
    return TRACKED_ASSETS.map((a) => ({ ticker: a.ticker, name: a.name, sector: a.sector }));
  }),

  // Get current prices for all assets
  getCurrentPrices: publicProcedure.query(() => {
    return getAllCurrentPrices();
  }),

  // Get historical OHLCV data for charting
  getHistoricalData: publicProcedure
    .input(z.object({ ticker: z.string(), candles: z.number().min(10).max(200).default(60) }))
    .query(({ input }) => {
      return generateHistoricalData(input.ticker, input.candles);
    }),

  // Get latest AI signals from DB
  getLatestSignals: publicProcedure
    .input(z.object({ limit: z.number().min(1).max(50).default(10) }))
    .query(async ({ input }) => {
      return getLatestSignals(input.limit);
    }),

  // Get signals for a specific ticker
  getSignalsByTicker: publicProcedure
    .input(z.object({ ticker: z.string(), limit: z.number().default(5) }))
    .query(async ({ input }) => {
      return getSignalsByTicker(input.ticker, input.limit);
    }),

  // Generate a new AI signal for a ticker (triggers LLM call)
  generateSignal: publicProcedure
    .input(z.object({ ticker: z.string() }))
    .mutation(async ({ input }) => {
      const asset = TRACKED_ASSETS.find((a) => a.ticker === input.ticker);
      if (!asset) throw new Error(`Unknown ticker: ${input.ticker}`);

      const prices = getAllCurrentPrices();
      const priceData = prices.find((p) => p.ticker === input.ticker);
      if (!priceData) throw new Error(`No price data for ${input.ticker}`);

      // Generate AI signal
      const signal = await generateSignalForAsset(asset, priceData);

      // Save to DB
      await saveQuantSignal({
        ticker: signal.ticker,
        name: signal.name,
        price: signal.price.toString(),
        priceChange: signal.priceChange,
        action: signal.action,
        confidence: signal.confidence,
        targetPrice: signal.targetPrice.toString(),
        stopLoss: signal.stopLoss.toString(),
        model: signal.model,
        factors: signal.factors,
        reasoning: signal.reasoning,
      });

      // Broadcast to WebSocket clients
      broadcast("new_signal", signal);

      // Notify owner for high-confidence BUY/SELL signals
      if (signal.action !== "HOLD" && signal.confidence >= 80) {
        await notifyOwner({
          title: `🚨 High-Confidence ${signal.action} Signal: ${signal.ticker}`,
          content: `**${signal.ticker}** (${signal.name})\n\nAction: **${signal.action}**\nConfidence: ${signal.confidence}%\nPrice: $${signal.price}\nTarget: $${signal.targetPrice}\nStop Loss: $${signal.stopLoss}\n\nReasoning: ${signal.reasoning}`,
        });
      }

      return signal;
    }),
});

// ─── Risk Router ──────────────────────────────────────────────────────────────

const riskRouter = router({
  getRules: publicProcedure.query(() => {
    return getRiskRules();
  }),
});

// ─── Execution Router ─────────────────────────────────────────────────────────

const executionRouter = router({
  // Get recent execution logs
  getLogs: publicProcedure
    .input(z.object({ limit: z.number().min(1).max(100).default(40) }))
    .query(async ({ input }) => {
      // Return in-memory buffer first (faster), fallback to DB
      const buffer = getExecutionLogBuffer();
      if (buffer.length > 0) return buffer.slice(-input.limit);
      return getRecentExecutionLogs(input.limit);
    }),

  // Run the full execution pipeline for a signal
  runPipeline: publicProcedure
    .input(
      z.object({
        ticker: z.string(),
        forceGenerate: z.boolean().default(false),
      })
    )
    .mutation(async ({ input }) => {
      const asset = TRACKED_ASSETS.find((a) => a.ticker === input.ticker);
      if (!asset) throw new Error(`Unknown ticker: ${input.ticker}`);

      const prices = getAllCurrentPrices();
      const priceData = prices.find((p) => p.ticker === input.ticker);
      if (!priceData) throw new Error(`No price data for ${input.ticker}`);

      const timestamp = new Date().toISOString().substring(11, 23);

      // Step 1: Generate AI signal
      const signal = await generateSignalForAsset(asset, priceData);

      if (signal.action === "HOLD") {
        const log = addExecutionLog({
          time: timestamp,
          ticker: signal.ticker,
          action: "HOLD",
          confidence: signal.confidence,
          status: "INFO",
          message: `[Signal] ${signal.ticker}: HOLD (confidence: ${signal.confidence}%). No action taken.`,
          type: "TRADE",
        });
        return { status: "HOLD", log };
      }

      // Step 2: Log signal received
      addExecutionLog({
        time: timestamp,
        ticker: signal.ticker,
        action: signal.action,
        confidence: signal.confidence,
        status: "PENDING",
        message: `[Signal Received] ${signal.ticker}: ${signal.action} @ $${signal.price} | Confidence: ${signal.confidence}%`,
        type: "TRADE",
      });

      // Step 3: Risk validation
      await new Promise((r) => setTimeout(r, 200));
      addExecutionLog({
        time: new Date().toISOString().substring(11, 23),
        ticker: signal.ticker,
        action: signal.action,
        confidence: signal.confidence,
        status: "RISK_CHECK",
        message: `[Risk Check] Verifying VIX, exposure limits, position size, and volatility...`,
        type: "TRADE",
      });

      await new Promise((r) => setTimeout(r, 300));
      const riskResult = validateSignal(signal);
      const isRandomlyBlocked = shouldRandomlyBlock();

      if (!riskResult.passed || isRandomlyBlocked) {
        const reason = riskResult.blockedReason || "Random risk block (simulated 15% probability)";
        const log = addExecutionLog({
          time: new Date().toISOString().substring(11, 23),
          ticker: signal.ticker,
          action: signal.action,
          confidence: signal.confidence,
          status: "REJECTED",
          message: `[Risk Blocked] ${reason}. Order aborted.`,
          type: "TRADE",
        });

        // Save to DB
        await saveExecutionLog({
          ticker: signal.ticker,
          action: signal.action,
          confidence: signal.confidence,
          status: "REJECTED",
          message: `[Risk Blocked] ${reason}`,
          price: signal.price.toString(),
        });

        // Notify owner on risk violation
        if (!riskResult.passed) {
          await notifyOwner({
            title: `⚠️ Risk Rule Violation: ${signal.ticker}`,
            content: `Signal for **${signal.ticker}** was blocked by the risk engine.\n\nReason: ${reason}\n\nSignal: ${signal.action} @ $${signal.price}`,
          });
        }

        return { status: "REJECTED", reason, log };
      }

      // Step 4: Route order
      await new Promise((r) => setTimeout(r, 150));
      addExecutionLog({
        time: new Date().toISOString().substring(11, 23),
        ticker: signal.ticker,
        action: signal.action,
        confidence: signal.confidence,
        status: "ROUTING",
        message: `[Routing] Risk passed. Sending via FIX API (Alpaca/IBKR)...`,
        type: "TRADE",
      });

      // Step 5: Fill
      await new Promise((r) => setTimeout(r, 400));
      const fillLog = addExecutionLog({
        time: new Date().toISOString().substring(11, 23),
        ticker: signal.ticker,
        action: signal.action,
        confidence: signal.confidence,
        status: "FILLED",
        message: `[Filled] Executed ${signal.action} ${signal.ticker} @ Market ($${signal.price}). TP: $${signal.targetPrice} | SL: $${signal.stopLoss}`,
        type: "TRADE",
      });

      // Save to DB
      await saveExecutionLog({
        ticker: signal.ticker,
        action: signal.action,
        confidence: signal.confidence,
        status: "FILLED",
        message: `Executed ${signal.action} @ $${signal.price}`,
        price: signal.price.toString(),
      });

      return { status: "FILLED", signal, log: fillLog };
    }),
});

// ─── Metrics Router ───────────────────────────────────────────────────────────

const metricsRouter = router({
  getLatest: publicProcedure.query(async () => {
    const dbMetrics = await getLatestStrategyMetrics();
    if (dbMetrics) return dbMetrics;

    // Return default metrics if none in DB
    return {
      sharpeRatio: 2.14,
      maxDrawdown: "-8.5%",
      winRate: "64.2%",
      ytdReturn: "+18.4%",
      profitFactor: 1.85,
      totalEquity: "1250430.50",
      dailyPnL: "12450.20",
      dailyPnLPercent: 1.01,
      usedMargin: "350000.00",
      buyingPower: "900430.50",
    };
  }),

  getSentimentData: publicProcedure.query(async () => {
    // Generate synthetic sentiment data based on current tracking assets
    const sectors = ["Technology", "Crypto", "Finance", "Energy", "Consumer"];
    return sectors.map(sector => ({
      sector,
      sentiment: Math.random() * 0.6 + 0.2, // 0.2 to 0.8
      buzz: Math.floor(Math.random() * 1000),
      trend: Math.random() > 0.5 ? "UP" : "DOWN"
    }));
  }),

  getCorrelationData: publicProcedure.query(async () => {
    const tickers = ["NVDA", "AAPL", "TSLA", "BTC", "ETH"];
    const matrix: Record<string, Record<string, number>> = {};

    tickers.forEach(t1 => {
      matrix[t1] = {};
      tickers.forEach(t2 => {
        if (t1 === t2) matrix[t1][t2] = 1.0;
        else matrix[t1][t2] = Math.random() * 1.6 - 0.8; // -0.8 to 0.8
      });
    });

    return { tickers, matrix };
  }),

  updateMetrics: publicProcedure
    .input(
      z.object({
        sharpeRatio: z.number().optional(),
        maxDrawdown: z.string().optional(),
        winRate: z.string().optional(),
        ytdReturn: z.string().optional(),
        profitFactor: z.number().optional(),
        totalEquity: z.string().optional(),
        dailyPnL: z.string().optional(),
        dailyPnLPercent: z.number().optional(),
        usedMargin: z.string().optional(),
        buyingPower: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      await saveStrategyMetrics(input);
      return { success: true };
    }),
});

// ─── Strategy Router ─────────────────────────────────────────────────────────

const strategyRouter = router({
  getStrategies: publicProcedure.query(async () => {
    return getStrategies();
  }),

  getById: publicProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      return getStrategyById(input.id);
    }),

  // Execute a strategy
  run: publicProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      const strategy = await getStrategyById(input.id);
      if (!strategy) throw new Error("Strategy not found");

      const asset = TRACKED_ASSETS.find((a) => a.ticker === strategy.ticker) || TRACKED_ASSETS[0];
      const prices = getAllCurrentPrices();
      const currentPriceData = prices.find((p) => p.ticker === asset.ticker);
      if (!currentPriceData) throw new Error(`No price data for ${asset.ticker}`);

      const historicalData = generateHistoricalData(asset.ticker, 60);

      const timestamp = new Date().toISOString().substring(11, 23);
      addExecutionLog({
        time: timestamp,
        ticker: asset.ticker,
        status: "INFO",
        message: `[Strategy] Running '${strategy.name}' (${strategy.language})...`,
        type: "SYSTEM",
      });

      try {
        let result;
        if (strategy.language === "python") {
          result = await CustomStrategyEngine.runPythonStrategy(
            strategy.id.toString(),
            strategy.code,
            {
              ticker: asset.ticker,
              price: currentPriceData.price,
              historicalData,
              params: {},
            }
          );
        } else {
          result = await CustomStrategyEngine.runPineScript(
            strategy.id.toString(),
            strategy.code,
            {
              ticker: asset.ticker,
              price: currentPriceData.price,
              historicalData,
              params: {},
            }
          );
        }

        addExecutionLog({
          time: new Date().toISOString().substring(11, 23),
          ticker: asset.ticker,
          status: result.action === "HOLD" ? "INFO" : "PENDING",
          action: result.action,
          confidence: result.confidence,
          message: `[Strategy Result] ${result.action} @ $${currentPriceData.price} | ${result.reasoning}`,
          type: "TRADE",
        });

        return result;
      } catch (err: any) {
        addExecutionLog({
          time: new Date().toISOString().substring(11, 23),
          ticker: asset.ticker,
          status: "REJECTED",
          message: `[Strategy Error] ${err.message}`,
          type: "SYSTEM",
        });
        throw err;
      }
    }),

  // Dry run code without saving
  dryRun: publicProcedure
    .input(z.object({
      code: z.string(),
      language: z.enum(["python", "pinescript"]),
      ticker: z.string()
    }))
    .mutation(async ({ input }) => {
      const asset = TRACKED_ASSETS.find((a) => a.ticker === input.ticker) || TRACKED_ASSETS[0];
      const prices = getAllCurrentPrices();
      const currentPriceData = prices.find((p) => p.ticker === asset.ticker);
      if (!currentPriceData) throw new Error(`No price data for ${asset.ticker}`);

      const historicalData = generateHistoricalData(asset.ticker, 60);

      try {
        let result;
        if (input.language === "python") {
          result = await CustomStrategyEngine.runPythonStrategy(
            "dryrun",
            input.code,
            {
              ticker: asset.ticker,
              price: currentPriceData.price,
              historicalData,
              params: {},
            }
          );
        } else {
          result = await CustomStrategyEngine.runPineScript(
            "dryrun",
            input.code,
            {
              ticker: asset.ticker,
              price: currentPriceData.price,
              historicalData,
              params: {},
            }
          );
        }
        return result;
      } catch (err: any) {
        throw new Error(`Dry Run Failed: ${err.message}`);
      }
    }),

  // Run backtest over extensive historical data
  runBacktest: publicProcedure
    .input(z.object({
      id: z.number().optional(),
      code: z.string().optional(),
      language: z.enum(["python", "pinescript"]),
      ticker: z.string(),
      days: z.number().default(30)
    }))
    .mutation(async ({ input }) => {
      let code = input.code;
      if (input.id) {
        const strategy = await getStrategyById(input.id);
        if (strategy) code = strategy.code;
      }

      if (!code) throw new Error("No strategy code provided for backtest");

      const historicalData = generateHistoricalData(input.ticker, input.days * 24); // Hourly data for backtest

      try {
        const result = await BacktestEngine.runBacktest(
          input.id ? input.id.toString() : "temp",
          code,
          input.language,
          historicalData
        );
        return result;
      } catch (err: any) {
        throw new Error(`Backtest Failed: ${err.message}`);
      }
    }),

  save: publicProcedure
    .input(
      z.object({
        name: z.string().min(1),
        language: z.enum(["python", "pinescript"]),
        code: z.string(),
        ticker: z.string().optional(),
      })
    )
    .mutation(async ({ input }) => {
      return saveStrategy(input);
    }),

  toggleActive: publicProcedure
    .input(z.object({ id: z.number(), isActive: z.boolean() }))
    .mutation(async ({ input }) => {
      return updateStrategyStatus(input.id, input.isActive ? 1 : 0);
    }),

  delete: publicProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ input }) => {
      return deleteStrategy(input.id);
    }),
});

// ─── App Router ───────────────────────────────────────────────────────────────

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  quant: quantRouter,
  risk: riskRouter,
  execution: executionRouter,
  metrics: metricsRouter,
  strategy: strategyRouter,
});

export type AppRouter = typeof appRouter;
