export type AgentId =
  | 'chief_wealth_banker'
  | 'client_intelligence'
  | 'market_intelligence'
  | 'portfolio_management'
  | 'risk_management'
  | 'tax_estate_planning'
  | 'compliance_governance';

export type MarketRegimeId = 'ELEVATED_VOLATILITY' | 'CALM_EXPANSION';

export type ComplianceStatus = 'PASS' | 'REVIEW' | 'FAIL';

export type ProposalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'REVISION_REQUESTED';

export type ProposalCategory =
  | 'REBALANCE_TRADE'
  | 'CONCENTRATION_TRIM'
  | 'TAX_LOSS_HARVEST'
  | 'LIQUIDITY_BUFFER'
  | 'ESTATE_REFERRAL'
  | 'KYC_REFRESH';

export type AssetClass = 'Equities' | 'Fixed Income' | 'Alternatives' | 'Cash & Equivalents';

export type AccountTaxType = 'Taxable Trust' | 'Tax-Deferred IRA' | 'Corporate Holding' | 'Offshore Custody';

export interface MandateTarget {
  assetClass: AssetClass;
  targetPct: number;
  minPct: number;
  maxPct: number;
}

export interface FamilyEntity {
  id: string;
  name: string;
  type: 'Revocable Trust' | 'Dynasty Trust' | 'Holding Company' | 'Foundation' | 'Education Trust';
  jurisdiction: string;
  primaryBeneficiaries: string;
  lastReviewedDate: string;
  status: 'Current' | 'Attention Needed';
  gapNote?: string;
}

export interface PortfolioHolding {
  id: string;
  ticker: string;
  name: string;
  assetClass: AssetClass;
  sector: string;
  custodian: string;
  accountType: AccountTaxType;
  currency: string;
  shares: number;
  price: number;
  marketValue: number;
  costBasis: number;
  holdingPeriod: 'Long-Term' | 'Short-Term';
  beta: number;
  dividendYieldPct: number;
  durationYears?: number;
  recentPurchaseWithin30Days?: boolean;
}

export interface HouseholdProfile {
  id: string;
  name: string;
  primaryContacts: string;
  domicile: string;
  taxResidency: string;
  marginalCapGainsRatePct: number;
  marginalOrdinaryRatePct: number;
  riskTolerance: 'Conservative' | 'Moderate-Balanced' | 'Moderate-Growth' | 'Growth';
  maxDrawdownTolerancePct: number;
  maxSingleIssuerPct: number;
  minLiquidityReserveUsd: number;
  liquidityHorizonMonths: number;
  upcomingCashNeedDescription: string;
  upcomingCashNeedUsd: number;
  kycLastVerifiedDate: string;
  kycExpiryDate: string;
  kycStatus: 'Verified' | 'Review Required';
  primaryObjectives: string[];
  recentLifeEvents: string[];
  mandateTargets: MandateTarget[];
  entities: FamilyEntity[];
  holdings: PortfolioHolding[];
}

export interface MarketSnapshot {
  regime: MarketRegimeId;
  label: string;
  asOfTimestamp: string;
  vix: number;
  vix3m: number;
  vvix: number;
  termStructureSignal: 'Backwardation (Stress)' | 'Contango (Normal)';
  sp500FiveDayPct: number;
  nasdaqFiveDayPct: number;
  us10YTreasuryPct: number;
  creditSpreadBps: number;
  macroHeadline: string;
  centralBankNote: string;
  sectorImpacts: Array<{
    sector: string;
    fiveDayPct: number;
    volatilityNote: string;
  }>;
}

export interface AllocationRow {
  assetClass: AssetClass;
  marketValue: number;
  actualPct: number;
  targetPct: number;
  driftPct: number;
  withinBand: boolean;
}

export interface ConcentrationAlert {
  ticker: string;
  name: string;
  marketValue: number;
  weightPct: number;
  limitPct: number;
  excessPct: number;
  breached: boolean;
}

export interface PortfolioAnalytics {
  householdId: string;
  totalAum: number;
  totalCostBasis: number;
  totalUnrealizedGainLoss: number;
  weightedBeta: number;
  estimatedAnnualIncomeUsd: number;
  allocation: AllocationRow[];
  sectorExposure: Array<{ sector: string; marketValue: number; weightPct: number }>;
  custodianBreakdown: Array<{ custodian: string; marketValue: number; weightPct: number }>;
  topHoldings: Array<PortfolioHolding & { weightPct: number }>;
  concentrationAlerts: ConcentrationAlert[];
  cashReserveUsd: number;
  liquidityCoverageRatio: number;
  computedAt: string;
}

export interface StressScenarioResult {
  scenarioId: string;
  scenarioName: string;
  assumptions: string;
  estimatedPortfolioImpactPct: number;
  estimatedPortfolioImpactUsd: number;
  projectedPostShockAum: number;
  exceedsRiskCapacity: boolean;
  topImpactedHoldings: Array<{
    ticker: string;
    name: string;
    impactPct: number;
    impactUsd: number;
  }>;
}

export interface TaxLotCandidate {
  holdingId: string;
  ticker: string;
  name: string;
  accountType: AccountTaxType;
  marketValue: number;
  costBasis: number;
  unrealizedGainLoss: number;
  holdingPeriod: 'Long-Term' | 'Short-Term';
  estimatedTaxOnFullSaleUsd: number;
  tlhEligible: boolean;
  washSaleRisk: boolean;
  advisoryNote: string;
}

export interface TaxEstateAssessment {
  householdId: string;
  totalUnrealizedGainsUsd: number;
  totalUnrealizedLossesUsd: number;
  netUnrealizedUsd: number;
  shortTermGainsUsd: number;
  longTermGainsUsd: number;
  tlhCandidates: TaxLotCandidate[];
  assetLocationFlags: string[];
  estateAndBeneficiaryGaps: Array<{
    entityName: string;
    issue: string;
    severity: 'High' | 'Medium';
    recommendedReferral: string;
  }>;
  boundaryDisclaimer: string;
  computedAt: string;
}

export interface PolicyCheckResult {
  policyId: string;
  policyName: string;
  status: ComplianceStatus;
  detail: string;
}

export interface ComplianceEvaluation {
  overallStatus: ComplianceStatus;
  policyVersion: string;
  evaluatedAt: string;
  requiresDualSignOff: boolean;
  checks: PolicyCheckResult[];
}

export interface ProposalAction {
  id: string;
  householdId: string;
  householdName: string;
  title: string;
  category: ProposalCategory;
  originatingAgent: AgentId;
  summary: string;
  ticker?: string;
  notionalUsd: number;
  estimatedTaxImpactUsd?: number;
  preTradeWeightPct?: number;
  postTradeWeightPct?: number;
  createdAt: string;
  status: ProposalStatus;
  compliance: ComplianceEvaluation;
  reviewerName?: string;
  reviewNotes?: string;
  reviewedAt?: string;
}

export interface AgentTraceStep {
  id: string;
  stepOrder: number;
  agentId: AgentId;
  agentLabel: string;
  toolName: string;
  status: 'completed' | 'warning';
  summary: string;
  metricsHighlights: string[];
  timestamp: string;
}

export interface OrchestrationResponse {
  runId: string;
  householdId: string;
  prompt: string;
  executiveBrief: string;
  specialistFindings: Array<{
    agentId: AgentId;
    agentLabel: string;
    headline: string;
    bullets: string[];
  }>;
  conflictsResolved: string[];
  recommendedNextSteps: string[];
  trace: AgentTraceStep[];
  createdProposals: ProposalAction[];
  modelUsed: string;
  generatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  actionType: 'ORCHESTRATION_RUN' | 'PROPOSAL_CREATED' | 'PROPOSAL_APPROVED' | 'PROPOSAL_REJECTED' | 'MARKET_REGIME_CHANGE' | 'DEMO_RESET';
  householdId: string;
  summary: string;
  policyVersion: string;
}

export interface OneClickScenario {
  id: string;
  title: string;
  subtitle: string;
  recommendedHouseholdId: string;
  recommendedRegime: MarketRegimeId;
  prompt: string;
}

export interface LiveMarketNewsItem {
  title: string;
  url: string;
  source: string;
  snippet: string;
  publishedAt?: string;
}

export interface LiveFinancialFeedResponse {
  configured: boolean;
  query: string;
  fetchedAt: string;
  items: LiveMarketNewsItem[];
  message?: string;
}

