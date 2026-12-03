import { fetchJsonWithMeta, type EvidenceCollector } from './http';
import type { JupiterQuoteSummary, JupiterRouteHop, OnChainMintVerification } from './types';

const SPL_TOKEN_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const SOL_MINT = 'So11111111111111111111111111111111111111112';

function getRpcUrl(): string {
  return process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com';
}

export function isValidSolanaAddress(value: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value.trim());
}

interface ParsedAccountValue {
  owner?: string;
  data?: {
    program?: string;
    parsed?: {
      type?: string;
      info?: {
        decimals?: number;
        supply?: string;
        isInitialized?: boolean;
        mintAuthority?: string | null;
        freezeAuthority?: string | null;
        extensions?: Array<{ extension?: string; state?: unknown }>;
      };
    };
  };
}

function parseMintAccount(mint: string, value: ParsedAccountValue | null): OnChainMintVerification {
  if (!value || !value.data?.parsed?.info) {
    return {
      rpcVerified: false,
      mint,
      tokenStandard: 'Unknown',
      programOwner: value?.owner ?? null,
      mintAuthority: null,
      freezeAuthority: null,
      decimals: null,
      supplyRaw: null,
      isInitialized: null,
      extensions: [],
      hasPermanentDelegate: false,
      error: 'Mint account not found or not spl-token parsed',
    };
  }

  const owner = value.owner || null;
  const tokenStandard: OnChainMintVerification['tokenStandard'] =
    owner === TOKEN_2022_PROGRAM
      ? 'Token-2022'
      : owner === SPL_TOKEN_PROGRAM
        ? 'SPL Token'
        : 'Unknown';

  const info = value.data.parsed.info;
  const extNames = Array.isArray(info.extensions)
    ? info.extensions.map((e) => String(e.extension || '')).filter(Boolean)
    : [];

  return {
    rpcVerified: true,
    mint,
    tokenStandard,
    programOwner: owner,
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    decimals: typeof info.decimals === 'number' ? info.decimals : null,
    supplyRaw: info.supply ? String(info.supply) : null,
    isInitialized: typeof info.isInitialized === 'boolean' ? info.isInitialized : null,
    extensions: extNames,
    hasPermanentDelegate: extNames.some((n) => /permanentdelegate/i.test(n)),
  };
}

export async function inspectMintOnChain(
  mint: string,
  collector: EvidenceCollector
): Promise<{ verification: OnChainMintVerification; evidenceId: string | null }> {
  const rpcUrl = getRpcUrl();
  try {
    const meta = await fetchJsonWithMeta<{
      result?: { value?: ParsedAccountValue | null };
      error?: { message?: string };
    }>(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getAccountInfo',
        params: [mint, { encoding: 'jsonParsed' }],
      }),
      ttlMs: 60_000,
      cacheKey: `rpc:getAccountInfo:${mint}`,
    });

    if (meta.data.error) {
      return {
        verification: {
          rpcVerified: false,
          mint,
          tokenStandard: 'Unknown',
          programOwner: null,
          mintAuthority: null,
          freezeAuthority: null,
          decimals: null,
          supplyRaw: null,
          isInitialized: null,
          extensions: [],
          hasPermanentDelegate: false,
          error: meta.data.error.message || 'Solana RPC error',
        },
        evidenceId: null,
      };
    }

    const parsed = parseMintAccount(mint, meta.data.result?.value ?? null);
    const evidenceId = collector.add({
      tool: 'solana_rpc.getAccountInfo',
      source: 'Solana Mainnet RPC',
      endpoint: `${meta.sanitizedUrl} (getAccountInfo)`,
      httpStatus: meta.status,
      fetchedAt: meta.fetchedAt,
      latencyMs: meta.latencyMs,
      sha256: meta.sha256,
      cached: meta.cached,
      summary: parsed.rpcVerified
        ? `${parsed.tokenStandard} · MintAuth=${parsed.mintAuthority ? 'ACTIVE' : 'REVOKED'} · FreezeAuth=${parsed.freezeAuthority ? 'ACTIVE' : 'REVOKED'}`
        : `RPC lookup incomplete: ${parsed.error}`,
      rawSnippet: parsed,
    });

    return { verification: parsed, evidenceId };
  } catch (err) {
    return {
      verification: {
        rpcVerified: false,
        mint,
        tokenStandard: 'Unknown',
        programOwner: null,
        mintAuthority: null,
        freezeAuthority: null,
        decimals: null,
        supplyRaw: null,
        isInitialized: null,
        extensions: [],
        hasPermanentDelegate: false,
        error: err instanceof Error ? err.message : 'Solana RPC unreachable',
      },
      evidenceId: null,
    };
  }
}

export async function inspectMultipleMintsOnChain(
  mints: string[],
  collector: EvidenceCollector
): Promise<{ map: Map<string, OnChainMintVerification>; evidenceId: string | null }> {
  const unique = Array.from(new Set(mints.filter(isValidSolanaAddress)));
  const map = new Map<string, OnChainMintVerification>();
  if (unique.length === 0) return { map, evidenceId: null };

  const rpcUrl = getRpcUrl();
  try {
    const meta = await fetchJsonWithMeta<{
      result?: { value?: Array<ParsedAccountValue | null> };
      error?: { message?: string };
    }>(rpcUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'getMultipleAccounts',
        params: [unique, { encoding: 'jsonParsed' }],
      }),
      ttlMs: 60_000,
      cacheKey: `rpc:getMultipleAccounts:${unique.join(',')}`,
    });

    const values = meta.data.result?.value ?? [];
    unique.forEach((mint, idx) => {
      map.set(mint, parseMintAccount(mint, values[idx] ?? null));
    });

    const verifiedCount = Array.from(map.values()).filter((v) => v.rpcVerified).length;
    const evidenceId = collector.add({
      tool: 'solana_rpc.getMultipleAccounts',
      source: 'Solana Mainnet RPC',
      endpoint: `${meta.sanitizedUrl} (getMultipleAccounts × ${unique.length})`,
      httpStatus: meta.status,
      fetchedAt: meta.fetchedAt,
      latencyMs: meta.latencyMs,
      sha256: meta.sha256,
      cached: meta.cached,
      summary: `Batch-verified ${verifiedCount}/${unique.length} SPL/Token-2022 mint accounts on Solana Mainnet`,
      rawSnippet: Array.from(map.values()).map((v) => ({
        mint: v.mint,
        standard: v.tokenStandard,
        mintAuthority: v.mintAuthority,
        freezeAuthority: v.freezeAuthority,
        extensions: v.extensions,
      })),
    });

    return { map, evidenceId };
  } catch {
    return { map, evidenceId: null };
  }
}

export async function fetchJupiterQuoteForUsd(
  params: {
    outputMint: string;
    outputSymbol: string;
    outputDecimals: number;
    amountUsd: number;
    slippageBps?: number;
    solPriceUsd?: number | null;
  },
  collector: EvidenceCollector
): Promise<{ quote: JupiterQuoteSummary; evidenceId: string | null }> {
  const slippageBps = params.slippageBps ?? 100;
  const targetIsUsdc = params.outputMint === USDC_MINT;

  // If evaluating USDC itself, quote SOL -> USDC; otherwise quote USDC -> targetMint
  let inputMint = USDC_MINT;
  let inputSymbol = 'USDC';
  let inAmountRaw = Math.max(1_000_000, Math.round(params.amountUsd * 1_000_000));

  if (targetIsUsdc) {
    const solUsd = params.solPriceUsd && params.solPriceUsd > 0 ? params.solPriceUsd : 150;
    inputMint = SOL_MINT;
    inputSymbol = 'SOL';
    inAmountRaw = Math.max(1_000_000, Math.round((params.amountUsd / solUsd) * 1e9));
  }

  const url = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${params.outputMint}&amount=${inAmountRaw}&slippageBps=${slippageBps}`;

  try {
    const meta = await fetchJsonWithMeta<{
      inAmount?: string;
      outAmount?: string;
      priceImpactPct?: string;
      swapUsdValue?: string;
      routePlan?: Array<{
        percent?: number;
        swapInfo?: {
          label?: string;
          inputMint?: string;
          outputMint?: string;
        };
      }>;
    }>(url, { ttlMs: 15_000 });

    const outAmountNum = Number(meta.data.outAmount || 0);
    const outTokens = outAmountNum / Math.pow(10, params.outputDecimals);
    const swapUsd = Number(meta.data.swapUsdValue || params.amountUsd);
    const effectiveInputUsd = targetIsUsdc ? swapUsd : params.amountUsd;
    const effectivePriceUsd = outTokens > 0 ? effectiveInputUsd / outTokens : null;
    const priceImpactPct =
      meta.data.priceImpactPct !== undefined ? Math.abs(Number(meta.data.priceImpactPct)) * 100 : null;

    const routeHops: JupiterRouteHop[] = (meta.data.routePlan || []).map((r) => ({
      label: String(r.swapInfo?.label || 'DEX'),
      percent: Number(r.percent ?? 100),
      inputMint: String(r.swapInfo?.inputMint || ''),
      outputMint: String(r.swapInfo?.outputMint || ''),
    }));

    const summary: JupiterQuoteSummary = {
      routable: outAmountNum > 0,
      inputMint,
      outputMint: params.outputMint,
      inputSymbol,
      outputSymbol: params.outputSymbol,
      inAmountRaw: String(meta.data.inAmount || inAmountRaw),
      outAmountRaw: String(meta.data.outAmount || '0'),
      amountUsd: params.amountUsd,
      effectivePriceUsd,
      priceImpactPct,
      slippageBps,
      routeHops,
    };

    const evidenceId = collector.add({
      tool: 'jupiter.quote_v1',
      source: 'Jupiter Swap v1',
      endpoint: meta.sanitizedUrl,
      httpStatus: meta.status,
      fetchedAt: meta.fetchedAt,
      latencyMs: meta.latencyMs,
      sha256: meta.sha256,
      cached: meta.cached,
      summary: `Quoted $${params.amountUsd.toLocaleString()} ${inputSymbol}→${params.outputSymbol} via ${routeHops.map((h) => h.label).join(' → ') || 'Direct'} (Impact ${priceImpactPct !== null ? priceImpactPct.toFixed(3) : '0.000'}%)`,
      rawSnippet: {
        inAmount: summary.inAmountRaw,
        outAmount: summary.outAmountRaw,
        effectivePriceUsd: summary.effectivePriceUsd,
        priceImpactPct: summary.priceImpactPct,
        routeHops,
      },
    });

    return { quote: summary, evidenceId };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Jupiter route lookup failed';
    const isNoRoute = /COULD_NOT_FIND_ANY_ROUTE|NO_ROUTES|HTTP 400|HTTP 404/i.test(message);

    const evidenceId = collector.add({
      tool: 'jupiter.quote_v1',
      source: 'Jupiter Swap v1',
      endpoint: url,
      httpStatus: isNoRoute ? 400 : 503,
      fetchedAt: new Date().toISOString(),
      latencyMs: 0,
      sha256: 'no-route',
      summary: isNoRoute
        ? `Jupiter returned NO_ROUTE for $${params.amountUsd.toLocaleString()} ${inputSymbol}→${params.outputSymbol}`
        : `Jupiter quote error: ${message.slice(0, 120)}`,
      rawSnippet: {
        routable: false,
        errorCode: isNoRoute ? 'NO_JUPITER_ROUTE' : 'JUPITER_UNAVAILABLE',
        message: message.slice(0, 200),
      },
    });

    return {
      quote: {
        routable: false,
        inputMint,
        outputMint: params.outputMint,
        inputSymbol,
        outputSymbol: params.outputSymbol,
        inAmountRaw: String(inAmountRaw),
        outAmountRaw: '0',
        amountUsd: params.amountUsd,
        effectivePriceUsd: null,
        priceImpactPct: null,
        slippageBps,
        routeHops: [],
        errorCode: isNoRoute ? 'NO_JUPITER_ROUTE' : 'JUPITER_UNAVAILABLE',
        errorMessage: message.slice(0, 200),
      },
      evidenceId,
    };
  }
}
