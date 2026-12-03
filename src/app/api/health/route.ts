import { NextResponse } from 'next/server';
import { getCoinGeckoMode } from '@/lib/coingecko';
import { MCP_TOOL_DEFINITIONS } from '@/lib/mcp/tools';

export const dynamic = 'force-dynamic';

export async function GET() {
  const cg = getCoinGeckoMode();
  return NextResponse.json({
    status: 'ok',
    service: 'GeckoSentinel',
    version: '1.0.0',
    coingeckoMode: cg.mode,
    keyConfigured: cg.keyConfigured,
    solanaRpc: 'mainnet-beta',
    mcpTools: MCP_TOOL_DEFINITIONS.length,
    timestamp: new Date().toISOString(),
  });
}
