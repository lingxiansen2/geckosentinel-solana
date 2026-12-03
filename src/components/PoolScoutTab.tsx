'use client';

import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Loader2,
  Radar,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { EvidenceRecord, ScoutPolicy, ScoutReport, Verdict } from '@/lib/types';
import { CitationBadge } from './CitationBadge';

function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'N/A';
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  if (abs >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toPrecision(4)}`;
}

function verdictPill(v: Verdict) {
  if (v === 'PASS') return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  if (v === 'WATCH') return 'border-amber-200 bg-amber-50 text-amber-700';
  return 'border-rose-200 bg-rose-50 text-rose-700';
}

export function PoolScoutTab({
  report,
  loading,
  error,
  onRun,
  onSelectEvidence,
  onInspectMint,
}: {
  report: ScoutReport | null;
  loading: boolean;
  error: string | null;
  onRun: (opts: { mode: 'mixed' | 'new' | 'trending'; policy: ScoutPolicy }) => void;
  onSelectEvidence: (ev: EvidenceRecord, all: EvidenceRecord[]) => void;
  onInspectMint: (mint: string) => void;
}) {
  const [mode, setMode] = useState<'mixed' | 'new' | 'trending'>('mixed');
  const [minTvlUsd, setMinTvlUsd] = useState(25000);
  const [maxTop10Pct, setMaxTop10Pct] = useState(75);
  const [minGtScore, setMinGtScore] = useState(55);
  const [rejectMintAuthority, setRejectMintAuthority] = useState(true);
  const [rejectFreezeAuthority, setRejectFreezeAuthority] = useState(true);
  const [showBrief, setShowBrief] = useState(false);
  const [briefFormat, setBriefFormat] = useState<'telegram' | 'discord'>('telegram');
  const [copiedBrief, setCopiedBrief] = useState(false);

  const evidenceMap = useMemo(() => {
    const m = new Map<string, EvidenceRecord>();
    for (const ev of report?.evidence ?? []) m.set(ev.id, ev);
    return m;
  }, [report]);

  const currentPolicy: ScoutPolicy = {
    minTvlUsd,
    maxTop10Pct,
    minGtScore,
    rejectMintAuthority,
    rejectFreezeAuthority,
    maxBuyImbalancePct: 94,
  };

  const triggerScan = (nextMode: 'mixed' | 'new' | 'trending' = mode) => {
    setMode(nextMode);
    onRun({ mode: nextMode, policy: currentPolicy });
  };

  const briefText = report
    ? briefFormat === 'telegram'
      ? report.telegramBrief
      : JSON.stringify(report.discordEmbed, null, 2)
    : '';

  const copyBrief = async () => {
    if (!briefText) return;
    await navigator.clipboard.writeText(briefText);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 1800);
  };

  return (
    <div className="space-y-5">
      {/* Control & Hard Policy Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'mixed', label: 'Mixed: New + Trending' },
                { id: 'trending', label: 'Trending 24h Pools' },
                { id: 'new', label: 'Live New Pools' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => triggerScan(opt.id)}
                className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  mode === opt.id
                    ? 'border-blue-300 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {report && (
              <button
                type="button"
                onClick={() => setShowBrief((s) => !s)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <Send className="h-3.5 w-3.5 text-blue-600" />
                {showBrief ? 'Hide Brief' : 'Export Telegram / Discord Brief'}
              </button>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={() => triggerScan(mode)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Scanning...</span>
                </>
              ) : (
                <>
                  <Radar className="h-3.5 w-3.5" />
                  <span>Scan Solana Pools</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Policy Thresholds */}
        <div className="mt-3.5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-3.5 text-xs sm:grid-cols-5">
          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-500">Min Pool TVL ($)</span>
            <input
              type="number"
              value={minTvlUsd}
              onChange={(e) => setMinTvlUsd(Number(e.target.value) || 0)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-slate-900 outline-none focus:border-blue-500"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-500">Max Top-10 (%)</span>
            <input
              type="number"
              value={maxTop10Pct}
              onChange={(e) => setMaxTop10Pct(Number(e.target.value) || 100)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-slate-900 outline-none focus:border-blue-500"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-medium text-slate-500">Min GT Score</span>
            <input
              type="number"
              value={minGtScore}
              onChange={(e) => setMinGtScore(Number(e.target.value) || 0)}
              className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 font-mono text-slate-900 outline-none focus:border-blue-500"
            />
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <input
              type="checkbox"
              checked={rejectMintAuthority}
              onChange={(e) => setRejectMintAuthority(e.target.checked)}
              className="h-3.5 w-3.5 accent-blue-600"
            />
            <span className="font-medium text-slate-700">Reject Active Mint</span>
          </label>
          <label className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
            <input
              type="checkbox"
              checked={rejectFreezeAuthority}
              onChange={(e) => setRejectFreezeAuthority(e.target.checked)}
              className="h-3.5 w-3.5 accent-blue-600"
            />
            <span className="font-medium text-slate-700">Reject Freeze Auth</span>
          </label>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {showBrief && report && (
        <div className="rounded-2xl border border-slate-800 bg-[#0b1120] p-4 text-slate-100 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setBriefFormat('telegram')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  briefFormat === 'telegram' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Telegram Markdown
              </button>
              <button
                type="button"
                onClick={() => setBriefFormat('discord')}
                className={`cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  briefFormat === 'discord' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-300'
                }`}
              >
                Discord Webhook Embed
              </button>
            </div>
            <button
              type="button"
              onClick={copyBrief}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-200 hover:border-slate-500"
            >
              {copiedBrief ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedBrief ? 'Copied' : 'Copy Brief'}
            </button>
          </div>
          <pre className="max-h-60 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-xs text-slate-200">
            {briefText}
          </pre>
        </div>
      )}

      {loading && !report && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-center shadow-sm">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            Scouting Live Solana Pools & Auditing Authorities via Batched RPC...
          </p>
        </div>
      )}

      {report && (
        <>
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="text-xs font-medium text-slate-500">Pools Audited</div>
              <div className="mt-1 font-mono text-2xl font-bold text-slate-900">
                {report.summary.scanned}
              </div>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 shadow-sm">
              <div className="text-xs font-semibold text-emerald-700">PASS Policy</div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-800">
                {report.summary.pass}
              </div>
            </div>
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 shadow-sm">
              <div className="text-xs font-semibold text-amber-700">WATCH List</div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-800">
                {report.summary.watch}
              </div>
            </div>
            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 shadow-sm">
              <div className="text-xs font-semibold text-rose-700">REJECT Blocked</div>
              <div className="mt-1 font-mono text-2xl font-bold text-rose-800">
                {report.summary.reject}
              </div>
            </div>
          </div>

          {/* Decision Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-3">Pool / Token</th>
                    <th className="px-3 py-3">Verdict</th>
                    <th className="px-3 py-3">On-Chain RPC</th>
                    <th className="px-3 py-3 text-right">TVL / 24h Vol</th>
                    <th className="px-3 py-3 text-right">GT / Top-10</th>
                    <th className="px-3 py-3">Triggered Policy Rules</th>
                    <th className="px-3 py-3">Proof</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.pools.map((p) => (
                    <tr key={p.poolAddress} className="hover:bg-slate-50/80">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900">{p.baseSymbol}</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                            {p.dex}
                          </span>
                          <span
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                              p.feedKind === 'new'
                                ? 'bg-purple-50 text-purple-700'
                                : 'bg-blue-50 text-blue-700'
                            }`}
                          >
                            {p.feedKind.toUpperCase()}
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-500">
                          {p.poolName} · {p.baseMint.slice(0, 6)}…{p.baseMint.slice(-4)}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-bold ${verdictPill(
                            p.verdict
                          )}`}
                        >
                          {p.verdict === 'PASS' ? (
                            <ShieldCheck className="h-3 w-3" />
                          ) : (
                            <ShieldAlert className="h-3 w-3" />
                          )}
                          {p.verdict}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-mono text-[11px] font-semibold text-slate-800">
                          {p.tokenStandard}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Mint:{' '}
                          <span
                            className={
                              p.mintAuthorityActive ? 'font-bold text-rose-600' : 'text-emerald-600'
                            }
                          >
                            {p.mintAuthorityActive === null
                              ? 'Unknown'
                              : p.mintAuthorityActive
                                ? 'ACTIVE'
                                : 'Revoked'}
                          </span>{' '}
                          · Freeze:{' '}
                          <span
                            className={
                              p.freezeAuthorityActive
                                ? 'font-bold text-rose-600'
                                : 'text-emerald-600'
                            }
                          >
                            {p.freezeAuthorityActive === null
                              ? 'Unknown'
                              : p.freezeAuthorityActive
                                ? 'ACTIVE'
                                : 'Revoked'}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        <div className="font-semibold text-slate-900">{fmtUsd(p.tvlUsd)}</div>
                        <div className="text-[11px] text-slate-500">{fmtUsd(p.volume24hUsd)}</div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono">
                        <div className="font-semibold text-slate-900">
                          {p.gtScore !== null ? p.gtScore.toFixed(1) : 'Unrated'}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {p.top10Pct !== null ? `${p.top10Pct.toFixed(1)}%` : 'N/A'}
                        </div>
                      </td>
                      <td className="max-w-[240px] px-3 py-3">
                        {p.riskFlags.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {p.riskFlags.slice(0, 3).map((flag) => (
                              <span
                                key={flag}
                                className="rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-rose-700"
                              >
                                {flag}
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-medium text-emerald-700">
                            ALL_GATES_PASSED
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3">
                        <div className="flex flex-wrap gap-1">
                          {p.evidenceIds.slice(0, 2).map((evId) => (
                            <CitationBadge
                              key={`${p.poolAddress}-${evId}`}
                              evidenceId={evId}
                              evidenceMap={evidenceMap}
                              onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                            />
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectMint(p.baseMint)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-50"
                        >
                          <span>Deep DD</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
