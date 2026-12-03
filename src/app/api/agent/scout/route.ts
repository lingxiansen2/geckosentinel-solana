import { NextResponse } from 'next/server';
import { runPoolScoutAgent } from '@/lib/agent/engine';
import { DEFAULT_SCOUT_POLICY } from '@/lib/agent/policies';
import { sanitizeSecrets } from '@/lib/http';
import type { ScoutPolicy } from '@/lib/types';

export const dynamic = 'force-dynamic';

function parseBool(v: string | null, fallback: boolean): boolean {
  if (v === null) return fallback;
  return v === 'true' || v === '1';
}

function parseNum(v: string | null, fallback: number): number {
  if (v === null || v === '') return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const modeParam = searchParams.get('mode') || 'mixed';
  const mode = (['mixed', 'new', 'trending'].includes(modeParam) ? modeParam : 'mixed') as
    | 'mixed'
    | 'new'
    | 'trending';
  const limit = parseNum(searchParams.get('limit'), 8);

  const policy: Partial<ScoutPolicy> = {
    minTvlUsd: parseNum(searchParams.get('minTvlUsd'), DEFAULT_SCOUT_POLICY.minTvlUsd),
    maxTop10Pct: parseNum(searchParams.get('maxTop10Pct'), DEFAULT_SCOUT_POLICY.maxTop10Pct),
    minGtScore: parseNum(searchParams.get('minGtScore'), DEFAULT_SCOUT_POLICY.minGtScore),
    rejectMintAuthority: parseBool(
      searchParams.get('rejectMintAuthority'),
      DEFAULT_SCOUT_POLICY.rejectMintAuthority
    ),
    rejectFreezeAuthority: parseBool(
      searchParams.get('rejectFreezeAuthority'),
      DEFAULT_SCOUT_POLICY.rejectFreezeAuthority
    ),
  };

  try {
    const report = await runPoolScoutAgent({ mode, limit, policy });
    return NextResponse.json(report);
  } catch (err) {
    const message = sanitizeSecrets(err instanceof Error ? err.message : 'Pool scout failed');
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      mode?: 'mixed' | 'new' | 'trending';
      limit?: number;
      policy?: Partial<ScoutPolicy>;
    };
    const report = await runPoolScoutAgent({
      mode: body.mode || 'mixed',
      limit: body.limit ?? 8,
      policy: body.policy,
    });
    return NextResponse.json(report);
  } catch (err) {
    const message = sanitizeSecrets(err instanceof Error ? err.message : 'Pool scout failed');
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
