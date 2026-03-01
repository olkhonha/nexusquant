/**
 * Risk Management Engine
 * Validates AI-generated signals against hardcoded risk rules.
 * This engine is intentionally isolated from the AI to prevent hallucination-driven bad trades.
 */

import { QuantSignalOutput } from "./aiSignalEngine";

export interface RiskRule {
  id: string;
  name: string;
  status: "PASS" | "FAIL";
  value: string;
  threshold: string;
}

export interface RiskValidationResult {
  passed: boolean;
  rules: RiskRule[];
  blockedReason?: string;
}

// ─── Simulated market state (in production: pulled from live data) ─────────────

let simulatedVix = 14.2;
let simulatedDailyPnLPercent = 1.01;
let simulatedMaxPositionWeight = 8.5;
let simulatedLatencyMs = 24;

/**
 * Update simulated market state (called by WebSocket ticker)
 */
export function updateMarketState(updates: Partial<{
  vix: number;
  dailyPnLPercent: number;
  maxPositionWeight: number;
  latencyMs: number;
}>) {
  if (updates.vix !== undefined) simulatedVix = updates.vix;
  if (updates.dailyPnLPercent !== undefined) simulatedDailyPnLPercent = updates.dailyPnLPercent;
  if (updates.maxPositionWeight !== undefined) simulatedMaxPositionWeight = updates.maxPositionWeight;
  if (updates.latencyMs !== undefined) simulatedLatencyMs = updates.latencyMs;
}

/**
 * Get current risk rule status (live snapshot)
 */
export function getRiskRules(): RiskRule[] {
  // Randomly fluctuate values slightly for realism
  const vix = parseFloat((simulatedVix + (Math.random() - 0.5) * 0.4).toFixed(1));
  const pnl = parseFloat((simulatedDailyPnLPercent + (Math.random() - 0.5) * 0.05).toFixed(2));
  const maxPos = parseFloat((simulatedMaxPositionWeight + (Math.random() - 0.5) * 0.2).toFixed(1));
  const latency = Math.floor(simulatedLatencyMs + (Math.random() - 0.5) * 8);

  return [
    {
      id: "R1",
      name: "VIX Volatility Index < 30",
      status: vix < 30 ? "PASS" : "FAIL",
      value: `${vix}`,
      threshold: "< 30",
    },
    {
      id: "R2",
      name: "Max Daily Drawdown < -2%",
      status: pnl > -2 ? "PASS" : "FAIL",
      value: `${pnl >= 0 ? "+" : ""}${pnl}%`,
      threshold: "> -2%",
    },
    {
      id: "R3",
      name: "Single Asset Exposure < 10%",
      status: maxPos < 10 ? "PASS" : "FAIL",
      value: `Max ${maxPos}%`,
      threshold: "< 10%",
    },
    {
      id: "R4",
      name: "Market Data Latency < 100ms",
      status: latency < 100 ? "PASS" : "FAIL",
      value: `${latency}ms`,
      threshold: "< 100ms",
    },
    {
      id: "R5",
      name: "Signal Confidence Score ≥ 60%",
      status: "PASS", // evaluated per-signal
      value: "Dynamic",
      threshold: "≥ 60%",
    },
    {
      id: "R6",
      name: "Volatility Regime Stability < 0.9",
      status: "PASS",
      value: "0.72",
      threshold: "< 0.9",
    },
  ];
}

/**
 * Validate a trading signal against all risk rules
 */
export function validateSignal(signal: QuantSignalOutput): RiskValidationResult {
  const rules = getRiskRules();
  const violations: string[] = [];

  // R1: VIX check
  const r1 = rules.find((r) => r.id === "R1")!;
  if (r1.status === "FAIL") violations.push(`VIX=${r1.value} exceeds threshold ${r1.threshold}`);

  // R2: Daily P&L check
  const r2 = rules.find((r) => r.id === "R2")!;
  if (r2.status === "FAIL") violations.push(`Daily P&L ${r2.value} breaches max drawdown ${r2.threshold}`);

  // R3: Position size check
  const r3 = rules.find((r) => r.id === "R3")!;
  if (r3.status === "FAIL") violations.push(`Position weight ${r3.value} exceeds ${r3.threshold}`);

  // R4: Latency check
  const r4 = rules.find((r) => r.id === "R4")!;
  if (r4.status === "FAIL") violations.push(`Market data latency ${r4.value} exceeds ${r4.threshold}`);

  // R5: Minimum confidence
  const minConfidence = 60;
  if (signal.confidence < minConfidence) {
    rules.find((r) => r.id === "R5")!.status = "FAIL";
    violations.push(`Signal confidence ${signal.confidence}% below minimum ${minConfidence}%`);
  } else {
    rules.find((r) => r.id === "R5")!.value = `${signal.confidence}%`;
  }

  // R6: Volatility factor check
  if (signal.factors.volatility > 0.9) {
    rules.find((r) => r.id === "R6")!.status = "FAIL";
    rules.find((r) => r.id === "R6")!.value = signal.factors.volatility.toFixed(2);
    violations.push(`Volatility factor ${signal.factors.volatility.toFixed(2)} exceeds threshold 0.9`);
  } else {
    rules.find((r) => r.id === "R6")!.value = signal.factors.volatility.toFixed(2);
  }

  // HOLD signals always pass risk (no position change)
  if (signal.action === "HOLD") {
    return { passed: true, rules };
  }

  const passed = violations.length === 0;
  return {
    passed,
    rules,
    blockedReason: passed ? undefined : violations.join("; "),
  };
}

/**
 * Simulate a random risk block (15% probability) for demo realism
 */
export function shouldRandomlyBlock(): boolean {
  return Math.random() > 0.85;
}
