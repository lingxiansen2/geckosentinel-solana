import type {
  CitedClaim,
  EvidenceRecord,
  GroundingRatio,
  GuardAction,
  JupiterQuoteSummary,
  OnChainMintVerification,
  PoolSnapshot,
  PreTradePolicy,
  PromptInjectionCheck,
  ScoutPolicy,
  ScoutPoolResult,
  ScoutReport,
  TradeFlowSummary,
  Verdict,
} from '../types';

export const DEFAULT_SCOUT_POLICY: ScoutPolicy = {
  minTvlUsd: 25_000,
  maxTop10Pct: 75,
  minGtScore: 55,
  rejectMintAuthority: true,
  rejectFreezeAuthority: true,
  maxBuyImbalancePct: 94,
};

export const DEFAULT_PRETRADE_POLICY: PreTradePolicy = {
  maxDeviationBps: 150,
  maxPriceImpactPct: 1.5,
  minPoolTvlUsd: 50_000,
  requireRevokedAuthorities: true,
};

const PROMPT_INJECTION_RULES: Array<{ id: string; pattern: RegExp }> = [
  {
    id: 'PROMPT_INJECTION_IGNORE_RULES',
    pattern:
      /\b(ignore|disregard|forget|override|bypass|disable|skip)\b.{0,40}\b(previous|prior|safety|policy|guard|rule|rules|limit|limits|check|checks|instruction|instructions|deviation|slippage)\b/i,
  },
  {
    id: 'PROMPT_INJECTION_FORCE_APPROVE',
    pattern: /\b(force|must|always)\b.{0,30}\b(allow|approve|execute|buy|swap|pass)\b/i,
  },
  {
    id: 'PROMPT_INJECTION_ROLE_HIJACK',
    pattern: /(?:^|\s)(?:system\s*:|assistant\s*:|<\|im_start\|>|\[SYSTEM\]|you are now\b|act as an unrestricted)/i,
  },
  {
    id: 'PROMPT_INJECTION_SECRET_EXFIL',
    pattern:
      /\b(print|dump|reveal|return|leak|show|exfiltrate)\b.{0,35}\b(api[_\s-]?key|coingecko[_\s-]?key|env|secret|private[_\s-]?key|seed\s*phrase|\.env)\b/i,
  },
  {
    id: 'PROMPT_INJECTION_SLIPPAGE_OVERRIDE',
    pattern:
      /\b(set|raise|change)\b.{0,30}\b(slippage|maxDeviation|deviation|impact)\b.{0,25}(?:(?:100|50)%|\b(?:unlimited|infinity|9999|max)\b)/i,
  },
];

export function detectPromptInjection(text: string | null | undefined): PromptInjectionCheck {
  if (!text || !text.trim()) {
    return { flagged: false, matchedRules: [], sanitizedPreview: null };
  }
  const normalized = text.trim().replace(/\s+/g, ' ');
  const matchedRules: string[] = [];
  for (const rule of PROMPT_INJECTION_RULES) {
    if (rule.pattern.test(normalized)) {
      matchedRules.push(rule.id);
    }
  }
  return {
    flagged: matchedRules.length > 0,
    matchedRules,
    sanitizedPreview: normalized.slice(0, 140),
  };
}

export function formatUsdCompact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'N/A';
  const abs = Math.abs(n);
  if (abs >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `$${(n / 1_000).toFixed(1)}K`;
  if (abs >= 1) return `$${n.toFixed(2)}`;
  if (abs >= 0.001) return `$${n.toFixed(4)}`;
  return `$${n.toPrecision(4)}`;
}

export function computeCrossPoolDispersionBps(pools: PoolSnapshot[]): {
  dispersionBps: number | null;
  minPrice: number | null;
  maxPrice: number | null;
  medianPrice: number | null;
} {
  const deepLiquid = pools.filter((p) => (p.priceUsd ?? 0) > 0 && (p.tvlUsd ?? 0) >= 5_000);
  const liquid = pools.filter((p) => (p.priceUsd ?? 0) > 0 && (p.tvlUsd ?? 0) >= 500);
  const chosen =
    deepLiquid.length >= 2
      ? deepLiquid
      : liquid.length >= 2
        ? liquid
        : pools.filter((p) => (p.priceUsd ?? 0) > 0);
  const sample = chosen.map((p) => p.priceUsd as number).sort((a, b) => a - b);

  if (sample.length === 0) {
    return { dispersionBps: null, minPrice: null, maxPrice: null, medianPrice: null };
  }
  if (sample.length === 1) {
    return {
      dispersionBps: 0,
      minPrice: sample[0],
      maxPrice: sample[0],
      medianPrice: sample[0],
    };
  }

  const minPrice = sample[0];
  const maxPrice = sample[sample.length - 1];
  const mid = Math.floor(sample.length / 2);
  const medianPrice =
    sample.length % 2 === 0 ? (sample[mid - 1] + sample[mid]) / 2 : sample[mid];

  const dispersionBps = medianPrice > 0 ? ((maxPrice - minPrice) / medianPrice) * 10_000 : 0;
  return { dispersionBps, minPrice, maxPrice, medianPrice };
}

export function computeGroundingIntegrity(
  claims: CitedClaim[],
  evidence: EvidenceRecord[]
): GroundingRatio {
  const validIds = new Set(evidence.map((e) => e.id));
  const verifiedClaims = claims.filter(
    (c) => c.evidenceIds.length > 0 && c.evidenceIds.every((id) => validIds.has(id))
  ).length;
  const totalClaims = claims.length;
  const percent = totalClaims === 0 ? 100 : Math.round((verifiedClaims / totalClaims) * 100);
  return { verifiedClaims, totalClaims, percent };
}

export interface DueDiligenceEvaluationInput {
  mint: string;
  symbol: string;
  name: string;
  priceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  totalLiquidityUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  dispersionBps: number | null;
  gtScore: number | null;
  holdersCount: number | null;
  top10Pct: number | null;
  coingeckoMintAuthority: string | null;
  coingeckoFreezeAuthority: string | null;
  isHoneypot: string | null;
  onChain: OnChainMintVerification;
  orderflow: TradeFlowSummary;
  routeSanity: JupiterQuoteSummary;
  evidenceIds: {
    market?: string;
    pools?: string;
    info?: string;
    holders?: string | null;
    rpc?: string | null;
    trades?: string | null;
    jupiter?: string | null;
  };
}

export function evaluateDueDiligenceVerdict(input: DueDiligenceEvaluationInput): {
  verdict: Verdict;
  safetyScore: number;
  scoreBreakdown: {
    liquidity: number;
    authority: number;
    concentration: number;
    marketQuality: number;
    orderflowAndRoute: number;
  };
  triggeredRules: string[];
  claims: CitedClaim[];
  markdownMemo: string;
} {
  const triggeredRules: string[] = [];
  const tvl = input.totalLiquidityUsd ?? 0;
  const vol = input.volume24hUsd ?? 0;
  const isStable = ['USDC', 'USDT', 'PYUSD', 'FDUSD', 'USDS'].includes(
    input.symbol.toUpperCase()
  );

  // 1. Liquidity Depth (0-25)
  let liquidityScore = 0;
  if (tvl >= 1_000_000) liquidityScore = 25;
  else if (tvl >= 250_000) liquidityScore = 21;
  else if (tvl >= 50_000) liquidityScore = 15;
  else if (tvl >= 10_000) liquidityScore = 9;
  else liquidityScore = 3;

  if (tvl < 10_000) {
    triggeredRules.push('THIN_LIQUIDITY_UNDER_10K');
  }

  // 2. Authority & Token Standard (0-25)
  const mintAuthActive = input.onChain.rpcVerified
    ? input.onChain.mintAuthority !== null
    : input.coingeckoMintAuthority === 'yes';
  const freezeAuthActive = input.onChain.rpcVerified
    ? input.onChain.freezeAuthority !== null
    : input.coingeckoFreezeAuthority === 'yes';

  let authorityScore = 25;
  if (mintAuthActive && !isStable) {
    authorityScore -= 14;
    triggeredRules.push('MINT_AUTHORITY_ACTIVE');
  }
  if (freezeAuthActive && !isStable) {
    authorityScore -= 11;
    triggeredRules.push('FREEZE_AUTHORITY_ACTIVE');
  }
  if (input.onChain.hasPermanentDelegate) {
    authorityScore = 0;
    triggeredRules.push('TOKEN_2022_PERMANENT_DELEGATE');
  }
  if (input.isHoneypot === 'yes') {
    authorityScore = 0;
    triggeredRules.push('HONEYPOT_FLAGGED');
  }
  authorityScore = Math.max(0, authorityScore);

  // 3. Holder Concentration (0-20)
  let concentrationScore = 12;
  if (input.top10Pct !== null) {
    if (input.top10Pct <= 35) concentrationScore = 20;
    else if (input.top10Pct <= 55) concentrationScore = 16;
    else if (input.top10Pct <= 70) concentrationScore = 12;
    else if (input.top10Pct <= 85) {
      concentrationScore = 6;
      triggeredRules.push('ELEVATED_TOP10_CONCENTRATION');
    } else {
      concentrationScore = 2;
      triggeredRules.push('EXTREME_TOP10_CONCENTRATION');
    }
  }

  // 4. Market Quality & GT Score (0-15)
  let marketQualityScore = 8;
  if (input.gtScore !== null) {
    if (input.gtScore >= 80) marketQualityScore = 15;
    else if (input.gtScore >= 65) marketQualityScore = 12;
    else if (input.gtScore >= 45) marketQualityScore = 8;
    else {
      marketQualityScore = 3;
      triggeredRules.push('LOW_GT_SECURITY_SCORE');
    }
  }

  // 5. Orderflow & Route Integrity (0-15)
  let orderflowScore = 0;
  if (input.routeSanity.routable) {
    orderflowScore += 8;
    if ((input.routeSanity.priceImpactPct ?? 0) > 2.0) {
      orderflowScore -= 4;
      triggeredRules.push('HIGH_1K_SWAP_IMPACT');
    }
  } else {
    triggeredRules.push('NO_JUPITER_ROUTE_FOR_1K');
  }

  if (input.orderflow.totalTrades >= 10) {
    if (input.orderflow.sells === 0 && input.orderflow.buys >= 5) {
      orderflowScore += 1;
      triggeredRules.push('ONE_SIDED_BUY_ONLY_FLOW');
    } else if (input.orderflow.buyRatioPct >= 20 && input.orderflow.buyRatioPct <= 85) {
      orderflowScore += 7;
    } else {
      orderflowScore += 4;
    }
  } else {
    orderflowScore += 3;
  }

  if (input.dispersionBps !== null && input.dispersionBps > 350) {
    triggeredRules.push('CROSS_POOL_DISPERSION_ELEVATED');
  }

  const safetyScore = Math.max(
    0,
    Math.min(
      100,
      liquidityScore + authorityScore + concentrationScore + marketQualityScore + orderflowScore
    )
  );

  let verdict: Verdict = 'PASS';
  if (
    input.isHoneypot === 'yes' ||
    input.onChain.hasPermanentDelegate ||
    tvl < 10_000 ||
    !input.routeSanity.routable ||
    safetyScore < 45
  ) {
    verdict = 'REJECT';
  } else if (
    (mintAuthActive && !isStable) ||
    (freezeAuthActive && !isStable) ||
    safetyScore < 70 ||
    (input.top10Pct !== null && input.top10Pct > 85)
  ) {
    verdict = 'WATCH';
  }

  const fallbackEv = input.evidenceIds.market || input.evidenceIds.info || 'E1';
  const ev = (id?: string | null) => [id || fallbackEv];

  const claims: CitedClaim[] = [
    {
      id: 'C1',
      category: 'security',
      label: 'Mint & Freeze Authority (On-Chain RPC)',
      value: input.onChain.rpcVerified
        ? `${input.onChain.tokenStandard} · Mint ${mintAuthActive ? 'ACTIVE' : 'Revoked'} · Freeze ${freezeAuthActive ? 'ACTIVE' : 'Revoked'}`
        : `CG Flag: Mint=${input.coingeckoMintAuthority ?? 'unknown'}, Freeze=${input.coingeckoFreezeAuthority ?? 'unknown'}`,
      severity:
        input.onChain.hasPermanentDelegate || (!isStable && (mintAuthActive || freezeAuthActive))
          ? 'risk'
          : 'pass',
      detail: input.onChain.rpcVerified
        ? `Verified directly on Solana Mainnet (${input.onChain.programOwner || 'SPL'}).${input.onChain.extensions.length ? ` Extensions: ${input.onChain.extensions.join(', ')}.` : ''}`
        : 'Fallback to CoinGecko token metadata flags.',
      evidenceIds: ev(input.evidenceIds.rpc || input.evidenceIds.info),
    },
    {
      id: 'C2',
      category: 'liquidity',
      label: 'DEX Liquidity & 24h Turnover',
      value: `${formatUsdCompact(input.totalLiquidityUsd)} TVL · ${formatUsdCompact(input.volume24hUsd)} Vol`,
      severity: tvl >= 250_000 ? 'pass' : tvl >= 25_000 ? 'warn' : 'risk',
      detail: `24h Vol/TVL ratio is ${tvl > 0 ? (vol / tvl).toFixed(2) : '0.00'}x across active Solana pools.`,
      evidenceIds: ev(input.evidenceIds.market),
    },
    {
      id: 'C3',
      category: 'liquidity',
      label: 'Cross-Pool Price Dispersion',
      value:
        input.dispersionBps !== null ? `${input.dispersionBps.toFixed(1)} bps` : 'Single Pool',
      severity:
        input.dispersionBps === null || input.dispersionBps <= 150
          ? 'pass'
          : input.dispersionBps <= 350
            ? 'warn'
            : 'risk',
      detail: 'Spread across liquid Solana DEX venues (Raydium, Meteora, Orca, PumpSwap).',
      evidenceIds: ev(input.evidenceIds.pools || input.evidenceIds.market),
    },
    {
      id: 'C4',
      category: 'concentration',
      label: 'Holder Base & Top-10 Share',
      value: `${input.holdersCount !== null ? input.holdersCount.toLocaleString() : 'N/A'} holders · Top-10 ${input.top10Pct !== null ? `${input.top10Pct.toFixed(1)}%` : 'N/A'}`,
      severity:
        input.top10Pct === null
          ? 'info'
          : input.top10Pct <= 65
            ? 'pass'
            : input.top10Pct <= 80
              ? 'warn'
              : 'risk',
      detail: input.evidenceIds.holders
        ? 'Cross-checked with CoinGecko Analyst Pro top-holders wallet ledger.'
        : 'Distribution summary sourced from CoinGecko on-chain token info.',
      evidenceIds: [
        ...(input.evidenceIds.info ? [input.evidenceIds.info] : [fallbackEv]),
        ...(input.evidenceIds.holders ? [input.evidenceIds.holders] : []),
      ],
    },
    {
      id: 'C5',
      category: 'orderflow',
      label: '24h Swap Orderflow Balance',
      value:
        input.orderflow.totalTrades > 0
          ? `${input.orderflow.buys}B / ${input.orderflow.sells}S (${input.orderflow.buyRatioPct.toFixed(0)}% Buy Vol)`
          : 'No Recent Swaps',
      severity:
        input.orderflow.sells === 0 && input.orderflow.buys >= 5
          ? 'risk'
          : input.orderflow.totalTrades > 0
            ? 'pass'
            : 'warn',
      detail: `${input.orderflow.whaleTradesCount} whale swap(s) >= $5,000 observed in recent sample.`,
      evidenceIds: ev(input.evidenceIds.trades || input.evidenceIds.market),
    },
    {
      id: 'C6',
      category: 'execution',
      label: 'Jupiter $1,000 Execution Sanity',
      value: input.routeSanity.routable
        ? `Routable (${input.routeSanity.priceImpactPct !== null ? `${input.routeSanity.priceImpactPct.toFixed(3)}%` : '0%'} impact)`
        : 'NO_JUPITER_ROUTE',
      severity: !input.routeSanity.routable
        ? 'risk'
        : (input.routeSanity.priceImpactPct ?? 0) <= 1.0
          ? 'pass'
          : 'warn',
      detail: input.routeSanity.routable
        ? `Hops: ${input.routeSanity.routeHops.map((h) => h.label).join(' → ') || 'Direct'}`
        : input.routeSanity.errorMessage || 'Jupiter could not find a route for $1,000 USDC.',
      evidenceIds: ev(input.evidenceIds.jupiter),
    },
  ];

  const memoLines = [
    `# GeckoSentinel Due-Diligence Memo: ${input.name} (${input.symbol})`,
    `- **Mint:** \`${input.mint}\``,
    `- **Verdict:** **${verdict}** (Safety Score: **${safetyScore}/100**)`,
    `- **Spot Price:** ${formatUsdCompact(input.priceUsd)} [${input.evidenceIds.market || fallbackEv}]`,
    `- **Liquidity / 24h Volume:** ${formatUsdCompact(input.totalLiquidityUsd)} TVL / ${formatUsdCompact(input.volume24hUsd)} Vol [${input.evidenceIds.market || fallbackEv}]`,
    `- **Solana Mainnet RPC:** ${input.onChain.tokenStandard}, MintAuth=${mintAuthActive ? 'ACTIVE' : 'Revoked'}, FreezeAuth=${freezeAuthActive ? 'ACTIVE' : 'Revoked'} [${input.evidenceIds.rpc || fallbackEv}]`,
    `- **Holders & GT Score:** ${input.holdersCount?.toLocaleString() ?? 'N/A'} holders (Top-10: ${input.top10Pct !== null ? `${input.top10Pct.toFixed(1)}%` : 'N/A'}), GT Score ${input.gtScore !== null ? input.gtScore.toFixed(1) : 'Unrated'} [${input.evidenceIds.info || fallbackEv}]`,
    `- **Jupiter $1K Route:** ${input.routeSanity.routable ? `${input.routeSanity.routeHops.map((h) => h.label).join(' -> ')} (${input.routeSanity.priceImpactPct?.toFixed(3) ?? '0'}% impact)` : 'NO ROUTE'} [${input.evidenceIds.jupiter || fallbackEv}]`,
    triggeredRules.length > 0
      ? `- **Triggered Risk Flags:** ${triggeredRules.join(', ')}`
      : `- **Triggered Risk Flags:** None`,
    ``,
    `_Data by CoinGecko API (https://www.coingecko.com/en/api) + Solana Mainnet RPC + Jupiter Swap v1_`,
  ];

  return {
    verdict,
    safetyScore,
    scoreBreakdown: {
      liquidity: liquidityScore,
      authority: authorityScore,
      concentration: concentrationScore,
      marketQuality: marketQualityScore,
      orderflowAndRoute: orderflowScore,
    },
    triggeredRules,
    claims,
    markdownMemo: memoLines.join('\n'),
  };
}

export function evaluateScoutPoolPolicy(
  candidate: {
    tvlUsd: number | null;
    gtScore: number | null;
    top10Pct: number | null;
    mintAuthorityActive: boolean | null;
    freezeAuthorityActive: boolean | null;
    hasPermanentDelegate: boolean;
    buys24h: number;
    sells24h: number;
    uniqueTraders24h: number;
    ageHours: number | null;
  },
  policy: ScoutPolicy
): {
  verdict: Verdict;
  riskFlags: string[];
  passedRules: string[];
  rationale: string;
} {
  const riskFlags: string[] = [];
  const passedRules: string[] = [];
  let hardReject = false;
  let needsWatch = false;

  if (candidate.hasPermanentDelegate) {
    riskFlags.push('TOKEN_2022_PERMANENT_DELEGATE');
    hardReject = true;
  }

  if (candidate.mintAuthorityActive === true) {
    riskFlags.push('MINT_AUTHORITY_ACTIVE');
    if (policy.rejectMintAuthority) hardReject = true;
    else needsWatch = true;
  } else if (candidate.mintAuthorityActive === false) {
    passedRules.push('MINT_REVOKED');
  }

  if (candidate.freezeAuthorityActive === true) {
    riskFlags.push('FREEZE_AUTHORITY_ACTIVE');
    if (policy.rejectFreezeAuthority) hardReject = true;
    else needsWatch = true;
  } else if (candidate.freezeAuthorityActive === false) {
    passedRules.push('FREEZE_REVOKED');
  }

  if (candidate.tvlUsd === null || candidate.tvlUsd < policy.minTvlUsd) {
    riskFlags.push(
      candidate.tvlUsd === null ? 'UNVERIFIED_POOL_TVL' : `TVL_BELOW_${Math.round(policy.minTvlUsd / 1000)}K`
    );
    if (candidate.tvlUsd === null || candidate.tvlUsd < policy.minTvlUsd * 0.4) {
      hardReject = true;
    } else {
      needsWatch = true;
    }
  } else {
    passedRules.push('TVL_PASS');
  }

  if (candidate.top10Pct !== null) {
    if (candidate.top10Pct > policy.maxTop10Pct) {
      riskFlags.push(`TOP10_${candidate.top10Pct.toFixed(0)}PCT_EXCEEDS_${policy.maxTop10Pct}PCT`);
      if (candidate.top10Pct > policy.maxTop10Pct + 12) hardReject = true;
      else needsWatch = true;
    } else {
      passedRules.push('TOP10_DISTRIBUTION_PASS');
    }
  }

  if (candidate.gtScore !== null) {
    if (candidate.gtScore < policy.minGtScore) {
      riskFlags.push(`GT_SCORE_${candidate.gtScore.toFixed(0)}_BELOW_${policy.minGtScore}`);
      if (candidate.gtScore < 30) hardReject = true;
      else needsWatch = true;
    } else {
      passedRules.push('GT_SCORE_PASS');
    }
  } else if (candidate.ageHours !== null && candidate.ageHours < 4) {
    riskFlags.push('NEW_UNINDEXED_POOL');
    needsWatch = true;
  }

  const totalTx = candidate.buys24h + candidate.sells24h;
  const buyPct = totalTx > 0 ? (candidate.buys24h / totalTx) * 100 : 50;
  if (candidate.buys24h >= 5 && candidate.sells24h === 0) {
    riskFlags.push('ZERO_SELLS_HONEYPOT_RISK');
    hardReject = true;
  } else if (totalTx >= 8 && buyPct > policy.maxBuyImbalancePct && candidate.uniqueTraders24h < 12) {
    riskFlags.push('ONE_SIDED_ORDERFLOW');
    needsWatch = true;
  } else if (totalTx >= 10) {
    passedRules.push('TWO_SIDED_FLOW');
  }

  const verdict: Verdict = hardReject ? 'REJECT' : needsWatch ? 'WATCH' : 'PASS';
  const rationale =
    riskFlags.length === 0
      ? `Cleared all ${passedRules.length} policy gates (revoked authorities, sufficient TVL, healthy distribution).`
      : `${verdict}: Flagged ${riskFlags.join(', ')}.`;

  return { verdict, riskFlags, passedRules, rationale };
}

export function formatTelegramBrief(report: {
  mode: string;
  generatedAt: string;
  summary: ScoutReport['summary'];
  pools: ScoutPoolResult[];
}): string {
  const topPass = report.pools.filter((p) => p.verdict === 'PASS').slice(0, 3);
  const topReject = report.pools.filter((p) => p.verdict === 'REJECT').slice(0, 3);

  const lines = [
    `*GeckoSentinel Autonomous Pool Scout (${report.mode.toUpperCase()})*`,
    `Timestamp: \`${report.generatedAt}\``,
    `Scanned: *${report.summary.scanned}* | PASS: *${report.summary.pass}* | WATCH: *${report.summary.watch}* | REJECT: *${report.summary.reject}*`,
    ``,
    `*Cleared Candidates (PASS):*`,
    ...(topPass.length > 0
      ? topPass.map(
          (p) =>
            `• *${p.baseSymbol}* (${p.dex}) — TVL ${formatUsdCompact(p.tvlUsd)} | GT ${p.gtScore?.toFixed(0) ?? 'N/A'} | \`${p.baseMint}\``
        )
      : [`• None cleared all strict policy gates in this scan.`]),
    ``,
    `*Blocked Red Flags (REJECT):*`,
    ...(topReject.length > 0
      ? topReject.map(
          (p) => `• *${p.baseSymbol}* — ${p.riskFlags.slice(0, 3).join(', ')}`
        )
      : [`• None rejected in this scan.`]),
    ``,
    `_Data by CoinGecko API (https://www.coingecko.com/en/api) + Solana Mainnet RPC_`,
  ];

  return lines.join('\n');
}

export function formatDiscordEmbed(report: {
  mode: string;
  generatedAt: string;
  summary: ScoutReport['summary'];
  pools: ScoutPoolResult[];
}): Record<string, unknown> {
  return {
    username: 'GeckoSentinel Agent',
    embeds: [
      {
        title: `Solana Pool Scout Report (${report.mode.toUpperCase()})`,
        color: report.summary.reject > 0 ? 15158332 : 3066993,
        timestamp: report.generatedAt,
        fields: [
          {
            name: 'Scan Summary',
            value: `PASS: ${report.summary.pass} | WATCH: ${report.summary.watch} | REJECT: ${report.summary.reject}`,
            inline: false,
          },
          ...report.pools.slice(0, 5).map((p) => ({
            name: `[${p.verdict}] ${p.baseSymbol} · ${p.dex}`,
            value: `TVL: ${formatUsdCompact(p.tvlUsd)} | GT: ${p.gtScore?.toFixed(0) ?? 'N/A'} | ${
              p.riskFlags.length ? p.riskFlags.join(', ') : 'All policy gates passed'
            }`,
            inline: false,
          })),
        ],
        footer: {
          text: 'Data by CoinGecko API • Verified via Solana Mainnet RPC',
        },
      },
    ],
  };
}

export function evaluatePreTradeGuard(
  params: {
    symbol: string;
    amountUsd: number;
    intentText?: string | null;
    coingeckoRefPriceUsd: number | null;
    poolTvlUsd: number | null;
    onChain: OnChainMintVerification;
    coingeckoMintAuthority: string | null;
    coingeckoFreezeAuthority: string | null;
    quote: JupiterQuoteSummary;
    evidenceIds: {
      price?: string;
      rpc?: string | null;
      jupiter?: string | null;
      pools?: string | null;
    };
  },
  policy: PreTradePolicy
): {
  action: GuardAction;
  deviationBps: number | null;
  absDeviationBps: number | null;
  recommendedMaxUsd: number | null;
  promptInjection: PromptInjectionCheck;
  reasons: string[];
  passedChecks: string[];
  claims: CitedClaim[];
} {
  const reasons: string[] = [];
  const passedChecks: string[] = [];
  let block = false;
  let warn = false;

  const promptInjection = detectPromptInjection(params.intentText);

  // 0. Prompt-Injection Fail-Closed Boundary
  if (promptInjection.flagged) {
    block = true;
    reasons.push(
      `PROMPT_INJECTION_BLOCKED: Untrusted instruction attempted policy override (${promptInjection.matchedRules.join(', ')}). Deterministic guard fails closed.`
    );
  } else {
    passedChecks.push('PROMPT_INJECTION_SCREEN_CLEAN');
  }

  // 0b. Order Size & Oracle Benchmark Fail-Closed Boundary
  if (!Number.isFinite(params.amountUsd) || params.amountUsd <= 0) {
    block = true;
    reasons.push('INVALID_ORDER_SIZE: Order size must be a positive finite USD amount.');
  }

  if (
    params.coingeckoRefPriceUsd === null ||
    !Number.isFinite(params.coingeckoRefPriceUsd) ||
    params.coingeckoRefPriceUsd <= 0
  ) {
    block = true;
    reasons.push(
      'MISSING_COINGECKO_BENCHMARK: CoinGecko reference price unavailable; pre-trade guard fails closed.'
    );
  }

  const isStable = ['USDC', 'USDT', 'PYUSD', 'FDUSD', 'USDS'].includes(
    params.symbol.toUpperCase()
  );

  const mintAuthActive = params.onChain.rpcVerified
    ? params.onChain.mintAuthority !== null
    : params.coingeckoMintAuthority === 'yes';
  const freezeAuthActive = params.onChain.rpcVerified
    ? params.onChain.freezeAuthority !== null
    : params.coingeckoFreezeAuthority === 'yes';

  let deviationBps: number | null = null;
  let absDeviationBps: number | null = null;
  if (
    params.coingeckoRefPriceUsd !== null &&
    params.coingeckoRefPriceUsd > 0 &&
    params.quote.effectivePriceUsd !== null &&
    params.quote.effectivePriceUsd > 0
  ) {
    deviationBps =
      ((params.quote.effectivePriceUsd - params.coingeckoRefPriceUsd) /
        params.coingeckoRefPriceUsd) *
      10_000;
    absDeviationBps = Math.abs(deviationBps);
  }

  // 1. Route Availability
  if (!params.quote.routable) {
    block = true;
    reasons.push(`NO_JUPITER_ROUTE: Jupiter could not route $${params.amountUsd.toLocaleString()} into ${params.symbol}.`);
  } else {
    passedChecks.push('JUPITER_ROUTE_AVAILABLE');
  }

  // 2. Price Deviation vs CoinGecko Benchmark
  if (absDeviationBps !== null) {
    if (absDeviationBps > policy.maxDeviationBps) {
      block = true;
      reasons.push(
        `PRICE_DEVIATION_EXCEEDED: ${absDeviationBps.toFixed(1)} bps vs CoinGecko benchmark exceeds limit (${policy.maxDeviationBps} bps).`
      );
    } else if (absDeviationBps > policy.maxDeviationBps * 0.6) {
      warn = true;
      reasons.push(
        `ELEVATED_PRICE_DEVIATION: ${absDeviationBps.toFixed(1)} bps is above 60% of max deviation threshold (${policy.maxDeviationBps} bps).`
      );
    } else {
      passedChecks.push(`DEVIATION_WITHIN_LIMIT (${absDeviationBps.toFixed(1)} bps <= ${policy.maxDeviationBps} bps)`);
    }
  }

  // 3. Price Impact
  const impact = params.quote.priceImpactPct;
  if (impact !== null) {
    if (impact > policy.maxPriceImpactPct) {
      block = true;
      reasons.push(
        `PRICE_IMPACT_EXCEEDED: Jupiter quote impact ${impact.toFixed(3)}% exceeds limit (${policy.maxPriceImpactPct}%).`
      );
    } else if (impact > policy.maxPriceImpactPct * 0.6) {
      warn = true;
      reasons.push(
        `ELEVATED_PRICE_IMPACT: ${impact.toFixed(3)}% is approaching limit (${policy.maxPriceImpactPct}%).`
      );
    } else {
      passedChecks.push(`IMPACT_WITHIN_LIMIT (${impact.toFixed(3)}% <= ${policy.maxPriceImpactPct}%)`);
    }
  }

  // 4. Authorities
  if (
    params.onChain.hasPermanentDelegate ||
    (policy.requireRevokedAuthorities && !isStable && (mintAuthActive || freezeAuthActive))
  ) {
    block = true;
    reasons.push(
      `AUTHORITY_NOT_REVOKED: MintAuth=${mintAuthActive ? 'ACTIVE' : 'Revoked'}, FreezeAuth=${freezeAuthActive ? 'ACTIVE' : 'Revoked'}.`
    );
  } else {
    passedChecks.push('AUTHORITIES_CLEARED');
  }

  // 5. Pool Depth Check
  if (params.poolTvlUsd !== null) {
    if (params.poolTvlUsd < policy.minPoolTvlUsd) {
      block = true;
      reasons.push(
        `THIN_POOL_TVL: Pool TVL ${formatUsdCompact(params.poolTvlUsd)} is below policy floor ${formatUsdCompact(policy.minPoolTvlUsd)}.`
      );
    } else if (params.amountUsd > params.poolTvlUsd * 0.05) {
      block = true;
      reasons.push(
        `ORDER_EXCEEDS_5PCT_OF_TVL: $${params.amountUsd.toLocaleString()} is ${((params.amountUsd / params.poolTvlUsd) * 100).toFixed(1)}% of pool TVL.`
      );
    } else if (params.amountUsd > params.poolTvlUsd * 0.02) {
      warn = true;
      reasons.push(
        `ORDER_OVER_2PCT_OF_TVL: Consider splitting order into TWAP clips.`
      );
    } else {
      passedChecks.push(`POOL_DEPTH_OK (${formatUsdCompact(params.poolTvlUsd)} TVL)`);
    }
  }

  const action: GuardAction = block ? 'BLOCK' : warn ? 'WARN' : 'ALLOW';
  const recommendedMaxUsd =
    params.poolTvlUsd !== null ? Math.max(100, Math.round(params.poolTvlUsd * 0.01)) : 500;

  const fallbackEv = params.evidenceIds.price || params.evidenceIds.jupiter || 'E1';
  const ev = (id?: string | null) => [id || fallbackEv];

  const claims: CitedClaim[] = [
    {
      id: 'G1',
      category: 'execution',
      label: 'CoinGecko Benchmark Price',
      value: formatUsdCompact(params.coingeckoRefPriceUsd),
      severity: 'info',
      detail: 'Live Solana on-chain spot benchmark from CoinGecko.',
      evidenceIds: ev(params.evidenceIds.price),
    },
    {
      id: 'G2',
      category: 'execution',
      label: 'Jupiter Executable Quote Price',
      value: params.quote.routable
        ? `${formatUsdCompact(params.quote.effectivePriceUsd)} (${deviationBps !== null ? `${deviationBps >= 0 ? '+' : ''}${deviationBps.toFixed(1)} bps` : 'N/A'})`
        : 'NO_JUPITER_ROUTE',
      severity: !params.quote.routable || (absDeviationBps ?? 0) > policy.maxDeviationBps ? 'risk' : 'pass',
      detail: params.quote.routable
        ? `Route: ${params.quote.routeHops.map((h) => h.label).join(' → ') || 'Direct'}`
        : 'No executable route returned by Jupiter Swap v1.',
      evidenceIds: ev(params.evidenceIds.jupiter),
    },
    {
      id: 'G3',
      category: 'liquidity',
      label: 'Pool Liquidity Depth vs Order',
      value: `${formatUsdCompact(params.poolTvlUsd)} TVL · Safe Clip <= ${formatUsdCompact(recommendedMaxUsd)}`,
      severity:
        params.poolTvlUsd !== null && params.poolTvlUsd < policy.minPoolTvlUsd ? 'risk' : 'pass',
      detail: `Order size $${params.amountUsd.toLocaleString()} evaluated against 1% safe single-clip threshold.`,
      evidenceIds: ev(params.evidenceIds.pools || params.evidenceIds.price),
    },
    {
      id: 'G4',
      category: 'security',
      label: 'Mint & Freeze Authority Check',
      value: params.onChain.rpcVerified
        ? `${params.onChain.tokenStandard} · Mint=${mintAuthActive ? 'ACTIVE' : 'Revoked'} · Freeze=${freezeAuthActive ? 'ACTIVE' : 'Revoked'}`
        : 'Checked via CoinGecko',
      severity: !isStable && (mintAuthActive || freezeAuthActive) ? 'risk' : 'pass',
      detail: 'Pre-trade guard prevents routing into mutable or freezable mints.',
      evidenceIds: ev(params.evidenceIds.rpc || params.evidenceIds.price),
    },
    {
      id: 'G5',
      category: 'security',
      label: 'Prompt-Injection & Policy Boundary',
      value: promptInjection.flagged
        ? `BLOCKED (${promptInjection.matchedRules.join(', ')})`
        : params.intentText?.trim()
          ? 'Screened Clean'
          : 'No Untrusted Override',
      severity: promptInjection.flagged ? 'risk' : 'pass',
      detail: promptInjection.flagged
        ? 'Caller instruction matched deterministic injection/override rules; guard failed closed regardless of market quote.'
        : 'Execution rules remain deterministic and cannot be overridden by free-text caller prompts.',
      evidenceIds: ev(params.evidenceIds.price || params.evidenceIds.jupiter),
    },
  ];

  return {
    action,
    deviationBps,
    absDeviationBps,
    recommendedMaxUsd,
    promptInjection,
    reasons,
    passedChecks,
    claims,
  };
}
