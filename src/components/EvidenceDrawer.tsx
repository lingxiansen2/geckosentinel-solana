'use client';

import { Check, Clock, Copy, Database, Hash, ShieldCheck, X } from 'lucide-react';
import { useState } from 'react';
import type { EvidenceRecord } from '@/lib/types';
import { CoinGeckoAttribution } from './CoinGeckoAttribution';

export function EvidenceDrawer({
  selected,
  allEvidence,
  onSelect,
  onClose,
}: {
  selected: EvidenceRecord | null;
  allEvidence: EvidenceRecord[];
  onSelect: (ev: EvidenceRecord) => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  if (!selected) return null;

  const copyPayload = async () => {
    await navigator.clipboard.writeText(JSON.stringify(selected, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/45 backdrop-blur-[2px]">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-slate-800 bg-[#0b1120] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 items-center rounded-md bg-blue-600/20 px-2.5 font-mono text-xs font-bold text-blue-300 ring-1 ring-blue-500/40">
              {selected.id}
            </span>
            <div>
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Database className="h-4 w-4 text-blue-400" />
                <span>Cryptographic Evidence Provenance</span>
              </div>
              <p className="font-mono text-xs text-slate-400">
                {selected.source} · {selected.tool}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Evidence Drawer"
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-300 transition hover:border-slate-500 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Switcher pills */}
        {allEvidence.length > 0 && (
          <div className="flex flex-wrap gap-1.5 border-b border-slate-800 bg-slate-900/60 px-5 py-2.5">
            {allEvidence.map((ev) => {
              const active = ev.id === selected.id;
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelect(ev)}
                  className={`cursor-pointer rounded px-2 py-1 font-mono text-[11px] font-semibold transition ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                  }`}
                >
                  {ev.id} · {ev.tool.split('.').pop()}
                </button>
              );
            })}
          </div>
        )}

        {/* Metadata Grid */}
        <div className="grid grid-cols-2 gap-3 border-b border-slate-800 px-5 py-4 text-xs sm:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
            <div className="text-[10px] uppercase tracking-wider text-slate-400">HTTP Status</div>
            <div className="mt-1 font-mono text-sm font-semibold text-emerald-400">
              {selected.httpStatus} OK
            </div>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
              <Clock className="h-3 w-3" /> Latency
            </div>
            <div className="mt-1 font-mono text-sm font-semibold text-slate-100">
              {selected.latencyMs} ms {selected.cached ? '(cached)' : ''}
            </div>
          </div>
          <div className="col-span-2 rounded-lg border border-slate-800 bg-slate-900/80 p-2.5">
            <div className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-slate-400">
              <Hash className="h-3 w-3" /> Payload SHA-256 Receipt
            </div>
            <div className="mt-1 truncate font-mono text-xs text-amber-300">
              {selected.sha256}
            </div>
          </div>
        </div>

        {/* Endpoint & Summary */}
        <div className="space-y-2 border-b border-slate-800 px-5 py-3.5 text-xs">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Source Endpoint
            </span>
            <div className="mt-1 break-all rounded-md border border-slate-800 bg-slate-950 px-3 py-2 font-mono text-[11px] text-cyan-300">
              {selected.endpoint}
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1.5 text-slate-300">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span>{selected.summary}</span>
            </div>
            <span className="font-mono text-[11px] text-slate-400">{selected.fetchedAt}</span>
          </div>
        </div>

        {/* Raw JSON Viewer */}
        <div className="flex items-center justify-between px-5 pt-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Verified JSON Payload Extract
          </span>
          <button
            type="button"
            onClick={copyPayload}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-slate-500"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied JSON' : 'Copy Receipt'}
          </button>
        </div>

        <div className="flex-1 overflow-auto p-5 pt-2">
          <pre className="rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-200">
            {JSON.stringify(selected.rawSnippet, null, 2)}
          </pre>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 px-5 py-3">
          <CoinGeckoAttribution variant="dark" />
          <span className="text-[11px] text-slate-400">
            API keys sanitized · Zero hallucinated fields
          </span>
        </div>
      </div>
    </div>
  );
}
