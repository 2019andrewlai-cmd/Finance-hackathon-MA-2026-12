import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Search, ShieldCheck } from 'lucide-react';
import type {
  AssetClass,
  HouseholdProfile,
  PortfolioAnalytics,
  TaxEstateAssessment,
} from '../types/wealthpilot';
import { formatPct, formatSignedUsd, formatUsd } from '../utils/formatters';

interface Client360TaxViewProps {
  household: HouseholdProfile;
  analytics: PortfolioAnalytics;
  taxEstate: TaxEstateAssessment;
  onVerifyKyc: (householdId: string) => Promise<void>;
  isUpdatingKyc: boolean;
}

const ASSET_FILTERS: Array<'ALL' | AssetClass> = [
  'ALL',
  'Equities',
  'Fixed Income',
  'Alternatives',
  'Cash & Equivalents',
];

export const Client360TaxView: React.FC<Client360TaxViewProps> = ({
  household,
  analytics,
  taxEstate,
  onVerifyKyc,
  isUpdatingKyc,
}) => {
  const [assetFilter, setAssetFilter] = useState<'ALL' | AssetClass>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredHoldings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return analytics.topHoldings.filter((h) => {
      if (assetFilter !== 'ALL' && h.assetClass !== assetFilter) return false;
      if (
        q &&
        !h.ticker.toLowerCase().includes(q) &&
        !h.name.toLowerCase().includes(q) &&
        !h.custodian.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [analytics.topHoldings, assetFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Client 360 Header & KYC Status */}
      <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 pb-4 border-b border-[#E6E6E1]">
          <div>
            <h1 className="font-display text-xl font-semibold text-[#14171A]">
              {household.name}
            </h1>
            <p className="mt-1 text-xs text-[#5C6470]">
              Principals: {household.primaryContacts} · Domicile: {household.domicile} · Tax Residency: {household.taxResidency}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <div className="text-xs font-medium text-[#5C6470]">KYC &amp; Suitability</div>
              <div
                className={`text-xs font-semibold flex items-center justify-end gap-1 ${
                  household.kycStatus === 'Verified' ? 'text-[#16A34A]' : 'text-[#DC2626]'
                }`}
              >
                {household.kycStatus === 'Verified' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5" />
                )}
                <span>
                  {household.kycStatus} (Exp. {household.kycExpiryDate})
                </span>
              </div>
            </div>
            {household.kycStatus === 'Review Required' && (
              <button
                type="button"
                disabled={isUpdatingKyc}
                onClick={() => onVerifyKyc(household.id)}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0F3D3E] hover:bg-[#0A2D2E] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
              >
                {isUpdatingKyc ? 'Verifying...' : 'Complete KYC Refresh'}
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-4">
          <div>
            <h2 className="text-xs font-semibold text-[#5C6470] mb-2">
              Documented Objectives
            </h2>
            <ul className="space-y-1.5 text-xs text-[#14171A] list-disc pl-4">
              {household.primaryObjectives.map((obj, idx) => (
                <li key={idx}>{obj}</li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-[#5C6470] mb-2">
              Life Events &amp; Liquidity Needs
            </h2>
            <p className="text-xs text-[#14171A] font-medium">
              {household.upcomingCashNeedDescription}
            </p>
            <p className="mt-1 font-mono-tabular text-xs text-[#5C6470]">
              Required Cash: {formatUsd(household.upcomingCashNeedUsd)} · Horizon: {household.liquidityHorizonMonths} months
            </p>
            <ul className="mt-2 space-y-1 text-xs text-[#5C6470] list-disc pl-4">
              {household.recentLifeEvents.map((ev, idx) => (
                <li key={idx}>{ev}</li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-xs font-semibold text-[#5C6470] mb-2">
              Risk &amp; Tax Parameters
            </h2>
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between">
                <dt className="text-[#5C6470]">Risk Profile</dt>
                <dd className="font-medium text-[#14171A]">{household.riskTolerance}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5C6470]">Max Drawdown Tolerance</dt>
                <dd className="font-mono-tabular font-medium text-[#14171A]">
                  {formatPct(household.maxDrawdownTolerancePct)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5C6470]">Single-Issuer Cap</dt>
                <dd className="font-mono-tabular font-medium text-[#14171A]">
                  {formatPct(household.maxSingleIssuerPct)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[#5C6470]">Est. LTCG / Ordinary Tax Rate</dt>
                <dd className="font-mono-tabular font-medium text-[#14171A]">
                  {household.marginalCapGainsRatePct}% / {household.marginalOrdinaryRatePct}%
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </section>

      {/* Asset Allocation vs Mandate Targets */}
      <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E6E1]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Portfolio Allocation vs. Investment Mandate
            </h2>
            <p className="text-xs text-[#5C6470]">
              Deterministic aggregation across {analytics.custodianBreakdown.map((c) => c.custodian).join(' · ')}
            </p>
          </div>
          <div className="text-xs font-mono-tabular text-[#14171A]">
            Total AUM: {formatUsd(analytics.totalAum)} · Est. Income: {formatUsd(analytics.estimatedAnnualIncomeUsd)}/yr
          </div>
        </div>

        <div className="overflow-x-auto mt-3">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E6E6E1] text-[11px] font-semibold text-[#5C6470]">
                <th className="py-2.5 pr-4">Asset Class</th>
                <th className="py-2.5 px-4 text-right">Market Value</th>
                <th className="py-2.5 px-4 text-right">Actual %</th>
                <th className="py-2.5 px-4 text-right">Target %</th>
                <th className="py-2.5 px-4 text-right">Drift</th>
                <th className="py-2.5 pl-4 text-right">Mandate Band</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E6E1] text-xs">
              {analytics.allocation.map((row) => (
                <tr key={row.assetClass} className="h-10 hover:bg-[#F8F8F6] transition-colors">
                  <td className="py-2 pr-4 font-medium text-[#14171A]">{row.assetClass}</td>
                  <td className="py-2 px-4 text-right font-mono-tabular text-[#14171A]">
                    {formatUsd(row.marketValue)}
                  </td>
                  <td className="py-2 px-4 text-right font-mono-tabular font-semibold text-[#14171A]">
                    {formatPct(row.actualPct)}
                  </td>
                  <td className="py-2 px-4 text-right font-mono-tabular text-[#5C6470]">
                    {formatPct(row.targetPct)}
                  </td>
                  <td
                    className={`py-2 px-4 text-right font-mono-tabular font-medium ${
                      Math.abs(row.driftPct) >= 4 ? 'text-[#D97706]' : 'text-[#5C6470]'
                    }`}
                  >
                    {formatPct(row.driftPct, true)}
                  </td>
                  <td
                    className={`py-2 pl-4 text-right font-medium ${
                      row.withinBand ? 'text-[#16A34A]' : 'text-[#DC2626]'
                    }`}
                  >
                    {row.withinBand ? 'Within Band' : 'Out of Band'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Holdings & Cost-Basis Ledger */}
      <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-[#E6E6E1]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Multi-Custodian Holdings &amp; Tax-Lot Ledger
            </h2>
            <p className="text-xs text-[#5C6470]">
              {filteredHoldings.length} of {analytics.topHoldings.length} positions shown
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F2F2EF] rounded-md overflow-x-auto">
              {ASSET_FILTERS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setAssetFilter(f)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                    assetFilter === f
                      ? 'bg-white text-[#14171A] shadow-xs'
                      : 'text-[#5C6470] hover:text-[#14171A]'
                  }`}
                >
                  {f === 'ALL' ? 'All' : f}
                </button>
              ))}
            </div>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#5C6470] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter ticker or custodian"
                aria-label="Filter holdings"
                className="pl-8 pr-3 py-1.5 text-xs bg-[#F8F8F6] border border-[#E6E6E1] rounded-md text-[#14171A] focus:border-[#0F3D3E] focus:bg-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="overflow-x-auto mt-3">
          {filteredHoldings.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#5C6470]">
              No holdings match your current filter.{' '}
              <button
                type="button"
                onClick={() => {
                  setAssetFilter('ALL');
                  setSearchQuery('');
                }}
                className="text-[#0F3D3E] font-semibold underline"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E6E6E1] text-[11px] font-semibold text-[#5C6470]">
                  <th className="py-2.5 pr-3">Security</th>
                  <th className="py-2.5 px-3">Custodian / Account</th>
                  <th className="py-2.5 px-3 text-right">Market Value</th>
                  <th className="py-2.5 px-3 text-right">Cost Basis</th>
                  <th className="py-2.5 px-3 text-right">Unrealized G/L</th>
                  <th className="py-2.5 px-3 text-right">Term</th>
                  <th className="py-2.5 pl-3 text-right">Weight</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E6E6E1] text-xs">
                {filteredHoldings.map((h) => {
                  const gainLoss = h.marketValue - h.costBasis;
                  const exceedsCap =
                    h.assetClass !== 'Cash & Equivalents' &&
                    h.assetClass !== 'Fixed Income' &&
                    h.weightPct > household.maxSingleIssuerPct;
                  return (
                    <tr key={h.id} className="h-11 hover:bg-[#F8F8F6] transition-colors">
                      <td className="py-2 pr-3">
                        <div className="font-semibold text-[#14171A]">{h.ticker}</div>
                        <div className="text-[11px] text-[#5C6470] truncate max-w-[200px]">
                          {h.name}
                        </div>
                      </td>
                      <td className="py-2 px-3">
                        <div className="text-[#14171A]">{h.custodian}</div>
                        <div className="text-[11px] text-[#5C6470]">{h.accountType}</div>
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular text-[#14171A]">
                        {formatUsd(h.marketValue)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular text-[#5C6470]">
                        {formatUsd(h.costBasis)}
                      </td>
                      <td
                        className={`py-2 px-3 text-right font-mono-tabular font-medium ${
                          gainLoss > 0
                            ? 'text-[#16A34A]'
                            : gainLoss < 0
                              ? 'text-[#DC2626]'
                              : 'text-[#5C6470]'
                        }`}
                      >
                        {formatSignedUsd(gainLoss)}
                      </td>
                      <td className="py-2 px-3 text-right text-[#5C6470] whitespace-nowrap">
                        {h.holdingPeriod}
                      </td>
                      <td
                        className={`py-2 pl-3 text-right font-mono-tabular font-semibold ${
                          exceedsCap ? 'text-[#DC2626]' : 'text-[#14171A]'
                        }`}
                      >
                        {formatPct(h.weightPct)}
                        {exceedsCap ? ' (Cap)' : ''}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </section>

      {/* Tax & Estate Planning Agent Findings */}
      <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#E6E6E1]">
          <div>
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Tax &amp; Estate Planning Assessment
            </h2>
            <p className="text-xs text-[#5C6470]">
              Capital gains exposure, tax-loss harvesting screening, asset location &amp; trust beneficiary gaps
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F3D3E]">
            <ShieldCheck className="h-4 w-4" />
            <span>Advisory Referral Only</span>
          </span>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div>
            <div className="text-xs text-[#5C6470]">Total Unrealized Gains</div>
            <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#16A34A]">
              {formatUsd(taxEstate.totalUnrealizedGainsUsd, true)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5C6470]">Total Unrealized Losses</div>
            <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#DC2626]">
              {formatUsd(taxEstate.totalUnrealizedLossesUsd, true)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5C6470]">Short-Term vs. Long-Term Gains</div>
            <div className="mt-1 font-mono-tabular text-sm font-semibold text-[#14171A]">
              {formatUsd(taxEstate.shortTermGainsUsd, true)} ST / {formatUsd(taxEstate.longTermGainsUsd, true)} LT
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5C6470]">Flagged Estate / Trust Gaps</div>
            <div className={`mt-1 font-mono-tabular text-lg font-semibold ${taxEstate.estateAndBeneficiaryGaps.length > 0 ? 'text-[#D97706]' : 'text-[#16A34A]'}`}>
              {taxEstate.estateAndBeneficiaryGaps.length} Gap(s)
            </div>
          </div>
        </div>

        {/* Tax-Loss Harvesting & Material Gain Positions */}
        <div className="pt-4 border-t border-[#E6E6E1]">
          <h3 className="text-xs font-semibold text-[#5C6470] mb-2.5">
            Tax-Loss Harvesting &amp; Embedded Capital Gains Screening
          </h3>
          {taxEstate.tlhCandidates.length === 0 ? (
            <p className="text-xs text-[#5C6470]">No material tax-loss harvesting candidates or concentrated embedded gains flagged.</p>
          ) : (
            <div className="divide-y divide-[#E6E6E1]">
              {taxEstate.tlhCandidates.map((item) => (
                <div key={item.holdingId} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-[#14171A]">
                      {item.ticker} · {item.accountType} · {item.tlhEligible ? 'TLH Candidate' : 'Material Gain Exposure'}
                    </div>
                    <p className="mt-0.5 text-xs text-[#5C6470]">{item.advisoryNote}</p>
                  </div>
                  <div className="font-mono-tabular text-xs font-semibold shrink-0 text-right">
                    <span className={item.unrealizedGainLoss < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}>
                      {formatSignedUsd(item.unrealizedGainLoss)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Asset Location & Trust Entities */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-[#E6E6E1]">
          <div>
            <h3 className="text-xs font-semibold text-[#5C6470] mb-2">
              Asset Location &amp; Cross-Border Situs Flags
            </h3>
            {taxEstate.assetLocationFlags.length === 0 ? (
              <p className="text-xs text-[#5C6470]">No asset-location inefficiencies detected across current accounts.</p>
            ) : (
              <ul className="space-y-2 text-xs text-[#14171A] list-disc pl-4">
                {taxEstate.assetLocationFlags.map((flag, i) => (
                  <li key={i}>{flag}</li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="text-xs font-semibold text-[#5C6470] mb-2">
              Trusts, Entities &amp; Beneficiary Review
            </h3>
            <div className="divide-y divide-[#E6E6E1]">
              {household.entities.map((ent) => (
                <div key={ent.id} className="py-2 first:pt-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14171A]">
                      {ent.name} ({ent.jurisdiction})
                    </span>
                    <span
                      className={`text-xs font-semibold ${
                        ent.status === 'Attention Needed' ? 'text-[#D97706]' : 'text-[#16A34A]'
                      }`}
                    >
                      {ent.status}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#5C6470]">
                    Beneficiaries: {ent.primaryBeneficiaries} · Reviewed {ent.lastReviewedDate}
                  </div>
                  {ent.gapNote && (
                    <div className="mt-1 text-xs text-[#D97706]">{ent.gapNote}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        <p className="pt-3 border-t border-[#E6E6E1] text-[11px] text-[#5C6470]">
          {taxEstate.boundaryDisclaimer}
        </p>
      </section>
    </div>
  );
};
