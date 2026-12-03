'use client';

import { Activity, FileSearch, Radar, ShieldCheck, Terminal } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_PRETRADE_POLICY, DEFAULT_SCOUT_POLICY } from '@/lib/agent/policies';
import type {
  AgentRunTrace,
  DueDiligenceReport,
  EvidenceRecord,
  PreTradeGuardReport,
  PreTradePolicy,
  ScoutPolicy,
  ScoutReport,
} from '@/lib/types';
import { CoinGeckoAttribution } from './CoinGeckoAttribution';
import { DueDiligenceTab } from './DueDiligenceTab';
import { EvidenceDrawer } from './EvidenceDrawer';
import { ExecutionTraceTab } from './ExecutionTraceTab';
import { PoolScoutTab } from './PoolScoutTab';
import { PreTradeGuardTab } from './PreTradeGuardTab';

type TabId = 'dd' | 'scout' | 'guard' | 'trace';

export function GeckoSentinelApp() {
  const [activeTab, setActiveTab] = useState<TabId>('dd');
  const [cgMode, setCgMode] = useState<'pro' | 'demo' | 'public'>('pro');

  // Shared session traces + Evidence Drawer
  const [traces, setTraces] = useState<AgentRunTrace[]>([]);
  const [drawerEvidence, setDrawerEvidence] = useState<{
    selected: EvidenceRecord | null;
    all: EvidenceRecord[];
  }>({ selected: null, all: [] });

  // Tab 1: Due Diligence
  const [ddReport, setDdReport] = useState<DueDiligenceReport | null>(null);
  const [ddLoading, setDdLoading] = useState(false);
  const [ddError, setDdError] = useState<string | null>(null);

  // Tab 2: Pool Scout
  const [scoutReport, setScoutReport] = useState<ScoutReport | null>(null);
  const [scoutLoading, setScoutLoading] = useState(false);
  const [scoutError, setScoutError] = useState<string | null>(null);

  // Tab 3: Pre-Trade Guard
  const [guardReport, setGuardReport] = useState<PreTradeGuardReport | null>(null);
  const [guardLoading, setGuardLoading] = useState(false);
  const [guardError, setGuardError] = useState<string | null>(null);

  // Autonomous cycle
  const [cycleRunning, setCycleRunning] = useState(false);

  const bootStarted = useRef(false);

  const pushTrace = useCallback((trace: AgentRunTrace) => {
    setTraces((prev) => {
      const next = [trace, ...prev.filter((t) => t.runId !== trace.runId)];
      return next.slice(0, 25);
    });
  }, []);

  const runDueDiligence = useCallback(
    async (query: string) => {
      setDdLoading(true);
      setDdError(null);
      try {
        const res = await fetch(`/api/agent/due-diligence?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Due-diligence run failed');
        setDdReport(data);
        if (data.trace) pushTrace(data.trace);
        return data as DueDiligenceReport;
      } catch (err) {
        setDdError(err instanceof Error ? err.message : 'Due-diligence request failed');
        return null;
      } finally {
        setDdLoading(false);
      }
    },
    [pushTrace]
  );

  const runScout = useCallback(
    async (opts?: { mode?: 'mixed' | 'new' | 'trending'; policy?: ScoutPolicy }) => {
      setScoutLoading(true);
      setScoutError(null);
      try {
        const mode = opts?.mode ?? 'mixed';
        const policy = opts?.policy ?? DEFAULT_SCOUT_POLICY;
        const params = new URLSearchParams({
          mode,
          limit: '8',
          minTvlUsd: String(policy.minTvlUsd),
          maxTop10Pct: String(policy.maxTop10Pct),
          minGtScore: String(policy.minGtScore),
          rejectMintAuthority: String(policy.rejectMintAuthority),
          rejectFreezeAuthority: String(policy.rejectFreezeAuthority),
        });
        const res = await fetch(`/api/agent/scout?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Pool scout failed');
        setScoutReport(data);
        if (data.trace) pushTrace(data.trace);
        return data as ScoutReport;
      } catch (err) {
        setScoutError(err instanceof Error ? err.message : 'Pool scout failed');
        return null;
      } finally {
        setScoutLoading(false);
      }
    },
    [pushTrace]
  );

  const runGuard = useCallback(
    async (opts?: { query?: string; amountUsd?: number; intentText?: string; policy?: PreTradePolicy }) => {
      setGuardLoading(true);
      setGuardError(null);
      try {
        const query = opts?.query ?? 'JUP';
        const amountUsd = opts?.amountUsd ?? 1000;
        const policy = opts?.policy ?? DEFAULT_PRETRADE_POLICY;
        const params = new URLSearchParams({
          q: query,
          amountUsd: String(amountUsd),
          maxDeviationBps: String(policy.maxDeviationBps),
          maxPriceImpactPct: String(policy.maxPriceImpactPct),
          minPoolTvlUsd: String(policy.minPoolTvlUsd),
          requireRevokedAuthorities: String(policy.requireRevokedAuthorities),
        });
        if (opts?.intentText?.trim()) {
          params.set('intentText', opts.intentText.trim());
        }
        const res = await fetch(`/api/agent/pretrade-guard?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Pre-trade guard failed');
        setGuardReport(data);
        if (data.trace) pushTrace(data.trace);
        return data as PreTradeGuardReport;
      } catch (err) {
        setGuardError(err instanceof Error ? err.message : 'Pre-trade guard failed');
        return null;
      } finally {
        setGuardLoading(false);
      }
    },
    [pushTrace]
  );

  // Initial zero-click boot: health + default JUP due diligence
  useEffect(() => {
    if (bootStarted.current) return;
    bootStarted.current = true;

    fetch('/api/health')
      .then((r) => r.json())
      .then((d) => {
        if (d.coingeckoMode) setCgMode(d.coingeckoMode);
      })
      .catch(() => {});

    queueMicrotask(() => {
      void runDueDiligence('JUP');
    });
  }, [runDueDiligence]);

  const handleTabSelect = (nextTab: TabId) => {
    setActiveTab(nextTab);
    if (nextTab === 'scout' && !scoutReport && !scoutLoading) {
      void runScout({ mode: 'mixed', policy: DEFAULT_SCOUT_POLICY });
    }
    if (nextTab === 'guard' && !guardReport && !guardLoading) {
      void runGuard({ query: 'JUP', amountUsd: 1000, policy: DEFAULT_PRETRADE_POLICY });
    }
  };

  const handleRunAutonomousCycle = async () => {
    setCycleRunning(true);
    try {
      const scout = await runScout({ mode: 'mixed', policy: DEFAULT_SCOUT_POLICY });
      const topCandidate =
        scout?.pools.find((p) => p.verdict === 'PASS') || scout?.pools[0];
      const targetMint = topCandidate?.baseMint || 'JUP';
      await runDueDiligence(targetMint);
      await runGuard({ query: targetMint, amountUsd: 1000, policy: DEFAULT_PRETRADE_POLICY });
    } finally {
      setCycleRunning(false);
    }
  };

  const tabs: Array<{ id: TabId; label: string; icon: React.ReactNode }> = [
    { id: 'dd', label: 'Token Due-Diligence', icon: <FileSearch className="h-4 w-4" /> },
    { id: 'scout', label: 'Autonomous Pool Scout', icon: <Radar className="h-4 w-4" /> },
    { id: 'guard', label: 'Pre-Trade Guard & MCP', icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'trace', label: `Execution Trace (${traces.length})`, icon: <Activity className="h-4 w-4" /> },
  ];

  return (
    <div className="flex min-h-screen flex-col">
      {/* Top Institutional Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-3 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            {/* Custom GeckoSentinel Radar-Shield SVG */}
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-slate-900 text-white shadow-sm">
              <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2L4 5.5v6.2c0 5.1 3.4 9.7 8 11.3 4.6-1.6 8-6.2 8-11.3V5.5L12 2z" />
                <circle cx="12" cy="11.5" r="3" />
                <path d="M12 6.5v2M16.3 11.5h-1.8M7.7 11.5h1.8" />
              </svg>
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900">
                  GeckoSentinel
                </h1>
                <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[10px] font-bold text-blue-700">
                  SOLANA AGENT + MCP
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Verifiable Zero-Hallucination Due-Diligence, Pool Scout & Pre-Trade Guard
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <CoinGeckoAttribution mode={cgMode} />
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-4 sm:px-6">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabSelect(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-semibold whitespace-nowrap transition ${
                  active
                    ? 'border-blue-600 text-blue-700'
                    : 'border-transparent text-slate-600 hover:border-slate-300 hover:text-slate-900'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6">
        {activeTab === 'dd' && (
          <DueDiligenceTab
            report={ddReport}
            loading={ddLoading}
            error={ddError}
            onRun={(q) => void runDueDiligence(q)}
            onSelectEvidence={(selected, all) => setDrawerEvidence({ selected, all })}
            onSendToGuard={(q) => {
              setActiveTab('guard');
              void runGuard({ query: q, amountUsd: 1000, policy: DEFAULT_PRETRADE_POLICY });
            }}
          />
        )}

        {activeTab === 'scout' && (
          <PoolScoutTab
            report={scoutReport}
            loading={scoutLoading}
            error={scoutError}
            onRun={(opts) => void runScout(opts)}
            onSelectEvidence={(selected, all) => setDrawerEvidence({ selected, all })}
            onInspectMint={(mint) => {
              setActiveTab('dd');
              void runDueDiligence(mint);
            }}
          />
        )}

        {activeTab === 'guard' && (
          <PreTradeGuardTab
            report={guardReport}
            loading={guardLoading}
            error={guardError}
            onRun={(opts) => void runGuard(opts)}
            onSelectEvidence={(selected, all) => setDrawerEvidence({ selected, all })}
          />
        )}

        {activeTab === 'trace' && (
          <ExecutionTraceTab
            traces={traces}
            onSelectEvidence={(selected, all) => setDrawerEvidence({ selected, all })}
            onRunAutonomousCycle={handleRunAutonomousCycle}
            cycleRunning={cycleRunning}
          />
        )}
      </main>

      {/* Global Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <div className="flex items-center gap-2">
            <Terminal className="h-3.5 w-3.5 text-slate-400" />
            <span>
              GeckoSentinel · Verified by Solana Mainnet RPC & Jupiter Swap v1 ·{' '}
              <code className="font-mono text-slate-700">POST /api/mcp</code>
            </span>
          </div>
          <CoinGeckoAttribution mode={cgMode} />
        </div>
      </footer>

      {/* Cryptographic Evidence Provenance Drawer */}
      <EvidenceDrawer
        selected={drawerEvidence.selected}
        allEvidence={drawerEvidence.all}
        onSelect={(ev) => setDrawerEvidence((prev) => ({ ...prev, selected: ev }))}
        onClose={() => setDrawerEvidence({ selected: null, all: [] })}
      />
    </div>
  );
}
