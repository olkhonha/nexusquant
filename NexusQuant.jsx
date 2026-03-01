import React, { useState, useEffect, useRef } from 'react';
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
  Power
} from 'lucide-react';

// ==========================================
// [모의 데이터] 기관급 백엔드 통신 가정
// ==========================================
const ACCOUNT_DATA = {
  equity: 1250430.50,
  dailyPnL: 12450.20,
  dailyPnLPercent: 1.01,
  usedMargin: 350000,
  buyingPower: 900430.50
};

const STRATEGY_METRICS = {
  sharpeRatio: 2.14,
  maxDrawdown: '-8.5%',
  winRate: '64.2%',
  ytdReturn: '+18.4%',
  profitFactor: 1.85
};

const RISK_RULES = [
  { id: 'R1', name: 'VIX 지수 < 30', status: 'PASS', value: '14.2' },
  { id: 'R2', name: '일일 최대 손실폭 < -2%', status: 'PASS', value: '+1.01%' },
  { id: 'R3', name: '단일 종목 최대 비중 < 10%', status: 'PASS', value: 'Max 8.5%' },
  { id: 'R4', name: '마켓 데이터 지연 < 100ms', status: 'PASS', value: '24ms' },
];

const QUANT_SIGNALS = [
  {
    ticker: 'NVDA',
    name: 'NVIDIA Corp',
    price: 875.28,
    change: '+3.12%',
    aiSignal: {
      action: 'BUY',
      confidence: 92,
      targetPrice: 950.00,
      stopLoss: 840.00,
      model: 'Gemini-3.0-Quant-v4',
      factors: {
        momentum: 0.88,
        value: 0.35,
        volatility: 0.65,
        sentiment: 0.95
      }
    }
  },
  {
    ticker: 'AAPL',
    name: 'Apple Inc',
    price: 172.50,
    change: '-1.05%',
    aiSignal: {
      action: 'HOLD',
      confidence: 45,
      targetPrice: 185.00,
      stopLoss: 165.00,
      model: 'Gemini-3.0-Quant-v4',
      factors: {
        momentum: 0.21,
        value: 0.55,
        volatility: 0.45,
        sentiment: 0.32
      }
    }
  },
  {
    ticker: 'TSLA',
    name: 'Tesla Inc',
    price: 195.42,
    change: '+1.55%',
    aiSignal: {
      action: 'BUY',
      confidence: 81,
      targetPrice: 220.00,
      stopLoss: 180.00,
      model: 'Gemini-3.0-Quant-v4',
      factors: {
        momentum: 0.75,
        value: 0.40,
        volatility: 0.85,
        sentiment: 0.72
      }
    }
  },
  {
    ticker: 'SMCI',
    name: 'Super Micro Computer',
    price: 1024.50,
    change: '-5.20%',
    aiSignal: {
      action: 'SELL',
      confidence: 88,
      targetPrice: 850.00,
      stopLoss: 1100.00,
      model: 'Gemini-3.0-Quant-v4',
      factors: {
        momentum: 0.30,
        value: 0.15,
        volatility: 0.98,
        sentiment: 0.20
      }
    }
  }
];

export default function InstitutionalDashboard() {
  const [selectedAsset, setSelectedAsset] = useState(QUANT_SIGNALS[0]);
  const [isEngineActive, setIsEngineActive] = useState(false);
  const [executionLogs, setExecutionLogs] = useState([]);
  const [latency, setLatency] = useState(24);
  const logsEndRef = useRef(null);

  // 시스템 레이턴시 시뮬레이션
  useEffect(() => {
    const timer = setInterval(() => {
      setLatency(Math.floor(20 + Math.random() * 15));
    }, 2000);
    return () => clearInterval(timer);
  }, []);

  // 로그 자동 스크롤
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [executionLogs]);

  // 핵심 로직: 기관급 체결 파이프라인 (AI 신호 -> 리스크 검증 -> 주문 실행)
  useEffect(() => {
    let pipelineInterval;
    if (isEngineActive) {
      pipelineInterval = setInterval(() => {
        const asset = QUANT_SIGNALS[Math.floor(Math.random() * QUANT_SIGNALS.length)];
        const timestamp = new Date().toISOString().substring(11, 23); // HH:mm:ss.SSS
        
        // 1. AI Signal Generation
        if (asset.aiSignal.action === 'HOLD') return;

        const logId = Date.now();
        const signalConfidence = asset.aiSignal.confidence;
        
        // 의도적인 Risk Fail 시나리오 생성 (15% 확률로 리스크 엔진에서 블록)
        const isRiskBlocked = Math.random() > 0.85;

        let logEntry = {
          id: logId,
          time: timestamp,
          ticker: asset.ticker,
          action: asset.aiSignal.action,
          confidence: signalConfidence,
          status: 'PENDING',
          message: `[Signal Received] Action: ${asset.aiSignal.action}, Confidence: ${signalConfidence}%`
        };

        setExecutionLogs(prev => [...prev, logEntry].slice(-40));

        // 2. Risk Engine Validation (지연 시간 시뮬레이션)
        setTimeout(() => {
          setExecutionLogs(prev => prev.map(log => 
            log.id === logId 
              ? { ...log, message: `[Risk Check] Verifying exposure and VIX limits...` }
              : log
          ));

          setTimeout(() => {
            if (isRiskBlocked) {
              // 리스크 관리 실패 (주문 거부)
              setExecutionLogs(prev => prev.map(log => 
                log.id === logId 
                  ? { ...log, status: 'REJECTED', message: `[Risk Blocked] VIX or Exposure limit exceeded. Order aborted.` }
                  : log
              ));
            } else {
              // 리스크 통과 및 FIX 프로토콜 라우팅
              setExecutionLogs(prev => prev.map(log => 
                log.id === logId 
                  ? { ...log, message: `[Routing] Risk Passed. Sending via FIX API (Alpaca/IBKR)...` }
                  : log
              ));

              // 3. Execution Fill
              setTimeout(() => {
                setExecutionLogs(prev => prev.map(log => 
                  log.id === logId 
                    ? { ...log, status: 'FILLED', message: `[Filled] Executed ${asset.aiSignal.action} at Market ($${asset.price}).` }
                    : log
                ));
              }, 400); // 체결 지연
            }
          }, 300); // 리스크 연산 지연
        }, 200); // 큐 대기
        
      }, 3500); // 3.5초마다 파이프라인 가동
    }
    return () => clearInterval(pipelineInterval);
  }, [isEngineActive]);

  const toggleEngine = () => {
    setIsEngineActive(!isEngineActive);
    setExecutionLogs(prev => [...prev, {
      id: Date.now(),
      time: new Date().toISOString().substring(11, 23),
      type: 'SYSTEM',
      status: 'INFO',
      message: !isEngineActive ? 'SYSTEM START: Algo Trading Engine Initialized.' : 'SYSTEM HALT: Kill Switch Activated.'
    }]);
  };

  return (
    <div className="min-h-screen bg-[#0a0e17] text-slate-300 font-sans p-2 md:p-4 selection:bg-blue-500/30 text-sm">
      
      {/* 1. 상단 글로벌 스테이터스 바 (Institutional Header) */}
      <header className="flex flex-col md:flex-row justify-between items-center mb-4 bg-[#111827] border border-slate-800 p-3 rounded-lg shadow-lg">
        <div className="flex items-center gap-6">
          <h1 className="text-xl font-black text-white flex items-center gap-2 tracking-tight">
            <Cpu className="text-blue-500 w-6 h-6" />
            NEXUS <span className="text-slate-500 font-light">QUANT</span>
          </h1>
          <div className="hidden md:flex items-center gap-4 text-xs font-mono">
            <span className="flex items-center gap-1.5 text-emerald-400 bg-emerald-950/30 px-2 py-1 rounded border border-emerald-900/50">
              <Network className="w-3.5 h-3.5" /> FIX API: CONNECTED
            </span>
            <span className="flex items-center gap-1.5 text-blue-400 bg-blue-950/30 px-2 py-1 rounded border border-blue-900/50">
              <Database className="w-3.5 h-3.5" /> DB: SYNCED
            </span>
            <span className="flex items-center gap-1.5 text-slate-400 bg-slate-900 px-2 py-1 rounded border border-slate-800">
              LATENCY: {latency}ms
            </span>
          </div>
        </div>

        <div className="flex items-center gap-6 mt-4 md:mt-0">
          <div className="text-right">
            <p className="text-xs text-slate-500 font-bold tracking-wider">TOTAL EQUITY (USD)</p>
            <p className="text-xl font-mono font-bold text-white">${ACCOUNT_DATA.equity.toLocaleString()}</p>
          </div>
          <div className="text-right border-l border-slate-700 pl-4">
            <p className="text-xs text-slate-500 font-bold tracking-wider">DAILY P&L</p>
            <p className="text-lg font-mono font-bold text-emerald-400">
              +${ACCOUNT_DATA.dailyPnL.toLocaleString()} (+{ACCOUNT_DATA.dailyPnLPercent}%)
            </p>
          </div>
          
          {/* 하드 킬 스위치 (Kill Switch) */}
          <button 
            onClick={toggleEngine}
            className={`ml-4 flex items-center gap-2 px-5 py-2.5 rounded font-bold transition-all shadow-lg border ${
              isEngineActive 
                ? 'bg-rose-600/20 text-rose-500 border-rose-500/50 hover:bg-rose-600/30 shadow-[0_0_15px_rgba(225,29,72,0.4)]' 
                : 'bg-emerald-600/20 text-emerald-500 border-emerald-500/50 hover:bg-emerald-600/30'
            }`}
          >
            <Power className="w-4 h-4" />
            {isEngineActive ? 'KILL SWITCH' : 'START ENGINE'}
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        
        {/* ==========================================
            좌측 패널: 백테스트 지표 & 리스크 엔진
            ========================================== */}
        <div className="xl:col-span-3 flex flex-col gap-4">
          
          {/* Strategy Performance (백테스트 결과 시각화) */}
          <div className="bg-[#111827] border border-slate-800 rounded-lg p-4">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-blue-400" /> Model Performance
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-[#0a0e17] p-3 rounded border border-slate-800/50">
                <p className="text-[10px] text-slate-500 mb-1">SHARPE RATIO</p>
                <p className="text-lg font-mono font-bold text-white">{STRATEGY_METRICS.sharpeRatio}</p>
              </div>
              <div className="bg-[#0a0e17] p-3 rounded border border-slate-800/50">
                <p className="text-[10px] text-slate-500 mb-1">MAX DRAWDOWN</p>
                <p className="text-lg font-mono font-bold text-rose-400">{STRATEGY_METRICS.maxDrawdown}</p>
              </div>
              <div className="bg-[#0a0e17] p-3 rounded border border-slate-800/50">
                <p className="text-[10px] text-slate-500 mb-1">WIN RATE</p>
                <p className="text-lg font-mono font-bold text-emerald-400">{STRATEGY_METRICS.winRate}</p>
              </div>
              <div className="bg-[#0a0e17] p-3 rounded border border-slate-800/50">
                <p className="text-[10px] text-slate-500 mb-1">YTD RETURN</p>
                <p className="text-lg font-mono font-bold text-emerald-400">{STRATEGY_METRICS.ytdReturn}</p>
              </div>
            </div>
          </div>

          {/* Risk Management Engine (독립된 리스크 관리 모듈) */}
          <div className="bg-[#111827] border border-slate-800 rounded-lg p-4 flex-1">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
              <ShieldAlert className="w-4 h-4 text-amber-500" /> Risk Management Guard
            </h2>
            <p className="text-xs text-slate-500 mb-4 pb-3 border-b border-slate-800">
              AI의 매매 신호는 아래의 리스크 룰을 100% 통과해야만 시장에 주문으로 전송됩니다.
            </p>
            <div className="space-y-3 font-mono text-xs">
              {RISK_RULES.map(rule => (
                <div key={rule.id} className="flex justify-between items-center bg-[#0a0e17] p-2.5 rounded border border-slate-800/50">
                  <div className="flex items-center gap-2">
                    {rule.status === 'PASS' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-500" />
                    )}
                    <span className="text-slate-300">{rule.name}</span>
                  </div>
                  <span className="text-emerald-400 bg-emerald-950/30 px-1.5 py-0.5 rounded">
                    {rule.value}
                  </span>
                </div>
              ))}
            </div>
            
            <div className="mt-6 p-3 bg-amber-950/20 border border-amber-900/50 rounded-lg">
              <div className="flex items-center gap-2 text-amber-500 font-bold text-xs mb-1">
                <AlertOctagon className="w-4 h-4" /> ENGINE IS ISOLATED
              </div>
              <p className="text-[10px] text-slate-400 leading-relaxed mt-2">
                현재 시스템 구조는 분석 AI(Gemini)와 실행 엔진이 분리되어 있습니다. 환각(Hallucination)으로 인한 잘못된 매수 의견은 하드코딩된 파이썬 파라미터에 의해 차단됩니다.
              </p>
            </div>
          </div>
        </div>

        {/* ==========================================
            중앙 패널: 퀀트 시그널 매트릭스 (AI JSON 파싱)
            ========================================== */}
        <div className="xl:col-span-5 flex flex-col gap-4">
          <div className="bg-[#111827] border border-slate-800 rounded-lg p-4 h-full flex flex-col">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center gap-2 mb-4">
              <BrainCircuit className="w-4 h-4 text-purple-400" /> Quant Signal Matrix (JSON Parsed)
            </h2>

            {/* 자산 선택 탭 */}
            <div className="flex gap-2 mb-6 overflow-x-auto pb-2 custom-scrollbar">
              {QUANT_SIGNALS.map(asset => (
                <button
                  key={asset.ticker}
                  onClick={() => setSelectedAsset(asset)}
                  className={`px-4 py-2 rounded font-mono text-xs border whitespace-nowrap transition-all ${
                    selectedAsset.ticker === asset.ticker
                      ? 'bg-blue-600/20 border-blue-500/50 text-blue-400'
                      : 'bg-[#0a0e17] border-slate-800 text-slate-400 hover:bg-slate-800'
                  }`}
                >
                  {asset.ticker} {asset.change}
                </button>
              ))}
            </div>

            {/* 구조화된 AI 분석 결과 (단순 텍스트가 아닌 수치형 데이터) */}
            <div className="flex-1 border border-slate-800 bg-[#0a0e17] rounded-lg p-5">
              <div className="flex justify-between items-start mb-6 pb-6 border-b border-slate-800">
                <div>
                  <h3 className="text-2xl font-black text-white">{selectedAsset.ticker}</h3>
                  <p className="text-slate-500 text-xs">{selectedAsset.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-2xl font-mono text-white">${selectedAsset.price.toFixed(2)}</p>
                  <p className={`font-mono text-sm ${selectedAsset.change.includes('+') ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {selectedAsset.change}
                  </p>
                </div>
              </div>

              {/* JSON 파싱된 구조화 데이터 시각화 */}
              <div className="grid grid-cols-2 gap-6 mb-6">
                <div>
                  <p className="text-[10px] text-slate-500 mb-2">MODEL RECOMMENDATION</p>
                  <div className={`inline-flex items-center gap-2 px-3 py-1.5 rounded border font-black tracking-widest ${
                    selectedAsset.aiSignal.action === 'BUY' ? 'bg-emerald-950/50 border-emerald-500/50 text-emerald-400' :
                    selectedAsset.aiSignal.action === 'SELL' ? 'bg-rose-950/50 border-rose-500/50 text-rose-400' :
                    'bg-slate-800 border-slate-600 text-slate-300'
                  }`}>
                    {selectedAsset.aiSignal.action}
                  </div>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500 mb-2">AI CONFIDENCE SCORE</p>
                  <div className="flex items-center gap-3">
                    <span className="text-xl font-mono text-white">{selectedAsset.aiSignal.confidence}%</span>
                    <div className="h-2 flex-1 bg-slate-800 rounded-full overflow-hidden">
                      <div 
                        className={`h-full ${selectedAsset.aiSignal.confidence > 80 ? 'bg-emerald-500' : 'bg-amber-500'}`}
                        style={{ width: `${selectedAsset.aiSignal.confidence}%` }}
                      ></div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4 mb-8">
                <div className="bg-slate-900/50 p-3 rounded border border-slate-800">
                  <p className="text-[10px] text-slate-500 mb-1">TARGET PRICE (TP)</p>
                  <p className="font-mono text-emerald-400">${selectedAsset.aiSignal.targetPrice.toFixed(2)}</p>
                </div>
                <div className="bg-slate-900/50 p-3 rounded border border-slate-800">
                  <p className="text-[10px] text-slate-500 mb-1">HARD STOP LOSS (SL)</p>
                  <p className="font-mono text-rose-400">${selectedAsset.aiSignal.stopLoss.toFixed(2)}</p>
                </div>
              </div>

              {/* 팩터 가중치 (Feature Importances) */}
              <div>
                <p className="text-[10px] text-slate-500 mb-3">FACTOR WEIGHTS (LLM EXTRACTED)</p>
                <div className="space-y-3 font-mono text-xs">
                  {Object.entries(selectedAsset.aiSignal.factors).map(([factor, value]) => (
                    <div key={factor} className="flex items-center gap-3">
                      <span className="w-24 text-slate-400 uppercase">{factor}</span>
                      <div className="h-1.5 flex-1 bg-slate-800 rounded-full overflow-hidden">
                        <div className="h-full bg-blue-500" style={{ width: `${value * 100}%` }}></div>
                      </div>
                      <span className="w-10 text-right text-slate-300">{value.toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              </div>

            </div>
          </div>
        </div>

        {/* ==========================================
            우측 패널: 체결 파이프라인 로깅 터미널
            ========================================== */}
        <div className="xl:col-span-4 flex flex-col gap-4">
          <div className="bg-[#111827] border border-slate-800 rounded-lg p-0 h-full flex flex-col overflow-hidden">
            <div className="p-4 border-b border-slate-800 bg-[#111827]">
              <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <TerminalSquare className="w-4 h-4 text-emerald-400" /> Execution Pipeline Log
                </div>
                {isEngineActive && <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>}
              </h2>
            </div>
            
            <div className="flex-1 p-4 overflow-y-auto font-mono text-[11px] leading-relaxed custom-scrollbar bg-[#05080f]">
              {executionLogs.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-slate-700">
                  <span>AWAITING ENGINE START...</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {executionLogs.map((log) => (
                    <div key={log.id} className="animate-fade-in-up border-b border-slate-800/50 pb-2">
                      {log.type === 'SYSTEM' ? (
                        <div className="text-blue-400 font-bold">
                          [{log.time}] {log.message}
                        </div>
                      ) : (
                        <div className="flex flex-col gap-1">
                          <div className="flex justify-between text-slate-500">
                            <span>[{log.time}] {log.ticker}</span>
                            <span className={`font-bold ${
                              log.status === 'FILLED' ? 'text-emerald-400' :
                              log.status === 'REJECTED' ? 'text-rose-500' :
                              'text-amber-400'
                            }`}>
                              {log.status}
                            </span>
                          </div>
                          <div className="text-slate-300">
                            {log.message}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                  <div ref={logsEndRef} />
                </div>
              )}
            </div>
          </div>
        </div>

      </div>

      <style dangerouslySetInnerHTML={{__html: `
        .custom-scrollbar::-webkit-scrollbar { width: 4px; height: 4px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #1e293b; border-radius: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #334155; }
        @keyframes fadeInUp {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in-up { animation: fadeInUp 0.2s ease-out forwards; }
      `}} />
    </div>
  );
}