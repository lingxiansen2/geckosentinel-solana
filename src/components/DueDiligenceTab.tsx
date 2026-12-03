'use client';

import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  Layers,
  Loader2,
  Search,
  ShieldAlert,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { DueDiligenceReport, EvidenceRecord, Verdict } from '@/lib/types';
import { CitationBadge } from './CitationBadge';

const PRESET_TOKENS = ['JUP', 'BONK', 'WIF', 'RAY', 'PYTH', 'FARTCOIN'];

function fmtUsd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'N/A';
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  if (abs >= 1) return `$${n.toFixed(2)}`;
  if (abs >= 0.001) return `$${n.toFixed(4)}`;
  return `$${n.toPrecision(4)}`;
}

function verdictStyles(verdict: Verdict) {
  if (verdict === 'PASS') {
    return {
      pill: 'border-emerald-200 bg-emerald-50 text-emerald-700',
      banner: 'border-emerald-200 bg-gradient-to-r from-emerald-50/90 via-white to-white',
      bar: 'bg-emerald-500',
    };
  }
  if (verdict === 'WATCH') {
    return {
      pill: 'border-amber-200 bg-amber-50 text-amber-700',
      banner: 'border-amber-200 bg-gradient-to-r from-amber-50/90 via-white to-white',
      bar: 'bg-amber-500',
    };
  }
  return {
    pill: 'border-rose-200 bg-rose-50 text-rose-700',
    banner: 'border-rose-200 bg-gradient-to-r from-rose-50/90 via-white to-white',
    bar: 'bg-rose-500',
  };
}

export function DueDiligenceTab({
  report,
  loading,
  error,
  onRun,
  onSelectEvidence,
  onSendToGuard,
}: {
  report: DueDiligenceReport | null;
  loading: boolean;
  error: string | null;
  onRun: (query: string) => void;
  onSelectEvidence: (ev: EvidenceRecord, all: EvidenceRecord[]) => void;
  onSendToGuard: (query: string) => void;
}) {
  const [queryInput, setQueryInput] = useState('JUP');
  const [copiedMemo, setCopiedMemo] = useState(false);

  const evidenceMap = useMemo(() => {
    const m = new Map<string, EvidenceRecord>();
    for (const ev of report?.evidence ?? []) {
      m.set(ev.id, ev);
    }
    return m;
  }, [report]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!queryInput.trim() || loading) return;
    onRun(queryInput.trim());
  };

  const handleCopyMemo = async () => {
    if (!report) return;
    await navigator.clipboard.writeText(report.markdownMemo);
    setCopiedMemo(true);
    setTimeout(() => setCopiedMemo(false), 1800);
  };

  const handleDownloadEvidence = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `geckosentinel-dd-${report.token.symbol.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const firstEv = report?.evidence[0]?.id ?? 'E1';
  const infoEv = report?.evidence.find((e) => e.tool === 'coingecko.token_info')?.id ?? firstEv;
  const poolsEv = report?.evidence.find((e) => e.tool === 'coingecko.token_pools')?.id ?? firstEv;
  const rpcEv =
    report?.evidence.find((e) => e.tool === 'solana_rpc.getAccountInfo')?.id ?? firstEv;
  const holdersEv =
    report?.evidence.find((e) => e.tool === 'coingecko.top_holders')?.id ?? infoEv;
  const tradesEv =
    report?.evidence.find((e) => e.tool === 'coingecko.token_trades')?.id ?? firstEv;
  const peersEv =
    report?.evidence.find((e) => e.tool === 'coingecko.category_peers')?.id ?? firstEv;
  const jupEv = report?.evidence.find((e) => e.tool === 'jupiter.quote_v1')?.id ?? firstEv;

  const vStyle = verdictStyles(report?.verdict ?? 'PASS');

  return (
    <div className="space-y-5">
      {/* Command Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <form onSubmit={handleSubmit} className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Enter Solana symbol (JUP, BONK, FARTCOIN) or paste any SPL Mint address..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pr-4 pl-10 font-mono text-sm text-slate-900 transition outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/15"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {PRESET_TOKENS.map((sym) => (
              <button
                key={sym}
                type="button"
                onClick={() => {
                  setQueryInput(sym);
                  onRun(sym);
                }}
                className={`cursor-pointer rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition ${
                  report?.token.symbol.toUpperCase() === sym
                    ? 'border-blue-300 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {sym}
              </button>
            ))}
            <button
              type="submit"
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Auditing...</span>
                </>
              ) : (
                <>
                  <Activity className="h-4 w-4" />
                  <span>Run Agent DD</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading && !report && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white py-20 text-center shadow-sm">
          <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
          <p className="mt-3 text-sm font-semibold text-slate-800">
            Running 7-Step Autonomous Solana Due-Diligence Pipeline...
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Querying CoinGecko On-Chain API, Solana Mainnet RPC getAccountInfo, and Jupiter Swap v1
          </p>
        </div>
      )}

      {report && (
        <>
          {/* Verdict & Identity Banner */}
          <div className={`rounded-2xl border p-5 shadow-sm ${vStyle.banner}`}>
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="flex items-start gap-4">
                {report.token.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={report.token.imageUrl}
                    alt={report.token.symbol}
                    className="h-12 w-12 rounded-xl border border-slate-200 bg-white object-cover"
                  />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white font-mono text-sm font-bold text-slate-700">
                    {report.token.symbol.slice(0, 3)}
                  </div>
                )}
                <div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl font-bold tracking-tight text-slate-900">
                      {report.token.name}{' '}
                      <span className="font-mono text-base font-semibold text-slate-500">
                        ({report.token.symbol})
                      </span>
                    </h2>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-bold tracking-wide ${vStyle.pill}`}
                    >
                      {report.verdict === 'PASS' ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <ShieldAlert className="h-3.5 w-3.5" />
                      )}
                      {report.verdict} · {report.safetyScore}/100
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
                      <ShieldCheck className="h-3 w-3" />
                      Grounding {report.groundingRatio.percent}% ({report.groundingRatio.verifiedClaims}/
                      {report.groundingRatio.totalClaims} cited)
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <a
                      href={`https://solscan.io/token/${report.token.mint}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-mono text-slate-600 hover:text-blue-600"
                    >
                      <span>{report.token.mint}</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                    <span>•</span>
                    <span>
                      {report.security.onChainVerification.tokenStandard} (
                      {report.token.decimals} decimals)
                    </span>
                    {report.token.marketCapRank && (
                      <>
                        <span>•</span>
                        <span>CoinGecko Rank #{report.token.marketCapRank}</span>
                      </>
                    )}
                    <span>•</span>
                    <span>
                      Run <code className="font-mono">{report.runId}</code> in{' '}
                      {report.trace.totalLatencyMs}ms
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onSendToGuard(report.token.symbol)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:text-blue-700"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-blue-600" />
                  Pre-Trade Guard
                </button>
                <button
                  type="button"
                  onClick={handleCopyMemo}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  {copiedMemo ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedMemo ? 'Copied Memo' : 'Copy Markdown'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadEvidence}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Evidence JSON
                </button>
              </div>
            </div>

            {/* Score Breakdown Strip */}
            <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-200/80 pt-4 sm:grid-cols-5">
              {[
                { label: 'Liquidity Depth', val: report.scoreBreakdown.liquidity, max: 25 },
                { label: 'Mint & Freeze Auth', val: report.scoreBreakdown.authority, max: 25 },
                { label: 'Holder Distribution', val: report.scoreBreakdown.concentration, max: 20 },
                { label: 'GT Quality Score', val: report.scoreBreakdown.marketQuality, max: 15 },
                { label: 'Orderflow & Route', val: report.scoreBreakdown.orderflowAndRoute, max: 15 },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-slate-200/70 bg-white/80 p-2.5">
                  <div className="flex items-center justify-between text-[11px] font-medium text-slate-600">
                    <span>{item.label}</span>
                    <span className="font-mono font-bold text-slate-900">
                      {item.val}/{item.max}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${vStyle.bar}`}
                      style={{ width: `${Math.round((item.val / item.max) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* 6 Grounded KPI Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Spot Price</span>
                <CitationBadge
                  evidenceId={firstEv}
                  evidenceMap={evidenceMap}
                  onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                />
              </div>
              <div className="mt-2 font-mono text-xl font-bold text-slate-900">
                {fmtUsd(report.market.priceUsd)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                24h Δ:{' '}
                <span
                  className={
                    (report.market.priceChange24hPct ?? 0) >= 0
                      ? 'font-semibold text-emerald-600'
                      : 'font-semibold text-rose-600'
                  }
                >
                  {report.market.priceChange24hPct !== null
                    ? `${report.market.priceChange24hPct >= 0 ? '+' : ''}${report.market.priceChange24hPct.toFixed(2)}%`
                    : 'N/A'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>DEX Liquidity</span>
                <CitationBadge
                  evidenceId={firstEv}
                  evidenceMap={evidenceMap}
                  onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                />
              </div>
              <div className="mt-2 font-mono text-xl font-bold text-slate-900">
                {fmtUsd(report.market.totalLiquidityUsd)}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                24h Vol: <span className="font-mono">{fmtUsd(report.market.volume24hUsd)}</span> (
                {report.market.volToTvlRatio !== null
                  ? `${report.market.volToTvlRatio.toFixed(2)}x`
                  : 'N/A'}
                )
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Cross-Pool Spread</span>
                <CitationBadge
                  evidenceId={poolsEv}
                  evidenceMap={evidenceMap}
                  onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                />
              </div>
              <div className="mt-2 font-mono text-xl font-bold text-slate-900">
                {report.market.crossPoolDispersionBps !== null
                  ? `${report.market.crossPoolDispersionBps.toFixed(1)} bps`
                  : 'Single Pool'}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Across {report.pools.length} active Solana pools
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>GT Security Score</span>
                <CitationBadge
                  evidenceId={infoEv}
                  evidenceMap={evidenceMap}
                  onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                />
              </div>
              <div className="mt-2 font-mono text-xl font-bold text-slate-900">
                {report.security.gtScore !== null ? `${report.security.gtScore.toFixed(1)} / 100` : 'Unrated'}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                {report.security.gtVerified ? 'GT Verified Metadata' : 'On-Chain Auto-Indexed'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>Holders & Top-10</span>
                <CitationBadge
                  evidenceId={holdersEv}
                  evidenceMap={evidenceMap}
                  onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                />
              </div>
              <div className="mt-2 font-mono text-xl font-bold text-slate-900">
                {report.holders.count !== null ? report.holders.count.toLocaleString() : 'N/A'}
              </div>
              <div className="mt-1 text-xs text-slate-500">
                Top-10:{' '}
                <span className="font-mono font-semibold text-slate-700">
                  {report.holders.distribution.top10Pct !== null
                    ? `${report.holders.distribution.top10Pct.toFixed(1)}%`
                    : 'N/A'}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-xs font-medium text-slate-500">
                <span>RPC Authorities</span>
                <CitationBadge
                  evidenceId={rpcEv}
                  evidenceMap={evidenceMap}
                  onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                />
              </div>
              <div className="mt-2 text-sm font-bold text-slate-900">
                Mint:{' '}
                <span
                  className={
                    report.security.onChainVerification.mintAuthority === null
                      ? 'text-emerald-600'
                      : 'text-rose-600'
                  }
                >
                  {report.security.onChainVerification.mintAuthority === null ? 'Revoked' : 'ACTIVE'}
                </span>
              </div>
              <div className="mt-1 text-xs text-slate-600">
                Freeze:{' '}
                <span
                  className={
                    report.security.onChainVerification.freezeAuthority === null
                      ? 'font-semibold text-emerald-600'
                      : 'font-semibold text-rose-600'
                  }
                >
                  {report.security.onChainVerification.freezeAuthority === null ? 'Revoked' : 'ACTIVE'}
                </span>
              </div>
            </div>
          </div>

          {/* Main 2-Column Research Memo */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Column: Cited Claims + Multi-DEX Pools + Orderflow */}
            <div className="space-y-5 lg:col-span-7">
              {/* Grounded Claims Ledger */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-blue-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Grounded Agent Findings (Click [E#] for Raw JSON Proof)
                    </h3>
                  </div>
                  <span className="font-mono text-xs text-slate-500">
                    {report.evidence.length} SHA-256 Receipts
                  </span>
                </div>

                <div className="mt-3.5 space-y-2.5">
                  {report.claims.map((claim) => {
                    const dotColor =
                      claim.severity === 'pass'
                        ? 'bg-emerald-500'
                        : claim.severity === 'warn'
                          ? 'bg-amber-500'
                          : claim.severity === 'risk'
                            ? 'bg-rose-500'
                            : 'bg-blue-500';
                    return (
                      <div
                        key={claim.id}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className={`h-2 w-2 rounded-full ${dotColor}`} />
                            <span className="text-xs font-bold text-slate-800">{claim.label}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-xs font-semibold text-slate-900">
                              {claim.value}
                            </span>
                            {claim.evidenceIds.map((evId) => (
                              <CitationBadge
                                key={`${claim.id}-${evId}`}
                                evidenceId={evId}
                                evidenceMap={evidenceMap}
                                onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="mt-1 text-xs text-slate-600">{claim.detail}</p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Multi-DEX Pool Table */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-blue-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Cross-DEX Solana Liquidity Venues
                    </h3>
                  </div>
                  <CitationBadge
                    evidenceId={poolsEv}
                    evidenceMap={evidenceMap}
                    onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                  />
                </div>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-2 pr-3">Pool</th>
                        <th className="py-2 pr-3">DEX</th>
                        <th className="py-2 pr-3 text-right">Price</th>
                        <th className="py-2 pr-3 text-right">TVL</th>
                        <th className="py-2 pr-3 text-right">24h Vol</th>
                        <th className="py-2 text-right">24h Tx</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.pools.slice(0, 6).map((p) => (
                        <tr key={p.address} className="hover:bg-slate-50/80">
                          <td className="py-2.5 pr-3 font-medium text-slate-900">
                            <a
                              href={`https://www.geckoterminal.com/solana/pools/${p.address}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-blue-600"
                            >
                              {p.name}
                              <ArrowUpRight className="h-3 w-3 text-slate-400" />
                            </a>
                          </td>
                          <td className="py-2.5 pr-3">
                            <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                              {p.dex}
                            </span>
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-slate-800">
                            {fmtUsd(p.priceUsd)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono font-semibold text-slate-900">
                            {fmtUsd(p.tvlUsd)}
                          </td>
                          <td className="py-2.5 pr-3 text-right font-mono text-slate-700">
                            {fmtUsd(p.volume24hUsd)}
                          </td>
                          <td className="py-2.5 text-right font-mono text-slate-600">
                            <span className="text-emerald-600">{p.buys24h}B</span> /{' '}
                            <span className="text-rose-600">{p.sells24h}S</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Orderflow Card */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Recent On-Chain Orderflow ({report.orderflow.totalTrades} swaps sampled)
                  </h3>
                  <CitationBadge
                    evidenceId={tradesEv}
                    evidenceMap={evidenceMap}
                    onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                  />
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-xs font-semibold">
                    <span className="text-emerald-700">
                      Buys: {report.orderflow.buys} ({fmtUsd(report.orderflow.buyVolumeUsd)})
                    </span>
                    <span className="text-rose-700">
                      Sells: {report.orderflow.sells} ({fmtUsd(report.orderflow.sellVolumeUsd)})
                    </span>
                  </div>
                  <div className="mt-1.5 flex h-2.5 w-full overflow-hidden rounded-full bg-rose-100">
                    <div
                      className="bg-emerald-500 transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, report.orderflow.buyRatioPct))}%` }}
                    />
                  </div>
                </div>
                {report.orderflow.recentTx.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {report.orderflow.recentTx.slice(0, 4).map((tx) => (
                      <a
                        key={tx.txHash}
                        href={`https://solscan.io/tx/${tx.txHash}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-[11px] text-slate-700 hover:border-blue-300 hover:text-blue-700"
                      >
                        <span
                          className={
                            tx.kind === 'buy'
                              ? 'font-bold text-emerald-600'
                              : 'font-bold text-rose-600'
                          }
                        >
                          {tx.kind.toUpperCase()}
                        </span>
                        <span>{fmtUsd(tx.volumeUsd)}</span>
                        <ArrowUpRight className="h-3 w-3 text-slate-400" />
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Holders + Sector Peers + Jupiter Sanity */}
            <div className="space-y-5 lg:col-span-5">
              {/* Jupiter $1K Execution Sanity */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Jupiter Swap v1 Route Sanity ($1,000 USDC)
                  </h3>
                  <CitationBadge
                    evidenceId={jupEv}
                    evidenceMap={evidenceMap}
                    onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                  />
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <div className="text-slate-500">Execution Price</div>
                    <div className="mt-1 font-mono text-base font-bold text-slate-900">
                      {report.routeSanity.routable
                        ? fmtUsd(report.routeSanity.effectivePriceUsd)
                        : 'NO ROUTE'}
                    </div>
                  </div>
                  <div className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <div className="text-slate-500">Price Impact</div>
                    <div className="mt-1 font-mono text-base font-bold text-slate-900">
                      {report.routeSanity.priceImpactPct !== null
                        ? `${report.routeSanity.priceImpactPct.toFixed(3)}%`
                        : 'N/A'}
                    </div>
                  </div>
                </div>
                {report.routeSanity.routeHops.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
                    <span className="font-medium text-slate-500">Live Route:</span>
                    {report.routeSanity.routeHops.map((h, i) => (
                      <span
                        key={`${h.label}-${i}`}
                        className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-blue-700"
                      >
                        {h.label} ({h.percent}%)
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Holder Concentration & Top Holders */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-blue-600" />
                    <h3 className="text-sm font-bold text-slate-900">
                      Holder Distribution & Top Wallets
                    </h3>
                  </div>
                  <CitationBadge
                    evidenceId={holdersEv}
                    evidenceMap={evidenceMap}
                    onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                  />
                </div>
                {report.holders.distribution.top10Pct !== null && (
                  <div className="mt-3 grid grid-cols-4 gap-2 text-center font-mono text-[11px]">
                    {[
                      { k: 'Top 10', v: report.holders.distribution.top10Pct },
                      { k: '11–20', v: report.holders.distribution.top11To20Pct },
                      { k: '21–40', v: report.holders.distribution.top21To40Pct },
                      { k: 'Rest', v: report.holders.distribution.restPct },
                    ].map((b) => (
                      <div key={b.k} className="rounded-lg border border-slate-100 bg-slate-50 p-2">
                        <div className="text-slate-500">{b.k}</div>
                        <div className="mt-0.5 font-bold text-slate-900">
                          {b.v !== null ? `${b.v.toFixed(1)}%` : 'N/A'}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {report.holders.topHolders.length > 0 ? (
                  <div className="mt-3 space-y-1.5">
                    {report.holders.topHolders.slice(0, 6).map((h) => (
                      <div
                        key={h.address}
                        className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-1.5 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-slate-400">
                            #{h.rank}
                          </span>
                          <a
                            href={`https://solscan.io/account/${h.address}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-mono text-slate-700 hover:text-blue-600"
                          >
                            {h.address.slice(0, 6)}…{h.address.slice(-4)}
                          </a>
                          {h.label && (
                            <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700">
                              {h.label}
                            </span>
                          )}
                        </div>
                        <div className="font-mono font-semibold text-slate-900">
                          {h.percentage.toFixed(2)}%
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">{report.holders.topHoldersSourceNote}</p>
                )}
              </div>

              {/* Category Peer Comparison */}
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Sector Peers{report.peers.categoryName ? ` · ${report.peers.categoryName}` : ''}
                  </h3>
                  <CitationBadge
                    evidenceId={peersEv}
                    evidenceMap={evidenceMap}
                    onSelect={(ev) => onSelectEvidence(ev, report.evidence)}
                  />
                </div>
                {report.peers.items.length > 0 ? (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-500">
                          <th className="py-1.5 pr-2">Asset</th>
                          <th className="py-1.5 pr-2 text-right">MCap</th>
                          <th className="py-1.5 pr-2 text-right">24h Vol</th>
                          <th className="py-1.5 text-right">24h Δ</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {report.peers.items.map((peer) => (
                          <tr key={peer.id}>
                            <td className="py-2 pr-2 font-semibold text-slate-800">
                              {peer.symbol}{' '}
                              <span className="font-normal text-slate-500">{peer.name}</span>
                            </td>
                            <td className="py-2 pr-2 text-right font-mono text-slate-700">
                              {fmtUsd(peer.marketCapUsd)}
                            </td>
                            <td className="py-2 pr-2 text-right font-mono text-slate-700">
                              {fmtUsd(peer.volume24hUsd)}
                            </td>
                            <td
                              className={`py-2 text-right font-mono font-semibold ${
                                (peer.priceChange24hPct ?? 0) >= 0
                                  ? 'text-emerald-600'
                                  : 'text-rose-600'
                              }`}
                            >
                              {peer.priceChange24hPct !== null
                                ? `${peer.priceChange24hPct >= 0 ? '+' : ''}${peer.priceChange24hPct.toFixed(1)}%`
                                : 'N/A'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-3 text-xs text-slate-500">
                    Unlisted / long-tail SPL token without CoinGecko category peer mapping yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
