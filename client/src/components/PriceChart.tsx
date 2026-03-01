import { useMemo } from "react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { motion } from "framer-motion";

interface Candle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

interface PriceChartProps {
  data: Candle[];
  ticker: string;
  currentPrice?: number;
  targetPrice?: number;
  stopLoss?: number;
}

const CustomTooltip = ({ active, payload }: { active?: boolean; payload?: Array<{ payload: Candle & { displayTime: string } }> }) => {
  if (!active || !payload || !payload[0]) return null;
  const d = payload[0].payload;
  return (
    <div className="glass-dark border border-white/10 rounded-xl p-4 text-[11px] font-mono shadow-2xl backdrop-blur-2xl">
      <p className="text-slate-500 mb-2 font-bold tracking-tighter">{d.displayTime}</p>
      <div className="grid grid-cols-2 gap-x-6 gap-y-1.5">
        <span className="text-slate-500 font-medium">O</span><span className="text-white font-bold">${d.open.toFixed(2)}</span>
        <span className="text-slate-500 font-medium">H</span><span className="text-emerald-400 font-bold">${d.high.toFixed(2)}</span>
        <span className="text-slate-500 font-medium">L</span><span className="text-rose-400 font-bold">${d.low.toFixed(2)}</span>
        <span className="text-slate-500 font-medium">C</span><span className="text-white font-black text-sm tracking-tighter">${d.close.toFixed(2)}</span>
      </div>
    </div>
  );
};

export default function PriceChart({ data, ticker, currentPrice, targetPrice, stopLoss }: PriceChartProps) {
  const chartData = useMemo(() => {
    if (!data || data.length === 0) return [];
    return data.map((candle) => ({
      ...candle,
      displayTime: new Date(candle.time).toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }),
    }));
  }, [data]);

  if (chartData.length === 0) {
    return (
      <div className="h-44 flex flex-col items-center justify-center text-slate-600 font-mono text-[10px] gap-2">
        <div className="w-5 h-5 border-2 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
        {ticker} DATA STREAM SYNCING...
      </div>
    );
  }

  const firstClose = chartData[0]?.close ?? 0;
  const lastClose = chartData[chartData.length - 1]?.close ?? 0;
  const isPositive = lastClose >= firstClose;

  const minPrice = Math.min(...chartData.map((d) => d.low)) * 0.999;
  const maxPrice = Math.max(...chartData.map((d) => d.high)) * 1.001;

  const gradientId = `gradient-${ticker}`;
  const strokeColor = isPositive ? "#10b981" : "#f43f5e";
  const gradientColor = isPositive ? "#10b981" : "#f43f5e";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      className="h-52 w-full pt-2"
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={gradientColor} stopOpacity={0.2} />
              <stop offset="95%" stopColor={gradientColor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            dataKey="displayTime"
            tick={{ fill: "#64748b", fontSize: 9, fontWeight: 600, fontFamily: "JetBrains Mono" }}
            tickLine={false}
            axisLine={false}
            interval="preserveStartEnd"
            dy={10}
          />
          <YAxis
            domain={[minPrice, maxPrice]}
            tick={{ fill: "#64748b", fontSize: 9, fontWeight: 600, fontFamily: "JetBrains Mono" }}
            tickLine={false}
            axisLine={false}
            tickFormatter={(v) => `$${v.toFixed(0)}`}
            width={50}
            orientation="right"
          />
          <Tooltip
            content={<CustomTooltip />}
            cursor={{ stroke: "rgba(255,255,255,0.1)", strokeWidth: 1 }}
          />
          {currentPrice && (
            <ReferenceLine
              y={currentPrice}
              stroke={strokeColor}
              strokeDasharray="4 4"
              strokeOpacity={0.5}
              label={{
                position: 'right',
                value: `$${currentPrice.toFixed(2)}`,
                fill: strokeColor,
                fontSize: 10,
                fontWeight: 900,
                fontFamily: "JetBrains Mono"
              }}
            />
          )}
          {targetPrice && (
            <ReferenceLine
              y={targetPrice}
              stroke="#10b981"
              strokeDasharray="3 3"
              strokeOpacity={0.8}
              label={{
                position: 'left',
                value: `TP: $${targetPrice.toFixed(2)}`,
                fill: "#10b981",
                fontSize: 9,
                fontWeight: 700,
                fontFamily: "JetBrains Mono"
              }}
            />
          )}
          {stopLoss && (
            <ReferenceLine
              y={stopLoss}
              stroke="#f43f5e"
              strokeDasharray="3 3"
              strokeOpacity={0.8}
              label={{
                position: 'left',
                value: `SL: $${stopLoss.toFixed(2)}`,
                fill: "#f43f5e",
                fontSize: 9,
                fontWeight: 700,
                fontFamily: "JetBrains Mono"
              }}
            />
          )}
          <Area
            type="monotone"
            dataKey="close"
            stroke={strokeColor}
            strokeWidth={2}
            fill={`url(#${gradientId})`}
            dot={false}
            activeDot={{ r: 4, fill: strokeColor, stroke: "rgba(255,255,255,0.2)", strokeWidth: 4 }}
            isAnimationActive={true}
            animationDuration={1500}
          />
        </AreaChart>
      </ResponsiveContainer>
    </motion.div>
  );
}
