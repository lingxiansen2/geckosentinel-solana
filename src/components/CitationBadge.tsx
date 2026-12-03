'use client';

import type { EvidenceRecord } from '@/lib/types';

export function CitationBadge({
  evidenceId,
  evidenceMap,
  onSelect,
}: {
  evidenceId: string;
  evidenceMap: Map<string, EvidenceRecord>;
  onSelect: (ev: EvidenceRecord) => void;
}) {
  const record = evidenceMap.get(evidenceId);
  if (!record) {
    return (
      <span className="inline-flex items-center rounded border border-slate-200 bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-500">
        {evidenceId}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onSelect(record)}
      title={`${record.source} · ${record.tool} (${record.latencyMs}ms) — Click to inspect JSON receipt`}
      className="inline-flex cursor-pointer items-center gap-1 rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-blue-700 transition hover:border-blue-400 hover:bg-blue-600 hover:text-white"
    >
      <span>[{evidenceId}]</span>
    </button>
  );
}
