import { NextResponse } from 'next/server';
import { runDueDiligenceAgent } from '@/lib/agent/engine';
import { sanitizeSecrets } from '@/lib/http';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('q') || searchParams.get('query') || 'JUP').trim();

  try {
    const report = await runDueDiligenceAgent(query);
    return NextResponse.json(report);
  } catch (err) {
    const message = sanitizeSecrets(err instanceof Error ? err.message : 'Due-diligence run failed');
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as { query?: string; q?: string };
    const query = (body.query || body.q || 'JUP').trim();
    const report = await runDueDiligenceAgent(query);
    return NextResponse.json(report);
  } catch (err) {
    const message = sanitizeSecrets(err instanceof Error ? err.message : 'Due-diligence run failed');
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
