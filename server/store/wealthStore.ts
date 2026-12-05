import type {
  AuditLogEntry,
  HouseholdProfile,
  MarketRegimeId,
  ProposalAction,
} from '../../src/types/wealthpilot.ts';
import {
  INITIAL_AUDIT_LOG,
  INITIAL_HOUSEHOLDS,
  INITIAL_PROPOSALS,
  MARKET_SNAPSHOTS,
  ONE_CLICK_SCENARIOS,
} from '../data/sampleData.ts';
import {
  analyzeMarketExposure,
  assessTaxAndEstate,
  computePortfolioAnalytics,
  evaluateComplianceGate,
  POLICY_VERSION,
  runStressTests,
} from '../engines/financialEngines.ts';

interface StoreState {
  households: HouseholdProfile[];
  activeMarketRegime: MarketRegimeId;
  proposals: ProposalAction[];
  auditLog: AuditLogEntry[];
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

const state: StoreState = {
  households: deepClone(INITIAL_HOUSEHOLDS),
  activeMarketRegime: 'ELEVATED_VOLATILITY',
  proposals: deepClone(INITIAL_PROPOSALS),
  auditLog: deepClone(INITIAL_AUDIT_LOG),
};

export function resetStore() {
  state.households = deepClone(INITIAL_HOUSEHOLDS);
  state.activeMarketRegime = 'ELEVATED_VOLATILITY';
  state.proposals = deepClone(INITIAL_PROPOSALS);
  state.auditLog = deepClone(INITIAL_AUDIT_LOG);
  addAuditEntry({
    actor: 'System Administrator',
    actionType: 'DEMO_RESET',
    householdId: 'all',
    summary: 'Reset synthetic households, proposals, market regime, and audit trail to baseline.',
  });
}

export function getHouseholdById(id: string): HouseholdProfile | undefined {
  return state.households.find((h) => h.id === id);
}

export function getActiveMarketRegime(): MarketRegimeId {
  return state.activeMarketRegime;
}

export function getActiveMarketSnapshot() {
  return MARKET_SNAPSHOTS[state.activeMarketRegime];
}

export function setActiveMarketRegime(regime: MarketRegimeId) {
  state.activeMarketRegime = regime;
  addAuditEntry({
    actor: 'Advisor Workspace',
    actionType: 'MARKET_REGIME_CHANGE',
    householdId: 'all',
    summary: `Switched market feed regime to ${MARKET_SNAPSHOTS[regime].label}.`,
  });
}

export function addProposal(proposal: ProposalAction) {
  state.proposals.unshift(proposal);
  addAuditEntry({
    actor: 'Compliance & Governance Agent',
    actionType: 'PROPOSAL_CREATED',
    householdId: proposal.householdId,
    summary: `Queued "${proposal.title}" with gate status ${proposal.compliance.overallStatus}.`,
  });
}

export function addAuditEntry(entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'policyVersion'>) {
  state.auditLog.unshift({
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    policyVersion: POLICY_VERSION,
    ...entry,
  });
}

export function verifyHouseholdKyc(householdId: string, verifiedBy: string) {
  const household = getHouseholdById(householdId);
  if (!household) {
    throw new Error('Household not found');
  }
  household.kycStatus = 'Verified';
  household.kycLastVerifiedDate = '2026-12-05';
  household.kycExpiryDate = '2028-12-05';
  household.recentLifeEvents = [
    `KYC & Suitability verification completed on 2026-12-05 by ${verifiedBy}`,
    ...household.recentLifeEvents.filter((e) => !e.toLowerCase().includes('overdue')),
  ];

  // Re-evaluate any pending proposals for this household
  for (const prop of state.proposals) {
    if (prop.householdId === householdId && prop.status === 'PENDING') {
      prop.compliance = evaluateComplianceGate(household, {
        category: prop.category,
        ticker: prop.ticker,
        notionalUsd: prop.notionalUsd,
        estimatedTaxImpactUsd: prop.estimatedTaxImpactUsd,
        postTradeWeightPct: prop.postTradeWeightPct,
      });
    }
  }

  addAuditEntry({
    actor: verifiedBy,
    actionType: 'PROPOSAL_APPROVED',
    householdId,
    summary: `Completed KYC & Suitability attestation for ${household.name}; re-evaluated pending compliance gates.`,
  });

  return household;
}

export function applyProposalDecision(
  proposalId: string,
  decision: 'APPROVED' | 'REJECTED' | 'REVISION_REQUESTED',
  reviewerName: string,
  reviewNotes: string,
) {
  const proposal = state.proposals.find((p) => p.id === proposalId);
  if (!proposal) {
    throw new Error('Proposal not found');
  }
  if (proposal.status !== 'PENDING') {
    throw new Error(`Proposal has already been processed (${proposal.status}).`);
  }
  if (decision === 'APPROVED' && proposal.compliance.overallStatus === 'FAIL') {
    throw new Error(
      'Compliance gate blocked execution (FAIL). Resolve the failing policy requirement (such as overdue KYC) before approving.',
    );
  }

  proposal.status = decision;
  proposal.reviewerName = reviewerName;
  proposal.reviewNotes = reviewNotes.trim() || 'Reviewed by authorized desk principal.';
  proposal.reviewedAt = new Date().toISOString();

  if (decision === 'APPROVED') {
    const household = getHouseholdById(proposal.householdId);
    if (household && proposal.ticker && proposal.notionalUsd > 0) {
      const targetHolding = household.holdings.find((h) => h.ticker === proposal.ticker);
      const cashHolding = household.holdings.find((h) => h.assetClass === 'Cash & Equivalents');
      if (targetHolding && cashHolding && proposal.category !== 'ESTATE_REFERRAL' && proposal.category !== 'KYC_REFRESH') {
        const trimAmount = Math.min(targetHolding.marketValue, proposal.notionalUsd);
        const ratioRemaining = targetHolding.marketValue > 0 ? (targetHolding.marketValue - trimAmount) / targetHolding.marketValue : 0;
        targetHolding.marketValue = Math.max(0, Math.round(targetHolding.marketValue - trimAmount));
        targetHolding.costBasis = Math.max(0, Math.round(targetHolding.costBasis * ratioRemaining));
        targetHolding.shares = Math.max(0, Math.round(targetHolding.shares * ratioRemaining));
        cashHolding.marketValue += trimAmount;
        cashHolding.costBasis += trimAmount;
        cashHolding.shares += trimAmount;
      }
    }
  }

  addAuditEntry({
    actor: reviewerName,
    actionType: decision === 'APPROVED' ? 'PROPOSAL_APPROVED' : 'PROPOSAL_REJECTED',
    householdId: proposal.householdId,
    summary: `${decision}: "${proposal.title}" — ${proposal.reviewNotes}`,
  });

  return proposal;
}

export function getFullWorkspaceSnapshot() {
  const market = getActiveMarketSnapshot();
  const householdsEnriched = state.households.map((household) => ({
    profile: household,
    analytics: computePortfolioAnalytics(household),
    marketExposure: analyzeMarketExposure(household, market),
    stressTests: runStressTests(household),
    taxEstate: assessTaxAndEstate(household),
  }));

  return {
    activeMarketRegime: state.activeMarketRegime,
    marketSnapshots: MARKET_SNAPSHOTS,
    scenarios: ONE_CLICK_SCENARIOS,
    households: householdsEnriched,
    proposals: state.proposals,
    auditLog: state.auditLog,
  };
}
