import { NextResponse } from 'next/server';
import { getRecentAgentTraces } from '@/lib/agent/traceStore';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    traces: getRecentAgentTraces(),
    timestamp: new Date().toISOString(),
  });
}
