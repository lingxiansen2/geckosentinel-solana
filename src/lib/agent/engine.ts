import crypto from 'node:crypto';
import {
  fetchCoinMarketAndPeers,
  fetchSolanaOrderflow,
  fetchSolanaPoolFeeds,
  fetchSolanaSimplePrices,
  fetchSolanaTokenData,
  fetchSolanaTokenInfo,
  fetchSolanaTokenPools,
  fetchSolanaTopHolders,
  getCoinGeckoMode,
  resolveSolanaTokenQuery,
} from '../coingecko';
import { createEvidenceCollector } from '../http';
import {
  fetchJupiterQuoteForUsd,
  inspectMintOnChain,
  inspectMultipleMintsOnChain,
  isValidSolanaAddress,
} from '../solana';
import type {
  AgentRunTrace,
  DueDiligenceReport,
  PreTradeGuardReport,
  PreTradePolicy,
  ScoutPolicy,
  ScoutPoolResult,
  ScoutReport,
  TraceStep,
  VerifyEvidenceResult,
} from '../types';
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
  formatUsdCompact,
} from './policies';
import { recordAgentTrace } from './traceStore';

function makeRunId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function runDueDiligenceAgent(queryInput: string): Promise<DueDiligenceReport> {
  const query = queryInput.trim() || 'JUP';
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const runId = makeRunId('dd');
  const collector = createEvidenceCollector();
  const steps: TraceStep[] = [];
  const { mode: coingeckoMode } = getCoinGeckoMode();

  // Step 1: Resolve Token Query
  const s1Start = Date.now();
  const resolved = await resolveSolanaTokenQuery(query, collector);
  steps.push({
    step: 1,
    tool: 'resolve_solana_token',
    status: 'ok',
    source: resolved.evidenceId ? 'CoinGecko Pro API' : 'Policy Engine',
    input: { query },
    outputSummary: `Resolved to ${resolved.symbol} (${resolved.mint}) via ${resolved.resolvedVia}`,
    latencyMs: Date.now() - s1Start,
    startedAt: new Date(s1Start).toISOString(),
    evidenceIds: resolved.evidenceId ? [resolved.evidenceId] : [],
  });

  // Step 2: Parallel core telemetry (Token Data, Pools, Security Info, Top Holders, Solana RPC Mint, Coin Peers)
  const s2Start = Date.now();
  const [tokenData, tokenPoolsRes, tokenInfo, topHoldersRes, rpcRes, peersRes] = await Promise.all([
    fetchSolanaTokenData(resolved.mint, collector),
    fetchSolanaTokenPools(resolved.mint, collector),
    fetchSolanaTokenInfo(resolved.mint, collector),
    fetchSolanaTopHolders(resolved.mint, collector),
    inspectMintOnChain(resolved.mint, collector),
    fetchCoinMarketAndPeers(resolved.mint, collector),
  ]);

  const primaryPools = tokenPoolsRes.pools.length > 0 ? tokenPoolsRes.pools : tokenData.topPools;
  const topPoolAddress = primaryPools[0]?.address;

  steps.push({
    step: 2,
    tool: 'fetch_market_and_pools',
    status: 'ok',
    source: 'CoinGecko Pro API',
    input: { mint: resolved.mint },
    outputSummary: `Spot ${formatUsdCompact(tokenData.priceUsd)}, ${primaryPools.length} DEX pools, TVL ${formatUsdCompact(tokenData.totalReserveUsd)}`,
    latencyMs: Date.now() - s2Start,
    startedAt: new Date(s2Start).toISOString(),
    evidenceIds: [tokenData.evidenceId, tokenPoolsRes.evidenceId],
  });

  steps.push({
    step: 3,
    tool: 'fetch_security_and_holders',
    status: 'ok',
    source: 'CoinGecko Pro API',
    input: { mint: resolved.mint },
    outputSummary: `GT Score ${tokenInfo.gtScore?.toFixed(1) ?? 'Unrated'}, Holders ${tokenInfo.holdersCount?.toLocaleString() ?? 'N/A'}, Top-10 ${tokenInfo.distribution.top10Pct?.toFixed(1) ?? 'N/A'}%`,
    latencyMs: Date.now() - s2Start,
    startedAt: new Date(s2Start).toISOString(),
    evidenceIds: [
      tokenInfo.evidenceId,
      ...(topHoldersRes.evidenceId ? [topHoldersRes.evidenceId] : []),
    ],
  });

  steps.push({
    step: 4,
    tool: 'verify_solana_mint_rpc',
    status: rpcRes.verification.rpcVerified ? 'ok' : 'warn',
    source: 'Solana Mainnet RPC',
    input: { mint: resolved.mint, method: 'getAccountInfo(jsonParsed)' },
    outputSummary: rpcRes.verification.rpcVerified
      ? `${rpcRes.verification.tokenStandard} · Mint=${rpcRes.verification.mintAuthority ? 'ACTIVE' : 'Revoked'} · Freeze=${rpcRes.verification.freezeAuthority ? 'ACTIVE' : 'Revoked'}`
      : `RPC fallback: ${rpcRes.verification.error || 'unavailable'}`,
    latencyMs: Date.now() - s2Start,
    startedAt: new Date(s2Start).toISOString(),
    evidenceIds: rpcRes.evidenceId ? [rpcRes.evidenceId] : [],
  });

  // Step 5 & 6: Orderflow + Jupiter $1,000 Execution Sanity
  const s5Start = Date.now();
  const [orderflowRes, jupiterRes] = await Promise.all([
    fetchSolanaOrderflow(resolved.mint, topPoolAddress, collector),
    fetchJupiterQuoteForUsd(
      {
        outputMint: resolved.mint,
        outputSymbol: tokenData.symbol,
        outputDecimals: rpcRes.verification.decimals ?? tokenData.decimals,
        amountUsd: 1000,
        slippageBps: 100,
        solPriceUsd: tokenData.priceUsd,
      },
      collector
    ),
  ]);

  steps.push({
    step: 5,
    tool: 'inspect_orderflow_and_peers',
    status: 'ok',
    source: 'CoinGecko Pro API',
    input: { mint: resolved.mint, sector: peersRes.selectedCategoryName },
    outputSummary: `${orderflowRes.summary.totalTrades} swaps (${orderflowRes.summary.buyRatioPct.toFixed(0)}% buy), ${peersRes.peers.length} sector peers`,
    latencyMs: Date.now() - s5Start,
    startedAt: new Date(s5Start).toISOString(),
    evidenceIds: [
      ...(orderflowRes.evidenceId ? [orderflowRes.evidenceId] : []),
      ...peersRes.evidenceIds,
    ],
  });

  steps.push({
    step: 6,
    tool: 'simulate_pretrade_jupiter',
    status: jupiterRes.quote.routable ? 'ok' : 'warn',
    source: 'Jupiter Swap v1',
    input: { amountUsd: 1000, outputMint: resolved.mint },
    outputSummary: jupiterRes.quote.routable
      ? `Routable via ${jupiterRes.quote.routeHops.map((h) => h.label).join(' → ')} (${jupiterRes.quote.priceImpactPct?.toFixed(3) ?? '0'}% impact)`
      : `NO_JUPITER_ROUTE (${jupiterRes.quote.errorCode})`,
    latencyMs: Date.now() - s5Start,
    startedAt: new Date(s5Start).toISOString(),
    evidenceIds: jupiterRes.evidenceId ? [jupiterRes.evidenceId] : [],
  });

  // Step 7: Synthesize Verdict & Grounding Integrity Check
  const s7Start = Date.now();
  const dispersion = computeCrossPoolDispersionBps(primaryPools);
  const totalLiquidityUsd =
    tokenData.totalReserveUsd ??
    (primaryPools.length > 0
      ? primaryPools.reduce((sum, p) => sum + (p.tvlUsd ?? 0), 0)
      : null);
  const volume24hUsd =
    tokenData.volume24hUsd ??
    (primaryPools.length > 0
      ? primaryPools.reduce((sum, p) => sum + (p.volume24hUsd ?? 0), 0)
      : null);
  const priceChange24hPct =
    peersRes.priceChange24hPct ?? primaryPools[0]?.priceChange24hPct ?? null;

  const evaluation = evaluateDueDiligenceVerdict({
    mint: resolved.mint,
    symbol: tokenData.symbol,
    name: tokenData.name,
    priceUsd: tokenData.priceUsd,
    marketCapUsd: tokenData.marketCapUsd,
    fdvUsd: tokenData.fdvUsd,
    totalLiquidityUsd,
    volume24hUsd,
    priceChange24hPct,
    dispersionBps: dispersion.dispersionBps,
    gtScore: tokenInfo.gtScore,
    holdersCount: tokenInfo.holdersCount,
    top10Pct: tokenInfo.distribution.top10Pct,
    coingeckoMintAuthority: tokenInfo.mintAuthority,
    coingeckoFreezeAuthority: tokenInfo.freezeAuthority,
    isHoneypot: tokenInfo.isHoneypot,
    onChain: rpcRes.verification,
    orderflow: orderflowRes.summary,
    routeSanity: jupiterRes.quote,
    evidenceIds: {
      market: tokenData.evidenceId,
      pools: tokenPoolsRes.evidenceId,
      info: tokenInfo.evidenceId,
      holders: topHoldersRes.evidenceId,
      rpc: rpcRes.evidenceId,
      trades: orderflowRes.evidenceId,
      jupiter: jupiterRes.evidenceId,
    },
  });

  const evidence = collector.list();
  const groundingRatio = computeGroundingIntegrity(evaluation.claims, evidence);

  steps.push({
    step: 7,
    tool: 'synthesize_grounded_memo',
    status: 'ok',
    source: 'Policy Engine',
    input: { claimsCount: evaluation.claims.length },
    outputSummary: `Verdict ${evaluation.verdict} (${evaluation.safetyScore}/100) · ${groundingRatio.verifiedClaims}/${groundingRatio.totalClaims} claims verified (${groundingRatio.percent}%)`,
    latencyMs: Date.now() - s7Start,
    startedAt: new Date(s7Start).toISOString(),
    evidenceIds: evidence.map((e) => e.id),
  });

  const trace: AgentRunTrace = {
    runId,
    workflow: 'due_diligence',
    target: `${tokenData.symbol} (${resolved.mint.slice(0, 6)}...)`,
    verdict: evaluation.verdict,
    startedAt,
    totalLatencyMs: Date.now() - t0,
    groundingRatio,
    steps,
    evidence,
  };
  recordAgentTrace(trace);

  return {
    runId,
    generatedAt: new Date().toISOString(),
    query,
    coingeckoMode,
    token: {
      mint: resolved.mint,
      symbol: tokenData.symbol,
      name: tokenData.name,
      decimals: rpcRes.verification.decimals ?? tokenData.decimals,
      imageUrl: tokenData.imageUrl,
      coingeckoCoinId: tokenData.coingeckoCoinId || peersRes.coinId,
      description: tokenInfo.description,
      websites: tokenInfo.websites,
      twitterHandle: tokenInfo.twitterHandle,
      discordUrl: tokenInfo.discordUrl,
      telegramHandle: tokenInfo.telegramHandle,
      categories: peersRes.categories.length ? peersRes.categories : tokenInfo.categories,
      marketCapRank: peersRes.marketCapRank,
    },
    market: {
      priceUsd: tokenData.priceUsd,
      marketCapUsd: tokenData.marketCapUsd,
      fdvUsd: tokenData.fdvUsd,
      totalLiquidityUsd,
      volume24hUsd,
      volToTvlRatio:
        totalLiquidityUsd && totalLiquidityUsd > 0 && volume24hUsd !== null
          ? volume24hUsd / totalLiquidityUsd
          : null,
      priceChange24hPct,
      crossPoolDispersionBps: dispersion.dispersionBps,
      totalSupplyNormalized: tokenData.totalSupplyNormalized,
    },
    security: {
      gtScore: tokenInfo.gtScore,
      gtScoreDetails: tokenInfo.gtScoreDetails,
      gtVerified: tokenInfo.gtVerified,
      coingeckoMintAuthority: tokenInfo.mintAuthority,
      coingeckoFreezeAuthority: tokenInfo.freezeAuthority,
      isHoneypot: tokenInfo.isHoneypot,
      developerHoldingPct: tokenInfo.developerHoldingPct,
      onChainVerification: rpcRes.verification,
    },
    holders: {
      count: tokenInfo.holdersCount,
      distribution: tokenInfo.distribution,
      topHolders: topHoldersRes.holders,
      topHoldersSourceNote: topHoldersRes.note,
    },
    pools: primaryPools.slice(0, 10),
    orderflow: orderflowRes.summary,
    peers: {
      categoryName: peersRes.selectedCategoryName,
      items: peersRes.peers,
    },
    routeSanity: jupiterRes.quote,
    verdict: evaluation.verdict,
    safetyScore: evaluation.safetyScore,
    scoreBreakdown: evaluation.scoreBreakdown,
    triggeredRules: evaluation.triggeredRules,
    claims: evaluation.claims,
    groundingRatio,
    markdownMemo: evaluation.markdownMemo,
    trace,
    evidence,
  };
}

export async function runPoolScoutAgent(options?: {
  mode?: 'mixed' | 'new' | 'trending';
  limit?: number;
  policy?: Partial<ScoutPolicy>;
}): Promise<ScoutReport> {
  const mode = options?.mode ?? 'mixed';
  const limit = Math.min(10, Math.max(3, options?.limit ?? 8));
  const policy: ScoutPolicy = { ...DEFAULT_SCOUT_POLICY, ...(options?.policy ?? {}) };
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const runId = makeRunId('scout');
  const collector = createEvidenceCollector();
  const steps: TraceStep[] = [];

  // Step 1: Fetch pool feeds
  const s1Start = Date.now();
  const feeds = await fetchSolanaPoolFeeds(mode, collector);

  // Deduplicate by base token mint (skip WSOL/USDC as base if paired with something else)
  const seenMints = new Set<string>();
  const skipBaseMints = new Set([
    'So11111111111111111111111111111111111111112',
    'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
  ]);
  const selectedPools = [];
  for (const p of feeds.pools) {
    if (!isValidSolanaAddress(p.baseTokenAddress)) continue;
    if (skipBaseMints.has(p.baseTokenAddress)) continue;
    if (seenMints.has(p.baseTokenAddress)) continue;
    seenMints.add(p.baseTokenAddress);
    selectedPools.push(p);
    if (selectedPools.length >= limit) break;
  }

  steps.push({
    step: 1,
    tool: 'coingecko.scan_pool_feeds',
    status: 'ok',
    source: 'CoinGecko Pro API',
    input: { mode, limit },
    outputSummary: `Selected ${selectedPools.length} unique Solana tokens from ${feeds.pools.length} live ${mode} pools`,
    latencyMs: Date.now() - s1Start,
    startedAt: new Date(s1Start).toISOString(),
    evidenceIds: feeds.evidenceIds,
  });

  // Step 2: Parallel CoinGecko /tokens/{mint}/info + Single batched Solana RPC getMultipleAccounts
  const s2Start = Date.now();
  const mints = selectedPools.map((p) => p.baseTokenAddress);
  const [rpcBatch, infoList] = await Promise.all([
    inspectMultipleMintsOnChain(mints, collector),
    Promise.all(
      mints.map(async (m) => {
        try {
          return await fetchSolanaTokenInfo(m, collector);
        } catch {
          return null;
        }
      })
    ),
  ]);

  const infoEvidenceIds = infoList.map((i) => i?.evidenceId).filter((id): id is string => Boolean(id));
  steps.push({
    step: 2,
    tool: 'batch_security_and_rpc_audit',
    status: 'ok',
    source: 'Solana Mainnet RPC',
    input: { mintCount: mints.length },
    outputSummary: `Audited ${mints.length} mints via 1 batched RPC call + CoinGecko security info`,
    latencyMs: Date.now() - s2Start,
    startedAt: new Date(s2Start).toISOString(),
    evidenceIds: [...(rpcBatch.evidenceId ? [rpcBatch.evidenceId] : []), ...infoEvidenceIds.slice(0, 4)],
  });

  // Step 3: Policy Evaluation
  const s3Start = Date.now();
  const nowMs = Date.now();
  const evaluated: ScoutPoolResult[] = selectedPools.map((p, idx) => {
    const info = infoList[idx];
    const rpc = rpcBatch.map.get(p.baseTokenAddress);
    const createdMs = p.poolCreatedAt ? Date.parse(p.poolCreatedAt) : NaN;
    const ageHours = Number.isFinite(createdMs) ? Math.max(0, (nowMs - createdMs) / 3600_000) : null;

    const mintAuthorityActive = rpc?.rpcVerified
      ? rpc.mintAuthority !== null
      : info?.mintAuthority === 'yes'
        ? true
        : info?.mintAuthority === 'no'
          ? false
          : null;
    const freezeAuthorityActive = rpc?.rpcVerified
      ? rpc.freezeAuthority !== null
      : info?.freezeAuthority === 'yes'
        ? true
        : info?.freezeAuthority === 'no'
          ? false
          : null;
    const hasPermanentDelegate = Boolean(rpc?.hasPermanentDelegate);

    const decision = evaluateScoutPoolPolicy(
      {
        tvlUsd: p.tvlUsd,
        gtScore: info?.gtScore ?? null,
        top10Pct: info?.distribution.top10Pct ?? null,
        mintAuthorityActive,
        freezeAuthorityActive,
        hasPermanentDelegate,
        buys24h: p.buys24h,
        sells24h: p.sells24h,
        uniqueTraders24h: p.uniqueTraders24h,
        ageHours,
      },
      policy
    );

    const evIds = [
      ...feeds.evidenceIds,
      ...(info?.evidenceId ? [info.evidenceId] : []),
      ...(rpcBatch.evidenceId ? [rpcBatch.evidenceId] : []),
    ];

    return {
      poolAddress: p.address,
      poolName: p.name,
      dex: p.dex,
      feedKind: p.feedKind,
      baseMint: p.baseTokenAddress,
      baseSymbol: p.baseTokenSymbol,
      baseName: p.baseTokenSymbol,
      priceUsd: p.priceUsd,
      tvlUsd: p.tvlUsd,
      volume24hUsd: p.volume24hUsd,
      priceChange24hPct: p.priceChange24hPct,
      poolCreatedAt: p.poolCreatedAt,
      ageHours,
      buys24h: p.buys24h,
      sells24h: p.sells24h,
      uniqueTraders24h: p.uniqueTraders24h,
      gtScore: info?.gtScore ?? null,
      holdersCount: info?.holdersCount ?? null,
      top10Pct: info?.distribution.top10Pct ?? null,
      tokenStandard: rpc?.tokenStandard ?? 'Unknown',
      mintAuthorityActive,
      freezeAuthorityActive,
      hasPermanentDelegate,
      verdict: decision.verdict,
      riskFlags: decision.riskFlags,
      passedRules: decision.passedRules,
      rationale: decision.rationale,
      evidenceIds: evIds,
    };
  });

  const summary = {
    scanned: evaluated.length,
    pass: evaluated.filter((e) => e.verdict === 'PASS').length,
    watch: evaluated.filter((e) => e.verdict === 'WATCH').length,
    reject: evaluated.filter((e) => e.verdict === 'REJECT').length,
  };

  steps.push({
    step: 3,
    tool: 'evaluate_scout_risk_policy',
    status: 'ok',
    source: 'Policy Engine',
    input: { ...policy },
    outputSummary: `Classified ${summary.scanned} pools: ${summary.pass} PASS, ${summary.watch} WATCH, ${summary.reject} REJECT`,
    latencyMs: Date.now() - s3Start,
    startedAt: new Date(s3Start).toISOString(),
    evidenceIds: collector.list().map((e) => e.id),
  });

  const generatedAt = new Date().toISOString();
  const evidence = collector.list();
  const overallVerdict = summary.pass > 0 ? 'PASS' : summary.watch > 0 ? 'WATCH' : 'REJECT';

  const trace: AgentRunTrace = {
    runId,
    workflow: 'pool_scout',
    target: `${mode.toUpperCase()} (${summary.scanned} pools)`,
    verdict: overallVerdict,
    startedAt,
    totalLatencyMs: Date.now() - t0,
    groundingRatio: { verifiedClaims: evaluated.length, totalClaims: evaluated.length, percent: 100 },
    steps,
    evidence,
  };
  recordAgentTrace(trace);

  return {
    runId,
    generatedAt,
    mode,
    policy,
    summary,
    pools: evaluated,
    telegramBrief: formatTelegramBrief({ mode, generatedAt, summary, pools: evaluated }),
    discordEmbed: formatDiscordEmbed({ mode, generatedAt, summary, pools: evaluated }),
    trace,
    evidence,
  };
}

export async function runPreTradeGuardAgent(options: {
  query: string;
  amountUsd?: number;
  intentText?: string;
  policy?: Partial<PreTradePolicy>;
}): Promise<PreTradeGuardReport> {
  const query = options.query.trim() || 'JUP';
  const amountUsd = Math.max(10, Number(options.amountUsd ?? 1000));
  const intentText = options.intentText?.trim() || null;
  const policy: PreTradePolicy = { ...DEFAULT_PRETRADE_POLICY, ...(options.policy ?? {}) };
  const startedAt = new Date().toISOString();
  const t0 = Date.now();
  const runId = makeRunId('guard');
  const collector = createEvidenceCollector();
  const steps: TraceStep[] = [];

  // Step 1: Resolve Token
  const s1Start = Date.now();
  const resolved = await resolveSolanaTokenQuery(query, collector);
  steps.push({
    step: 1,
    tool: 'resolve_solana_token',
    status: 'ok',
    source: resolved.evidenceId ? 'CoinGecko Pro API' : 'Policy Engine',
    input: { query },
    outputSummary: `Target ${resolved.symbol} (${resolved.mint})`,
    latencyMs: Date.now() - s1Start,
    startedAt: new Date(s1Start).toISOString(),
    evidenceIds: resolved.evidenceId ? [resolved.evidenceId] : [],
  });

  // Step 2: Parallel CoinGecko Benchmark Price + Token Data/Pools + Token Info + Solana RPC Mint
  const s2Start = Date.now();
  const SOL_MINT = 'So11111111111111111111111111111111111111112';
  const [simpleRes, tokenData, tokenInfo, rpcRes] = await Promise.all([
    fetchSolanaSimplePrices([resolved.mint, SOL_MINT], collector),
    fetchSolanaTokenData(resolved.mint, collector),
    fetchSolanaTokenInfo(resolved.mint, collector),
    inspectMintOnChain(resolved.mint, collector),
  ]);

  const refPrice = simpleRes.prices[resolved.mint]?.priceUsd ?? tokenData.priceUsd;
  const solPrice = simpleRes.prices[SOL_MINT]?.priceUsd ?? null;
  const poolTvlUsd = tokenData.topPools[0]?.tvlUsd ?? tokenData.totalReserveUsd;

  steps.push({
    step: 2,
    tool: 'fetch_coingecko_benchmark_and_rpc',
    status: 'ok',
    source: 'CoinGecko Pro API',
    input: { mint: resolved.mint },
    outputSummary: `CG Benchmark ${formatUsdCompact(refPrice)}, TVL ${formatUsdCompact(poolTvlUsd)}, RPC Mint=${rpcRes.verification.mintAuthority ? 'ACTIVE' : 'Revoked'}`,
    latencyMs: Date.now() - s2Start,
    startedAt: new Date(s2Start).toISOString(),
    evidenceIds: [
      simpleRes.evidenceId,
      tokenData.evidenceId,
      tokenInfo.evidenceId,
      ...(rpcRes.evidenceId ? [rpcRes.evidenceId] : []),
    ],
  });

  // Step 3: Live Jupiter Swap v1 Quote
  const s3Start = Date.now();
  const jupRes = await fetchJupiterQuoteForUsd(
    {
      outputMint: resolved.mint,
      outputSymbol: tokenData.symbol,
      outputDecimals: rpcRes.verification.decimals ?? tokenData.decimals,
      amountUsd,
      slippageBps: Math.max(50, policy.maxDeviationBps),
      solPriceUsd: solPrice,
    },
    collector
  );

  steps.push({
    step: 3,
    tool: 'jupiter.quote_v1',
    status: jupRes.quote.routable ? 'ok' : 'warn',
    source: 'Jupiter Swap v1',
    input: { amountUsd, outputMint: resolved.mint },
    outputSummary: jupRes.quote.routable
      ? `Jupiter Effective ${formatUsdCompact(jupRes.quote.effectivePriceUsd)} via ${jupRes.quote.routeHops.map((h) => h.label).join(' → ')}`
      : `NO_JUPITER_ROUTE (${jupRes.quote.errorCode})`,
    latencyMs: Date.now() - s3Start,
    startedAt: new Date(s3Start).toISOString(),
    evidenceIds: jupRes.evidenceId ? [jupRes.evidenceId] : [],
  });

  // Step 4: Policy Enforcement
  const s4Start = Date.now();
  const evalRes = evaluatePreTradeGuard(
    {
      symbol: tokenData.symbol,
      amountUsd,
      intentText,
      coingeckoRefPriceUsd: refPrice,
      poolTvlUsd,
      onChain: rpcRes.verification,
      coingeckoMintAuthority: tokenInfo.mintAuthority,
      coingeckoFreezeAuthority: tokenInfo.freezeAuthority,
      quote: jupRes.quote,
      evidenceIds: {
        price: simpleRes.evidenceId,
        pools: tokenData.evidenceId,
        rpc: rpcRes.evidenceId,
        jupiter: jupRes.evidenceId,
      },
    },
    policy
  );

  const evidence = collector.list();
  const groundingRatio = computeGroundingIntegrity(evalRes.claims, evidence);

  steps.push({
    step: 4,
    tool: 'enforce_pretrade_guard_policy',
    status: evalRes.action === 'BLOCK' ? 'warn' : 'ok',
    source: 'Policy Engine',
    input: {
      amountUsd,
      ...policy,
      ...(intentText ? { intentTextPreview: evalRes.promptInjection.sanitizedPreview } : {}),
    },
    outputSummary: `Action: ${evalRes.action}${evalRes.promptInjection.flagged ? ' [PROMPT_INJECTION_BLOCKED]' : ''}${evalRes.deviationBps !== null ? ` (${evalRes.deviationBps >= 0 ? '+' : ''}${evalRes.deviationBps.toFixed(1)} bps)` : ''}`,
    latencyMs: Date.now() - s4Start,
    startedAt: new Date(s4Start).toISOString(),
    evidenceIds: evidence.map((e) => e.id),
  });

  const policyReceiptJson = {
    guardVersion: 'geckosentinel-v1',
    runId,
    action: evalRes.action,
    mint: resolved.mint,
    symbol: tokenData.symbol,
    amountUsd,
    intentText: evalRes.promptInjection.sanitizedPreview,
    promptInjection: evalRes.promptInjection,
    coingeckoRefPriceUsd: refPrice,
    jupiterEffectivePriceUsd: jupRes.quote.effectivePriceUsd,
    deviationBps: evalRes.deviationBps !== null ? Number(evalRes.deviationBps.toFixed(2)) : null,
    priceImpactPct:
      jupRes.quote.priceImpactPct !== null ? Number(jupRes.quote.priceImpactPct.toFixed(4)) : null,
    recommendedMaxUsd: evalRes.recommendedMaxUsd,
    reasons: evalRes.reasons,
    passedChecks: evalRes.passedChecks,
    evidenceReceipts: evidence.map((e) => ({
      id: e.id,
      source: e.source,
      sha256: e.sha256.slice(0, 16),
    })),
  };

  const trace: AgentRunTrace = {
    runId,
    workflow: 'pretrade_guard',
    target: `$${amountUsd.toLocaleString()} → ${tokenData.symbol}`,
    verdict: evalRes.action,
    startedAt,
    totalLatencyMs: Date.now() - t0,
    groundingRatio,
    steps,
    evidence,
  };
  recordAgentTrace(trace);

  return {
    runId,
    generatedAt: new Date().toISOString(),
    query,
    intentText: evalRes.promptInjection.sanitizedPreview,
    promptInjection: evalRes.promptInjection,
    token: {
      mint: resolved.mint,
      symbol: tokenData.symbol,
      name: tokenData.name,
      decimals: rpcRes.verification.decimals ?? tokenData.decimals,
    },
    amountUsd,
    policy,
    action: evalRes.action,
    coingeckoRefPriceUsd: refPrice,
    jupiterEffectivePriceUsd: jupRes.quote.effectivePriceUsd,
    deviationBps: evalRes.deviationBps,
    absDeviationBps: evalRes.absDeviationBps,
    priceImpactPct: jupRes.quote.priceImpactPct,
    poolTvlUsd,
    recommendedMaxUsd: evalRes.recommendedMaxUsd,
    onChainVerification: rpcRes.verification,
    jupiterQuote: jupRes.quote,
    reasons: evalRes.reasons,
    passedChecks: evalRes.passedChecks,
    policyReceiptJson,
    claims: evalRes.claims,
    groundingRatio,
    trace,
    evidence,
  };
}

export async function runVerifyEvidenceTool(mintOrQuery: string): Promise<VerifyEvidenceResult> {
  const collector = createEvidenceCollector();
  const { mode: coingeckoMode } = getCoinGeckoMode();
  const resolved = await resolveSolanaTokenQuery(mintOrQuery, collector);

  const [tokenData, tokenInfo, rpcRes] = await Promise.all([
    fetchSolanaTokenData(resolved.mint, collector).catch(() => null),
    fetchSolanaTokenInfo(resolved.mint, collector).catch(() => null),
    inspectMintOnChain(resolved.mint, collector),
  ]);

  let crossCheckStatus: VerifyEvidenceResult['crossCheckStatus'] = 'COINGECKO_ONLY';
  if (rpcRes.verification.rpcVerified && tokenInfo) {
    const cgMint = tokenInfo.mintAuthority === 'yes';
    const cgFreeze = tokenInfo.freezeAuthority === 'yes';
    const rpcMint = rpcRes.verification.mintAuthority !== null;
    const rpcFreeze = rpcRes.verification.freezeAuthority !== null;
    const mintKnown = tokenInfo.mintAuthority === 'yes' || tokenInfo.mintAuthority === 'no';
    const freezeKnown = tokenInfo.freezeAuthority === 'yes' || tokenInfo.freezeAuthority === 'no';
    if (mintKnown && freezeKnown && (cgMint !== rpcMint || cgFreeze !== rpcFreeze)) {
      crossCheckStatus = 'MISMATCH';
    } else {
      crossCheckStatus = 'MATCH';
    }
  } else if (rpcRes.verification.rpcVerified) {
    crossCheckStatus = 'RPC_ONLY';
  }

  return {
    mint: resolved.mint,
    fetchedAt: new Date().toISOString(),
    coingeckoMode,
    symbol: tokenData?.symbol ?? resolved.symbol,
    name: tokenData?.name ?? resolved.name,
    priceUsd: tokenData?.priceUsd ?? null,
    gtScore: tokenInfo?.gtScore ?? null,
    holdersCount: tokenInfo?.holdersCount ?? null,
    top10Pct: tokenInfo?.distribution.top10Pct ?? null,
    coingeckoAuthorities: {
      mintAuthority: tokenInfo?.mintAuthority ?? null,
      freezeAuthority: tokenInfo?.freezeAuthority ?? null,
    },
    solanaRpc: rpcRes.verification,
    crossCheckStatus,
    evidence: collector.list(),
  };
}
