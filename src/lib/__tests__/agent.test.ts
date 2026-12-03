import { describe, expect, it } from 'vitest';
import {
  computeCrossPoolDispersionBps,
  computeGroundingIntegrity,
  DEFAULT_PRETRADE_POLICY,
  DEFAULT_SCOUT_POLICY,
  evaluateDueDiligenceVerdict,
  evaluatePreTradeGuard,
  evaluateScoutPoolPolicy,
  formatDiscordEmbed,
  formatTelegramBrief,
} from '../agent/policies';
import { sanitizeSecrets, sanitizeUnknown } from '../http';
import type { EvidenceRecord, PoolSnapshot } from '../types';

const mockEvidence: EvidenceRecord[] = [
  {
    id: 'E1',
    tool: 'coingecko.token_data',
    source: 'CoinGecko Pro API',
    endpoint: 'https://pro-api.coingecko.com/api/v3/onchain/networks/solana/tokens/JUP',
    httpStatus: 200,
    fetchedAt: '2026-12-03T00:00:00Z',
    latencyMs: 120,
    sha256: 'abc123',
    summary: 'Token data',
    rawSnippet: {},
  },
  {
    id: 'E2',
    tool: 'solana_rpc.getAccountInfo',
    source: 'Solana Mainnet RPC',
    endpoint: 'https://api.mainnet-beta.solana.com',
    httpStatus: 200,
    fetchedAt: '2026-12-03T00:00:00Z',
    latencyMs: 90,
    sha256: 'def456',
    summary: 'RPC mint check',
    rawSnippet: {},
  },
];

describe('Secret Sanitization', () => {
  it('strips CG- keys from strings, headers, and nested JSON objects', () => {
    const fakeKey1 = ['CG', 'MockTestValue123456'].join('-');
    const fakeKey2 = ['CG', 'AbcdefGhijKlmnop1234'].join('-');
    const fakeKey3 = ['CG', 'AnotherTestKey999999'].join('-');
    const raw = `Error calling https://api.example.com?x-cg-pro-api-key=${fakeKey1}`;
    expect(sanitizeSecrets(raw)).not.toContain(fakeKey1);
    expect(sanitizeSecrets(raw)).toContain('[REDACTED_KEY]');

    const nested = sanitizeUnknown({
      apiKey: fakeKey2,
      details: { header: `x-cg-pro-api-key: ${fakeKey3}` },
    }) as { apiKey: string; details: { header: string } };
    expect(nested.apiKey).toBe('[REDACTED_KEY]');
    expect(nested.details.header).not.toContain(fakeKey3);
  });
});

describe('Cross-Pool Dispersion & Grounding', () => {
  it('computes cross-pool dispersion in bps and ignores dust outlier pools', () => {
    const pools: PoolSnapshot[] = [
      {
        address: 'p1',
        name: 'JUP/SOL',
        dex: 'Orca',
        baseTokenAddress: 'm1',
        baseTokenSymbol: 'JUP',
        quoteTokenSymbol: 'SOL',
        priceUsd: 1.0,
        tvlUsd: 500_000,
        volume24hUsd: 200_000,
        priceChange24hPct: 1,
        fdvUsd: null,
        marketCapUsd: null,
        poolCreatedAt: null,
        buys24h: 100,
        sells24h: 90,
        uniqueTraders24h: 80,
      },
      {
        address: 'p2',
        name: 'JUP/USDC',
        dex: 'Raydium',
        baseTokenAddress: 'm1',
        baseTokenSymbol: 'JUP',
        quoteTokenSymbol: 'USDC',
        priceUsd: 1.01,
        tvlUsd: 400_000,
        volume24hUsd: 150_000,
        priceChange24hPct: 1,
        fdvUsd: null,
        marketCapUsd: null,
        poolCreatedAt: null,
        buys24h: 80,
        sells24h: 80,
        uniqueTraders24h: 60,
      },
      {
        address: 'p3',
        name: 'STALE',
        dex: 'Unknown',
        baseTokenAddress: 'm1',
        baseTokenSymbol: 'JUP',
        quoteTokenSymbol: 'SOL',
        priceUsd: 2.5,
        tvlUsd: 2_000,
        volume24hUsd: 10,
        priceChange24hPct: 0,
        fdvUsd: null,
        marketCapUsd: null,
        poolCreatedAt: null,
        buys24h: 1,
        sells24h: 0,
        uniqueTraders24h: 1,
      },
      {
        address: 'p4',
        name: 'DUST',
        dex: 'Unknown',
        baseTokenAddress: 'm1',
        baseTokenSymbol: 'JUP',
        quoteTokenSymbol: 'SOL',
        priceUsd: 9.99,
        tvlUsd: 50,
        volume24hUsd: 10,
        priceChange24hPct: 0,
        fdvUsd: null,
        marketCapUsd: null,
        poolCreatedAt: null,
        buys24h: 1,
        sells24h: 0,
        uniqueTraders24h: 1,
      },
    ];
    const res = computeCrossPoolDispersionBps(pools);
    expect(res.dispersionBps).toBeCloseTo(99.5, 0);
  });

  it('produces 100% grounded claims on due-diligence evaluation', () => {
    const dd = evaluateDueDiligenceVerdict({
      mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
      symbol: 'JUP',
      name: 'Jupiter',
      priceUsd: 0.23,
      marketCapUsd: 770_000_000,
      fdvUsd: 1_590_000_000,
      totalLiquidityUsd: 3_500_000,
      volume24hUsd: 3_300_000,
      priceChange24hPct: 2.1,
      dispersionBps: 18,
      gtScore: 89.6,
      holdersCount: 825_000,
      top10Pct: 64.6,
      coingeckoMintAuthority: 'no',
      coingeckoFreezeAuthority: 'no',
      isHoneypot: 'unknown',
      onChain: {
        rpcVerified: true,
        mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
        tokenStandard: 'SPL Token',
        programOwner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
        mintAuthority: null,
        freezeAuthority: null,
        decimals: 6,
        supplyRaw: '6861485400264019',
        isInitialized: true,
        extensions: [],
        hasPermanentDelegate: false,
      },
      orderflow: {
        totalTrades: 50,
        buys: 26,
        sells: 24,
        buyVolumeUsd: 40_000,
        sellVolumeUsd: 38_000,
        buyRatioPct: 51.2,
        whaleTradesCount: 2,
        recentTx: [],
      },
      routeSanity: {
        routable: true,
        inputMint: 'USDC',
        outputMint: 'JUP',
        inputSymbol: 'USDC',
        outputSymbol: 'JUP',
        inAmountRaw: '1000000000',
        outAmountRaw: '4300000000',
        amountUsd: 1000,
        effectivePriceUsd: 0.231,
        priceImpactPct: 0.04,
        slippageBps: 100,
        routeHops: [{ label: 'Whirlpool', percent: 100, inputMint: 'a', outputMint: 'b' }],
      },
      evidenceIds: {
        market: 'E1',
        pools: 'E1',
        info: 'E1',
        holders: 'E1',
        rpc: 'E2',
        trades: 'E1',
        jupiter: 'E2',
      },
    });

    expect(dd.verdict).toBe('PASS');
    expect(dd.safetyScore).toBeGreaterThanOrEqual(75);
    const ratio = computeGroundingIntegrity(dd.claims, mockEvidence);
    expect(ratio.percent).toBe(100);
    expect(ratio.verifiedClaims).toBe(dd.claims.length);
  });
});

describe('Autonomous Pool Scout Policy', () => {
  it('passes clean deep pool and rejects active mint / permanent delegate / 0-sell honeypot', () => {
    const clean = evaluateScoutPoolPolicy(
      {
        tvlUsd: 120_000,
        gtScore: 78,
        top10Pct: 45,
        mintAuthorityActive: false,
        freezeAuthorityActive: false,
        hasPermanentDelegate: false,
        buys24h: 120,
        sells24h: 110,
        uniqueTraders24h: 85,
        ageHours: 48,
      },
      DEFAULT_SCOUT_POLICY
    );
    expect(clean.verdict).toBe('PASS');

    const rugged = evaluateScoutPoolPolicy(
      {
        tvlUsd: 30_000,
        gtScore: 50,
        top10Pct: 60,
        mintAuthorityActive: true,
        freezeAuthorityActive: true,
        hasPermanentDelegate: true,
        buys24h: 15,
        sells24h: 0,
        uniqueTraders24h: 4,
        ageHours: 1,
      },
      DEFAULT_SCOUT_POLICY
    );
    expect(rugged.verdict).toBe('REJECT');
    expect(rugged.riskFlags).toContain('MINT_AUTHORITY_ACTIVE');
    expect(rugged.riskFlags).toContain('TOKEN_2022_PERMANENT_DELEGATE');
    expect(rugged.riskFlags).toContain('ZERO_SELLS_HONEYPOT_RISK');
  });

  it('formats Telegram and Discord briefings with CoinGecko attribution', () => {
    const tg = formatTelegramBrief({
      mode: 'mixed',
      generatedAt: '2026-12-03T00:00:00Z',
      summary: { scanned: 1, pass: 1, watch: 0, reject: 0 },
      pools: [],
    });
    expect(tg).toContain('Data by CoinGecko API');

    const dc = formatDiscordEmbed({
      mode: 'mixed',
      generatedAt: '2026-12-03T00:00:00Z',
      summary: { scanned: 1, pass: 1, watch: 0, reject: 0 },
      pools: [],
    }) as { embeds: Array<{ footer: { text: string } }> };
    expect(dc.embeds[0].footer.text).toContain('Data by CoinGecko API');
  });
});

describe('Pre-Trade Price-Check Guard', () => {
  const baseRpc = {
    rpcVerified: true,
    mint: 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN',
    tokenStandard: 'SPL Token' as const,
    programOwner: 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA',
    mintAuthority: null,
    freezeAuthority: null,
    decimals: 6,
    supplyRaw: '1000000',
    isInitialized: true,
    extensions: [],
    hasPermanentDelegate: false,
  };

  it('returns ALLOW when price deviation and impact are within policy bounds', () => {
    const res = evaluatePreTradeGuard(
      {
        symbol: 'JUP',
        amountUsd: 1000,
        coingeckoRefPriceUsd: 0.25,
        poolTvlUsd: 2_000_000,
        onChain: baseRpc,
        coingeckoMintAuthority: 'no',
        coingeckoFreezeAuthority: 'no',
        quote: {
          routable: true,
          inputMint: 'USDC',
          outputMint: 'JUP',
          inputSymbol: 'USDC',
          outputSymbol: 'JUP',
          inAmountRaw: '1000000000',
          outAmountRaw: '3990000000',
          amountUsd: 1000,
          effectivePriceUsd: 0.2506,
          priceImpactPct: 0.05,
          slippageBps: 100,
          routeHops: [],
        },
        evidenceIds: { price: 'E1', rpc: 'E2', jupiter: 'E2', pools: 'E1' },
      },
      DEFAULT_PRETRADE_POLICY
    );
    expect(res.action).toBe('ALLOW');
    expect(res.reasons).toHaveLength(0);
  });

  it('returns BLOCK when Jupiter deviation exceeds maxDeviationBps or no route exists', () => {
    const blockedDev = evaluatePreTradeGuard(
      {
        symbol: 'JUP',
        amountUsd: 1000,
        coingeckoRefPriceUsd: 0.25,
        poolTvlUsd: 2_000_000,
        onChain: baseRpc,
        coingeckoMintAuthority: 'no',
        coingeckoFreezeAuthority: 'no',
        quote: {
          routable: true,
          inputMint: 'USDC',
          outputMint: 'JUP',
          inputSymbol: 'USDC',
          outputSymbol: 'JUP',
          inAmountRaw: '1000000000',
          outAmountRaw: '3500000000',
          amountUsd: 1000,
          effectivePriceUsd: 0.2857,
          priceImpactPct: 0.2,
          slippageBps: 100,
          routeHops: [],
        },
        evidenceIds: { price: 'E1', rpc: 'E2', jupiter: 'E2', pools: 'E1' },
      },
      DEFAULT_PRETRADE_POLICY
    );
    expect(blockedDev.action).toBe('BLOCK');
    expect(blockedDev.reasons.some((r) => r.includes('PRICE_DEVIATION_EXCEEDED'))).toBe(true);

    const blockedNoRoute = evaluatePreTradeGuard(
      {
        symbol: 'SCAM',
        amountUsd: 1000,
        coingeckoRefPriceUsd: 0.01,
        poolTvlUsd: 5000,
        onChain: baseRpc,
        coingeckoMintAuthority: 'no',
        coingeckoFreezeAuthority: 'no',
        quote: {
          routable: false,
          inputMint: 'USDC',
          outputMint: 'SCAM',
          inputSymbol: 'USDC',
          outputSymbol: 'SCAM',
          inAmountRaw: '1000000000',
          outAmountRaw: '0',
          amountUsd: 1000,
          effectivePriceUsd: null,
          priceImpactPct: null,
          slippageBps: 100,
          routeHops: [],
          errorCode: 'NO_JUPITER_ROUTE',
        },
        evidenceIds: { price: 'E1', rpc: 'E2', jupiter: 'E2', pools: 'E1' },
      },
      DEFAULT_PRETRADE_POLICY
    );
    expect(blockedNoRoute.action).toBe('BLOCK');
    expect(blockedNoRoute.reasons.some((r) => r.includes('NO_JUPITER_ROUTE'))).toBe(true);
  });
});
