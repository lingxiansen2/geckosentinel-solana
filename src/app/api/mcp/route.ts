import { NextResponse } from 'next/server';
import { sanitizeSecrets } from '@/lib/http';
import { executeMcpTool, MCP_TOOL_DEFINITIONS } from '@/lib/mcp/tools';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    protocol: 'model-context-protocol',
    protocolVersion: '2025-03-26',
    serverInfo: {
      name: 'geckosentinel-solana',
      version: '1.0.0',
    },
    transports: ['stdio (npx geckosentinel-mcp)', 'http-jsonrpc (POST /api/mcp)'],
    tools: MCP_TOOL_DEFINITIONS,
  });
}

export async function POST(request: Request) {
  let reqId: string | number | null = null;
  try {
    const body = (await request.json()) as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };
    reqId = body.id ?? null;

    if (body.jsonrpc !== '2.0' || !body.method) {
      return NextResponse.json(
        {
          jsonrpc: '2.0',
          id: reqId,
          error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request' },
        },
        { status: 400 }
      );
    }

    if (body.method === 'initialize') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id: reqId,
        result: {
          protocolVersion: '2025-03-26',
          capabilities: { tools: {} },
          serverInfo: { name: 'geckosentinel-solana', version: '1.0.0' },
        },
      });
    }

    if (body.method === 'notifications/initialized' || body.method === 'ping') {
      return NextResponse.json({ jsonrpc: '2.0', id: reqId, result: {} });
    }

    if (body.method === 'tools/list') {
      return NextResponse.json({
        jsonrpc: '2.0',
        id: reqId,
        result: { tools: MCP_TOOL_DEFINITIONS },
      });
    }

    if (body.method === 'tools/call') {
      const toolName = String(body.params?.name || '');
      const toolArgs = body.params?.arguments ?? {};
      const result = await executeMcpTool(toolName, toolArgs);
      return NextResponse.json({
        jsonrpc: '2.0',
        id: reqId,
        result: {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2),
            },
          ],
          structuredContent: result,
        },
      });
    }

    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: reqId,
        error: { code: -32601, message: `Method not found: ${body.method}` },
      },
      { status: 404 }
    );
  } catch (err) {
    const message = sanitizeSecrets(err instanceof Error ? err.message : 'MCP execution error');
    return NextResponse.json(
      {
        jsonrpc: '2.0',
        id: reqId,
        error: { code: -32603, message },
      },
      { status: 500 }
    );
  }
}
