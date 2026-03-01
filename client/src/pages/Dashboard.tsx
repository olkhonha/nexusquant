import { useState, useEffect, useRef } from "react";
import {
  Activity,
  TrendingUp,
  TrendingDown,
  BrainCircuit,
  ShieldAlert,
  TerminalSquare,
  Cpu,
  Network,
  Database,
  AlertOctagon,
  CheckCircle2,
  XCircle,
  BarChart3,
  Power,
  RefreshCw,
  Zap,
  Code2,
  Grid3X3,
} from "lucide-react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useQuantSocket } from "@/hooks/useQuantSocket";
import { toast } from "sonner";
import PriceChart from "@/components/PriceChart";
import FactorBar from "@/components/FactorBar";
import ExecutionTerminal from "@/components/ExecutionTerminal";
import MetricCard from "@/components/MetricCard";
import { useTranslation } from "react-i18next";
import { motion, AnimatePresence } from "framer-motion";

const ASSETS = [
  { ticker: "NVDA", name: "NVIDIA Corp" },
  { ticker: "AAPL", name: "Apple Inc" },
  { ticker: "TSLA", name: "Tesla Inc" },
  { ticker: "SMCI", name: "Super Micro Computer" },
  { ticker: "MSFT", name: "Microsoft Corp" },
];

export default function Dashboard() {
  const { t, i18n } = useTranslation();
  const [selectedTicker, setSelectedTicker] = useState("NVDA");
  const [isEngineActive, setIsEngineActive] = useState(false);
  const [activeTab, setActiveTab] = useState<"CHART" | "SENTIMENT">("CHART");
  const [currentSignals, setCurrentSignals] = useState<Record<string, ReturnType<typeof trpc.quant.generateSignal.useMutation>["data"]>>({});
  const engineIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const { connected, latency, prices, riskRules, executionLogs, latestSignals, historicalData, requestHistory } =
    useQuantSocket();

  const metricsQuery = trpc.metrics.getLatest.useQuery(undefined, { refetchInterval: 30000 });
  const generateSignalMutation = trpc.quant.generateSignal.useMutation({
    onSuccess: (signal) => {
      setCurrentSignals((prev) => ({ ...prev, [signal.ticker]: signal }));
    },
    onError: (err) => {
      toast.error(`Signal generation failed: ${err.message}`);
    },
  });
  const runPipelineMutation = trpc.execution.runPipeline.useMutation({
    onSuccess: (result) => {
      if (result.status === "FILLED") toast.success(`✅ ${result.signal?.ticker} order FILLED`);
      else if (result.status === "REJECTED") toast.error(`🚫 Order REJECTED: ${result.reason}`);
    },
    onError: (err) => {
      toast.error(`Pipeline error: ${err.message}`);
    },
  });

  // Sync WebSocket signals into local state
  useEffect(() => {
    if (Object.keys(latestSignals).length > 0) {
      setCurrentSignals((prev) => ({ ...prev, ...latestSignals }));
    }
  }, [latestSignals]);

  // Request history when ticker changes
  useEffect(() => {
    requestHistory(selectedTicker);
  }, [selectedTicker, requestHistory]);

  // Auto-generate signals when engine is active
  useEffect(() => {
    if (isEngineActive) {
      // Immediately generate for selected ticker
      generateSignalMutation.mutate({ ticker: selectedTicker });

      engineIntervalRef.current = setInterval(() => {
        const randomTicker = ASSETS[Math.floor(Math.random() * ASSETS.length)].ticker;
        runPipelineMutation.mutate({ ticker: randomTicker });
      }, 4000);
    } else {
      if (engineIntervalRef.current) {
        clearInterval(engineIntervalRef.current);
        engineIntervalRef.current = null;
      }
    }
    return () => {
      if (engineIntervalRef.current) clearInterval(engineIntervalRef.current);
    };
  }, [isEngineActive]);

  const toggleEngine = () => {
    const next = !isEngineActive;
    setIsEngineActive(next);
    toast(next ? `🟢 ${t('common.algoEngineStarted')}` : `🔴 ${t('common.killSwitchActivated')}`, {
      description: next
        ? "AI signal generation pipeline is now active."
        : "All trading activity has been halted.",
    });
  };

  const toggleLanguage = () => {
    const nextLng = i18n.language === "ko" ? "en" : "ko";
    i18n.changeLanguage(nextLng);
    toast.info(`Language changed to ${nextLng === "ko" ? "한국어" : "English"}`);
  };

  const handleGenerateSignal = () => {
    generateSignalMutation.mutate({ ticker: selectedTicker });
    toast.info(`Generating AI signal for ${selectedTicker}...`);
  };

  const metrics = metricsQuery.data;
  const selectedPrice = prices[selectedTicker];
  const selectedSignal = currentSignals[selectedTicker];
  const chartData = historicalData[selectedTicker] || [];

  const totalEquity = parseFloat(String(metrics?.totalEquity || "1250430.50"));
  const dailyPnL = parseFloat(String(metrics?.dailyPnL || "12450.20"));
  const dailyPnLPercent = parseFloat(String(metrics?.dailyPnLPercent || "1.01"));

  return (
    <div className="min-h-screen animate-aurora text-slate-300 font-sans text-sm selection:bg-blue-500/30">
      {/* ─── HEADER ─────────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 flex flex-col md:flex-row justify-between items-center glass-dark px-6 py-4 border-b border-white/5 shadow-2xl">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-3 group cursor-pointer">
            <div className="w-10 h-10 bg-blue-600/20 border border-blue-500/40 rounded-xl flex items-center justify-center transition-all group-hover:scale-110 group-hover:rotate-3 glow-blue">
              <Cpu className="text-blue-400 w-5 h-5" />
            </div>
            <h1 className="text-2xl font-black text-white flex items-center gap-2 tracking-tighter">
              <span>NEXUS</span>
              <span className="text-blue-500/80 font-light glow-text-blue">QUANT</span>
            </h1>
          </div>

          <div className="hidden lg:flex items-center gap-4 font-mono text-[11px]">
            <StatusBadge
              icon={<Network className="w-3.5 h-3.5" />}
              label={t('common.fixApi')}
              value={connected ? t('common.connected') : t('common.offline')}
              color={connected ? "emerald" : "rose"}
            />
            <StatusBadge
              icon={<Database className="w-3.5 h-3.5" />}
              label="DB"
              value={t('common.dbSynced')}
              color="blue"
            />
            <div className="flex items-center gap-2 text-slate-400 bg-white/5 px-3 py-2 rounded-lg border border-white/10 font-mono">
              <Activity className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
              <span>{t('common.latency').toUpperCase()}: {latency < 1000 ? `${latency}ms` : `${(latency / 1000).toFixed(1)}s`}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-6 mt-4 md:mt-0">
          <div className="text-right">
            <p className="text-[10px] text-slate-500 font-bold tracking-[0.2em] uppercase mb-1">{t('common.totalEquity')}</p>
            <p className="text-xl font-mono font-black text-white tracking-tight">
              ${totalEquity.toLocaleString("en-US", { minimumFractionDigits: 2 })}
            </p>
          </div>
          <div className="text-right border-l border-white/10 pl-6">
            <p className="text-[10px] text-slate-500 font-bold tracking-[0.2em] uppercase mb-1">{t('common.dailyPnL')}</p>
            <p className={`text-lg font-mono font-black ${dailyPnL >= 0 ? "text-emerald-400" : "text-rose-400"} tracking-tight`}>
              {dailyPnL >= 0 ? "+" : ""}${dailyPnL.toLocaleString("en-US", { minimumFractionDigits: 2 })}
              <span className="text-xs ml-2 opacity-60 font-medium">({dailyPnL >= 0 ? "+" : ""}{dailyPnLPercent.toFixed(2)}%)</span>
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link href="/studio">
              <button
                className="flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-[11px] font-bold text-blue-400 hover:text-white hover:bg-blue-600/20 transition-all font-mono"
              >
                <Code2 className="w-3.5 h-3.5" />
                STUDIO
              </button>
            </Link>
            <button
              onClick={toggleLanguage}
              className="px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-[11px] font-bold text-slate-400 hover:text-white hover:bg-white/10 transition-all font-mono"
            >
              {i18n.language.toUpperCase()}
            </button>
            <button
              onClick={toggleEngine}
              className={`flex items-center gap-2.5 px-6 py-2.5 rounded-xl font-black text-[11px] transition-all border tracking-widest ${isEngineActive
                ? "bg-rose-600/20 text-rose-400 border-rose-500/40 hover:bg-rose-600/30 glow-rose"
                : "bg-emerald-600/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-600/30"
                }`}
            >
              <Power className="w-4 h-4" />
              {isEngineActive ? t('common.killSwitch') : t('common.startEngine')}
            </button>
          </div>
        </div>
      </header>

      {/* ─── MAIN GRID ──────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 p-3 max-w-[1800px] mx-auto">

        {/* ══ LEFT PANEL (3 cols) ══════════════════════════════════════════════ */}
        <div className="xl:col-span-3 flex flex-col gap-3">

          {/* Strategy Performance */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <PanelCard title={t('dashboard.modelPerformance')} icon={<BarChart3 className="w-4 h-4 text-blue-400" />}>
              <div className="grid grid-cols-2 gap-2.5">
                <MetricCard label={t('metrics.sharpeRatio')} value={String(metrics?.sharpeRatio ?? "2.14")} color="white" />
                <MetricCard label={t('metrics.maxDrawdown')} value={String(metrics?.maxDrawdown ?? "-8.5%")} color="rose" />
                <MetricCard label={t('metrics.winRate')} value={String(metrics?.winRate ?? "64.2%")} color="emerald" />
                <MetricCard label={t('metrics.ytdReturn')} value={String(metrics?.ytdReturn ?? "+18.4%")} color="emerald" />
                <MetricCard label={t('metrics.profitFactor')} value={String(metrics?.profitFactor ?? "1.85")} color="blue" />
                <MetricCard
                  label={t('metrics.usedMargin')}
                  value={`$${parseFloat(String(metrics?.usedMargin ?? "350000")).toLocaleString()}`}
                  color="amber"
                />
              </div>
            </PanelCard>
          </motion.div>

          {/* Risk Management Guard */}
          <motion.div
            className="flex-1"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <PanelCard
              title={t('dashboard.riskManagement')}
              icon={<ShieldAlert className="w-4 h-4 text-amber-400" />}
              className="h-full"
            >
              <p className="text-[11px] text-slate-500 mb-3 pb-3 border-b border-white/5 leading-relaxed">
                {i18n.language === 'ko' ? "AI 매매 신호는 아래 룰을 100% 통과해야만 시장에 주문으로 전송됩니다." : "AI trading signals must pass 100% of the rules below before being sent to the market."}
              </p>
              <div className="space-y-2 font-mono text-xs">
                {(riskRules.length > 0 ? riskRules : DEFAULT_RISK_RULES).map((rule) => (
                  <div
                    key={rule.id}
                    className="flex justify-between items-center bg-white/[0.02] p-2.5 rounded-lg border border-white/5"
                  >
                    <div className="flex items-center gap-2">
                      {rule.status === "PASS" ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                      )}
                      <span className="text-slate-300 text-[11px] leading-tight">{rule.name}</span>
                    </div>
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${rule.status === "PASS"
                        ? "text-emerald-400 bg-emerald-950/40"
                        : "text-rose-400 bg-rose-950/40"
                        }`}
                    >
                      {rule.value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="mt-4 p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl glass-card">
                <div className="flex items-center gap-2 text-amber-400 font-bold text-[11px] mb-2">
                  <AlertOctagon className="w-4 h-4" /> {t('dashboard.engineIsolated')}
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  {t('dashboard.engineIsolatedDesc')}
                </p>
              </div>
            </PanelCard>
          </motion.div>
        </div>

        {/* ══ CENTER PANEL (5 cols) ════════════════════════════════════════════ */}
        <div className="xl:col-span-5 flex flex-col gap-3">
          {/* Asset Selector Tabs */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="flex gap-2 overflow-x-auto pb-2 nq-scrollbar"
          >
            {ASSETS.map((asset) => {
              const price = prices[asset.ticker];
              const isPos = price ? price.change >= 0 : true;
              return (
                <button
                  key={asset.ticker}
                  onClick={() => setSelectedTicker(asset.ticker)}
                  className={`px-4 py-2.5 rounded-xl font-mono text-xs border whitespace-nowrap transition-all shrink-0 ${selectedTicker === asset.ticker
                    ? "bg-blue-600/20 border-blue-500/50 text-blue-300 glow-blue shadow-lg"
                    : "bg-white/5 border-white/5 text-slate-400 hover:border-white/10 hover:text-slate-300"
                    }`}
                >
                  <span className="font-bold">{asset.ticker}</span>
                  {price && (
                    <span className={`ml-2 text-[10px] ${isPos ? "text-emerald-400" : "text-rose-400"}`}>
                      {price.changePercent}
                    </span>
                  )}
                  {currentSignals[asset.ticker] && (
                    <span className={`ml-2 inline-block w-2 h-2 rounded-full ${currentSignals[asset.ticker]?.action === "BUY"
                      ? "bg-emerald-500 glow-emerald"
                      : currentSignals[asset.ticker]?.action === "SELL"
                        ? "bg-rose-500 glow-rose"
                        : "bg-slate-500"
                      }`} />
                  )}
                </button>
              );
            })}
          </motion.div>

          {/* Center Panel Tabs */}
          <div className="flex items-center gap-1 mb-1 bg-black/40 p-1 rounded-xl w-fit border border-white/5">
            <button
              onClick={() => setActiveTab("CHART")}
              className={`px-4 py-1.5 rounded-lg text-[10px] font-bold tracking-widest transition-all ${activeTab === "CHART" ? "bg-white/10 text-blue-400" : "text-gray-500 hover:text-gray-300"}`}
            >
              PRICE ACTION
            </button>
            <button
              onClick={() => setActiveTab("SENTIMENT")}
              className={`px-4 py-1.5 rounded-lg text-[10px] font-bold tracking-widest transition-all ${activeTab === "SENTIMENT" ? "bg-white/10 text-purple-400" : "text-gray-500 hover:text-gray-300"}`}
            >
              MARKET INTELLIGENCE
            </button>
          </div>

          <AnimatePresence mode="wait">
            {activeTab === "CHART" ? (
              <motion.div
                key="chart"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
              >
                <PanelCard
                  title={`${selectedTicker} ${i18n.language === 'ko' ? '가격 차트' : 'Price Chart'}`}
                  icon={<Activity className="w-4 h-4 text-blue-400" />}
                  action={
                    <button
                      onClick={() => requestHistory(selectedTicker)}
                      className="text-slate-500 hover:text-slate-300 transition-colors p-1"
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                  }
                >
                  <PriceChart
                    data={chartData}
                    ticker={selectedTicker}
                    currentPrice={selectedPrice?.price}
                    targetPrice={selectedSignal?.targetPrice}
                    stopLoss={selectedSignal?.stopLoss}
                  />
                </PanelCard>
              </motion.div>
            ) : (
              <motion.div
                key="sentiment"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
              >
                <div className="flex flex-col gap-3">
                  <PanelCard
                    title={i18n.language === 'ko' ? '섹터별 시장 심리 히트맵' : 'Sector Sentiment Heatmap'}
                    icon={<Network className="w-4 h-4 text-purple-400" />}
                  >
                    <SentimentHeatmap />
                  </PanelCard>

                  <PanelCard
                    title={i18n.language === 'ko' ? '자산간 상관관계 매트릭스' : 'Asset Correlation Matrix'}
                    icon={<Grid3X3 className="w-4 h-4 text-emerald-400" />}
                  >
                    <CorrelationMatrix />
                  </PanelCard>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Quant Signal Matrix */}
          <motion.div
            className="flex-1"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.3 }}
          >
            <PanelCard
              title={t('dashboard.quantSignalMatrix')}
              icon={<BrainCircuit className="w-4 h-4 text-purple-400" />}
              action={
                <button
                  onClick={handleGenerateSignal}
                  disabled={generateSignalMutation.isPending}
                  className="flex items-center gap-2 text-[10px] font-mono text-purple-400 hover:text-purple-300 disabled:opacity-50 transition-all border border-purple-500/30 px-3 py-1.5 rounded-lg hover:bg-purple-500/10 glow-text-blue"
                >
                  <Zap className="w-3.5 h-3.5" />
                  {generateSignalMutation.isPending ? "GENERATING..." : "GEN SIGNAL"}
                </button>
              }
              className="h-full"
            >
              {selectedSignal ? (
                <SignalMatrix signal={selectedSignal} price={selectedPrice} />
              ) : (
                <div className="flex flex-col items-center justify-center h-48 text-slate-600 font-mono text-xs gap-4">
                  <BrainCircuit className="w-10 h-10 opacity-20 animate-pulse" />
                  <span className="max-w-[200px] text-center">{t('dashboard.waitingForSignal')}</span>
                </div>
              )}
            </PanelCard>
          </motion.div>
        </div>

        {/* ══ RIGHT PANEL (4 cols) ════════════════════════════════════════════ */}
        <div className="xl:col-span-4 flex flex-col gap-3">

          {/* Live Price Ticker */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
          >
            <PanelCard title={t('dashboard.liveMarketFeed')} icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}>
              <div className="space-y-2.5 font-mono text-xs">
                {ASSETS.map((asset) => {
                  const price = prices[asset.ticker];
                  if (!price) return null;
                  const isPos = price.change >= 0;
                  return (
                    <motion.div
                      layout
                      key={asset.ticker}
                      onClick={() => setSelectedTicker(asset.ticker)}
                      className={`flex justify-between items-center p-3 rounded-xl border cursor-pointer transition-all ${selectedTicker === asset.ticker
                        ? "border-blue-500/40 bg-blue-500/10 glow-blue shadow-lg"
                        : "border-white/5 bg-white/[0.02] hover:border-white/20 hover:bg-white/5"
                        }`}
                    >
                      <div>
                        <span className="text-white font-black">{asset.ticker}</span>
                        <span className="text-slate-500 ml-3 text-[10px] font-medium">{asset.name}</span>
                      </div>
                      <div className="text-right">
                        <div className="text-white font-bold">${price.price.toFixed(2)}</div>
                        <div className={`text-[10px] flex items-center gap-1 justify-end font-bold ${isPos ? "text-emerald-400" : "text-rose-400"}`}>
                          {isPos ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                          {price.changePercent}
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </PanelCard>
          </motion.div>

          {/* Execution Pipeline Terminal */}
          <motion.div
            className="flex-1 flex flex-col"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <div className="flex-1 bg-slate-950/40 backdrop-blur-xl border border-white/5 rounded-2xl overflow-hidden flex flex-col min-h-[400px]">
              <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 bg-white/[0.02]">
                <div className="flex items-center gap-2.5 text-[10px] font-black text-slate-500 uppercase tracking-[0.2em]">
                  <TerminalSquare className="w-4 h-4 text-emerald-400" />
                  {t('dashboard.executionLog')}
                </div>
                {isEngineActive && (
                  <div className="flex items-center gap-2 text-[10px] text-emerald-400 font-mono font-bold">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse glow-emerald" />
                    LIVE
                  </div>
                )}
              </div>
              <ExecutionTerminal logs={executionLogs} />
            </div>
          </motion.div>
        </div>
      </div>
    </div >
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function PanelCard({
  title,
  icon,
  children,
  className = "",
  action,
}: {
  title: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className={`glass-dark rounded-2xl p-5 border border-white/5 transition-all hover:border-white/10 ${className}`}>
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-[10px] font-bold text-slate-500 uppercase tracking-[0.2em] flex items-center gap-2.5">
          <span className="p-1.5 bg-blue-500/10 rounded-lg">{icon}</span>
          {title}
        </h2>
        {action}
      </div>
      <div>{children}</div>
    </div>
  );
}

function StatusBadge({
  icon,
  label,
  value,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  color: "emerald" | "rose" | "blue" | "amber";
}) {
  const colors = {
    emerald: "text-emerald-400 bg-emerald-500/10 border-emerald-500/20 glow-emerald",
    rose: "text-rose-400 bg-rose-500/10 border-rose-500/20 glow-rose",
    blue: "text-blue-400 bg-blue-500/10 border-blue-500/20 glow-blue",
    amber: "text-amber-400 bg-amber-500/10 border-amber-500/20",
  };
  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-[11px] font-mono transition-all hover:scale-105 ${colors[color]}`}>
      {icon}
      <span>{label}:</span>
      <span className="font-black">{value}</span>
    </div>
  );
}

interface SignalData {
  ticker: string;
  name: string;
  price: number;
  priceChange: string;
  action: "BUY" | "SELL" | "HOLD";
  confidence: number;
  targetPrice: number;
  stopLoss: number;
  model: string;
  factors: { momentum: number; value: number; volatility: number; sentiment: number };
  reasoning: string;
}

function SignalMatrix({ signal, price }: { signal: SignalData; price?: { price: number; changePercent: string } }) {
  const { t } = useTranslation();
  const actionColors = {
    BUY: "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 glow-emerald",
    SELL: "bg-rose-500/10 border-rose-500/30 text-rose-400 glow-rose",
    HOLD: "bg-white/5 border-white/10 text-slate-400",
  };

  const displayPrice = price?.price ?? signal.price;
  const displayChange = price?.changePercent ?? signal.priceChange;
  const isPos = !displayChange.startsWith("-");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex justify-between items-start pb-5 border-b border-white/5">
        <div>
          <h3 className="text-3xl font-black text-white font-mono tracking-tighter">{signal.ticker}</h3>
          <p className="text-slate-500 text-[11px] mt-1 font-medium">{signal.name}</p>
          <p className="text-[10px] text-slate-600 mt-2 font-mono uppercase tracking-widest">Model: {signal.model}</p>
        </div>
        <div className="text-right">
          <p className="text-3xl font-mono text-white font-black tracking-tighter">${displayPrice.toFixed(2)}</p>
          <p className={`font-mono text-sm font-bold ${isPos ? "text-emerald-400" : "text-rose-400"}`}>{displayChange}</p>
        </div>
      </div>

      {/* Action + Confidence */}
      <div className="grid grid-cols-2 gap-6">
        <div>
          <p className="text-[10px] text-slate-500 mb-2.5 uppercase tracking-[0.2em] font-bold">{t('dashboard.modelRecommendation')}</p>
          <div className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-xl border font-black tracking-[0.2em] text-xs ${actionColors[signal.action]}`}>
            {signal.action === "BUY" && <TrendingUp className="w-4 h-4" />}
            {signal.action === "SELL" && <TrendingDown className="w-4 h-4" />}
            {signal.action}
          </div>
        </div>
        <div>
          <p className="text-[10px] text-slate-500 mb-2.5 uppercase tracking-[0.2em] font-bold">{t('dashboard.confidence')}</p>
          <div className="flex items-center gap-3">
            <span className="text-2xl font-mono text-white font-black">{signal.confidence}%</span>
            <div className="h-2.5 flex-1 bg-white/5 rounded-full overflow-hidden border border-white/5">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${signal.confidence}%` }}
                transition={{ duration: 1, ease: "easeOut" }}
                className={`h-full rounded-full ${signal.confidence > 80 ? "bg-emerald-500 glow-emerald" : signal.confidence > 60 ? "bg-amber-500" : "bg-rose-500 glow-rose"}`}
              />
            </div>
          </div>
        </div>
      </div>

      {/* TP / SL */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 glass-card">
          <p className="text-[10px] text-slate-500 mb-2 uppercase tracking-widest font-bold">{t('dashboard.targetPrice')}</p>
          <p className="font-mono text-emerald-400 font-black text-lg">${signal.targetPrice.toFixed(2)}</p>
        </div>
        <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 glass-card">
          <p className="text-[10px] text-slate-500 mb-2 uppercase tracking-widest font-bold">{t('dashboard.stopLoss')}</p>
          <p className="font-mono text-rose-400 font-black text-lg">${signal.stopLoss.toFixed(2)}</p>
        </div>
      </div>

      {/* Factor Weights */}
      <div>
        <p className="text-[10px] text-slate-500 mb-4 uppercase tracking-[0.2em] font-bold">{t('dashboard.factorWeights')}</p>
        <div className="space-y-3.5">
          {Object.entries(signal.factors).map(([factor, value]) => (
            <FactorBar key={factor} label={factor} value={value} />
          ))}
        </div>
      </div>

      {/* Reasoning */}
      {signal.reasoning && (
        <div className="bg-white/[0.02] p-4 rounded-xl border border-white/5 border-l-blue-500/50 border-l-4">
          <p className="text-[10px] text-slate-500 mb-2 uppercase tracking-[0.2em] font-bold">{t('dashboard.aiReasoning')}</p>
          <p className="text-[11px] text-slate-300 leading-relaxed font-mono">{signal.reasoning}</p>
        </div>
      )}
    </div>
  );
}

const DEFAULT_RISK_RULES = [
  { id: "R1", name: "VIX Index < 30", status: "PASS" as const, value: "14.2", threshold: "< 30" },
  { id: "R2", name: "Max Daily Drawdown < -2%", status: "PASS" as const, value: "+1.01%", threshold: "> -2%" },
  { id: "R3", name: "Max Sector Weight < 10%", status: "PASS" as const, value: "Max 8.5%", threshold: "< 10%" },
  { id: "R4", name: "Market Data Latency < 100ms", status: "PASS" as const, value: "24ms", threshold: "< 100ms" },
  { id: "R5", name: "Min Confidence Score ≥ 60%", status: "PASS" as const, value: "Dynamic", threshold: "≥ 60%" },
  { id: "R6", name: "Volatility Cluster Index < 0.9", status: "PASS" as const, value: "0.72", threshold: "< 0.9" },
];

function SentimentHeatmap() {
  const { data: sentimentData, isLoading } = trpc.system.getSentimentData.useQuery(undefined, {
    refetchInterval: 10000
  });

  if (isLoading || !sentimentData) {
    return (
      <div className="h-[400px] flex items-center justify-center text-slate-600 font-mono text-xs">
        LOADING SENTIMENT DATA...
      </div>
    );
  }

  return (
    <div className="h-[400px] grid grid-cols-5 gap-3">
      {sentimentData.map((item) => (
        <motion.div
          key={item.sector}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="relative group rounded-2xl overflow-hidden border border-white/5 flex flex-col items-center justify-center gap-6 transition-all hover:scale-[1.02] cursor-default p-4"
          style={{
            backgroundColor: `rgba(${item.trend === "UP" ? '16, 185, 129' : '244, 63, 94'}, ${item.sentiment * 0.2})`,
            borderColor: `rgba(${item.trend === "UP" ? '16, 185, 129' : '244, 63, 94'}, 0.2)`
          }}
        >
          {/* Subtle Glow */}
          <div className={`absolute inset-0 opacity-20 blur-2xl -z-10 ${item.trend === "UP" ? "bg-emerald-500" : "bg-rose-500"}`} />

          <div className="text-center">
            <h4 className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/40 mb-1">{item.sector}</h4>
            <p className={`text-2xl font-black font-mono ${item.trend === "UP" ? "text-emerald-400" : "text-rose-400"}`}>
              {(item.sentiment * 100).toFixed(1)}%
            </p>
          </div>

          <div className="flex flex-col items-center gap-1">
            <div className="text-[9px] text-slate-500 uppercase tracking-widest font-bold">Buzz Index</div>
            <div className="text-sm font-mono text-white/80 font-bold">{item.buzz}</div>
          </div>

          <div className="w-full h-1.5 bg-black/40 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${item.sentiment * 100}%` }}
              className={`h-full ${item.trend === "UP" ? "bg-emerald-500" : "bg-rose-500"}`}
            />
          </div>

          {item.trend === "UP" ?
            <TrendingUp className="w-4 h-4 text-emerald-500/50 absolute top-4 right-4" /> :
            <TrendingDown className="w-4 h-4 text-rose-500/50 absolute top-4 right-4" />
          }
        </motion.div>
      ))}
    </div>
  );
}

function CorrelationMatrix() {
  const { data, isLoading } = trpc.system.getCorrelationData.useQuery(undefined, {
    refetchInterval: 60000
  });

  if (isLoading || !data) {
    return (
      <div className="h-[250px] flex items-center justify-center text-slate-600 font-mono text-xs">
        CALCULATING CORRELATIONS...
      </div>
    );
  }

  return (
    <div className="overflow-x-auto nq-scrollbar">
      <table className="w-full text-center font-mono text-[10px] border-separate border-spacing-1">
        <thead>
          <tr>
            <th className="p-2"></th>
            {data.tickers.map(t => (
              <th key={t} className="p-2 text-slate-500 font-bold">{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.tickers.map(t1 => (
            <tr key={t1}>
              <td className="p-2 text-slate-500 font-bold text-left">{t1}</td>
              {data.tickers.map(t2 => {
                const val = data.matrix[t1][t2];
                return (
                  <td
                    key={t2}
                    className="p-3 rounded-lg border border-white/5"
                    style={{
                      backgroundColor: val > 0
                        ? `rgba(16, 185, 129, ${val * 0.4})`
                        : `rgba(244, 63, 94, ${Math.abs(val) * 0.4})`
                    }}
                  >
                    <span className={val > 0.5 ? "text-emerald-100 font-black" : val < -0.5 ? "text-rose-100 font-black" : "text-slate-400"}>
                      {val.toFixed(2)}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
