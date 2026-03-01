import React, { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
    ArrowLeft,
    Save,
    Play,
    Terminal,
    Code2,
    Settings2,
    LineChart,
    Cpu,
    History
} from "lucide-react";
import Editor from "@monaco-editor/react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "sonner";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { ChevronRight, Sparkles, BookOpen } from "lucide-react";

const DEFAULT_PYTHON = `
# Advanced Strategy utilizing Pandas TA
# 'df' is provided as a Pandas DataFrame with OHLCV data

def get_signal(ticker, price, history):
    # Calculate RSI using pandas-ta
    df.ta.rsi(length=14, append=True)
    df.ta.sma(length=20, append=True)
    df.ta.sma(length=50, append=True)
    
    rsi = df['RSI_14'].iloc[-1]
    sma20 = df['SMA_20'].iloc[-1]
    sma50 = df['SMA_50'].iloc[-1]
    
    # Logic: Golden Cross + RSI Filter
    if sma20 > sma50 and rsi < 70:
        return {
            "action": "BUY",
            "confidence": 88,
            "reasoning": f"Golden Cross detected with RSI at {rsi:.1f}. High momentum.",
            "targetPrice": price * 1.05,
            "stopLoss": price * 0.97
        }
    elif sma20 < sma50 or rsi > 75:
        return {
            "action": "SELL",
            "confidence": 82,
            "reasoning": "Bearish cross or Overbought conditions.",
            "targetPrice": price * 0.96,
            "stopLoss": price * 1.02
        }
    
    return {"action": "HOLD", "confidence": 50, "reasoning": "No clear trend detected."}
`;

const DEFAULT_PINE = `
// Simple RSI Strategy (Nexus-Compatible)
//@version=5
strategy("RSI strategy", overlay=true)

length = input(14)
overbought = input(70)
oversold = input(30)

rsi = ta.rsi(close, length)

if (ta.crossover(rsi, oversold))
	strategy.entry("RsiLong", strategy.long)
    
if (ta.crossunder(rsi, overbought))
	strategy.entry("RsiShort", strategy.short)
`;

const STRATEGY_TEMPLATES = [
    {
        name: "Momentum Alpha (RSI + SMA)",
        lang: "python",
        description: "Classic golden cross with RSI filter for high momentum entries.",
        code: DEFAULT_PYTHON
    },
    {
        name: "Mean Reversion (Bollinger)",
        lang: "python",
        description: "Enters when price deviates 2+ standard deviations from mean.",
        code: `
def get_signal(ticker, price, history):
    df.ta.bbands(length=20, std=2, append=True)
    lower = df['BBL_20_2.0'].iloc[-1]
    upper = df['BBU_20_2.0'].iloc[-1]
    
    if price < lower:
        return {"action": "BUY", "confidence": 75, "reasoning": "Price below Lower Bollinger Band."}
    if price > upper:
        return {"action": "SELL", "confidence": 75, "reasoning": "Price above Upper Bollinger Band."}
    return {"action": "HOLD", "confidence": 50, "reasoning": "Inside Bollinger range."}
`
    },
    {
        name: "MACD Trend Rider",
        lang: "python",
        description: "Uses MACD crossovers for medium-term trend identification.",
        code: `
def get_signal(ticker, price, history):
    df.ta.macd(fast=12, slow=26, signal=9, append=True)
    macd = df['MACD_12_26_9'].iloc[-1]
    signal = df['MACDs_12_26_9'].iloc[-1]
    
    if macd > signal:
        return {"action": "BUY", "confidence": 80, "reasoning": "MACD bullish crossover."}
    elif macd < signal:
        return {"action": "SELL", "confidence": 80, "reasoning": "MACD bearish crossover."}
    return {"action": "HOLD", "confidence": 50, "reasoning": "No MACD crossover."}
`
    },
    {
        name: "SuperTrend Scalper",
        lang: "python",
        description: "Fast reaction scalping strategy using SuperTrend.",
        code: `
def get_signal(ticker, price, history):
    df.ta.supertrend(length=7, multiplier=3, append=True)
    trend = df['SUPERT_7_3.0'].iloc[-1]
    direction = df['SUPERTd_7_3.0'].iloc[-1] # 1 for Long, -1 for Short
    
    if direction == 1:
        return {"action": "BUY", "confidence": 90, "reasoning": "SuperTrend indicates bullish regime."}
    if direction == -1:
        return {"action": "SELL", "confidence": 90, "reasoning": "SuperTrend indicates bearish regime."}
    return {"action": "HOLD", "confidence": 50, "reasoning": "Neutral regime."}
`
    }
];

export default function StrategyStudio() {
    const { t } = useTranslation();
    const [language, setLanguage] = useState<"python" | "pinescript">("python");
    const [code, setCode] = useState(DEFAULT_PYTHON);
    const [name, setName] = useState("Alpha Momentum v1");
    const [ticker, setTicker] = useState("BTC/USDT");
    const [backtestResult, setBacktestResult] = useState<any>(null);
    const [isBacktestPanelOpen, setIsBacktestPanelOpen] = useState(false);
    const [isTemplatesOpen, setIsTemplatesOpen] = useState(false);

    const [logs, setLogs] = useState<{ time: string, source: string, message: string, type: "info" | "success" | "error" | "warn" }[]>([
        { time: new Date().toLocaleTimeString().substring(0, 5), source: "NexusQuant", message: t("Ready for deployment"), type: "info" }
    ]);

    const addLog = (source: string, message: string, type: "info" | "success" | "error" | "warn" = "info") => {
        setLogs(prev => [{
            time: new Date().toLocaleTimeString().substring(0, 5),
            source,
            message,
            type
        }, ...prev].slice(0, 50));
    };

    const saveMutation = trpc.strategy.save.useMutation({
        onSuccess: () => {
            toast.success(t("Strategy saved successfully"));
            addLog("System", "Strategy saved to database.", "success");
        },
        onError: (err) => {
            toast.error(t("Failed to save strategy: ") + err.message);
            addLog("Error", err.message, "error");
        }
    });

    const dryRunMutation = trpc.strategy.dryRun.useMutation({
        onSuccess: (result) => {
            toast.success(`Strategy Executed: ${result.action}`);
            addLog("Engine", `Result: ${result.action} | Confidence: ${result.confidence}%`, "success");
            addLog("AI", result.reasoning, "info");
        },
        onError: (err) => {
            toast.error(`Execution failed: ${err.message}`);
            addLog("Runtime", err.message, "error");
        }
    });

    const backtestMutation = trpc.strategy.runBacktest.useMutation({
        onSuccess: (result) => {
            setBacktestResult(result);
            setIsBacktestPanelOpen(true);
            toast.success(t("Backtest completed successfully"));
            addLog("Engine", `Backtest Done: ${result.totalReturn}% Return | Sharpe: ${result.sharpeRatio}`, "success");
        },
        onError: (err) => {
            toast.error(`${t("Backtest failed")}: ${err.message}`);
            addLog("Runtime", err.message, "error");
        }
    });

    const handleSave = () => {
        saveMutation.mutate({ name, language, code, ticker: ticker });
    };

    const handleExecute = () => {
        addLog("IDE", `Starting dry run for ${ticker}...`, "info");
        dryRunMutation.mutate({ code, language, ticker });
    };

    const handleBacktest = () => {
        addLog("IDE", `Initializing backtest for ${ticker} (30 days)...`, "info");
        backtestMutation.mutate({ code, language, ticker, days: 30 });
    };

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="min-h-screen bg-[#050505] text-white p-6 font-inter overflow-hidden flex flex-col"
        >
            {/* Aurora Background */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden -z-10">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[120px] rounded-full animate-aurora" />
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-emerald-500/10 blur-[120px] rounded-full animate-aurora" style={{ animationDelay: "-2s" }} />
            </div>

            {/* Header */}
            <div className="flex items-center justify-between mb-8 glass-dark p-4 rounded-2xl border border-white/5">
                <div className="flex items-center gap-4">
                    <Link href="/">
                        <Button variant="ghost" size="icon" className="text-gray-400 hover:text-white rounded-xl">
                            <ArrowLeft className="w-5 h-5" />
                        </Button>
                    </Link>
                    <div className="h-10 w-[1px] bg-white/10 mx-1" />
                    <div>
                        <div className="flex items-center gap-2">
                            <Cpu className="w-4 h-4 text-emerald-400" />
                            <h1 className="text-xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-emerald-400 to-emerald-200">
                                NexusQuant Studio
                            </h1>
                        </div>
                        <p className="text-[10px] text-gray-500 uppercase tracking-[2px] font-medium">Quantitative Logic IDE</p>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <Button
                        onClick={() => setIsTemplatesOpen(!isTemplatesOpen)}
                        variant="ghost"
                        className={`gap-2 rounded-xl transition-all ${isTemplatesOpen ? "bg-blue-500/10 text-blue-400" : "text-gray-400"}`}
                    >
                        <BookOpen className="w-4 h-4" />
                        {t("Templates")}
                    </Button>

                    <div className="flex bg-black/40 p-1 rounded-xl border border-white/5">
                        <Button
                            variant={language === "python" ? "secondary" : "ghost"}
                            size="sm"
                            onClick={() => { setLanguage("python"); setCode(DEFAULT_PYTHON); }}
                            className={`gap-2 rounded-lg transition-all ${language === "python" ? "bg-white/10 text-blue-400 shadow-xl" : "text-gray-500"}`}
                        >
                            <Code2 className="w-4 h-4" /> Python
                        </Button>
                        <Button
                            variant={language === "pinescript" ? "secondary" : "ghost"}
                            size="sm"
                            onClick={() => { setLanguage("pinescript"); setCode(DEFAULT_PINE); }}
                            className={`gap-2 rounded-lg transition-all ${language === "pinescript" ? "bg-white/10 text-emerald-400 shadow-xl" : "text-gray-500"}`}
                        >
                            <LineChart className="w-4 h-4" /> Pine Script
                        </Button>
                    </div>

                    <div className="h-8 w-[1px] bg-white/10 mx-2" />

                    <Button
                        onClick={handleSave}
                        className="gap-2 bg-emerald-600 hover:bg-emerald-500 text-white border-none shadow-lg shadow-emerald-900/20 rounded-xl px-5"
                        disabled={saveMutation.isPending}
                    >
                        <Save className="w-4 h-4" /> {t("Save")}
                    </Button>

                    <Button
                        onClick={handleExecute}
                        disabled={dryRunMutation.isPending}
                        variant="outline"
                        className="gap-2 border-white/10 hover:bg-white/10 bg-white/5 rounded-xl px-5"
                    >
                        <Play className={`w-4 h-4 ${dryRunMutation.isPending ? "animate-pulse" : "text-emerald-400"}`} />
                        {dryRunMutation.isPending ? t("Running...") : t("Execute")}
                    </Button>

                    <Button
                        onClick={handleBacktest}
                        disabled={backtestMutation.isPending}
                        variant="outline"
                        className="gap-2 border-white/10 hover:bg-white/10 bg-white/5 rounded-xl px-5"
                    >
                        <History className={`w-4 h-4 ${backtestMutation.isPending ? "animate-pulse" : "text-blue-400"}`} />
                        {backtestMutation.isPending ? t("Analysing...") : t("Backtest")}
                    </Button>
                </div>
            </div>

            <div className="flex flex-1 gap-6 overflow-hidden">
                {/* Templates Sidebar */}
                {isTemplatesOpen && (
                    <motion.div
                        initial={{ x: -300, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        className="w-80 flex flex-col gap-4 overflow-hidden"
                    >
                        <div className="glass-dark rounded-2xl border border-white/5 p-4 overflow-y-auto nq-scrollbar flex-1">
                            <h3 className="text-xs font-bold uppercase tracking-widest text-gray-500 mb-4 flex items-center gap-2">
                                <Sparkles className="w-3 h-3 text-blue-400" />
                                Professional Library
                            </h3>
                            <div className="space-y-2">
                                {STRATEGY_TEMPLATES.map((tmpl, i) => (
                                    <button
                                        key={i}
                                        onClick={() => {
                                            setLanguage(tmpl.lang as any);
                                            setCode(tmpl.code);
                                            setName(tmpl.name);
                                            toast.info(`Loaded: ${tmpl.name}`);
                                        }}
                                        className="w-full text-left p-4 rounded-xl border border-white/5 bg-white/[0.02] hover:bg-white/5 hover:border-white/10 transition-all group"
                                    >
                                        <div className="flex items-center justify-between mb-2">
                                            <span className="text-[10px] font-bold text-blue-400 uppercase tracking-widest">{tmpl.lang}</span>
                                            <ChevronRight className="w-3 h-3 text-gray-600 group-hover:text-white transition-colors" />
                                        </div>
                                        <h4 className="text-sm font-bold text-white mb-1">{tmpl.name}</h4>
                                        <p className="text-[10px] text-gray-500 leading-relaxed">{tmpl.description}</p>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </motion.div>
                )}

                {/* Sidebar Configuration */}
                <div className="w-80 flex flex-col gap-6 overflow-y-auto nq-scrollbar">
                    <Card className="glass-card p-5 flex flex-col gap-6">
                        <div className="flex items-center justify-between text-gray-400">
                            <div className="flex items-center gap-2">
                                <Settings2 className="w-4 h-4" />
                                <span className="text-xs font-bold uppercase tracking-widest">{t("Configuration")}</span>
                            </div>
                        </div>

                        <div className="space-y-5">
                            <div className="space-y-2">
                                <label className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Strategy Name</label>
                                <input
                                    value={name}
                                    onChange={(e) => setName(e.target.value)}
                                    className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500/40 transition-all placeholder:text-gray-700"
                                    placeholder="e.g. My Strategy"
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold">Asset Pair</label>
                                <input
                                    value={ticker}
                                    onChange={(e) => setTicker(e.target.value)}
                                    className="w-full bg-black/40 border border-white/10 rounded-xl p-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/40 transition-all placeholder:text-gray-700"
                                    placeholder="e.g. BTC/USDT"
                                />
                            </div>
                        </div>

                        <div className="pt-4 border-t border-white/5">
                            <Button variant="ghost" className="w-full justify-start gap-3 text-gray-400 hover:text-white rounded-xl h-11">
                                <History className="w-4 h-4" />
                                <span className="text-sm">Version History</span>
                            </Button>
                        </div>
                    </Card>

                    <Card className="glass-card flex-1 flex flex-col gap-4 overflow-hidden p-0">
                        <div className="flex items-center gap-2 px-5 py-4 border-b border-white/5 bg-white/5">
                            <Terminal className="w-4 h-4 text-blue-400" />
                            <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Environment Log</span>
                        </div>
                        <div className="flex-1 p-5 font-mono text-[11px] overflow-y-auto bg-black/20 nq-scrollbar">
                            {logs.map((log, i) => (
                                <div key={i} className={`flex gap-2 mb-2 ${log.type === 'error' ? 'text-rose-400' : log.type === 'success' ? 'text-emerald-400' : 'text-gray-400'}`}>
                                    <span className="opacity-40">{log.time}</span>
                                    <span className="font-bold">[{log.source}]</span>
                                    <span className="flex-1 break-words">{log.message}</span>
                                </div>
                            ))}
                            {logs.length === 0 && <div className="text-gray-600 italic">-- Output will be displayed here --</div>}
                        </div>
                    </Card>
                </div>

                {/* Editor Area */}
                <div className="flex-1 glass-card overflow-hidden relative border border-white/10 p-1">
                    <div className="absolute bottom-4 right-8 z-10 p-2 glass rounded-lg border border-white/10 flex items-center gap-2 pointer-events-none">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                        <span className="text-[10px] font-bold uppercase tracking-widest text-gray-400">Running Standby</span>
                    </div>

                    <Editor
                        height="100%"
                        theme="vs-dark"
                        language={language === "python" ? "python" : "cpp"}
                        value={code}
                        onChange={(val) => setCode(val || "")}
                        options={{
                            minimap: { enabled: false },
                            fontSize: 14,
                            fontFamily: "'Inter', 'Fira Code', 'Courier New', monospace",
                            padding: { top: 24, bottom: 24 },
                            scrollBeyondLastLine: false,
                            lineNumbers: "on",
                            renderLineHighlight: "all",
                            cursorBlinking: "smooth",
                            smoothScrolling: true,
                            contextmenu: true,
                            backgroundColor: "#00000000"
                        }}
                    />
                </div>
            </div>
            {/* Backtest Dashboard Overlay */}
            {
                isBacktestPanelOpen && backtestResult && (
                    <motion.div
                        initial={{ y: 50, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        className="fixed inset-x-6 bottom-6 top-24 z-50 glass-dark rounded-3xl border border-white/10 flex flex-col p-6 overflow-hidden shadow-2xl backdrop-blur-3xl"
                    >
                        <div className="flex items-center justify-between mb-8">
                            <div className="flex items-center gap-4">
                                <div className="w-12 h-12 rounded-2xl bg-blue-500/20 flex items-center justify-center border border-blue-500/30">
                                    <LineChart className="w-6 h-6 text-blue-400" />
                                </div>
                                <div>
                                    <h2 className="text-2xl font-bold">{t("Backtest Performance Dashboard")}</h2>
                                    <p className="text-sm text-gray-500">{ticker} • 30 Days • 1H Resolution</p>
                                </div>
                            </div>
                            <Button
                                variant="ghost"
                                onClick={() => setIsBacktestPanelOpen(false)}
                                className="text-gray-400 hover:text-white rounded-xl"
                            >
                                Close Dashboard
                            </Button>
                        </div>

                        <div className="grid grid-cols-4 gap-6 mb-8">
                            {[
                                { label: "Total Return", value: `${backtestResult.totalReturn}%`, color: "text-emerald-400" },
                                { label: "Sharpe Ratio", value: backtestResult.sharpeRatio, color: "text-blue-400" },
                                { label: "Max Drawdown", value: `-${backtestResult.maxDrawdown}%`, color: "text-rose-400" },
                                { label: "Win Rate", value: `${backtestResult.winRate}%`, color: "text-emerald-400" },
                            ].map((stat, i) => (
                                <Card key={i} className="glass-card p-6 border-white/5">
                                    <p className="text-[10px] uppercase tracking-widest text-gray-500 mb-2">{stat.label}</p>
                                    <p className={`text-3xl font-bold ${stat.color}`}>{stat.value}</p>
                                </Card>
                            ))}
                        </div>

                        <div className="flex-1 min-h-0 glass-card p-6 overflow-hidden">
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-sm font-bold uppercase tracking-widest text-gray-400">Equity Curve</h3>
                                <div className="flex items-center gap-2 text-[10px] text-gray-500">
                                    <div className="w-2 h-2 rounded-full bg-blue-500" />
                                    <span>Portfolio Value (USD)</span>
                                </div>
                            </div>
                            <div className="h-full w-full pb-8">
                                <ResponsiveContainer width="100%" height="100%">
                                    <AreaChart data={backtestResult.equityCurve.map((val: number, i: number) => ({ time: i, value: val }))}>
                                        <defs>
                                            <linearGradient id="colorValue" x1="0" y1="0" x2="0" y2="1">
                                                <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                                <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                            </linearGradient>
                                        </defs>
                                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff05" vertical={false} />
                                        <XAxis dataKey="time" hide />
                                        <YAxis
                                            domain={['auto', 'auto']}
                                            stroke="#ffffff20"
                                            fontSize={10}
                                            tickFormatter={(val) => `$${val}`}
                                        />
                                        <Tooltip
                                            contentStyle={{ backgroundColor: '#0a0a0a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px', fontSize: '10px' }}
                                            itemStyle={{ color: '#3b82f6' }}
                                        />
                                        <Area
                                            type="monotone"
                                            dataKey="value"
                                            stroke="#3b82f6"
                                            fillOpacity={1}
                                            fill="url(#colorValue)"
                                            strokeWidth={2}
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </motion.div>
                )
            }
        </motion.div >
    );
}
