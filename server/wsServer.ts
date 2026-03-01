/**
 * WebSocket Server
 * Handles real-time price streaming and execution pipeline events.
 * Uses Socket.IO for reliable bidirectional communication.
 */

import { Server as HttpServer } from "http";
import { Server as SocketServer, Socket } from "socket.io";
import { TRACKED_ASSETS, generatePriceTick, generateHistoricalData } from "./marketData";
import { getRiskRules } from "./riskEngine";
import { generateSignalForAsset } from "./aiSignalEngine";

let io: SocketServer | null = null;

// In-memory execution log buffer (last 100 entries)
const executionLogBuffer: ExecutionLogEntry[] = [];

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

let logIdCounter = 1;

export function addExecutionLog(entry: Omit<ExecutionLogEntry, "id">) {
  const log: ExecutionLogEntry = { ...entry, id: logIdCounter++ };
  executionLogBuffer.push(log);
  if (executionLogBuffer.length > 100) executionLogBuffer.shift();
  io?.emit("execution_log", log);
  return log;
}

export function getExecutionLogBuffer(): ExecutionLogEntry[] {
  return [...executionLogBuffer];
}

export function initWebSocketServer(httpServer: HttpServer) {
  io = new SocketServer(httpServer, {
    cors: { origin: "*", methods: ["GET", "POST"] },
    path: "/api/ws",
  });

  io.on("connection", (socket: Socket) => {
    console.log(`[WS] Client connected: ${socket.id}`);

    // Send initial data on connect
    socket.emit("initial_prices", TRACKED_ASSETS.map((asset) => generatePriceTick(asset)));
    socket.emit("risk_rules", getRiskRules());
    socket.emit("execution_logs_history", executionLogBuffer.slice(-40));

    // Handle historical data requests
    socket.on("request_history", (ticker: string) => {
      const data = generateHistoricalData(ticker, 60);
      socket.emit("historical_data", { ticker, data });
    });

    socket.on("disconnect", () => {
      console.log(`[WS] Client disconnected: ${socket.id}`);
    });
  });

  // ─── Price streaming interval (every 2 seconds) ─────────────────────────────
  setInterval(() => {
    if (!io || io.sockets.sockets.size === 0) return;
    const updates = TRACKED_ASSETS.map((asset) => generatePriceTick(asset));
    io.emit("price_update", updates);
  }, 2000);

  // ─── Risk rules refresh (every 5 seconds) ────────────────────────────────────
  setInterval(() => {
    if (!io || io.sockets.sockets.size === 0) return;
    io.emit("risk_rules", getRiskRules());
  }, 5000);

  // ─── Global AI Signal Worker (every 45 seconds) ──────────────────────────────
  setInterval(async () => {
    if (!io || io.sockets.sockets.size === 0) return;

    // Pick a random asset to update (to avoid overwhelming the LLM)
    const randomAsset = TRACKED_ASSETS[Math.floor(Math.random() * TRACKED_ASSETS.length)];
    const priceTick = generatePriceTick(randomAsset);

    console.log(`[Worker] Updating AI signal for ${randomAsset.ticker}...`);
    try {
      const signal = await generateSignalForAsset(randomAsset, priceTick);
      io.emit("new_signal", signal);

      // Add a system log to the execution terminal
      addExecutionLog({
        time: new Date().toISOString().substring(11, 23),
        ticker: signal.ticker,
        action: signal.action,
        confidence: signal.confidence,
        status: "INFO",
        message: `[Global AI] Background update for ${signal.ticker}: ${signal.action} (${signal.confidence}%)`,
        type: "SYSTEM",
      });
    } catch (err) {
      console.error(`[Worker] Failed to update signal for ${randomAsset.ticker}:`, err);
    }
  }, 45000);

  console.log("[WS] WebSocket server initialized on /api/ws");
  return io;
}

export function getSocketServer(): SocketServer | null {
  return io;
}

/**
 * Broadcast a message to all connected clients
 */
export function broadcast(event: string, data: unknown) {
  io?.emit(event, data);
}
