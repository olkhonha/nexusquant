/**
 * Test helpers for aiSignalEngine
 * Exposes internal functions for unit testing without modifying the main module.
 */
import type { AssetInfo, PriceUpdate } from "./marketData";

export function generateFallbackSignalForTest(
  asset: AssetInfo,
  priceData: PriceUpdate
) {
  const changeNum = parseFloat(priceData.changePercent.replace("%", "").replace("+", ""));
  const action: "BUY" | "SELL" | "HOLD" =
    changeNum > 1.5 ? "BUY" : changeNum < -1.5 ? "SELL" : "HOLD";
  const confidence = Math.min(95, Math.abs(changeNum) * 15 + 40);
  const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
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
    reasoning: `Price movement of ${priceData.changePercent} triggers ${action} signal.`,
  };
}
