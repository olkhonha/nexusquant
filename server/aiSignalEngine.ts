/**
 * AI Signal Engine
 * Uses the built-in LLM (Gemini) to generate structured quant trading signals.
 * Signals are JSON-schema validated before being passed to the risk engine.
 */

import { invokeLLM } from "./_core/llm";
import { AssetInfo, PriceUpdate, getCurrentPrice } from "./marketData";

export interface QuantSignalOutput {
  ticker: string;
  name: string;
  price: number;
  priceChange: string;
  action: "BUY" | "SELL" | "HOLD";
  confidence: number; // 0-100
  targetPrice: number;
  stopLoss: number;
  model: string;
  factors: {
    momentum: number;
    value: number;
    volatility: number;
    sentiment: number;
  };
  reasoning: string;
}

const SIGNAL_JSON_SCHEMA = {
  type: "json_schema",
  json_schema: {
    name: "quant_signal",
    strict: true,
    schema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["BUY", "SELL", "HOLD"],
          description: "Trading recommendation based on quantitative analysis",
        },
        confidence: {
          type: "integer",
          description: "Confidence score 0-100 based on signal strength and factor alignment",
        },
        targetPrice: {
          type: "number",
          description: "Price target if action is BUY or SELL",
        },
        stopLoss: {
          type: "number",
          description: "Hard stop loss price level",
        },
        factors: {
          type: "object",
          properties: {
            momentum: { type: "number", description: "Momentum factor score 0.0-1.0" },
            value: { type: "number", description: "Value factor score 0.0-1.0" },
            volatility: { type: "number", description: "Volatility factor score 0.0-1.0 (higher = more volatile)" },
            sentiment: { type: "number", description: "Market sentiment factor score 0.0-1.0" },
          },
          required: ["momentum", "value", "volatility", "sentiment"],
          additionalProperties: false,
        },
        reasoning: {
          type: "string",
          description: "Brief quantitative reasoning for the signal (max 200 chars)",
        },
      },
      required: ["action", "confidence", "targetPrice", "stopLoss", "factors", "reasoning"],
      additionalProperties: false,
    },
  },
} as const;

/**
 * Ensemble of AI Personas for deeper quantitative analysis
 */
const PERSONAS = [
  {
    name: "Momentum Specialist",
    specialty: "Analyzing trend strength, breakouts, and overextension.",
    systemPrompt: "You are a trend-following quantitative AI. Focus on breakouts and rapid price changes."
  },
  {
    name: "Risk & Volatility Guard",
    specialty: "Analyzing ATR, clustering volatility, and tail-risk.",
    systemPrompt: "You are a risk-averse quantitative AI. Focus on safety, stop-loss placement, and volatility regimes."
  },
  {
    name: "Alpha Value Hunter",
    specialty: "Analyzing intrinsic value deviation and sector mean reversion.",
    systemPrompt: "You are a mean-reversion quantitative AI. Focus on overbought/oversold conditions and value gaps."
  }
];

/**
 * Generate a quant signal for a single asset using an Ensemble of AI Personas
 */
export async function generateSignalForAsset(
  asset: AssetInfo,
  priceData: PriceUpdate
): Promise<QuantSignalOutput> {
  // We'll run multiple personas in parallel and average their results
  const ensembleTasks = PERSONAS.map(async (persona) => {
    const prompt = `Persona: ${persona.name} (Specialty: ${persona.specialty})
Asset: ${asset.ticker} (${asset.name})
Price: $${priceData.price.toFixed(2)} (${priceData.changePercent})
Volatility: ${(asset.volatility * 100).toFixed(1)}%

Perform your specialty analysis and provide a signal consistent with your persona.`;

    try {
      const response = await invokeLLM({
        messages: [
          { role: "system", content: `${persona.systemPrompt} Always return valid JSON matching the schema.` },
          { role: "user", content: prompt },
        ],
        response_format: SIGNAL_JSON_SCHEMA as Parameters<typeof invokeLLM>[0]["response_format"],
      });

      const content = response.choices[0]?.message?.content;
      return JSON.parse(typeof content === "string" ? content : "{}");
    } catch (err) {
      console.warn(`[AI Ensemble] Persona ${persona.name} failed:`, err);
      return null;
    }
  });

  const rawResults = await Promise.all(ensembleTasks);
  const results = rawResults.filter(r => r && r.action);

  if (results.length === 0) {
    return generateFallbackSignal(asset, priceData);
  }

  // 1. Determine Consensus Action
  const counts = { BUY: 0, SELL: 0, HOLD: 0 };
  results.forEach(r => counts[r.action as keyof typeof counts]++);

  let consensusAction: "BUY" | "SELL" | "HOLD" = "HOLD";
  if (counts.BUY > counts.SELL && counts.BUY >= counts.HOLD) consensusAction = "BUY";
  else if (counts.SELL > counts.BUY && counts.SELL >= counts.HOLD) consensusAction = "SELL";

  // 2. Aggregate Confidence and Factors
  const avgConfidence = results.reduce((acc, r) => acc + r.confidence, 0) / results.length;
  const avgTP = results.reduce((acc, r) => acc + r.targetPrice, 0) / results.length;
  const avgSL = results.reduce((acc, r) => acc + r.stopLoss, 0) / results.length;

  const factors = {
    momentum: results.reduce((acc, r) => acc + r.factors.momentum, 0) / results.length,
    value: results.reduce((acc, r) => acc + r.factors.value, 0) / results.length,
    volatility: results.reduce((acc, r) => acc + r.factors.volatility, 0) / results.length,
    sentiment: results.reduce((acc, r) => acc + r.factors.sentiment, 0) / results.length,
  };

  const reasoning = `Ensemble Consensus (${results.length} models): ${results[0].reasoning}`;

  return {
    ticker: asset.ticker,
    name: asset.name,
    price: priceData.price,
    priceChange: priceData.changePercent,
    action: consensusAction,
    confidence: Math.round(avgConfidence),
    targetPrice: parseFloat(avgTP.toFixed(2)),
    stopLoss: parseFloat(avgSL.toFixed(2)),
    model: "Nexus-Ensemble-v3",
    factors: {
      momentum: clamp01(factors.momentum),
      value: clamp01(factors.value),
      volatility: clamp01(factors.volatility),
      sentiment: clamp01(factors.sentiment),
    },
    reasoning: reasoning.substring(0, 300),
  };
}

/**
 * Fallback signal generator when LLM is unavailable
 */
function generateFallbackSignal(asset: AssetInfo, priceData: PriceUpdate): QuantSignalOutput {
  const changeNum = parseFloat(priceData.changePercent.replace("%", "").replace("+", ""));
  const action: "BUY" | "SELL" | "HOLD" =
    changeNum > 1.5 ? "BUY" : changeNum < -1.5 ? "SELL" : "HOLD";
  const confidence = Math.min(95, Math.abs(changeNum) * 15 + 40);
  const momentum = clamp01((changeNum + 5) / 10);
  const volatility = clamp01(asset.volatility * 20);

  return {
    ticker: asset.ticker,
    name: asset.name,
    price: priceData.price,
    priceChange: priceData.changePercent,
    action,
    confidence: Math.round(confidence),
    targetPrice: parseFloat((priceData.price * (action === "BUY" ? 1.08 : 0.92)).toFixed(2)),
    stopLoss: parseFloat((priceData.price * (action === "BUY" ? 0.95 : 1.05)).toFixed(2)),
    model: "Fallback-Quant-v1",
    factors: {
      momentum,
      value: 0.5,
      volatility,
      sentiment: clamp01((changeNum + 5) / 10),
    },
    reasoning: `Price movement of ${priceData.changePercent} triggers ${action} signal. Momentum-driven analysis.`,
  };
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
