import { NextResponse } from 'next/server';
import { runPreTradeGuardAgent } from '@/lib/agent/engine';
import { DEFAULT_PRETRADE_POLICY } from '@/lib/agent/policies';
import { sanitizeSecrets } from '@/lib/http';
import type { PreTradePolicy } from '@/lib/types';

export const dynamic = 'force-dynamic';

function parseNum(v: string | null, fallback: number): number {
  if (v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function parseBool(v: string | null, fallback: boolean): boolean {
  if (v === null) return fallback;
  return v === 'true' || v === '1';
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('q') || searchParams.get('query') || 'JUP').trim();
  const amountUsd = parseNum(searchParams.get('amountUsd'), 1000);
  const intentText = searchParams.get('intentText') ?? undefined;

  const policy: Partial<PreTradePolicy> = {
    maxDeviationBps: parseNum(
      searchParams.get('maxDeviationBps'),
      DEFAULT_PRETRADE_POLICY.maxDeviationBps
    ),
    maxPriceImpactPct: parseNum(
      searchParams.get('maxPriceImpactPct'),
      DEFAULT_PRETRADE_POLICY.maxPriceImpactPct
    ),
    minPoolTvlUsd: parseNum(
      searchParams.get('minPoolTvlUsd'),
      DEFAULT_PRETRADE_POLICY.minPoolTvlUsd
    ),
    requireRevokedAuthorities: parseBool(
      searchParams.get('requireRevokedAuthorities'),
      DEFAULT_PRETRADE_POLICY.requireRevokedAuthorities
    ),
  };

  try {
    const report = await runPreTradeGuardAgent({ query, amountUsd, intentText, policy });
    return NextResponse.json(report);
  } catch (err) {
    const message = sanitizeSecrets(err instanceof Error ? err.message : 'Pre-trade guard failed');
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      query?: string;
      q?: string;
      amountUsd?: number;
      intentText?: string;
      policy?: Partial<PreTradePolicy>;
    };
    const report = await runPreTradeGuardAgent({
      query: (body.query || body.q || 'JUP').trim(),
      amountUsd: body.amountUsd ?? 1000,
      intentText: typeof body.intentText === 'string' ? body.intentText : undefined,
      policy: body.policy,
    });
    return NextResponse.json(report);
  } catch (err) {
    const message = sanitizeSecrets(err instanceof Error ? err.message : 'Pre-trade guard failed');
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
