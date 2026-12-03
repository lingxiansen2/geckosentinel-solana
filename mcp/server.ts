import fs from 'node:fs';
import path from 'node:path';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  dueDiligenceSchema,
  executeMcpTool,
  preTradeGuardSchema,
  scoutPoolsSchema,
  verifyEvidenceSchema,
} from '../src/lib/mcp/tools';

function loadEnvFileIfNeeded() {
  if (process.env.COINGECKO_API_KEY) return;
  for (const fname of ['.env.local', '.env']) {
    const p = path.resolve(process.cwd(), fname);
    if (!fs.existsSync(p)) continue;
    const text = fs.readFileSync(p, 'utf8');
    for (const line of text.split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)\s*$/);
      if (!m) continue;
      const key = m[1];
      const val = m[2].replace(/^["']|["']$/g, '').trim();
      if (!process.env[key] && val) {
        process.env[key] = val;
      }
    }
  }
}

loadEnvFileIfNeeded();

const server = new McpServer({
  name: 'geckosentinel-solana',
  version: '1.0.0',
});

server.registerTool(
  'solana_token_due_diligence',
  {
    title: 'Solana Token Due-Diligence Agent',
    description:
      'Runs an autonomous multi-step Solana token due-diligence memo backed by CoinGecko, Solana Mainnet RPC, and Jupiter v1 with SHA-256 evidence receipts.',
    inputSchema: dueDiligenceSchema.shape,
  },
  async (args) => {
    const result = await executeMcpTool('solana_token_due_diligence', args);
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.registerTool(
  'solana_scout_pools',
  {
    title: 'Autonomous Solana Pool Scout',
    description:
      'Scans live CoinGecko Solana trending/new pools, audits all mints via batched Solana Mainnet RPC, and emits PASS/WATCH/REJECT verdicts.',
    inputSchema: scoutPoolsSchema.shape,
  },
  async (args) => {
    const result = await executeMcpTool('solana_scout_pools', args);
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.registerTool(
  'solana_pretrade_price_guard',
  {
    title: 'Pre-Trade Price-Check Guard',
    description:
      'Compares Jupiter v1 swap quote against CoinGecko spot benchmark and Solana RPC mint/freeze authorities, returning ALLOW, WARN, or BLOCK.',
    inputSchema: preTradeGuardSchema.shape,
  },
  async (args) => {
    const result = await executeMcpTool('solana_pretrade_price_guard', args);
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  }
);

server.registerTool(
  'solana_verify_evidence',
  {
    title: 'Solana Mint & CoinGecko Cross-Verifier',
    description:
      'Cross-verifies CoinGecko token metadata against live Solana Mainnet RPC getAccountInfo(jsonParsed) with SHA-256 evidence receipts.',
    inputSchema: verifyEvidenceSchema.shape,
  },
  async (args) => {
    const result = await executeMcpTool('solana_verify_evidence', args);
    return {
      content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
    };
  }
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('GeckoSentinel MCP Server running on stdio');
}

main().catch((err) => {
  console.error('GeckoSentinel MCP fatal error:', err instanceof Error ? err.message : err);
  process.exit(1);
});
