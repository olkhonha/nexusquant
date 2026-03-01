# NexusQuant - Project TODO

## DB Schema & Backend
- [x] DB schema: quant_signals, execution_logs, risk_rules, strategy_metrics tables
- [x] tRPC router: market data, AI signal generation, risk engine, execution pipeline
- [x] WebSocket server: real-time price streaming for AAPL, TSLA, NVDA, SMCI, MSFT
- [x] AI Signal Engine: Gemini LLM structured JSON output (action, confidence, targetPrice, stopLoss, factors)
- [x] Risk Management Engine: hardcoded ruleset (max drawdown, position size, volatility, VIX check)
- [x] Execution Pipeline: AI signal → risk validation → order routing simulation → fill log
- [x] Owner notification: high-confidence BUY/SELL signals and risk rule violations
- [x] Strategy metrics calculation: Sharpe ratio, win rate, YTD return, profit factor, max drawdown

## Frontend
- [x] Dark theme global CSS (slate/emerald/rose color scheme, monospace font)
- [x] Header: FIX API status, DB sync, latency indicator, total equity, daily P&L, kill switch
- [x] Left panel: Model Performance metrics (Sharpe, drawdown, win rate, YTD, profit factor)
- [x] Left panel: Risk Management Guard - live rule status with PASS/FAIL indicators
- [x] Center panel: Quant Signal Matrix - multi-asset tabs with AI analysis results
- [x] Center panel: Factor weights visualization (momentum, value, volatility, sentiment)
- [x] Center panel: Target price / stop loss display
- [x] Right panel: Execution Pipeline Log Terminal (real-time scrolling log)
- [x] Real-time price chart using Recharts (area chart per asset)
- [x] WebSocket client hook for live price updates
- [x] Engine start/kill switch with animated status indicators
- [x] Responsive layout (mobile-friendly)
- [x] Live Market Feed ticker with real-time price updates

## Testing
- [x] Unit tests for risk engine logic (confidence threshold, volatility check, HOLD bypass)
- [x] Unit tests for tRPC procedures (getAssets, getCurrentPrices, getHistoricalData, getRules, getLatest)
- [x] Integration test for auth.logout

## Deployment
- [x] Environment variable configuration (built-in secrets injected)
- [x] Production build verification (TypeScript: no errors)
