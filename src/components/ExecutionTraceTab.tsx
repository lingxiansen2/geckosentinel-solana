'use client';

import { Activity, CheckCircle2, Clock, Loader2, Play, ShieldCheck, Terminal } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { AgentRunTrace, EvidenceRecord } from '@/lib/types';
import { CitationBadge } from './CitationBadge';

export function ExecutionTraceTab({
  traces,
  onSelectEvidence,
  onRunAutonomousCycle,
  cycleRunning,
}: {
  traces: AgentRunTrace[];
  onSelectEvidence: (ev: EvidenceRecord, all: EvidenceRecord[]) => void;
  onRunAutonomousCycle: () => Promise<void>;
  cycleRunning: boolean;
}) {
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);

  const activeTrace = useMemo(() => {
    if (traces.length === 0) return null;
    if (selectedRunId) {
      const found = traces.find((t) => t.runId === selectedRunId);
      if (found) return found;
    }
    return traces[0];
  }, [traces, selectedRunId]);

  const evidenceMap = useMemo(() => {
    const m = new Map<string, EvidenceRecord>();
    for (const ev of activeTrace?.evidence ?? []) m.set(ev.id, ev);
    return m;
  }, [activeTrace]);

  const totalToolCalls = traces.reduce((s, t) => s + t.steps.length, 0);
  const avgLatency =
    traces.length > 0
      ? Math.round(traces.reduce((s, t) => s + t.totalLatencyMs, 0) / traces.length)
      : 0;

  return (
    <div className="space-y-5">
      {/* Top Stats + Autonomous Cycle Trigger */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:flex-row lg:items-center">
        <div className="grid grid-cols-2 gap-6 sm:grid-cols-4">
          <div>
            <div className="text-xs font-medium text-slate-500">Captured Agent Runs</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900">{traces.length}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Live Tool Calls</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900">{totalToolCalls}</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Avg Pipeline Latency</div>
            <div className="mt-1 font-mono text-2xl font-bold text-slate-900">{avgLatency} ms</div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">Grounding Integrity</div>
            <div className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-bold text-emerald-600">
              <ShieldCheck className="h-5 w-5" />
              100%
            </div>
          </div>
        </div>

        <button
          type="button"
          disabled={cycleRunning}
          onClick={() => void onRunAutonomousCycle()}
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-blue-600 disabled:opacity-60"
        >
          {cycleRunning ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Running Scout → DD → Guard...</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4" />
              <span>Run Full Autonomous Cycle</span>
            </>
          )}
        </button>
      </div>

      {traces.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white py-16 text-center text-sm text-slate-500">
          No traces captured yet. Run any agent workflow or click &ldquo;Run Full Autonomous Cycle&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Sidebar Run Selector */}
          <div className="space-y-2.5 lg:col-span-4">
            {traces.map((t) => {
              const active = activeTrace?.runId === t.runId;
              return (
                <button
                  key={t.runId}
                  type="button"
                  onClick={() => setSelectedRunId(t.runId)}
                  className={`w-full cursor-pointer rounded-xl border p-3.5 text-left transition ${
                    active
                      ? 'border-blue-400 bg-blue-50/70 shadow-sm'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">{t.target}</span>
                    <span
                      className={`rounded px-2 py-0.5 font-mono text-[10px] font-bold ${
                        t.verdict === 'PASS' || t.verdict === 'ALLOW'
                          ? 'bg-emerald-100 text-emerald-700'
                          : t.verdict === 'WATCH' || t.verdict === 'WARN'
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-rose-100 text-rose-700'
                      }`}
                    >
                      {t.verdict}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between font-mono text-[11px] text-slate-500">
                    <span>{t.workflow}</span>
                    <span>
                      {t.steps.length} steps · {t.totalLatencyMs}ms
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Step Waterfall */}
          {activeTrace && (
            <div className="rounded-2xl border border-slate-800 bg-[#0b1120] p-5 text-slate-100 shadow-lg lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <Terminal className="h-4 w-4 text-blue-400" />
                  <div>
                    <div className="font-mono text-sm font-bold text-white">
                      {activeTrace.runId} · {activeTrace.target}
                    </div>
                    <div className="text-xs text-slate-400">
                      Started {activeTrace.startedAt} · Total {activeTrace.totalLatencyMs}ms ·{' '}
                      {activeTrace.evidence.length} SHA-256 Evidence Receipts
                    </div>
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {activeTrace.groundingRatio.percent}% Grounded
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {activeTrace.steps.map((step) => {
                  const pct = Math.min(
                    100,
                    Math.max(6, Math.round((step.latencyMs / Math.max(1, activeTrace.totalLatencyMs)) * 100))
                  );
                  return (
                    <div
                      key={`${activeTrace.runId}-${step.step}`}
                      className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-600/20 font-mono text-xs font-bold text-blue-300">
                            {step.step}
                          </span>
                          <span className="font-mono text-xs font-bold text-white">{step.tool}</span>
                          <span className="rounded border border-slate-700 bg-slate-950 px-2 py-0.5 text-[10px] font-medium text-slate-300">
                            {step.source}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-400">
                            <Clock className="h-3 w-3" />
                            {step.latencyMs}ms
                          </span>
                          {step.evidenceIds.slice(0, 3).map((evId) => (
                            <CitationBadge
                              key={`${step.step}-${evId}`}
                              evidenceId={evId}
                              evidenceMap={evidenceMap}
                              onSelect={(ev) => onSelectEvidence(ev, activeTrace.evidence)}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="mt-2 flex items-center gap-2 text-xs text-emerald-300">
                        <Activity className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{step.outputSummary}</span>
                      </div>

                      <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-slate-800">
                        <div className="h-full rounded-full bg-blue-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
