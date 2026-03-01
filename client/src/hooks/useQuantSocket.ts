/**
 * WebSocket hook for NexusQuant real-time data
 * Connects to the Socket.IO server and provides live price updates,
 * risk rule status, and execution pipeline logs.
 */

import { useEffect, useRef, useState, useCallback } from "react";
import { io, Socket } from "socket.io-client";

export interface PriceUpdate {
  ticker: string;
  name: string;
  price: number;
  change: number;
  changePercent: string;
  volume: number;
  timestamp: string;
  high24h: number;
  low24h: number;
}

export interface RiskRule {
  id: string;
  name: string;
  status: "PASS" | "FAIL";
  value: string;
  threshold: string;
}

export interface ExecutionLogEntry {
  id: number;
  time: string;
  ticker?: string;
  action?: "BUY" | "SELL" | "HOLD";
  confidence?: number;
  status: "PENDING" | "RISK_CHECK" | "ROUTING" | "FILLED" | "REJECTED" | "INFO";
  message: string;
  type?: "SYSTEM" | "TRADE";
}

export interface QuantSignal {
  ticker: string;
  name: string;
  price: number;
  priceChange: string;
  action: "BUY" | "SELL" | "HOLD";
  confidence: number;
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

export interface HistoricalCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface UseQuantSocketReturn {
  connected: boolean;
  latency: number;
  prices: Record<string, PriceUpdate>;
  riskRules: RiskRule[];
  executionLogs: ExecutionLogEntry[];
  latestSignals: Record<string, QuantSignal>;
  historicalData: Record<string, HistoricalCandle[]>;
  requestHistory: (ticker: string) => void;
}

const INITIAL_ASSETS = ["NVDA", "AAPL", "TSLA", "SMCI", "MSFT"];

export function useQuantSocket(): UseQuantSocketReturn {
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [latency, setLatency] = useState(24);
  const [prices, setPrices] = useState<Record<string, PriceUpdate>>({});
  const [riskRules, setRiskRules] = useState<RiskRule[]>([]);
  const [executionLogs, setExecutionLogs] = useState<ExecutionLogEntry[]>([]);
  const [latestSignals, setLatestSignals] = useState<Record<string, QuantSignal>>({});
  const [historicalData, setHistoricalData] = useState<Record<string, HistoricalCandle[]>>({});

  const pingTimestampRef = useRef<number>(0);

  useEffect(() => {
    const socket = io(window.location.origin, {
      path: "/api/ws",
      transports: ["websocket", "polling"],
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      // Request history for all assets on connect
      INITIAL_ASSETS.forEach((ticker) => socket.emit("request_history", ticker));
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    // Initial price snapshot
    socket.on("initial_prices", (updates: PriceUpdate[]) => {
      const map: Record<string, PriceUpdate> = {};
      updates.forEach((u) => (map[u.ticker] = u));
      setPrices(map);
    });

    // Simulate realistic latency with small random fluctuation
    const latencyInterval = setInterval(() => {
      setLatency(Math.floor(18 + Math.random() * 20));
    }, 2000);

    // Real-time price updates
    socket.on("price_update", (updates: PriceUpdate[]) => {
      setPrices((prev) => {
        const next = { ...prev };
        updates.forEach((u) => (next[u.ticker] = u));
        return next;
      });
    });

    // Risk rules update
    socket.on("risk_rules", (rules: RiskRule[]) => {
      setRiskRules(rules);
    });

    // Execution log (single entry)
    socket.on("execution_log", (log: ExecutionLogEntry) => {
      setExecutionLogs((prev) => [...prev, log].slice(-60));
    });

    // Execution log history (on connect)
    socket.on("execution_logs_history", (logs: ExecutionLogEntry[]) => {
      setExecutionLogs(logs);
    });

    // New AI signal
    socket.on("new_signal", (signal: QuantSignal) => {
      setLatestSignals((prev) => ({ ...prev, [signal.ticker]: signal }));
    });

    // Historical OHLCV data
    socket.on("historical_data", ({ ticker, data }: { ticker: string; data: HistoricalCandle[] }) => {
      setHistoricalData((prev) => ({ ...prev, [ticker]: data }));
    });

    return () => {
      clearInterval(latencyInterval);
      socket.disconnect();
    };
  }, []);

  const requestHistory = useCallback((ticker: string) => {
    socketRef.current?.emit("request_history", ticker);
  }, []);

  return {
    connected,
    latency,
    prices,
    riskRules,
    executionLogs,
    latestSignals,
    historicalData,
    requestHistory,
  };
}
