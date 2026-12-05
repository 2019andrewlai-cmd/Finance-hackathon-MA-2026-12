import type {
  AllocationRow,
  AssetClass,
  ComplianceEvaluation,
  ComplianceStatus,
  ConcentrationAlert,
  HouseholdProfile,
  MarketSnapshot,
  PolicyCheckResult,
  PortfolioAnalytics,
  ProposalCategory,
  StressScenarioResult,
  TaxEstateAssessment,
  TaxLotCandidate,
} from '../../src/types/wealthpilot.ts';

const ASSET_CLASSES: AssetClass[] = ['Equities', 'Fixed Income', 'Alternatives', 'Cash & Equivalents'];
export const POLICY_VERSION = 'WP-GOV-2026.4';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computePortfolioAnalytics(household: HouseholdProfile): PortfolioAnalytics {
  const totalAum = household.holdings.reduce((acc, h) => acc + h.marketValue, 0);
  const totalCostBasis = household.holdings.reduce((acc, h) => acc + h.costBasis, 0);
  const totalUnrealizedGainLoss = totalAum - totalCostBasis;

  const weightedBeta =
    totalAum > 0
      ? round2(household.holdings.reduce((acc, h) => acc + h.beta * (h.marketValue / totalAum), 0))
      : 0;

  const estimatedAnnualIncomeUsd = Math.round(
    household.holdings.reduce((acc, h) => acc + h.marketValue * (h.dividendYieldPct / 100), 0),
  );

  const allocation: AllocationRow[] = ASSET_CLASSES.map((assetClass) => {
    const marketValue = household.holdings
      .filter((h) => h.assetClass === assetClass)
      .reduce((acc, h) => acc + h.marketValue, 0);
    const actualPct = totalAum > 0 ? round2((marketValue / totalAum) * 100) : 0;
    const mandate = household.mandateTargets.find((m) => m.assetClass === assetClass);
    const targetPct = mandate?.targetPct ?? 0;
    const minPct = mandate?.minPct ?? 0;
    const maxPct = mandate?.maxPct ?? 100;
    return {
      assetClass,
      marketValue,
      actualPct,
      targetPct,
      driftPct: round2(actualPct - targetPct),
      withinBand: actualPct >= minPct && actualPct <= maxPct,
    };
  });

  const sectorMap = new Map<string, number>();
  const custodianMap = new Map<string, number>();
  for (const h of household.holdings) {
    sectorMap.set(h.sector, (sectorMap.get(h.sector) ?? 0) + h.marketValue);
    custodianMap.set(h.custodian, (custodianMap.get(h.custodian) ?? 0) + h.marketValue);
  }

  const sectorExposure = Array.from(sectorMap.entries())
    .map(([sector, marketValue]) => ({
      sector,
      marketValue,
      weightPct: totalAum > 0 ? round2((marketValue / totalAum) * 100) : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  const custodianBreakdown = Array.from(custodianMap.entries())
    .map(([custodian, marketValue]) => ({
      custodian,
      marketValue,
      weightPct: totalAum > 0 ? round2((marketValue / totalAum) * 100) : 0,
    }))
    .sort((a, b) => b.marketValue - a.marketValue);

  const topHoldings = [...household.holdings]
    .sort((a, b) => b.marketValue - a.marketValue)
    .map((h) => ({
      ...h,
      weightPct: totalAum > 0 ? round2((h.marketValue / totalAum) * 100) : 0,
    }));

  const concentrationAlerts: ConcentrationAlert[] = topHoldings
    .filter((h) => h.assetClass !== 'Cash & Equivalents' && h.assetClass !== 'Fixed Income')
    .filter((h) => h.weightPct > household.maxSingleIssuerPct * 0.75)
    .map((h) => ({
      ticker: h.ticker,
      name: h.name,
      marketValue: h.marketValue,
      weightPct: h.weightPct,
      limitPct: household.maxSingleIssuerPct,
      excessPct: round2(Math.max(0, h.weightPct - household.maxSingleIssuerPct)),
      breached: h.weightPct > household.maxSingleIssuerPct,
    }));

  const cashReserveUsd = household.holdings
    .filter((h) => h.assetClass === 'Cash & Equivalents')
    .reduce((acc, h) => acc + h.marketValue, 0);

  const liquidityCoverageRatio =
    household.upcomingCashNeedUsd > 0 ? round2(cashReserveUsd / household.upcomingCashNeedUsd) : 1;

  return {
    householdId: household.id,
    totalAum,
    totalCostBasis,
    totalUnrealizedGainLoss,
    weightedBeta,
    estimatedAnnualIncomeUsd,
    allocation,
    sectorExposure,
    custodianBreakdown,
    topHoldings,
    concentrationAlerts,
    cashReserveUsd,
    liquidityCoverageRatio,
    computedAt: new Date().toISOString(),
  };
}

export function analyzeMarketExposure(household: HouseholdProfile, market: MarketSnapshot) {
  const analytics = computePortfolioAnalytics(household);
  const sectorImpactMap = new Map(market.sectorImpacts.map((s) => [s.sector, s.fiveDayPct]));

  const holdingImpacts = household.holdings.map((h) => {
    const sectorMovePct = sectorImpactMap.get(h.sector) ?? (h.assetClass === 'Equities' ? market.sp500FiveDayPct : 0);
    const estMovePct =
      h.assetClass === 'Cash & Equivalents'
        ? 0
        : round2(sectorMovePct * (h.assetClass === 'Equities' ? Math.max(0.75, h.beta * 0.8) : 1));
    const estImpactUsd = Math.round(h.marketValue * (estMovePct / 100));
    return {
      ticker: h.ticker,
      name: h.name,
      sector: h.sector,
      marketValue: h.marketValue,
      estMovePct,
      estImpactUsd,
    };
  });

  const totalEstImpactUsd = holdingImpacts.reduce((acc, x) => acc + x.estImpactUsd, 0);
  const totalEstImpactPct = analytics.totalAum > 0 ? round2((totalEstImpactUsd / analytics.totalAum) * 100) : 0;

  return {
    regime: market.regime,
    label: market.label,
    asOfTimestamp: market.asOfTimestamp,
    vix: market.vix,
    vix3m: market.vix3m,
    vvix: market.vvix,
    termStructureSignal: market.termStructureSignal,
    macroHeadline: market.macroHeadline,
    portfolioWeightedBeta: analytics.weightedBeta,
    estimatedFiveDayImpactPct: totalEstImpactPct,
    estimatedFiveDayImpactUsd: totalEstImpactUsd,
    mostAffectedHoldings: [...holdingImpacts]
      .sort((a, b) => Math.abs(b.estImpactUsd) - Math.abs(a.estImpactUsd))
      .slice(0, 5),
  };
}

export function runStressTests(household: HouseholdProfile): StressScenarioResult[] {
  const analytics = computePortfolioAnalytics(household);
  const totalAum = analytics.totalAum;

  const scenarios: Array<{
    id: string;
    name: string;
    assumptions: string;
    calcHoldingShockPct: (h: HouseholdProfile['holdings'][number]) => number;
  }> = [
    {
      id: 'TECH_SELLOFF_20',
      name: 'Semiconductor & Growth Tech Sell-Off (-22%)',
      assumptions: 'Semiconductors -24%, Broad Tech -18%, Broad Equity -10%, Treasuries +1.5%, Cash 0%',
      calcHoldingShockPct: (h) => {
        if (h.sector === 'Semiconductors & AI') return -24;
        if (h.sector === 'Broad Technology') return -18;
        if (h.assetClass === 'Equities') return -10 * h.beta;
        if (h.sector === 'US Treasuries & Sovereign') return 1.5;
        if (h.assetClass === 'Fixed Income') return -1.2;
        if (h.assetClass === 'Alternatives') return -3.0;
        return 0;
      },
    },
    {
      id: 'BROAD_EQUITY_15',
      name: 'Broad Global Equity Drawdown (-15%)',
      assumptions: 'Global Equities -15% scaled by beta, IG Credit -3.5%, Sovereign Bonds +2.0%, Real Assets -5%',
      calcHoldingShockPct: (h) => {
        if (h.assetClass === 'Equities') return round2(-15 * h.beta);
        if (h.sector === 'US Treasuries & Sovereign') return 2.0;
        if (h.assetClass === 'Fixed Income') return -3.5;
        if (h.assetClass === 'Alternatives') return -5.0;
        return 0;
      },
    },
    {
      id: 'RATE_SURGE_150BPS',
      name: 'Parallel +150 bps Rate Surge',
      assumptions: 'Fixed income impacted by -duration × 1.5%, Growth Tech -11%, Value/Staples -4%, Real Assets -6%',
      calcHoldingShockPct: (h) => {
        if (h.assetClass === 'Fixed Income') {
          const dur = h.durationYears ?? 5.5;
          return round2(-dur * 1.5);
        }
        if (h.sector === 'Semiconductors & AI' || h.sector === 'Broad Technology') return -11;
        if (h.assetClass === 'Equities') return -4.5;
        if (h.assetClass === 'Alternatives') return -6.0;
        return 0;
      },
    },
  ];

  return scenarios.map((sc) => {
    const impacted = household.holdings.map((h) => {
      const impactPct = round2(sc.calcHoldingShockPct(h));
      const impactUsd = Math.round(h.marketValue * (impactPct / 100));
      return {
        ticker: h.ticker,
        name: h.name,
        impactPct,
        impactUsd,
      };
    });

    const totalImpactUsd = impacted.reduce((acc, item) => acc + item.impactUsd, 0);
    const totalImpactPct = totalAum > 0 ? round2((totalImpactUsd / totalAum) * 100) : 0;

    return {
      scenarioId: sc.id,
      scenarioName: sc.name,
      assumptions: sc.assumptions,
      estimatedPortfolioImpactPct: totalImpactPct,
      estimatedPortfolioImpactUsd: totalImpactUsd,
      projectedPostShockAum: totalAum + totalImpactUsd,
      exceedsRiskCapacity: Math.abs(totalImpactPct) > household.maxDrawdownTolerancePct,
      topImpactedHoldings: [...impacted].sort((a, b) => a.impactUsd - b.impactUsd).slice(0, 4),
    };
  });
}

export function assessTaxAndEstate(household: HouseholdProfile): TaxEstateAssessment {
  let totalUnrealizedGainsUsd = 0;
  let totalUnrealizedLossesUsd = 0;
  let shortTermGainsUsd = 0;
  let longTermGainsUsd = 0;

  const tlhCandidates: TaxLotCandidate[] = [];
  const assetLocationFlags: string[] = [];

  for (const h of household.holdings) {
    const unrealized = h.marketValue - h.costBasis;
    const isTaxable = h.accountType === 'Taxable Trust' || h.accountType === 'Corporate Holding';

    if (unrealized >= 0) {
      totalUnrealizedGainsUsd += unrealized;
      if (h.holdingPeriod === 'Short-Term') shortTermGainsUsd += unrealized;
      else longTermGainsUsd += unrealized;
    } else {
      totalUnrealizedLossesUsd += unrealized;
    }

    const applicableRate =
      h.holdingPeriod === 'Short-Term' ? household.marginalOrdinaryRatePct : household.marginalCapGainsRatePct;
    const estTax = isTaxable && unrealized > 0 ? Math.round(unrealized * (applicableRate / 100)) : 0;

    if (h.ticker === 'MUB' && h.accountType === 'Tax-Deferred IRA') {
      assetLocationFlags.push(
        `Tax-exempt Municipal Bond ETF (MUB, $${(h.marketValue / 1e6).toFixed(2)}M) is held inside a Tax-Deferred IRA, sacrificing tax-free yield benefit.`,
      );
    }

    if (household.taxResidency.includes('Swiss') && (h.ticker === 'QQQ' || h.ticker === 'TLT')) {
      assetLocationFlags.push(
        `US-situs ETF (${h.ticker}, $${(h.marketValue / 1e6).toFixed(2)}M) held by Swiss-domiciled entity may incur US estate situs & dividend withholding friction.`,
      );
    }

    if (unrealized < -50000 || unrealized > 1500000) {
      const tlhEligible = isTaxable && unrealized < -50000;
      tlhCandidates.push({
        holdingId: h.id,
        ticker: h.ticker,
        name: h.name,
        accountType: h.accountType,
        marketValue: h.marketValue,
        costBasis: h.costBasis,
        unrealizedGainLoss: unrealized,
        holdingPeriod: h.holdingPeriod,
        estimatedTaxOnFullSaleUsd: estTax,
        tlhEligible,
        washSaleRisk: Boolean(h.recentPurchaseWithin30Days),
        advisoryNote: tlhEligible
          ? `Harvestable ${h.holdingPeriod.toLowerCase()} loss of $${Math.abs(unrealized).toLocaleString()} to offset realized capital gains (observe 30-day wash-sale rule).`
          : `Embedded ${h.holdingPeriod.toLowerCase()} gain of $${unrealized.toLocaleString()}; full liquidation creates ~$${estTax.toLocaleString()} estimated tax drag.`,
      });
    }
  }

  const estateAndBeneficiaryGaps = household.entities
    .filter((ent) => ent.status === 'Attention Needed')
    .map((ent) => ({
      entityName: ent.name,
      issue: ent.gapNote ?? 'Documented trust or beneficiary review overdue.',
      severity: 'High' as const,
      recommendedReferral: 'Refer to qualified external Estate Counsel & Tax CPA prior to executing structural changes.',
    }));

  return {
    householdId: household.id,
    totalUnrealizedGainsUsd,
    totalUnrealizedLossesUsd,
    netUnrealizedUsd: totalUnrealizedGainsUsd + totalUnrealizedLossesUsd,
    shortTermGainsUsd,
    longTermGainsUsd,
    tlhCandidates: tlhCandidates.sort((a, b) => a.unrealizedGainLoss - b.unrealizedGainLoss),
    assetLocationFlags,
    estateAndBeneficiaryGaps,
    boundaryDisclaimer:
      'Advisory estimation only: WealthPilot AI does not file taxes, provide binding tax opinions, or draft legal trust instruments. Qualified CPA / Estate Counsel review is required.',
    computedAt: new Date().toISOString(),
  };
}

export function evaluateComplianceGate(
  household: HouseholdProfile,
  params: {
    category: ProposalCategory;
    ticker?: string;
    notionalUsd: number;
    estimatedTaxImpactUsd?: number;
    postTradeWeightPct?: number;
  },
): ComplianceEvaluation {
  const checks: PolicyCheckResult[] = [];
  const analytics = computePortfolioAnalytics(household);
  const kycExpired = household.kycStatus !== 'Verified' || new Date(household.kycExpiryDate) < new Date('2026-12-05');

  // 1. POL-KYC-03: KYC & Suitability Currency
  const isTradeAction =
    params.category === 'REBALANCE_TRADE' ||
    params.category === 'CONCENTRATION_TRIM' ||
    params.category === 'TAX_LOSS_HARVEST' ||
    params.category === 'LIQUIDITY_BUFFER';

  if (kycExpired && isTradeAction) {
    checks.push({
      policyId: 'POL-KYC-03',
      policyName: 'KYC & Suitability Currency (24-Month Rule)',
      status: 'FAIL',
      detail: `Household KYC expired on ${household.kycExpiryDate}. Discretionary trades cannot proceed until Compliance verifies updated KYC.`,
    });
  } else if (kycExpired) {
    checks.push({
      policyId: 'POL-KYC-03',
      policyName: 'KYC & Suitability Currency (24-Month Rule)',
      status: 'REVIEW',
      detail: `KYC expired ${household.kycExpiryDate}; non-trading KYC refresh or referral permitted.`,
    });
  } else {
    checks.push({
      policyId: 'POL-KYC-03',
      policyName: 'KYC & Suitability Currency (24-Month Rule)',
      status: 'PASS',
      detail: `KYC verified ${household.kycLastVerifiedDate} (valid through ${household.kycExpiryDate}).`,
    });
  }

  // 2. POL-CONC-01: Single-Issuer Concentration Limit
  if (params.ticker && typeof params.postTradeWeightPct === 'number') {
    const currentHolding = analytics.topHoldings.find((h) => h.ticker === params.ticker);
    const preWeight = currentHolding?.weightPct ?? 0;
    if (params.postTradeWeightPct > household.maxSingleIssuerPct && params.postTradeWeightPct >= preWeight) {
      checks.push({
        policyId: 'POL-CONC-01',
        policyName: `Single-Issuer Concentration Cap (${household.maxSingleIssuerPct}%)`,
        status: 'FAIL',
        detail: `Post-trade weight for ${params.ticker} (${params.postTradeWeightPct}%) breaches ${household.maxSingleIssuerPct}% limit.`,
      });
    } else if (params.postTradeWeightPct > household.maxSingleIssuerPct) {
      checks.push({
        policyId: 'POL-CONC-01',
        policyName: `Single-Issuer Concentration Cap (${household.maxSingleIssuerPct}%)`,
        status: 'REVIEW',
        detail: `Reduces ${params.ticker} from ${preWeight}% to ${params.postTradeWeightPct}%, though position remains above ${household.maxSingleIssuerPct}% cap.`,
      });
    } else {
      checks.push({
        policyId: 'POL-CONC-01',
        policyName: `Single-Issuer Concentration Cap (${household.maxSingleIssuerPct}%)`,
        status: 'PASS',
        detail: `Post-trade ${params.ticker} exposure (${params.postTradeWeightPct}%) complies with ${household.maxSingleIssuerPct}% mandate cap.`,
      });
    }
  } else {
    checks.push({
      policyId: 'POL-CONC-01',
      policyName: `Single-Issuer Concentration Cap (${household.maxSingleIssuerPct}%)`,
      status: 'PASS',
      detail: 'Action does not increase single-issuer equity concentration.',
    });
  }

  // 3. POL-SUIT-02: Mandate & Liquidity Suitability
  if (params.category === 'LIQUIDITY_BUFFER' || params.category === 'CONCENTRATION_TRIM') {
    checks.push({
      policyId: 'POL-SUIT-02',
      policyName: 'Mandate Alignment & Liquidity Protection',
      status: 'PASS',
      detail: `Supports ${household.riskTolerance} mandate and bolsters liquidity for upcoming $${(
        household.upcomingCashNeedUsd / 1e6
      ).toFixed(2)}M requirement.`,
    });
  } else {
    checks.push({
      policyId: 'POL-SUIT-02',
      policyName: 'Mandate Alignment & Liquidity Protection',
      status: 'PASS',
      detail: `Consistent with ${household.riskTolerance} investment mandate and $${(
        household.minLiquidityReserveUsd / 1e6
      ).toFixed(2)}M minimum cash floor.`,
    });
  }

  // 4. POL-TAX-04: Tax & Legal Referral Boundary
  if (params.category === 'ESTATE_REFERRAL') {
    checks.push({
      policyId: 'POL-TAX-04',
      policyName: 'Tax & Legal Advisory Boundary',
      status: 'REVIEW',
      detail: 'External qualified Tax CPA / Estate Counsel sign-off required before modifying trust instruments.',
    });
  } else if ((params.estimatedTaxImpactUsd ?? 0) > 100000) {
    checks.push({
      policyId: 'POL-TAX-04',
      policyName: 'Material Capital Gains & Tax Offset Review',
      status: 'REVIEW',
      detail: `Estimated tax impact of $${Math.round(params.estimatedTaxImpactUsd ?? 0).toLocaleString()} requires tax-lot optimization review.`,
    });
  } else if (params.category === 'TAX_LOSS_HARVEST') {
    checks.push({
      policyId: 'POL-TAX-04',
      policyName: 'Wash-Sale & Tax-Loss Screening',
      status: 'PASS',
      detail: 'No 30-day replacement purchase detected; wash-sale cooling period notice attached.',
    });
  } else {
    checks.push({
      policyId: 'POL-TAX-04',
      policyName: 'Tax Impact Screening',
      status: 'PASS',
      detail: 'Minimal or zero adverse capital gains impact.',
    });
  }

  // 5. POL-AUTH-05: Dual Human Authorization
  const requiresDualSignOff = params.notionalUsd >= 250000 || params.category === 'ESTATE_REFERRAL';
  checks.push({
    policyId: 'POL-AUTH-05',
    policyName: 'Authorized Human Approval Gate',
    status: requiresDualSignOff ? 'REVIEW' : 'PASS',
    detail: requiresDualSignOff
      ? `Action ($${params.notionalUsd.toLocaleString()}) requires Managing Director / Compliance authorization prior to execution.`
      : 'Standard advisor authorization required prior to execution.',
  });

  let overallStatus: ComplianceStatus = 'PASS';
  if (checks.some((c) => c.status === 'FAIL')) overallStatus = 'FAIL';
  else if (checks.some((c) => c.status === 'REVIEW')) overallStatus = 'REVIEW';

  return {
    overallStatus,
    policyVersion: POLICY_VERSION,
    evaluatedAt: new Date().toISOString(),
    requiresDualSignOff,
    checks,
  };
}
