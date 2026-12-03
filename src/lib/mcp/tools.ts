import { z } from 'zod';
import {
  runDueDiligenceAgent,
  runPoolScoutAgent,
  runPreTradeGuardAgent,
  runVerifyEvidenceTool,
} from '../agent/engine';

export const dueDiligenceSchema = z.object({
  query: z.string().min(1).describe('Solana token ticker (e.g. JUP, BONK) or SPL mint address'),
});

export const scoutPoolsSchema = z.object({
  mode: z.enum(['mixed', 'new', 'trending']).optional().default('mixed'),
  limit: z.number().int().min(3).max(10).optional().default(8),
  minTvlUsd: z.number().min(0).optional().default(25000),
  maxTop10Pct: z.number().min(1).max(100).optional().default(75),
  minGtScore: z.number().min(0).max(100).optional().default(55),
  rejectMintAuthority: z.boolean().optional().default(true),
  rejectFreezeAuthority: z.boolean().optional().default(true),
});

export const preTradeGuardSchema = z.object({
  query: z.string().min(1).describe('Solana token ticker or SPL mint address'),
  amountUsd: z.number().min(10).max(10_000_000).optional().default(1000),
  intentText: z
    .string()
    .max(1000)
    .optional()
    .describe('Optional untrusted caller agent instruction screened for prompt-injection / policy overrides'),
  maxDeviationBps: z.number().min(1).max(5000).optional().default(150),
  maxPriceImpactPct: z.number().min(0.01).max(50).optional().default(1.5),
  minPoolTvlUsd: z.number().min(0).optional().default(50000),
  requireRevokedAuthorities: z.boolean().optional().default(true),
});

export const verifyEvidenceSchema = z.object({
  mint: z.string().min(1).describe('Solana SPL mint address or canonical symbol'),
});

export interface McpToolDefinition {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOL_DEFINITIONS: McpToolDefinition[] = [
  {
    name: 'solana_token_due_diligence',
    title: 'Solana Token Due-Diligence Agent',
    description:
      'Runs a 7-step autonomous due-diligence pipeline combining CoinGecko on-chain data, holder concentration, Solana Mainnet RPC mint/freeze verification, sector peers, and Jupiter $1K route sanity with SHA-256 evidence receipts.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Solana token ticker (e.g. JUP, BONK) or SPL mint address',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'solana_scout_pools',
    title: 'Autonomous Solana Pool Scout',
    description:
      'Scans live CoinGecko trending & new Solana DEX pools, audits all mints via batched Solana Mainnet RPC getMultipleAccounts, and classifies each pool as PASS, WATCH, or REJECT under configurable risk rules.',
    inputSchema: {
      type: 'object',
      properties: {
        mode: { type: 'string', enum: ['mixed', 'new', 'trending'], default: 'mixed' },
        limit: { type: 'number', minimum: 3, maximum: 10, default: 8 },
        minTvlUsd: { type: 'number', default: 25000 },
        maxTop10Pct: { type: 'number', default: 75 },
        minGtScore: { type: 'number', default: 55 },
        rejectMintAuthority: { type: 'boolean', default: true },
        rejectFreezeAuthority: { type: 'boolean', default: true },
      },
    },
  },
  {
    name: 'solana_pretrade_price_guard',
    title: 'Pre-Trade Price-Check Guard',
    description:
      'Benchmarks a live Jupiter v1 swap quote against CoinGecko spot reference price, pool TVL depth, and Solana Mainnet RPC mint/freeze authorities, returning ALLOW, WARN, or BLOCK.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Solana token ticker or SPL mint address' },
        amountUsd: { type: 'number', default: 1000 },
        intentText: {
          type: 'string',
          description: 'Optional caller instruction text screened fail-closed for prompt injection or policy override',
        },
        maxDeviationBps: { type: 'number', default: 150 },
        maxPriceImpactPct: { type: 'number', default: 1.5 },
        minPoolTvlUsd: { type: 'number', default: 50000 },
        requireRevokedAuthorities: { type: 'boolean', default: true },
      },
      required: ['query'],
    },
  },
  {
    name: 'solana_verify_evidence',
    title: 'Solana Mint & CoinGecko Cross-Verifier',
    description:
      'Cross-checks CoinGecko token security metadata against live Solana Mainnet RPC getAccountInfo(jsonParsed) and returns cryptographic SHA-256 evidence receipts.',
    inputSchema: {
      type: 'object',
      properties: {
        mint: { type: 'string', description: 'Solana SPL mint address or symbol' },
      },
      required: ['mint'],
    },
  },
];

export async function executeMcpTool(name: string, rawArgs: unknown): Promise<unknown> {
  const args = (rawArgs && typeof rawArgs === 'object' ? rawArgs : {}) as Record<string, unknown>;

  switch (name) {
    case 'solana_token_due_diligence': {
      const parsed = dueDiligenceSchema.parse(args);
      return await runDueDiligenceAgent(parsed.query);
    }
    case 'solana_scout_pools': {
      const parsed = scoutPoolsSchema.parse(args);
      return await runPoolScoutAgent({
        mode: parsed.mode,
        limit: parsed.limit,
        policy: {
          minTvlUsd: parsed.minTvlUsd,
          maxTop10Pct: parsed.maxTop10Pct,
          minGtScore: parsed.minGtScore,
          rejectMintAuthority: parsed.rejectMintAuthority,
          rejectFreezeAuthority: parsed.rejectFreezeAuthority,
        },
      });
    }
    case 'solana_pretrade_price_guard': {
      const parsed = preTradeGuardSchema.parse(args);
      return await runPreTradeGuardAgent({
        query: parsed.query,
        amountUsd: parsed.amountUsd,
        intentText: parsed.intentText,
        policy: {
          maxDeviationBps: parsed.maxDeviationBps,
          maxPriceImpactPct: parsed.maxPriceImpactPct,
          minPoolTvlUsd: parsed.minPoolTvlUsd,
          requireRevokedAuthorities: parsed.requireRevokedAuthorities,
        },
      });
    }
    case 'solana_verify_evidence': {
      const parsed = verifyEvidenceSchema.parse(args);
      return await runVerifyEvidenceTool(parsed.mint);
    }
    default:
      throw new Error(`Unknown MCP tool: ${name}`);
  }
}
