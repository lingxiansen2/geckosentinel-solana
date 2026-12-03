'use client';

import { ExternalLink, ShieldCheck } from 'lucide-react';

export function CoinGeckoAttribution({
  mode = 'pro',
  variant = 'light',
}: {
  mode?: 'pro' | 'demo' | 'public';
  variant?: 'light' | 'dark';
}) {
  const modeLabel =
    mode === 'pro' ? 'Analyst Pro 500 RPM' : mode === 'demo' ? 'Demo Key' : 'Public Fallback';

  if (variant === 'dark') {
    return (
      <a
        href="https://www.coingecko.com/en/api"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-400" />
        <span>Data by CoinGecko API</span>
        <ExternalLink className="h-3 w-3 opacity-80" />
      </a>
    );
  }

  return (
    <div className="inline-flex items-center gap-2">
      <a
        href="https://www.coingecko.com/en/api"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 transition hover:border-emerald-300 hover:bg-emerald-100"
      >
        <span className="h-2 w-2 rounded-full bg-emerald-500" />
        <span>Data by CoinGecko API</span>
        <ExternalLink className="h-3 w-3 text-emerald-600" />
      </a>
      <span className="hidden sm:inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600">
        <ShieldCheck className="h-3 w-3 text-blue-600" />
        {modeLabel}
      </span>
    </div>
  );
}
