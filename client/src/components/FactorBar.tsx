import { motion } from "framer-motion";

interface FactorBarProps {
  label: string;
  value: number; // 0.0 - 1.0
}

const FACTOR_COLORS: Record<string, string> = {
  momentum: "bg-blue-500 glow-blue",
  value: "bg-purple-500 glow-purple",
  volatility: "bg-amber-500 glow-amber",
  sentiment: "bg-emerald-500 glow-emerald",
};

export default function FactorBar({ label, value }: FactorBarProps) {
  const pct = Math.round(value * 100);
  const colorClass = FACTOR_COLORS[label.toLowerCase()] ?? "bg-slate-500";

  return (
    <div className="flex items-center gap-4 font-mono text-xs">
      <span className="w-24 text-slate-500 uppercase text-[10px] tracking-widest font-black shrink-0">{label}</span>
      <div className="h-2 flex-1 bg-white/5 rounded-full overflow-hidden border border-white/5">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1, ease: "easeOut", delay: 0.2 }}
          className={`h-full rounded-full ${colorClass}`}
        />
      </div>
      <span className="w-10 text-right text-white font-black text-[11px] tracking-tight">{value.toFixed(2)}</span>
    </div>
  );
}
