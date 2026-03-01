import { PythonShell, Options } from "python-shell";
import path from "path";
import fs from "fs/promises";
import { PriceUpdate, HistoricalCandle } from "../client/src/hooks/useQuantSocket";

export interface StrategyResult {
    action: "BUY" | "SELL" | "HOLD";
    confidence: number;
    reasoning: string;
    targetPrice?: number;
    stopLoss?: number;
}

export interface StrategyInput {
    ticker: string;
    price: number;
    historicalData: HistoricalCandle[];
    params: Record<string, any>;
}

/**
 * Custom Strategy Execution Engine
 * Handles execution of Python and Pine Script (simulated) strategies.
 */
export class CustomStrategyEngine {
    private static readonly TEMP_DIR = path.join(process.cwd(), "tmp", "strategies");

    private static pythonProcess: PythonShell | null = null;
    private static pendingResolves: Map<string, (res: StrategyResult) => void> = new Map();

    private static initPythonBridge() {
        if (this.pythonProcess) return;

        const options: Options = {
            mode: "text",
            pythonPath: "python",
            pythonOptions: ["-u"],
            scriptPath: path.join(process.cwd(), "server"),
        };

        this.pythonProcess = new PythonShell("python_bridge.py", options);

        this.pythonProcess.on("message", (message) => {
            try {
                const result = JSON.parse(message);
                // In a persistent scenario, we need a way to correlate message to request.
                // For now, since we only run one at a time from the IDE, we can use a simple queue or resolve the first one.
                // Future-proofing: The bridge should return a request ID.
                const firstId = Array.from(this.pendingResolves.keys())[0];
                if (firstId) {
                    const resolve = this.pendingResolves.get(firstId);
                    if (resolve) {
                        resolve(result as StrategyResult);
                        this.pendingResolves.delete(firstId);
                    }
                }
            } catch (err) {
                console.error("Failed to parse Python bridge output:", message);
            }
        });

        this.pythonProcess.on("error", (err) => {
            console.error("Python Bridge Error:", err);
            this.pythonProcess = null;
        });

        this.pythonProcess.on("stderr", (stderr) => {
            console.error("Python Bridge Stderr:", stderr);
        });
    }

    /**
     * Run a Python strategy (optimized persistent version)
     */
    static async runPythonStrategy(
        strategyId: string,
        code: string,
        input: StrategyInput
    ): Promise<StrategyResult> {
        this.initPythonBridge();

        return new Promise((resolve, reject) => {
            const requestId = strategyId + "_" + Date.now();
            this.pendingResolves.set(requestId, resolve);

            const payload = JSON.stringify({
                id: requestId,
                code: code,
                input: input
            });

            if (this.pythonProcess) {
                this.pythonProcess.send(payload);
            } else {
                reject(new Error("Python Bridge is not initialized"));
            }

            // Timeout after 10 seconds
            setTimeout(() => {
                if (this.pendingResolves.has(requestId)) {
                    this.pendingResolves.delete(requestId);
                    reject(new Error("Python strategy execution timed out"));
                }
            }, 10000);
        });
    }

    /**
     * Run a Pine Script strategy (Simulated via Python bridge for now)
     */
    static async runPineScript(
        strategyId: string,
        code: string,
        input: StrategyInput
    ): Promise<StrategyResult> {
        // For now, we wrap the Pine Script logic into a Python equivalent or 
        // a simple mock that analyzes the code for indicators.
        // In a real scenario, this would involve a Pine Script to JS/Python transpiler.

        // Minimal mock implementation:
        const hasSMA = code.includes("sma(");
        const hasRSI = code.includes("rsi(");
        const isBuy = code.toLowerCase().includes("strategy.entry") && code.toLowerCase().includes("long");

        return {
            action: isBuy ? "BUY" : "HOLD",
            confidence: 70,
            reasoning: `Pine Script Execution (Simulated). Detected: ${hasSMA ? 'SMA' : ''} ${hasRSI ? 'RSI' : ''}.`,
            targetPrice: input.price * 1.05,
            stopLoss: input.price * 0.95,
        };
    }
}
