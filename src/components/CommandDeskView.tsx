import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Play,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type {
  AgentId,
  AgentTraceStep,
  HouseholdProfile,
  MarketSnapshot,
  OneClickScenario,
  OrchestrationResponse,
  PortfolioAnalytics,
  ProposalAction,
  TaxEstateAssessment,
} from '../types/wealthpilot';
import { formatPct, formatSignedUsd, formatTimestamp, formatUsd } from '../utils/formatters';

interface CommandDeskViewProps {
  household: HouseholdProfile;
  analytics: PortfolioAnalytics;
  taxEstate: TaxEstateAssessment;
  market: MarketSnapshot;
  scenarios: OneClickScenario[];
  promptInput: string;
  onPromptInputChange: (value: string) => void;
  onRunOrchestration: (prompt: string, overrideHouseholdId?: string, overrideRegime?: OneClickScenario['recommendedRegime']) => void;
  isOrchestrating: boolean;
  liveTrace: AgentTraceStep[];
  liveProposals: ProposalAction[];
  lastResult: OrchestrationResponse | null;
  orchestrationError: string | null;
  onNavigateToApprovals: () => void;
}

const SPECIALIST_ROSTER: Array<{ id: AgentId; title: string; role: string }> = [
  { id: 'chief_wealth_banker', title: 'Chief Wealth Banker', role: 'Orchestration & synthesis' },
  { id: 'client_intelligence', title: 'Client Intelligence', role: 'Client 360 & capacity' },
  { id: 'market_intelligence', title: 'Market Intelligence', role: 'Volatility & macro signals' },
  { id: 'portfolio_management', title: 'Portfolio Management', role: 'Mandate drift & trades' },
  { id: 'risk_management', title: 'Risk Management', role: 'Stress tests & concentration' },
  { id: 'tax_estate_planning', title: 'Tax & Estate Planning', role: 'Gains, TLH & trust gaps' },
  { id: 'compliance_governance', title: 'Compliance & Governance', role: 'Deterministic policy gate' },
];

export const CommandDeskView: React.FC<CommandDeskViewProps> = ({
  household,
  analytics,
  taxEstate,
  market,
  scenarios,
  promptInput,
  onPromptInputChange,
  onRunOrchestration,
  isOrchestrating,
  liveTrace,
  liveProposals,
  lastResult,
  orchestrationError,
  onNavigateToApprovals,
}) => {
  const [showAllTrace, setShowAllTrace] = useState(true);

  const concentrationBreaches = analytics.concentrationAlerts.filter((a) => a.breached).length;
  const estateGaps = taxEstate.estateAndBeneficiaryGaps.length;
  const kycAlerts = household.kycStatus === 'Review Required' ? 1 : 0;
  const totalFlags = concentrationBreaches + estateGaps + kycAlerts;

  const activeTrace = liveTrace.length > 0 ? liveTrace : lastResult?.trace ?? [];
  const activeAgentIds = new Set(activeTrace.map((t) => t.agentId));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promptInput.trim() || isOrchestrating) return;
    onRunOrchestration(promptInput.trim());
  };

  return (
    <div className="space-y-6">
      {/* Household KPI Strip */}
      <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-[#E6E6E1]">
          <div>
            <h1 className="font-display text-xl font-semibold text-[#14171A]">
              {household.name}
            </h1>
            <p className="mt-0.5 text-xs text-[#5C6470]">
              {household.primaryContacts} · {household.domicile} · {household.riskTolerance} Mandate · Max Drawdown {formatPct(household.maxDrawdownTolerancePct)}
            </p>
          </div>
          <div className="text-xs text-[#5C6470]">
            <span>Market Feed: </span>
            <span className={market.regime === 'ELEVATED_VOLATILITY' ? 'font-semibold text-[#DC2626]' : 'font-semibold text-[#16A34A]'}>
              {market.label}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6 pt-4">
          <div>
            <div className="text-xs text-[#5C6470]">Total Household AUM</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[#14171A]">
              {formatUsd(analytics.totalAum, true)}
            </div>
            <div className="mt-0.5 text-xs text-[#5C6470]">
              Across {analytics.custodianBreakdown.length} custodians
            </div>
          </div>

          <div>
            <div className="text-xs text-[#5C6470]">Net Unrealized Gain / Loss</div>
            <div className={`mt-1 font-mono-tabular text-xl font-semibold ${analytics.totalUnrealizedGainLoss >= 0 ? 'text-[#16A34A]' : 'text-[#DC2626]'}`}>
              {formatSignedUsd(analytics.totalUnrealizedGainLoss, true)}
            </div>
            <div className="mt-0.5 text-xs text-[#5C6470]">
              {taxEstate.tlhCandidates.filter((c) => c.tlhEligible).length} TLH candidate(s)
            </div>
          </div>

          <div>
            <div className="text-xs text-[#5C6470]">Near-Term Liquidity Coverage</div>
            <div className="mt-1 font-mono-tabular text-xl font-semibold text-[#14171A]">
              {analytics.liquidityCoverageRatio.toFixed(2)}x
            </div>
            <div className="mt-0.5 text-xs text-[#5C6470]">
              {formatUsd(analytics.cashReserveUsd, true)} cash vs {formatUsd(household.upcomingCashNeedUsd, true)} need
            </div>
          </div>

          <div>
            <div className="text-xs text-[#5C6470]">Active Risk &amp; Governance Flags</div>
            <div className={`mt-1 font-mono-tabular text-xl font-semibold ${totalFlags > 0 ? 'text-[#D97706]' : 'text-[#16A34A]'}`}>
              {totalFlags} {totalFlags === 1 ? 'Flag' : 'Flags'}
            </div>
            <div className="mt-0.5 text-xs text-[#5C6470]">
              {concentrationBreaches} issuer · {estateGaps} estate · {kycAlerts} KYC
            </div>
          </div>
        </div>
      </section>

      {/* Main Two-Column Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left Column: Orchestration Prompt & Executive Synthesis */}
        <div className="xl:col-span-7 space-y-6">
          <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
            <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#E6E6E1]">
              <div>
                <h2 className="font-display text-base font-semibold text-[#14171A]">
                  Chief Wealth Banker Console
                </h2>
                <p className="text-xs text-[#5C6470]">
                  Ask a portfolio, market, risk, tax, or estate question—or launch a coordinated review scenario below.
                </p>
              </div>
              <span className="text-xs text-[#5C6470] whitespace-nowrap">7-Agent Ecosystem</span>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3">
              <label htmlFor="banker-prompt" className="sr-only">
                Advisor request to Chief Wealth Banker Agent
              </label>
              <textarea
                id="banker-prompt"
                rows={3}
                value={promptInput}
                onChange={(e) => onPromptInputChange(e.target.value)}
                placeholder={`Ask about ${household.name}, e.g. "Assess our semiconductor concentration under VIX > 31, check tax-loss harvesting offsets, and queue compliant rebalance proposals."`}
                className="w-full rounded-md border border-[#E6E6E1] bg-[#F8F8F6] px-3.5 py-2.5 text-sm text-[#14171A] placeholder:text-[#5C6470]/70 focus:border-[#0F3D3E] focus:bg-white focus:outline-none"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-[#5C6470]">
                  Calculations run deterministically outside the model · Proposals require human sign-off
                </span>
                <button
                  type="submit"
                  disabled={isOrchestrating || !promptInput.trim()}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D3E] hover:bg-[#0A2D2E] disabled:opacity-50 rounded-md transition-colors duration-150 whitespace-nowrap shrink-0"
                >
                  {isOrchestrating ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Orchestrating...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Coordinate Specialists</span>
                    </>
                  )}
                </button>
              </div>
            </form>

            {/* One-Click Scenarios */}
            <div className="mt-5 pt-4 border-t border-[#E6E6E1]">
              <div className="text-xs font-medium text-[#5C6470] mb-2.5">
                One-Click Coordinated Scenarios
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {scenarios.map((sc) => (
                  <button
                    key={sc.id}
                    type="button"
                    disabled={isOrchestrating}
                    onClick={() => {
                      onPromptInputChange(sc.prompt);
                      onRunOrchestration(sc.prompt, sc.recommendedHouseholdId, sc.recommendedRegime);
                    }}
                    className="text-left p-3 rounded-md border border-[#E6E6E1] bg-[#F8F8F6] hover:bg-white hover:border-[#0F3D3E] disabled:opacity-50 transition-colors duration-150 flex flex-col justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#14171A]">
                        {sc.title}
                      </div>
                      <p className="mt-1 text-[11px] leading-relaxed text-[#5C6470]">
                        {sc.subtitle}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F3D3E]">
                      <Play className="h-3 w-3" />
                      <span>Run Scenario</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Error Banner */}
          {orchestrationError && (
            <div
              role="alert"
              className="bg-[#FFFFFF] border border-[#DC2626] rounded-lg p-4 flex items-start gap-3"
            >
              <AlertTriangle className="h-5 w-5 text-[#DC2626] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#DC2626]">
                  Orchestration Error
                </div>
                <p className="mt-1 text-xs text-[#14171A]">{orchestrationError}</p>
              </div>
            </div>
          )}

          {/* Consolidated Executive Brief */}
          {lastResult ? (
            <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E6E1]">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#14171A]">
                    Consolidated Wealth Assessment
                  </h2>
                  <p className="text-xs text-[#5C6470]">
                    Synthesized by Chief Wealth Banker · {lastResult.modelUsed} · {formatTimestamp(lastResult.generatedAt)}
                  </p>
                </div>
                {lastResult.createdProposals.length > 0 && (
                  <button
                    type="button"
                    onClick={onNavigateToApprovals}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0F3D3E] hover:underline whitespace-nowrap"
                  >
                    <span>Review {lastResult.createdProposals.length} Queued Proposal(s)</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <p className="text-sm leading-relaxed text-[#14171A]">
                {lastResult.executiveBrief}
              </p>

              {lastResult.specialistFindings.length > 0 && (
                <div className="pt-4 border-t border-[#E6E6E1] space-y-4">
                  <h3 className="text-xs font-semibold text-[#5C6470]">
                    Specialist Findings
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {lastResult.specialistFindings.map((finding, idx) => (
                      <div key={`${finding.agentId}-${idx}`} className="pt-2 border-t border-[#E6E6E1]">
                        <div className="text-xs font-semibold text-[#0F3D3E]">
                          {finding.agentLabel}
                        </div>
                        <div className="mt-1 text-sm font-medium text-[#14171A]">
                          {finding.headline}
                        </div>
                        <ul className="mt-1.5 space-y-1 text-xs text-[#5C6470] list-disc pl-4">
                          {finding.bullets.map((b, i) => (
                            <li key={i}>{b}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {lastResult.conflictsResolved.length > 0 && (
                <div className="pt-4 border-t border-[#E6E6E1]">
                  <h3 className="text-xs font-semibold text-[#5C6470] mb-2">
                    Inter-Agent Trade-Offs &amp; Conflict Resolution
                  </h3>
                  <ul className="space-y-1.5 text-xs text-[#14171A] list-disc pl-4">
                    {lastResult.conflictsResolved.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {lastResult.recommendedNextSteps.length > 0 && (
                <div className="pt-4 border-t border-[#E6E6E1]">
                  <h3 className="text-xs font-semibold text-[#5C6470] mb-2">
                    Prioritized Action Plan (Subject to Human Authorization)
                  </h3>
                  <ol className="space-y-1.5 text-xs text-[#14171A] list-decimal pl-4">
                    {lastResult.recommendedNextSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          ) : (
            <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-6">
              <h2 className="font-display text-base font-semibold text-[#14171A]">
                Ready for Coordinated Review
              </h2>
              <p className="mt-1.5 text-sm text-[#5C6470] leading-relaxed">
                Select one of the curated scenarios above or enter an advisor inquiry. The Chief Wealth Banker will dynamically delegate to Client Intelligence, Market Intelligence, Portfolio Management, Risk Management, Tax &amp; Estate Planning, and Compliance &amp; Governance, streaming every deterministic tool invocation in real time.
              </p>
            </section>
          )}
        </div>

        {/* Right Column: Live Multi-Agent Roster & Delegation Trace */}
        <div className="xl:col-span-5 space-y-6">
          <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E6E6E1]">
              <div>
                <h2 className="font-display text-base font-semibold text-[#14171A]">
                  Agent Delegation Trace
                </h2>
                <p className="text-xs text-[#5C6470]">
                  Real-time deterministic specialist invocations
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllTrace((v) => !v)}
                className="text-xs font-medium text-[#0F3D3E] hover:underline whitespace-nowrap"
              >
                {showAllTrace ? 'Compact View' : 'Detailed View'}
              </button>
            </div>

            {/* Specialist Roster Strip */}
            <div className="py-3 border-b border-[#E6E6E1] grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SPECIALIST_ROSTER.map((agent) => {
                const invoked = activeAgentIds.has(agent.id) || (agent.id === 'chief_wealth_banker' && (isOrchestrating || activeTrace.length > 0));
                return (
                  <div
                    key={agent.id}
                    className="flex items-center justify-between py-1 text-xs"
                  >
                    <span className={invoked ? 'font-semibold text-[#14171A]' : 'text-[#5C6470]'}>
                      {agent.title}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#5C6470]">
                      {invoked ? 'Invoked' : 'Standby'}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Live Step List */}
            <div className="pt-4 space-y-3">
              {isOrchestrating && activeTrace.length === 0 && (
                <div className="flex items-center gap-2.5 text-xs text-[#5C6470] py-4">
                  <Loader2 className="h-4 w-4 animate-spin text-[#0F3D3E]" />
                  <span>Chief Wealth Banker is analyzing intent and selecting specialist agents...</span>
                </div>
              )}

              {!isOrchestrating && activeTrace.length === 0 && (
                <div className="py-6 text-xs text-[#5C6470]">
                  No orchestration run executed in this session yet. Launch a scenario or ask a question to inspect the live tool-call trace.
                </div>
              )}

              {activeTrace.map((step) => (
                <div
                  key={step.id}
                  className="pb-3 border-b border-[#E6E6E1] last:border-b-0 last:pb-0"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {step.status === 'warning' ? (
                        <ShieldAlert className="h-4 w-4 text-[#D97706] shrink-0" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-[#14171A]">
                        {step.stepOrder}. {step.agentLabel}
                      </span>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-[#5C6470] shrink-0">
                      {formatTimestamp(step.timestamp)}
                    </span>
                  </div>

                  {showAllTrace && (
                    <>
                      <p className="mt-1 pl-6 text-xs text-[#5C6470] leading-relaxed">
                        {step.summary}
                      </p>
                      {step.metricsHighlights.length > 0 && (
                        <div className="mt-1 pl-6 text-[11px] font-mono-tabular text-[#14171A]">
                          {step.metricsHighlights.join(' · ')}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}

              {isOrchestrating && activeTrace.length > 0 && (
                <div className="flex items-center gap-2 pt-2 text-xs text-[#0F3D3E]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Synthesizing specialist evidence...</span>
                </div>
              )}
            </div>
          </section>

          {/* Newly Queued Proposals Preview */}
          {liveProposals.length > 0 && (
            <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
              <div className="flex items-center justify-between pb-3 border-b border-[#E6E6E1]">
                <h2 className="font-display text-sm font-semibold text-[#14171A]">
                  Newly Queued for Human Approval
                </h2>
                <button
                  type="button"
                  onClick={onNavigateToApprovals}
                  className="text-xs font-semibold text-[#0F3D3E] hover:underline whitespace-nowrap"
                >
                  Open Queue
                </button>
              </div>
              <div className="divide-y divide-[#E6E6E1]">
                {liveProposals.map((prop) => (
                  <div key={prop.id} className="py-3 first:pt-3 last:pb-0">
                    <div className="flex items-start justify-between gap-3">
                      <div className="text-xs font-semibold text-[#14171A]">
                        {prop.title}
                      </div>
                      <span
                        className={`font-mono-tabular text-[11px] font-semibold shrink-0 ${
                          prop.compliance.overallStatus === 'PASS'
                            ? 'text-[#16A34A]'
                            : prop.compliance.overallStatus === 'REVIEW'
                              ? 'text-[#D97706]'
                              : 'text-[#DC2626]'
                        }`}
                      >
                        Gate: {prop.compliance.overallStatus}
                      </span>
                    </div>
                    <div className="mt-1 text-[11px] text-[#5C6470]">
                      Notional <span className="font-mono-tabular">{formatUsd(prop.notionalUsd)}</span> · {prop.compliance.policyVersion}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
