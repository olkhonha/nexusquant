import { motion } from "framer-motion";

interface MetricCardProps {
  label: string;
  value: string;
  color?: "white" | "emerald" | "rose" | "blue" | "amber" | "purple";
}

const COLOR_MAP: Record<string, string> = {
  white: "text-white",
  emerald: "text-emerald-400 glow-text-blue",
  rose: "text-rose-400 glow-text-rose",
  blue: "text-blue-400 glow-text-blue",
  amber: "text-amber-400",
  purple: "text-cyan-400 glow-text-blue",
};

export default function MetricCard({ label, value, color = "white" }: MetricCardProps) {
  return (
    <motion.div
      whileHover={{ scale: 1.02, backgroundColor: "rgba(255, 255, 255, 0.04)" }}
      className="bg-white/5 p-4 rounded-xl border border-white/5 glass-card transition-all"
    >
      <p className="text-[10px] text-slate-500 mb-2 uppercase tracking-[0.2em] font-bold">{label}</p>
      <p className={`text-lg font-mono font-black tracking-tight ${COLOR_MAP[color]}`}>{value}</p>
    </motion.div>
  );
}
