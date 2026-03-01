import { useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTranslation } from "react-i18next";
import { Terminal } from "lucide-react";

interface LogEntry {
  id: number;
  time: string;
  ticker?: string;
  action?: "BUY" | "SELL" | "HOLD";
  confidence?: number;
  status: "PENDING" | "RISK_CHECK" | "ROUTING" | "FILLED" | "REJECTED" | "INFO";
  message: string;
  type?: "SYSTEM" | "TRADE";
}

interface ExecutionTerminalProps {
  logs: LogEntry[];
}

const STATUS_COLORS: Record<string, string> = {
  FILLED: "text-emerald-400 glow-text-blue",
  REJECTED: "text-rose-500 glow-text-rose",
  PENDING: "text-amber-400",
  RISK_CHECK: "text-blue-400",
  ROUTING: "text-purple-400",
  INFO: "text-slate-500",
};

const ACTION_COLORS: Record<string, string> = {
  BUY: "text-emerald-400 font-black",
  SELL: "text-rose-400 font-black",
  HOLD: "text-slate-400",
};

export default function ExecutionTerminal({ logs }: ExecutionTerminalProps) {
  const { t } = useTranslation();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  return (
    <div className="flex-1 p-4 overflow-y-auto font-mono text-[11px] leading-relaxed nq-scrollbar bg-[#020408]/40 backdrop-blur-md min-h-0 relative">
      <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-blue-500/20 to-transparent" />

      {logs.length === 0 ? (
        <div className="h-full flex flex-col items-center justify-center text-slate-600 gap-4 opacity-40">
          <Terminal className="w-12 h-12" />
          <div className="flex flex-col items-center gap-1">
            <span className="text-sm font-black tracking-[0.3em] uppercase">{t('dashboard.awaitingEngine')}</span>
            <span className="text-[10px] font-medium">{t('dashboard.pressStart')}</span>
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <AnimatePresence initial={false}>
            {logs.map((log) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                className="group border-b border-white/[0.03] pb-2 last:border-0"
              >
                {log.type === "SYSTEM" ? (
                  <div className="flex items-start gap-3">
                    <span className="text-slate-600 shrink-0 font-medium tracking-tight">[{log.time}]</span>
                    <span className="text-blue-400/80 font-bold bg-blue-500/5 px-1.5 rounded">{log.message}</span>
                  </div>
                ) : (
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between items-center">
                      <div className="flex items-center gap-3">
                        <span className="text-slate-600 shrink-0 font-medium tracking-tight">[{log.time}]</span>
                        {log.ticker && (
                          <span className={`px-2 py-0.5 rounded-lg bg-white/5 border border-white/5 font-black text-[10px] ${ACTION_COLORS[log.action ?? "HOLD"]}`}>
                            {log.ticker} {log.action}
                          </span>
                        )}
                        {log.confidence !== undefined && (
                          <span className="text-slate-500 font-bold text-[9px] bg-white/5 px-1.5 py-0.5 rounded-full">{log.confidence}% CONF</span>
                        )}
                      </div>
                      <span className={`font-black text-[9px] px-2 py-0.5 rounded-lg bg-black/20 border border-white/5 tracking-wider ${STATUS_COLORS[log.status]}`}>
                        {log.status}
                      </span>
                    </div>
                    <div className="text-slate-400 pl-1 font-medium leading-relaxed opacity-80 group-hover:opacity-100 transition-opacity">
                      <span className="text-blue-500/40 mr-2">›</span>
                      {log.message}
                    </div>
                  </div>
                )}
              </motion.div>
            ))}
          </AnimatePresence>
          <div ref={bottomRef} className="h-4" />
        </div>
      )}
    </div>
  );
}
