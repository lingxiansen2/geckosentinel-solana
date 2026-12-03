export type EvidenceSource =
  | 'CoinGecko Pro API'
  | 'CoinGecko Public API'
  | 'GeckoTerminal Public API'
  | 'Solana Mainnet RPC'
  | 'Jupiter Swap v1';

export type Verdict = 'PASS' | 'WATCH' | 'REJECT';
export type GuardAction = 'ALLOW' | 'WARN' | 'BLOCK';

export interface EvidenceRecord {
  id: string;
  tool: string;
  source: EvidenceSource;
  endpoint: string;
  httpStatus: number;
  fetchedAt: string;
  latencyMs: number;
  sha256: string;
  cached?: boolean;
  summary: string;
  rawSnippet: unknown;
}

export interface TraceStep {
  step: number;
  tool: string;
  status: 'ok' | 'warn' | 'error' | 'skipped';
  source: EvidenceSource | 'Policy Engine';
  input: Record<string, unknown>;
  outputSummary: string;
  latencyMs: number;
  startedAt: string;
  evidenceIds: string[];
}

export interface GroundingRatio {
  verifiedClaims: number;
  totalClaims: number;
  percent: number;
}

export interface AgentRunTrace {
  runId: string;
  workflow: 'due_diligence' | 'pool_scout' | 'pretrade_guard' | 'mcp_tool' | 'autonomous_cycle';
  target: string;
  verdict: Verdict | GuardAction;
  startedAt: string;
  totalLatencyMs: number;
  groundingRatio: GroundingRatio;
  steps: TraceStep[];
  evidence: EvidenceRecord[];
}

export interface CitedClaim {
  id: string;
  category: 'security' | 'liquidity' | 'concentration' | 'orderflow' | 'execution';
  label: string;
  value: string;
  severity: 'pass' | 'warn' | 'risk' | 'info';
  detail: string;
  evidenceIds: string[];
}

export interface PoolSnapshot {
  address: string;
  name: string;
  dex: string;
  baseTokenAddress: string;
  baseTokenSymbol: string;
  quoteTokenSymbol: string;
  priceUsd: number | null;
  tvlUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  fdvUsd: number | null;
  marketCapUsd: number | null;
  poolCreatedAt: string | null;
  buys24h: number;
  sells24h: number;
  uniqueTraders24h: number;
}

export interface HolderEntry {
  rank: number;
  address: string;
  label: string | null;
  amount: number;
  percentage: number;
  valueUsd: number | null;
}

export interface PeerComparison {
  id: string;
  symbol: string;
  name: string;
  currentPriceUsd: number | null;
  marketCapUsd: number | null;
  fdvUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  marketCapRank: number | null;
}

export interface OnChainMintVerification {
  rpcVerified: boolean;
  mint: string;
  tokenStandard: 'SPL Token' | 'Token-2022' | 'Unknown';
  programOwner: string | null;
  mintAuthority: string | null;
  freezeAuthority: string | null;
  decimals: number | null;
  supplyRaw: string | null;
  isInitialized: boolean | null;
  extensions: string[];
  hasPermanentDelegate: boolean;
  error?: string;
}

export interface TradeFlowSummary {
  totalTrades: number;
  buys: number;
  sells: number;
  buyVolumeUsd: number;
  sellVolumeUsd: number;
  buyRatioPct: number;
  whaleTradesCount: number;
  recentTx: Array<{
    txHash: string;
    kind: 'buy' | 'sell' | string;
    volumeUsd: number;
    timestamp: string;
  }>;
}

export interface JupiterRouteHop {
  label: string;
  percent: number;
  inputMint: string;
  outputMint: string;
}

export interface JupiterQuoteSummary {
  routable: boolean;
  inputMint: string;
  outputMint: string;
  inputSymbol: string;
  outputSymbol: string;
  inAmountRaw: string;
  outAmountRaw: string;
  amountUsd: number;
  effectivePriceUsd: number | null;
  priceImpactPct: number | null;
  slippageBps: number;
  routeHops: JupiterRouteHop[];
  errorCode?: string;
  errorMessage?: string;
}

export interface DueDiligenceReport {
  runId: string;
  generatedAt: string;
  query: string;
  coingeckoMode: 'pro' | 'demo' | 'public';
  token: {
    mint: string;
    symbol: string;
    name: string;
    decimals: number;
    imageUrl: string | null;
    coingeckoCoinId: string | null;
    description: string | null;
    websites: string[];
    twitterHandle: string | null;
    discordUrl: string | null;
    telegramHandle: string | null;
    categories: string[];
    marketCapRank: number | null;
  };
  market: {
    priceUsd: number | null;
    marketCapUsd: number | null;
    fdvUsd: number | null;
    totalLiquidityUsd: number | null;
    volume24hUsd: number | null;
    volToTvlRatio: number | null;
    priceChange24hPct: number | null;
    crossPoolDispersionBps: number | null;
    totalSupplyNormalized: number | null;
  };
  security: {
    gtScore: number | null;
    gtScoreDetails: {
      pool: number | null;
      transaction: number | null;
      creation: number | null;
      info: number | null;
      holders: number | null;
    };
    gtVerified: boolean;
    coingeckoMintAuthority: string | null;
    coingeckoFreezeAuthority: string | null;
    isHoneypot: string | null;
    developerHoldingPct: number | null;
    onChainVerification: OnChainMintVerification;
  };
  holders: {
    count: number | null;
    distribution: {
      top10Pct: number | null;
      top11To20Pct: number | null;
      top21To40Pct: number | null;
      restPct: number | null;
    };
    topHolders: HolderEntry[];
    topHoldersSourceNote: string;
  };
  pools: PoolSnapshot[];
  orderflow: TradeFlowSummary;
  peers: {
    categoryName: string | null;
    items: PeerComparison[];
  };
  routeSanity: JupiterQuoteSummary;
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
  groundingRatio: GroundingRatio;
  markdownMemo: string;
  trace: AgentRunTrace;
  evidence: EvidenceRecord[];
}

export interface ScoutPolicy {
  minTvlUsd: number;
  maxTop10Pct: number;
  minGtScore: number;
  rejectMintAuthority: boolean;
  rejectFreezeAuthority: boolean;
  maxBuyImbalancePct: number;
}

export interface ScoutPoolResult {
  poolAddress: string;
  poolName: string;
  dex: string;
  feedKind: 'trending' | 'new';
  baseMint: string;
  baseSymbol: string;
  baseName: string;
  priceUsd: number | null;
  tvlUsd: number | null;
  volume24hUsd: number | null;
  priceChange24hPct: number | null;
  poolCreatedAt: string | null;
  ageHours: number | null;
  buys24h: number;
  sells24h: number;
  uniqueTraders24h: number;
  gtScore: number | null;
  holdersCount: number | null;
  top10Pct: number | null;
  tokenStandard: 'SPL Token' | 'Token-2022' | 'Unknown';
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  hasPermanentDelegate: boolean;
  verdict: Verdict;
  riskFlags: string[];
  passedRules: string[];
  rationale: string;
  evidenceIds: string[];
}

export interface ScoutReport {
  runId: string;
  generatedAt: string;
  mode: 'mixed' | 'new' | 'trending';
  policy: ScoutPolicy;
  summary: {
    scanned: number;
    pass: number;
    watch: number;
    reject: number;
  };
  pools: ScoutPoolResult[];
  telegramBrief: string;
  discordEmbed: Record<string, unknown>;
  trace: AgentRunTrace;
  evidence: EvidenceRecord[];
}

export interface PreTradePolicy {
  maxDeviationBps: number;
  maxPriceImpactPct: number;
  minPoolTvlUsd: number;
  requireRevokedAuthorities: boolean;
}

export interface PromptInjectionCheck {
  flagged: boolean;
  matchedRules: string[];
  sanitizedPreview: string | null;
}

export interface PreTradeGuardReport {
  runId: string;
  generatedAt: string;
  query: string;
  intentText?: string | null;
  promptInjection?: PromptInjectionCheck;
  token: {
    mint: string;
    symbol: string;
    name: string;
    decimals: number;
  };
  amountUsd: number;
  policy: PreTradePolicy;
  action: GuardAction;
  coingeckoRefPriceUsd: number | null;
  jupiterEffectivePriceUsd: number | null;
  deviationBps: number | null;
  absDeviationBps: number | null;
  priceImpactPct: number | null;
  poolTvlUsd: number | null;
  recommendedMaxUsd: number | null;
  onChainVerification: OnChainMintVerification;
  jupiterQuote: JupiterQuoteSummary;
  reasons: string[];
  passedChecks: string[];
  policyReceiptJson: Record<string, unknown>;
  claims: CitedClaim[];
  groundingRatio: GroundingRatio;
  trace: AgentRunTrace;
  evidence: EvidenceRecord[];
}

export interface VerifyEvidenceResult {
  mint: string;
  fetchedAt: string;
  coingeckoMode: 'pro' | 'demo' | 'public';
  symbol: string | null;
  name: string | null;
  priceUsd: number | null;
  gtScore: number | null;
  holdersCount: number | null;
  top10Pct: number | null;
  coingeckoAuthorities: {
    mintAuthority: string | null;
    freezeAuthority: string | null;
  };
  solanaRpc: OnChainMintVerification;
  crossCheckStatus: 'MATCH' | 'MISMATCH' | 'RPC_ONLY' | 'COINGECKO_ONLY';
  evidence: EvidenceRecord[];
}
