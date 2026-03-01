/**
 * Market Data Service
 * Simulates real-time price data for tracked assets.
 * In production, replace with a live data feed (Alpaca, Yahoo Finance, etc.)
 */

export interface AssetInfo {
  ticker: string;
  name: string;
  basePrice: number;
  volatility: number; // daily volatility factor
  sector: string;
}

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

// Tracked assets universe
export const TRACKED_ASSETS: AssetInfo[] = [
  { ticker: "NVDA", name: "NVIDIA Corp", basePrice: 875.28, volatility: 0.028, sector: "Technology" },
  { ticker: "AAPL", name: "Apple Inc", basePrice: 172.50, volatility: 0.012, sector: "Technology" },
  { ticker: "TSLA", name: "Tesla Inc", basePrice: 195.42, volatility: 0.035, sector: "Consumer Discretionary" },
  { ticker: "SMCI", name: "Super Micro Computer", basePrice: 1024.50, volatility: 0.055, sector: "Technology" },
  { ticker: "MSFT", name: "Microsoft Corp", basePrice: 415.30, volatility: 0.014, sector: "Technology" },
];

// In-memory price state
const priceState: Record<string, { price: number; open: number; high: number; low: number }> = {};

// Initialize price state
TRACKED_ASSETS.forEach((asset) => {
  priceState[asset.ticker] = {
    price: asset.basePrice,
    open: asset.basePrice,
    high: asset.basePrice * 1.01,
    low: asset.basePrice * 0.99,
  };
});

/**
 * Simulate a realistic price tick using geometric Brownian motion
 */
export function generatePriceTick(asset: AssetInfo): PriceUpdate {
  const state = priceState[asset.ticker];
  if (!state) throw new Error(`Unknown ticker: ${asset.ticker}`);

  // GBM: dS = S * (mu*dt + sigma*dW)
  const dt = 1 / (252 * 6.5 * 3600); // 1 second in trading years
  const mu = 0.08; // 8% annual drift
  const sigma = asset.volatility * Math.sqrt(252); // annualized vol
  const dW = gaussianRandom() * Math.sqrt(dt);
  const dS = state.price * (mu * dt + sigma * dW);

  const newPrice = Math.max(state.price + dS, state.price * 0.8); // floor at 20% drop
  const change = newPrice - state.open;
  const changePercent = ((change / state.open) * 100).toFixed(2);

  state.price = newPrice;
  state.high = Math.max(state.high, newPrice);
  state.low = Math.min(state.low, newPrice);

  const volume = Math.floor(100000 + Math.random() * 900000);

  return {
    ticker: asset.ticker,
    name: asset.name,
    price: parseFloat(newPrice.toFixed(2)),
    change: parseFloat(change.toFixed(2)),
    changePercent: `${change >= 0 ? "+" : ""}${changePercent}%`,
    volume,
    timestamp: new Date().toISOString(),
    high24h: parseFloat(state.high.toFixed(2)),
    low24h: parseFloat(state.low.toFixed(2)),
  };
}

/**
 * Get all current prices
 */
export function getAllCurrentPrices(): PriceUpdate[] {
  return TRACKED_ASSETS.map((asset) => generatePriceTick(asset));
}

/**
 * Get current price for a specific ticker
 */
export function getCurrentPrice(ticker: string): number {
  return priceState[ticker]?.price ?? 0;
}

/**
 * Box-Muller transform for Gaussian random numbers
 */
function gaussianRandom(): number {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

/**
 * Generate historical OHLCV data for charting (last N candles)
 */
export function generateHistoricalData(ticker: string, candles = 60): Array<{
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}> {
  const asset = TRACKED_ASSETS.find((a) => a.ticker === ticker);
  if (!asset) return [];

  const data = [];
  let price = asset.basePrice * (0.85 + Math.random() * 0.1); // start slightly below base
  const now = Date.now();
  const intervalMs = 5 * 60 * 1000; // 5-minute candles

  for (let i = candles; i >= 0; i--) {
    const open = price;
    const sigma = asset.volatility * 0.3;
    const close = open * (1 + (Math.random() - 0.5) * sigma);
    const high = Math.max(open, close) * (1 + Math.random() * sigma * 0.5);
    const low = Math.min(open, close) * (1 - Math.random() * sigma * 0.5);
    const volume = Math.floor(50000 + Math.random() * 500000);

    data.push({
      time: now - i * intervalMs,
      open: parseFloat(open.toFixed(2)),
      high: parseFloat(high.toFixed(2)),
      low: parseFloat(low.toFixed(2)),
      close: parseFloat(close.toFixed(2)),
      volume,
    });
    price = close;
  }
  return data;
}
