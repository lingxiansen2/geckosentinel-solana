import { fetchJsonWithMeta, type EvidenceCollector, type FetchMetaResult } from './http';
import type {
  EvidenceSource,
  HolderEntry,
  PeerComparison,
  PoolSnapshot,
  TradeFlowSummary,
} from './types';

const SOLANA_MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export const CANONICAL_SOLANA_TOKENS: Record<
  string,
  { mint: string; symbol: string; name: string; decimals: number }
> = {
  SOL: {
    mint: 'So11111111111111111111111111111111111111112',
    symbol: 'SOL',
    name: 'Wrapped SOL',
    decimals: 9,
  },
  WSOL: {
    mint: 'So11111111111111111111111111111111111111112',
    symbol: 'SOL',
    name: 'Wrapped SOL',
    decimals: 9,
  },
  USDC: {
    mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    symbol: 'USDC',
    name: 'USD Coin',
    decimals: 6,
  },
  USDT: {
    mint: 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    symbol: 'USDT',
    name: 'Tether USD',
    decimals: 6,
  },
  JUP: {
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    symbol: 'JUP',
    name: 'Jupiter',
    decimals: 6,
  },
  BONK: {
    mint: 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    symbol: 'BONK',
    name: 'Bonk',
    decimals: 5,
  },
  WIF: {
    mint: 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    symbol: 'WIF',
    name: 'dogwifhat',
    decimals: 6,
  },
  PYTH: {
    mint: 'HZ1JovNiVvGrGNiiYvEozEVgZ58xaU3RKwX8eACQBCt3',
    symbol: 'PYTH',
    name: 'Pyth Network',
    decimals: 6,
  },
  RAY: {
    mint: '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    symbol: 'RAY',
    name: 'Raydium',
    decimals: 6,
  },
  JTO: {
    mint: 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
    symbol: 'JTO',
    name: 'JITO',
    decimals: 9,
  },
  POPCAT: {
    mint: '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr',
    symbol: 'POPCAT',
    name: 'Popcat',
    decimals: 9,
  },
  ORCA: {
    mint: 'orcaEKTdK7LKz57vaAYr9QeNsVEPfiu6QeMU1kektZE',
    symbol: 'ORCA',
    name: 'Orca',
    decimals: 6,
  },
  KMNO: {
    mint: 'KMNo3nJsBXfcpJTVhZcXLW7RmTwTt4GVFE7suUBo9sS',
    symbol: 'KMNO',
    name: 'Kamino',
    decimals: 6,
  },
  DRIFT: {
    mint: 'DriFtupJYLTosbwoN8koMbEYSx54aFAVLddWsbksjwg7',
    symbol: 'DRIFT',
    name: 'Drift Protocol',
    decimals: 6,
  },
  FARTCOIN: {
    mint: '9BB6NFEcjBCtnNLFko2FqVQBq8HHM13kCyYcdQbgpump',
    symbol: 'FARTCOIN',
    name: 'Fartcoin',
    decimals: 6,
  },
  RENDER: {
    mint: 'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof',
    symbol: 'RENDER',
    name: 'Render Token',
    decimals: 8,
  },
};

const STABLECOIN_IDS = new Set([
  'tether',
  'usd-coin',
  'paypal-usd',
  'first-digital-usd',
  'ethena-usde',
  'dai',
  'usds',
  'usd1-wlfi',
  'sky-dollar',
]);

const GENERIC_CATEGORIES = new Set([
  'Solana Ecosystem',
  'Made in USA',
  'GMCI Index',
  'GMCI DeFi Index',
  'GMCI 30 Index',
  'FTX Holdings',
  'Multicoin Capital Portfolio',
  'Alameda Research Portfolio',
  'Coinbase Ventures Portfolio',
]);

export function getCoinGeckoMode(): {
  mode: 'pro' | 'demo' | 'public';
  keyConfigured: boolean;
} {
  const key = process.env.COINGECKO_API_KEY?.trim() || '';
  const plan = (process.env.COINGECKO_API_PLAN?.trim() || 'pro').toLowerCase();
  if (!key) {
    return { mode: 'public', keyConfigured: false };
  }
  if (plan === 'demo') {
    return { mode: 'demo', keyConfigured: true };
  }
  return { mode: 'pro', keyConfigured: true };
}

function getCoreConfig(): {
  baseUrl: string;
  headers: Record<string, string>;
  source: EvidenceSource;
} {
  const key = process.env.COINGECKO_API_KEY?.trim() || '';
  const { mode } = getCoinGeckoMode();
  if (mode === 'pro' && key) {
    return {
      baseUrl: 'https://pro-api.coingecko.com/api/v3',
      headers: { 'x-cg-pro-api-key': key },
      source: 'CoinGecko Pro API',
    };
  }
  if (mode === 'demo' && key) {
    return {
      baseUrl: 'https://api.coingecko.com/api/v3',
      headers: { 'x-cg-demo-api-key': key },
      source: 'CoinGecko Public API',
    };
  }
  return {
    baseUrl: 'https://api.coingecko.com/api/v3',
    headers: {},
    source: 'CoinGecko Public API',
  };
}

function getOnchainConfig(): {
  baseUrl: string;
  headers: Record<string, string>;
  source: EvidenceSource;
  isPro: boolean;
} {
  const key = process.env.COINGECKO_API_KEY?.trim() || '';
  const { mode } = getCoinGeckoMode();
  if (mode === 'pro' && key) {
    return {
      baseUrl: 'https://pro-api.coingecko.com/api/v3/onchain',
      headers: { 'x-cg-pro-api-key': key },
      source: 'CoinGecko Pro API',
      isPro: true,
    };
  }
  return {
    baseUrl: 'https://api.geckoterminal.com/api/v2',
    headers: {},
    source: 'GeckoTerminal Public API',
    isPro: false,
  };
}

function toNum(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

interface RawPoolItem {
  id: string;
  type: string;
  attributes: Record<string, unknown>;
  relationships?: {
    base_token?: { data?: { id?: string } };
    quote_token?: { data?: { id?: string } };
    dex?: { data?: { id?: string } };
  };
}

interface RawIncludedItem {
  id: string;
  type: string;
  attributes: Record<string, unknown>;
}

function parseIncludedMap(included?: RawIncludedItem[]): Map<string, RawIncludedItem> {
  const map = new Map<string, RawIncludedItem>();
  for (const item of included ?? []) {
    map.set(`${item.type}:${item.id}`, item);
  }
  return map;
}

function normalizePool(
  pool: RawPoolItem,
  includedMap: Map<string, RawIncludedItem>,
  targetMint?: string
): PoolSnapshot {
  const attrs = pool.attributes || {};
  const baseId = pool.relationships?.base_token?.data?.id || '';
  const quoteId = pool.relationships?.quote_token?.data?.id || '';
  const dexId = pool.relationships?.dex?.data?.id || '';

  const baseInc = includedMap.get(`token:${baseId}`);
  const quoteInc = includedMap.get(`token:${quoteId}`);
  const dexInc = includedMap.get(`dex:${dexId}`);

  const poolName = String(attrs.name || 'Unknown Pool');
  const [nameBase, nameQuote] = poolName.split('/').map((s) => s.trim());

  const txH24 = (attrs.transactions as Record<string, Record<string, unknown>> | undefined)?.h24;
  const volUsd = (attrs.volume_usd as Record<string, unknown> | undefined)?.h24;
  const pct24 = (attrs.price_change_percentage as Record<string, unknown> | undefined)?.h24;

  const baseAddr = String(baseInc?.attributes?.address || baseId.replace(/^solana_/, ''));
  const quoteAddr = String(quoteInc?.attributes?.address || quoteId.replace(/^solana_/, ''));

  // For token-scoped queries, prefer CoinGecko's token_price_usd or match quote_token_price_usd when reversed
  let priceUsd = toNum(attrs.base_token_price_usd);
  if (targetMint) {
    const tokenSpecific = toNum(attrs.token_price_usd);
    if (tokenSpecific !== null) {
      priceUsd = tokenSpecific;
    } else if (quoteAddr === targetMint) {
      priceUsd = toNum(attrs.quote_token_price_usd);
    }
  }

  return {
    address: String(attrs.address || pool.id.replace(/^solana_/, '')),
    name: poolName,
    dex: String(dexInc?.attributes?.name || dexId || 'Solana DEX'),
    baseTokenAddress: baseAddr,
    baseTokenSymbol: String(baseInc?.attributes?.symbol || nameBase || 'TOKEN'),
    quoteTokenSymbol: String(quoteInc?.attributes?.symbol || nameQuote || 'QUOTE'),
    priceUsd,
    tvlUsd: toNum(attrs.reserve_in_usd),
    volume24hUsd: toNum(volUsd),
    priceChange24hPct: toNum(pct24),
    fdvUsd: toNum(attrs.fdv_usd),
    marketCapUsd: toNum(attrs.market_cap_usd),
    poolCreatedAt: attrs.pool_created_at ? String(attrs.pool_created_at) : null,
    buys24h: toNum(txH24?.buys) ?? 0,
    sells24h: toNum(txH24?.sells) ?? 0,
    uniqueTraders24h: toNum(txH24?.unique_traders) ?? 0,
  };
}

async function fetchOnchainWithFallback<T>(
  proPath: string,
  gtPath: string,
  ttlMs: number
): Promise<{ meta: FetchMetaResult<T>; source: EvidenceSource }> {
  const cfg = getOnchainConfig();
  if (cfg.isPro) {
    try {
      const meta = await fetchJsonWithMeta<T>(`${cfg.baseUrl}${proPath}`, {
        headers: cfg.headers,
        ttlMs,
      });
      return { meta, source: cfg.source };
    } catch (err) {
      // Fallback to public GeckoTerminal v2 only when Pro returns rate limit or auth error
      const status = (err as { status?: number })?.status;
      if (status !== 404 && status !== 400) {
        const meta = await fetchJsonWithMeta<T>(`https://api.geckoterminal.com/api/v2${gtPath}`, {
          ttlMs,
        });
        return { meta, source: 'GeckoTerminal Public API' };
      }
      throw err;
    }
  }
  const meta = await fetchJsonWithMeta<T>(`https://api.geckoterminal.com/api/v2${gtPath}`, {
    ttlMs,
  });
  return { meta, source: 'GeckoTerminal Public API' };
}

export async function resolveSolanaTokenQuery(
  rawQuery: string,
  collector: EvidenceCollector
): Promise<{
  mint: string;
  symbol: string;
  name: string;
  resolvedVia: string;
  evidenceId: string | null;
}> {
  const q = rawQuery.trim();
  if (SOLANA_MINT_RE.test(q)) {
    return {
      mint: q,
      symbol: q.slice(0, 6),
      name: 'SPL Mint',
      resolvedVia: 'Direct SPL Mint Address',
      evidenceId: null,
    };
  }

  const upper = q.toUpperCase().replace(/^\$/, '');
  const canonical = CANONICAL_SOLANA_TOKENS[upper];
  if (canonical) {
    return {
      mint: canonical.mint,
      symbol: canonical.symbol,
      name: canonical.name,
      resolvedVia: 'Canonical Solana Registry',
      evidenceId: null,
    };
  }

  const encoded = encodeURIComponent(q);
  const { meta, source } = await fetchOnchainWithFallback<{
    data: RawPoolItem[];
    included?: RawIncludedItem[];
  }>(
    `/search/pools?query=${encoded}&network=solana&include=base_token,quote_token,dex`,
    `/search/pools?query=${encoded}&network=solana&include=base_token,quote_token,dex`,
    60_000
  );

  const incMap = parseIncludedMap(meta.data.included);
  const candidates = (meta.data.data || [])
    .map((p) => normalizePool(p, incMap))
    .filter((p) => SOLANA_MINT_RE.test(p.baseTokenAddress));

  candidates.sort((a, b) => {
    const scoreA = (a.tvlUsd ?? 0) + (a.volume24hUsd ?? 0) * 0.5;
    const scoreB = (b.tvlUsd ?? 0) + (b.volume24hUsd ?? 0) * 0.5;
    return scoreB - scoreA;
  });

  const best = candidates[0];
  if (!best) {
    throw new Error(`No Solana token or liquidity pool found matching "${q}".`);
  }

  const evidenceId = collector.add({
    tool: 'coingecko.search_pools',
    source,
    endpoint: meta.sanitizedUrl,
    httpStatus: meta.status,
    fetchedAt: meta.fetchedAt,
    latencyMs: meta.latencyMs,
    sha256: meta.sha256,
    cached: meta.cached,
    summary: `Resolved "${q}" -> ${best.baseTokenSymbol} (${best.baseTokenAddress}) via highest-liquidity Solana pool ${best.name}`,
    rawSnippet: {
      query: q,
      selectedMint: best.baseTokenAddress,
      selectedSymbol: best.baseTokenSymbol,
      topPool: best.name,
      tvlUsd: best.tvlUsd,
      volume24hUsd: best.volume24hUsd,
    },
  });

  return {
    mint: best.baseTokenAddress,
    symbol: best.baseTokenSymbol,
    name: best.baseTokenSymbol,
    resolvedVia: `CoinGecko Pool Search (${best.name})`,
    evidenceId,
  };
}

export interface TokenDataBundle {
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
  imageUrl: string | null;
  coingeckoCoinId: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  totalReserveUsd: number | null;
  volume24hUsd: number | null;
  totalSupplyNormalized: number | null;
  topPools: PoolSnapshot[];
  evidenceId: string;
}

export async function fetchSolanaTokenData(
  mint: string,
  collector: EvidenceCollector
): Promise<TokenDataBundle> {
  const { meta, source } = await fetchOnchainWithFallback<{
    data: { attributes: Record<string, unknown> };
    included?: RawIncludedItem[];
  }>(
    `/networks/solana/tokens/${mint}?include=top_pools`,
    `/networks/solana/tokens/${mint}?include=top_pools`,
    30_000
  );

  const attrs = meta.data.data?.attributes || {};
  const incMap = parseIncludedMap(meta.data.included);
  const topPools: PoolSnapshot[] = [];
  for (const inc of meta.data.included ?? []) {
    if (inc.type === 'pool') {
      topPools.push(normalizePool(inc as unknown as RawPoolItem, incMap, mint));
    }
  }

  const vol24 = toNum((attrs.volume_usd as Record<string, unknown> | undefined)?.h24);
  const bundle: TokenDataBundle = {
    mint: String(attrs.address || mint),
    symbol: String(attrs.symbol || 'UNKNOWN'),
    name: String(attrs.name || 'Unknown Token'),
    decimals: toNum(attrs.decimals) ?? 6,
    imageUrl: attrs.image_url ? String(attrs.image_url) : null,
    coingeckoCoinId: attrs.coingecko_coin_id ? String(attrs.coingecko_coin_id) : null,
    priceUsd: toNum(attrs.price_usd),
    fdvUsd: toNum(attrs.fdv_usd),
    marketCapUsd: toNum(attrs.market_cap_usd),
    totalReserveUsd: toNum(attrs.total_reserve_in_usd),
    volume24hUsd: vol24,
    totalSupplyNormalized: toNum(attrs.normalized_total_supply),
    topPools,
    evidenceId: '',
  };

  bundle.evidenceId = collector.add({
    tool: 'coingecko.token_data',
    source,
    endpoint: meta.sanitizedUrl,
    httpStatus: meta.status,
    fetchedAt: meta.fetchedAt,
    latencyMs: meta.latencyMs,
    sha256: meta.sha256,
    cached: meta.cached,
    summary: `Spot $${bundle.priceUsd?.toPrecision(5) ?? 'N/A'}, TVL $${Math.round(bundle.totalReserveUsd ?? 0).toLocaleString()}, 24h Vol $${Math.round(bundle.volume24hUsd ?? 0).toLocaleString()}`,
    rawSnippet: {
      address: bundle.mint,
      symbol: bundle.symbol,
      price_usd: attrs.price_usd,
      market_cap_usd: attrs.market_cap_usd,
      fdv_usd: attrs.fdv_usd,
      total_reserve_in_usd: attrs.total_reserve_in_usd,
      volume_usd: attrs.volume_usd,
      coingecko_coin_id: attrs.coingecko_coin_id,
    },
  });

  return bundle;
}

export async function fetchSolanaTokenPools(
  mint: string,
  collector: EvidenceCollector
): Promise<{ pools: PoolSnapshot[]; evidenceId: string }> {
  const { meta, source } = await fetchOnchainWithFallback<{
    data: RawPoolItem[];
    included?: RawIncludedItem[];
  }>(
    `/networks/solana/tokens/${mint}/pools?include=base_token,quote_token,dex&page=1`,
    `/networks/solana/tokens/${mint}/pools?include=base_token,quote_token,dex&page=1`,
    30_000
  );

  const incMap = parseIncludedMap(meta.data.included);
  const pools = (meta.data.data || []).map((p) => normalizePool(p, incMap, mint));
  pools.sort((a, b) => (b.tvlUsd ?? 0) - (a.tvlUsd ?? 0));

  const evidenceId = collector.add({
    tool: 'coingecko.token_pools',
    source,
    endpoint: meta.sanitizedUrl,
    httpStatus: meta.status,
    fetchedAt: meta.fetchedAt,
    latencyMs: meta.latencyMs,
    sha256: meta.sha256,
    cached: meta.cached,
    summary: `Indexed ${pools.length} Solana DEX pools across ${new Set(pools.map((p) => p.dex)).size} venues`,
    rawSnippet: pools.slice(0, 6).map((p) => ({
      name: p.name,
      dex: p.dex,
      address: p.address,
      priceUsd: p.priceUsd,
      tvlUsd: p.tvlUsd,
      volume24hUsd: p.volume24hUsd,
    })),
  });

  return { pools, evidenceId };
}

export interface TokenInfoBundle {
  description: string | null;
  websites: string[];
  twitterHandle: string | null;
  discordUrl: string | null;
  telegramHandle: string | null;
  gtScore: number | null;
  gtScoreDetails: {
    pool: number | null;
    transaction: number | null;
    creation: number | null;
    info: number | null;
    holders: number | null;
  };
  gtVerified: boolean;
  holdersCount: number | null;
  distribution: {
    top10Pct: number | null;
    top11To20Pct: number | null;
    top21To40Pct: number | null;
    restPct: number | null;
  };
  mintAuthority: string | null;
  freezeAuthority: string | null;
  isHoneypot: string | null;
  developerHoldingPct: number | null;
  categories: string[];
  evidenceId: string;
}

export async function fetchSolanaTokenInfo(
  mint: string,
  collector: EvidenceCollector
): Promise<TokenInfoBundle> {
  const { meta, source } = await fetchOnchainWithFallback<{
    data: { attributes: Record<string, unknown> };
  }>(
    `/networks/solana/tokens/${mint}/info`,
    `/networks/solana/tokens/${mint}/info`,
    60_000
  );

  const a = meta.data.data?.attributes || {};
  const details = (a.gt_score_details as Record<string, unknown> | undefined) || {};
  const holders = (a.holders as Record<string, unknown> | undefined) || {};
  const dist = (holders.distribution_percentage as Record<string, unknown> | undefined) || {};

  const info: TokenInfoBundle = {
    description: a.description ? String(a.description).trim() : null,
    websites: Array.isArray(a.websites) ? a.websites.map(String).filter(Boolean) : [],
    twitterHandle: a.twitter_handle ? String(a.twitter_handle) : null,
    discordUrl: a.discord_url ? String(a.discord_url) : null,
    telegramHandle: a.telegram_handle ? String(a.telegram_handle) : null,
    gtScore: toNum(a.gt_score),
    gtScoreDetails: {
      pool: toNum(details.pool),
      transaction: toNum(details.transaction),
      creation: toNum(details.creation),
      info: toNum(details.info),
      holders: toNum(details.holders),
    },
    gtVerified: Boolean(a.gt_verified),
    holdersCount: toNum(holders.count),
    distribution: {
      top10Pct: toNum(dist.top_10),
      top11To20Pct: toNum(dist['11_20']),
      top21To40Pct: toNum(dist['21_40']),
      restPct: toNum(dist.rest),
    },
    mintAuthority: a.mint_authority !== undefined && a.mint_authority !== null ? String(a.mint_authority) : null,
    freezeAuthority:
      a.freeze_authority !== undefined && a.freeze_authority !== null ? String(a.freeze_authority) : null,
    isHoneypot: a.is_honeypot !== undefined && a.is_honeypot !== null ? String(a.is_honeypot) : null,
    developerHoldingPct: toNum(a.developer_holding_percentage),
    categories: Array.isArray(a.categories) ? a.categories.map(String) : [],
    evidenceId: '',
  };

  info.evidenceId = collector.add({
    tool: 'coingecko.token_info',
    source,
    endpoint: meta.sanitizedUrl,
    httpStatus: meta.status,
    fetchedAt: meta.fetchedAt,
    latencyMs: meta.latencyMs,
    sha256: meta.sha256,
    cached: meta.cached,
    summary: `GT Score ${info.gtScore !== null ? info.gtScore.toFixed(1) : 'Unrated'}, Holders ${info.holdersCount?.toLocaleString() ?? 'N/A'}, Top-10 ${info.distribution.top10Pct !== null ? `${info.distribution.top10Pct.toFixed(1)}%` : 'N/A'}`,
    rawSnippet: {
      gt_score: info.gtScore,
      gt_score_details: info.gtScoreDetails,
      holders: a.holders,
      mint_authority: a.mint_authority,
      freeze_authority: a.freeze_authority,
      is_honeypot: a.is_honeypot,
      developer_holding_percentage: a.developer_holding_percentage,
    },
  });

  return info;
}

export async function fetchSolanaTopHolders(
  mint: string,
  collector: EvidenceCollector
): Promise<{
  holders: HolderEntry[];
  note: string;
  evidenceId: string | null;
}> {
  const cfg = getOnchainConfig();
  if (!cfg.isPro) {
    return {
      holders: [],
      note: 'Top-holder wallet list requires CoinGecko Analyst/Pro API; distribution summary sourced from token info.',
      evidenceId: null,
    };
  }

  try {
    const meta = await fetchJsonWithMeta<{
      data?: { attributes?: { last_updated_at?: string; holders?: Array<Record<string, unknown>> } };
    }>(`${cfg.baseUrl}/networks/solana/tokens/${mint}/top_holders`, {
      headers: cfg.headers,
      ttlMs: 60_000,
    });

    const rawList = meta.data.data?.attributes?.holders ?? [];
    const holders: HolderEntry[] = rawList.slice(0, 10).map((h, idx) => ({
      rank: toNum(h.rank) ?? idx + 1,
      address: String(h.address || ''),
      label: h.label ? String(h.label) : null,
      amount: toNum(h.amount) ?? 0,
      percentage: toNum(h.percentage) ?? 0,
      valueUsd: toNum(h.value),
    }));

    const evidenceId = collector.add({
      tool: 'coingecko.top_holders',
      source: 'CoinGecko Pro API',
      endpoint: meta.sanitizedUrl,
      httpStatus: meta.status,
      fetchedAt: meta.fetchedAt,
      latencyMs: meta.latencyMs,
      sha256: meta.sha256,
      cached: meta.cached,
      summary: `Fetched top ${holders.length} on-chain holder wallets (Analyst Pro)`,
      rawSnippet: {
        last_updated_at: meta.data.data?.attributes?.last_updated_at,
        top_5: holders.slice(0, 5),
      },
    });

    return {
      holders,
      note: `Live Analyst Pro holder ledger (${holders.length} wallets)`,
      evidenceId,
    };
  } catch {
    return {
      holders: [],
      note: 'Holder wallet breakdown unavailable for this mint; distribution ratios retained from CoinGecko token info.',
      evidenceId: null,
    };
  }
}

export async function fetchSolanaOrderflow(
  mint: string,
  fallbackPoolAddress: string | undefined,
  collector: EvidenceCollector
): Promise<{ summary: TradeFlowSummary; evidenceId: string | null }> {
  const cfg = getOnchainConfig();
  try {
    const { meta, source } = cfg.isPro
      ? {
          meta: await fetchJsonWithMeta<{ data: Array<{ attributes: Record<string, unknown> }> }>(
            `${cfg.baseUrl}/networks/solana/tokens/${mint}/trades`,
            { headers: cfg.headers, ttlMs: 20_000 }
          ),
          source: 'CoinGecko Pro API' as EvidenceSource,
        }
      : fallbackPoolAddress
        ? {
            meta: await fetchJsonWithMeta<{ data: Array<{ attributes: Record<string, unknown> }> }>(
              `https://api.geckoterminal.com/api/v2/networks/solana/pools/${fallbackPoolAddress}/trades`,
              { ttlMs: 20_000 }
            ),
            source: 'GeckoTerminal Public API' as EvidenceSource,
          }
        : null as never;

    const trades = meta.data.data || [];
    let buys = 0;
    let sells = 0;
    let buyVol = 0;
    let sellVol = 0;
    let whaleTradesCount = 0;

    for (const t of trades) {
      const a = t.attributes || {};
      const kind = String(a.kind || '');
      const vol = toNum(a.volume_in_usd) ?? 0;
      if (vol >= 5000) whaleTradesCount += 1;
      if (kind === 'buy') {
        buys += 1;
        buyVol += vol;
      } else {
        sells += 1;
        sellVol += vol;
      }
    }

    const totalVol = buyVol + sellVol;
    const buyRatioPct = totalVol > 0 ? (buyVol / totalVol) * 100 : trades.length > 0 ? (buys / trades.length) * 100 : 50;

    const recentTx = trades.slice(0, 5).map((t) => ({
      txHash: String(t.attributes?.tx_hash || ''),
      kind: String(t.attributes?.kind || 'trade'),
      volumeUsd: toNum(t.attributes?.volume_in_usd) ?? 0,
      timestamp: String(t.attributes?.block_timestamp || ''),
    }));

    const evidenceId = collector.add({
      tool: 'coingecko.token_trades',
      source,
      endpoint: meta.sanitizedUrl,
      httpStatus: meta.status,
      fetchedAt: meta.fetchedAt,
      latencyMs: meta.latencyMs,
      sha256: meta.sha256,
      cached: meta.cached,
      summary: `${trades.length} recent swaps: ${buys} buys ($${Math.round(buyVol).toLocaleString()}) vs ${sells} sells ($${Math.round(sellVol).toLocaleString()})`,
      rawSnippet: {
        sampleCount: trades.length,
        buys,
        sells,
        buyVolumeUsd: Math.round(buyVol),
        sellVolumeUsd: Math.round(sellVol),
        whaleTradesCount,
        latestTx: recentTx.slice(0, 3),
      },
    });

    return {
      summary: {
        totalTrades: trades.length,
        buys,
        sells,
        buyVolumeUsd: buyVol,
        sellVolumeUsd: sellVol,
        buyRatioPct,
        whaleTradesCount,
        recentTx,
      },
      evidenceId,
    };
  } catch {
    return {
      summary: {
        totalTrades: 0,
        buys: 0,
        sells: 0,
        buyVolumeUsd: 0,
        sellVolumeUsd: 0,
        buyRatioPct: 50,
        whaleTradesCount: 0,
        recentTx: [],
      },
      evidenceId: null,
    };
  }
}

export async function fetchSolanaSimplePrices(
  mints: string[],
  collector: EvidenceCollector
): Promise<{
  prices: Record<
    string,
    { priceUsd: number | null; marketCapUsd: number | null; volume24hUsd: number | null; change24hPct: number | null }
  >;
  evidenceId: string;
}> {
  const joined = mints.join(',');
  const qs = `include_market_cap=true&include_24hr_vol=true&include_24hr_price_change=true`;
  const { meta, source } = await fetchOnchainWithFallback<{
    data: {
      attributes: {
        token_prices?: Record<string, string>;
        market_cap_usd?: Record<string, string | null>;
        h24_volume_usd?: Record<string, string | null>;
        h24_price_change_percentage?: Record<string, string | null>;
      };
    };
  }>(
    `/simple/networks/solana/token_price/${joined}?${qs}`,
    `/simple/networks/solana/token_price/${joined}?${qs}`,
    15_000
  );

  const a = meta.data.data?.attributes || {};
  const result: Record<
    string,
    { priceUsd: number | null; marketCapUsd: number | null; volume24hUsd: number | null; change24hPct: number | null }
  > = {};

  for (const m of mints) {
    result[m] = {
      priceUsd: toNum(a.token_prices?.[m]),
      marketCapUsd: toNum(a.market_cap_usd?.[m]),
      volume24hUsd: toNum(a.h24_volume_usd?.[m]),
      change24hPct: toNum(a.h24_price_change_percentage?.[m]),
    };
  }

  const evidenceId = collector.add({
    tool: 'coingecko.simple_token_price',
    source,
    endpoint: meta.sanitizedUrl,
    httpStatus: meta.status,
    fetchedAt: meta.fetchedAt,
    latencyMs: meta.latencyMs,
    sha256: meta.sha256,
    cached: meta.cached,
    summary: `Fetched CoinGecko on-chain benchmark price for ${mints.length} Solana mint(s)`,
    rawSnippet: result,
  });

  return { prices: result, evidenceId };
}

export async function fetchCoinMarketAndPeers(
  mint: string,
  collector: EvidenceCollector
): Promise<{
  coinId: string | null;
  categories: string[];
  marketCapRank: number | null;
  priceChange24hPct: number | null;
  selectedCategoryName: string | null;
  peers: PeerComparison[];
  evidenceIds: string[];
}> {
  const core = getCoreConfig();
  const evidenceIds: string[] = [];
  let coinId: string | null = null;
  let categories: string[] = [];
  let marketCapRank: number | null = null;
  let priceChange24hPct: number | null = null;

  try {
    const contractMeta = await fetchJsonWithMeta<{
      id?: string;
      categories?: string[];
      market_cap_rank?: number | null;
      market_data?: { price_change_percentage_24h?: number | null };
    }>(`${core.baseUrl}/coins/solana/contract/${mint}`, {
      headers: core.headers,
      ttlMs: 120_000,
    });

    coinId = contractMeta.data.id ?? null;
    categories = Array.isArray(contractMeta.data.categories) ? contractMeta.data.categories : [];
    marketCapRank = contractMeta.data.market_cap_rank ?? null;
    priceChange24hPct = toNum(contractMeta.data.market_data?.price_change_percentage_24h);

    evidenceIds.push(
      collector.add({
        tool: 'coingecko.coin_by_contract',
        source: core.source,
        endpoint: contractMeta.sanitizedUrl,
        httpStatus: contractMeta.status,
        fetchedAt: contractMeta.fetchedAt,
        latencyMs: contractMeta.latencyMs,
        sha256: contractMeta.sha256,
        cached: contractMeta.cached,
        summary: `CoinGecko catalog ${coinId || mint}: Rank #${marketCapRank ?? 'Unranked'}, ${categories.length} categories`,
        rawSnippet: {
          id: coinId,
          market_cap_rank: marketCapRank,
          categories: categories.slice(0, 6),
          price_change_percentage_24h: priceChange24hPct,
        },
      })
    );
  } catch {
    return {
      coinId: null,
      categories: [],
      marketCapRank: null,
      priceChange24hPct: null,
      selectedCategoryName: null,
      peers: [],
      evidenceIds,
    };
  }

  // Pick a specific sector category for peer comparison
  const specificCatName =
    categories.find((c) => !GENERIC_CATEGORIES.has(c)) || categories.find((c) => c === 'Solana Ecosystem') || null;

  if (!specificCatName) {
    return {
      coinId,
      categories,
      marketCapRank,
      priceChange24hPct,
      selectedCategoryName: null,
      peers: [],
      evidenceIds,
    };
  }

  try {
    const catListMeta = await fetchJsonWithMeta<Array<{ category_id: string; name: string }>>(
      `${core.baseUrl}/coins/categories/list`,
      { headers: core.headers, ttlMs: 6 * 3600_000 }
    );
    const matched = catListMeta.data.find(
      (c) => c.name.toLowerCase() === specificCatName.toLowerCase()
    );
    const categoryId = matched?.category_id || 'solana-ecosystem';

    const peersMeta = await fetchJsonWithMeta<Array<Record<string, unknown>>>(
      `${core.baseUrl}/coins/markets?vs_currency=usd&category=${encodeURIComponent(
        categoryId
      )}&order=market_cap_desc&per_page=14&page=1`,
      { headers: core.headers, ttlMs: 120_000 }
    );

    const targetIsStable = coinId ? STABLECOIN_IDS.has(coinId) : false;
    const peers: PeerComparison[] = peersMeta.data
      .filter((c) => {
        const id = String(c.id || '');
        if (!targetIsStable && STABLECOIN_IDS.has(id)) return false;
        return true;
      })
      .slice(0, 6)
      .map((c) => ({
        id: String(c.id || ''),
        symbol: String(c.symbol || '').toUpperCase(),
        name: String(c.name || ''),
        currentPriceUsd: toNum(c.current_price),
        marketCapUsd: toNum(c.market_cap),
        fdvUsd: toNum(c.fully_diluted_valuation),
        volume24hUsd: toNum(c.total_volume),
        priceChange24hPct: toNum(c.price_change_percentage_24h),
        marketCapRank: toNum(c.market_cap_rank),
      }));

    evidenceIds.push(
      collector.add({
        tool: 'coingecko.category_peers',
        source: core.source,
        endpoint: peersMeta.sanitizedUrl,
        httpStatus: peersMeta.status,
        fetchedAt: peersMeta.fetchedAt,
        latencyMs: peersMeta.latencyMs,
        sha256: peersMeta.sha256,
        cached: peersMeta.cached,
        summary: `Compared ${peers.length} sector peers in "${matched?.name || 'Solana Ecosystem'}"`,
        rawSnippet: peers.slice(0, 5),
      })
    );

    return {
      coinId,
      categories,
      marketCapRank,
      priceChange24hPct,
      selectedCategoryName: matched?.name || specificCatName,
      peers,
      evidenceIds,
    };
  } catch {
    return {
      coinId,
      categories,
      marketCapRank,
      priceChange24hPct,
      selectedCategoryName: specificCatName,
      peers: [],
      evidenceIds,
    };
  }
}

export async function fetchSolanaPoolFeeds(
  mode: 'mixed' | 'new' | 'trending',
  collector: EvidenceCollector
): Promise<{
  pools: Array<PoolSnapshot & { feedKind: 'trending' | 'new' }>;
  evidenceIds: string[];
}> {
  const evidenceIds: string[] = [];
  const combined: Array<PoolSnapshot & { feedKind: 'trending' | 'new' }> = [];

  const fetchTrending = async () => {
    const { meta, source } = await fetchOnchainWithFallback<{
      data: RawPoolItem[];
      included?: RawIncludedItem[];
    }>(
      `/networks/solana/trending_pools?include=base_token,quote_token,dex&duration=24h`,
      `/networks/solana/trending_pools?include=base_token,quote_token,dex&duration=24h`,
      30_000
    );
    const incMap = parseIncludedMap(meta.data.included);
    const items = (meta.data.data || []).map((p) => ({
      ...normalizePool(p, incMap),
      feedKind: 'trending' as const,
    }));
    evidenceIds.push(
      collector.add({
        tool: 'coingecko.trending_pools',
        source,
        endpoint: meta.sanitizedUrl,
        httpStatus: meta.status,
        fetchedAt: meta.fetchedAt,
        latencyMs: meta.latencyMs,
        sha256: meta.sha256,
        cached: meta.cached,
        summary: `Scanned ${items.length} trending Solana pools (24h)`,
        rawSnippet: items.slice(0, 5).map((p) => ({
          name: p.name,
          dex: p.dex,
          tvlUsd: p.tvlUsd,
          volume24hUsd: p.volume24hUsd,
        })),
      })
    );
    return items;
  };

  const fetchNew = async () => {
    const { meta, source } = await fetchOnchainWithFallback<{
      data: RawPoolItem[];
      included?: RawIncludedItem[];
    }>(
      `/networks/solana/new_pools?include=base_token,quote_token,dex`,
      `/networks/solana/new_pools?include=base_token,quote_token,dex`,
      20_000
    );
    const incMap = parseIncludedMap(meta.data.included);
    const items = (meta.data.data || []).map((p) => ({
      ...normalizePool(p, incMap),
      feedKind: 'new' as const,
    }));
    evidenceIds.push(
      collector.add({
        tool: 'coingecko.new_pools',
        source,
        endpoint: meta.sanitizedUrl,
        httpStatus: meta.status,
        fetchedAt: meta.fetchedAt,
        latencyMs: meta.latencyMs,
        sha256: meta.sha256,
        cached: meta.cached,
        summary: `Scanned ${items.length} newly deployed Solana pools`,
        rawSnippet: items.slice(0, 5).map((p) => ({
          name: p.name,
          dex: p.dex,
          poolCreatedAt: p.poolCreatedAt,
          volume24hUsd: p.volume24hUsd,
        })),
      })
    );
    return items;
  };

  if (mode === 'trending') {
    combined.push(...(await fetchTrending()));
  } else if (mode === 'new') {
    combined.push(...(await fetchNew()));
  } else {
    const [trending, newest] = await Promise.all([fetchTrending(), fetchNew()]);
    // Interleave trending and active new pools so mixed scout evaluates both established & fresh pools
    const activeNew = newest.filter((p) => (p.volume24hUsd ?? 0) > 0 || p.buys24h + p.sells24h >= 2);
    combined.push(...trending.slice(0, 6), ...activeNew.slice(0, 6), ...newest.slice(0, 4));
  }

  return { pools: combined, evidenceIds };
}
