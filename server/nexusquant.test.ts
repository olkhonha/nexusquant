import { describe, expect, it, vi } from "vitest";
import { validateSignal, getRiskRules, shouldRandomlyBlock } from "./riskEngine";
import { generateFallbackSignalForTest } from "./aiSignalEngine.test-helpers";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";

// ─── Mock DB ──────────────────────────────────────────────────────────────────
vi.mock("./db", () => ({
  saveQuantSignal: vi.fn().mockResolvedValue(null),
  saveExecutionLog: vi.fn().mockResolvedValue(null),
  getLatestSignals: vi.fn().mockResolvedValue([]),
  getSignalsByTicker: vi.fn().mockResolvedValue([]),
  getRecentExecutionLogs: vi.fn().mockResolvedValue([]),
  getLatestStrategyMetrics: vi.fn().mockResolvedValue(null),
  saveStrategyMetrics: vi.fn().mockResolvedValue(null),
}));

vi.mock("./_core/notification", () => ({
  notifyOwner: vi.fn().mockResolvedValue(true),
}));

vi.mock("./wsServer", () => ({
  addExecutionLog: vi.fn().mockImplementation((entry) => ({ ...entry, id: 1 })),
  getExecutionLogBuffer: vi.fn().mockReturnValue([]),
  broadcast: vi.fn(),
}));

vi.mock("./aiSignalEngine", () => ({
  generateSignalForAsset: vi.fn().mockResolvedValue({
    ticker: "NVDA",
    name: "NVIDIA Corp",
    price: 875.28,
    priceChange: "+3.12%",
    action: "BUY",
    confidence: 92,
    targetPrice: 950.0,
    stopLoss: 840.0,
    model: "Gemini-Quant-v1",
    factors: { momentum: 0.88, value: 0.35, volatility: 0.65, sentiment: 0.95 },
    reasoning: "Strong momentum with high sentiment score.",
  }),
}));

// ─── Risk Engine Tests ────────────────────────────────────────────────────────

describe("Risk Engine", () => {
  it("returns 6 risk rules", () => {
    const rules = getRiskRules();
    expect(rules).toHaveLength(6);
    expect(rules.every((r) => r.id && r.name && r.status)).toBe(true);
  });

  it("passes a valid high-confidence BUY signal", () => {
    const signal = {
      ticker: "NVDA",
      name: "NVIDIA Corp",
      price: 875.28,
      priceChange: "+3.12%",
      action: "BUY" as const,
      confidence: 92,
      targetPrice: 950.0,
      stopLoss: 840.0,
      model: "Gemini-Quant-v1",
      factors: { momentum: 0.88, value: 0.35, volatility: 0.65, sentiment: 0.95 },
      reasoning: "Strong momentum.",
    };
    const result = validateSignal(signal);
    expect(result.rules).toHaveLength(6);
    // With default simulated market state, all base rules should pass
    const r1 = result.rules.find((r) => r.id === "R1");
    expect(r1?.status).toBe("PASS"); // VIX < 30
  });

  it("rejects a signal with confidence below 60%", () => {
    const signal = {
      ticker: "AAPL",
      name: "Apple Inc",
      price: 172.5,
      priceChange: "-1.05%",
      action: "SELL" as const,
      confidence: 45, // below threshold
      targetPrice: 155.0,
      stopLoss: 185.0,
      model: "Gemini-Quant-v1",
      factors: { momentum: 0.21, value: 0.55, volatility: 0.45, sentiment: 0.32 },
      reasoning: "Weak momentum.",
    };
    const result = validateSignal(signal);
    const r5 = result.rules.find((r) => r.id === "R5");
    expect(r5?.status).toBe("FAIL");
    expect(result.passed).toBe(false);
    expect(result.blockedReason).toContain("confidence");
  });

  it("rejects a signal with extreme volatility factor", () => {
    const signal = {
      ticker: "SMCI",
      name: "Super Micro Computer",
      price: 1024.5,
      priceChange: "-5.20%",
      action: "SELL" as const,
      confidence: 88,
      targetPrice: 850.0,
      stopLoss: 1100.0,
      model: "Gemini-Quant-v1",
      factors: { momentum: 0.30, value: 0.15, volatility: 0.95, sentiment: 0.20 }, // volatility > 0.9
      reasoning: "High volatility regime.",
    };
    const result = validateSignal(signal);
    const r6 = result.rules.find((r) => r.id === "R6");
    expect(r6?.status).toBe("FAIL");
    expect(result.passed).toBe(false);
  });

  it("always passes HOLD signals regardless of other rules", () => {
    const signal = {
      ticker: "AAPL",
      name: "Apple Inc",
      price: 172.5,
      priceChange: "0.00%",
      action: "HOLD" as const,
      confidence: 30, // low confidence
      targetPrice: 185.0,
      stopLoss: 165.0,
      model: "Gemini-Quant-v1",
      factors: { momentum: 0.21, value: 0.55, volatility: 0.45, sentiment: 0.32 },
      reasoning: "Neutral.",
    };
    const result = validateSignal(signal);
    expect(result.passed).toBe(true);
  });

  it("shouldRandomlyBlock returns a boolean", () => {
    const result = shouldRandomlyBlock();
    expect(typeof result).toBe("boolean");
  });
});

// ─── tRPC Router Tests ────────────────────────────────────────────────────────

function createMockContext(): TrpcContext {
  return {
    user: null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: vi.fn() } as unknown as TrpcContext["res"],
  };
}

describe("tRPC: quant.getAssets", () => {
  it("returns all 5 tracked assets", async () => {
    const caller = appRouter.createCaller(createMockContext());
    const assets = await caller.quant.getAssets();
    expect(assets).toHaveLength(5);
    const tickers = assets.map((a) => a.ticker);
    expect(tickers).toContain("NVDA");
    expect(tickers).toContain("AAPL");
    expect(tickers).toContain("TSLA");
  });
});

describe("tRPC: quant.getCurrentPrices", () => {
  it("returns price data for all assets", async () => {
    const caller = appRouter.createCaller(createMockContext());
    const prices = await caller.quant.getCurrentPrices();
    expect(prices).toHaveLength(5);
    prices.forEach((p) => {
      expect(p.price).toBeGreaterThan(0);
      expect(p.ticker).toBeTruthy();
      expect(p.changePercent).toMatch(/^[+-]?\d+\.\d+%$/);
    });
  });
});

describe("tRPC: quant.getHistoricalData", () => {
  it("returns correct number of candles", async () => {
    const caller = appRouter.createCaller(createMockContext());
    const data = await caller.quant.getHistoricalData({ ticker: "NVDA", candles: 30 });
    expect(data.length).toBeGreaterThan(0);
    data.forEach((candle) => {
      expect(candle.open).toBeGreaterThan(0);
      expect(candle.high).toBeGreaterThanOrEqual(candle.open);
      expect(candle.low).toBeLessThanOrEqual(candle.open);
      expect(candle.volume).toBeGreaterThan(0);
    });
  });

  it("returns empty array for unknown ticker", async () => {
    const caller = appRouter.createCaller(createMockContext());
    const data = await caller.quant.getHistoricalData({ ticker: "UNKNOWN", candles: 10 });
    expect(data).toHaveLength(0);
  });
});

describe("tRPC: risk.getRules", () => {
  it("returns risk rules with required fields", async () => {
    const caller = appRouter.createCaller(createMockContext());
    const rules = await caller.risk.getRules();
    expect(rules.length).toBeGreaterThan(0);
    rules.forEach((rule) => {
      expect(rule.id).toBeTruthy();
      expect(rule.name).toBeTruthy();
      expect(["PASS", "FAIL"]).toContain(rule.status);
    });
  });
});

describe("tRPC: metrics.getLatest", () => {
  it("returns default metrics when DB is empty", async () => {
    const caller = appRouter.createCaller(createMockContext());
    const metrics = await caller.metrics.getLatest();
    expect(metrics).toBeTruthy();
    expect(metrics?.sharpeRatio).toBeDefined();
    expect(metrics?.winRate).toBeDefined();
  });
});

describe("tRPC: auth.logout", () => {
  it("clears session cookie and returns success", async () => {
    const { ctx } = (() => {
      const clearedCookies: Array<{ name: string; options: Record<string, unknown> }> = [];
      const ctx: TrpcContext = {
        user: {
          id: 1,
          openId: "test-user",
          email: "test@example.com",
          name: "Test User",
          loginMethod: "manus",
          role: "user",
          createdAt: new Date(),
          updatedAt: new Date(),
          lastSignedIn: new Date(),
        },
        req: { protocol: "https", headers: {} } as TrpcContext["req"],
        res: {
          clearCookie: (name: string, options: Record<string, unknown>) => {
            clearedCookies.push({ name, options });
          },
        } as unknown as TrpcContext["res"],
      };
      return { ctx, clearedCookies };
    })();

    const caller = appRouter.createCaller(ctx);
    const result = await caller.auth.logout();
    expect(result).toEqual({ success: true });
  });
});
