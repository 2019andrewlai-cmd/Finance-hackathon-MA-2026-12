import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  AuditLogEntry,
  ComplianceStatus,
  ProposalAction,
  ProposalStatus,
} from '../types/wealthpilot';
import { formatSignedUsd, formatTimestamp, formatUsd } from '../utils/formatters';

interface ApprovalQueueViewProps {
  proposals: ProposalAction[];
  auditLog: AuditLogEntry[];
  selectedHouseholdId: string;
  onDecision: (
    proposalId: string,
    decision: 'APPROVED' | 'REJECTED' | 'REVISION_REQUESTED',
    reviewerName: string,
    reviewNotes: string,
  ) => Promise<void>;
  onVerifyKyc: (householdId: string) => Promise<void>;
  isSubmittingDecision: boolean;
  decisionError: string | null;
}

type StatusFilter = 'ALL' | 'PENDING' | 'APPROVED' | 'CLOSED';

function statusTextClass(status: ComplianceStatus) {
  if (status === 'PASS') return 'text-[#16A34A]';
  if (status === 'REVIEW') return 'text-[#D97706]';
  return 'text-[#DC2626]';
}

function statusIcon(status: ComplianceStatus) {
  if (status === 'PASS') return <CheckCircle2 className="h-4 w-4 text-[#16A34A] shrink-0" />;
  if (status === 'REVIEW') return <ShieldAlert className="h-4 w-4 text-[#D97706] shrink-0" />;
  return <XCircle className="h-4 w-4 text-[#DC2626] shrink-0" />;
}

function proposalLabel(status: ProposalStatus): string {
  if (status === 'PENDING') return 'Pending Approval';
  if (status === 'APPROVED') return 'Approved';
  if (status === 'REVISION_REQUESTED') return 'Revision Requested';
  return 'Rejected';
}

export const ApprovalQueueView: React.FC<ApprovalQueueViewProps> = ({
  proposals,
  auditLog,
  selectedHouseholdId,
  onDecision,
  onVerifyKyc,
  isSubmittingDecision,
  decisionError,
}) => {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [scopeFilter, setScopeFilter] = useState<'ALL' | 'HOUSEHOLD'>('ALL');
  const [selectedId, setSelectedId] = useState<string>(proposals[0]?.id ?? '');
  const [reviewerName, setReviewerName] = useState('Henrik Lindqvist · Managing Director');
  const [reviewNotes, setReviewNotes] = useState('');

  const filteredProposals = useMemo(() => {
    return proposals.filter((p) => {
      if (scopeFilter === 'HOUSEHOLD' && p.householdId !== selectedHouseholdId) return false;
      if (statusFilter === 'PENDING' && p.status !== 'PENDING') return false;
      if (statusFilter === 'APPROVED' && p.status !== 'APPROVED') return false;
      if (
        statusFilter === 'CLOSED' &&
        p.status !== 'REJECTED' &&
        p.status !== 'REVISION_REQUESTED'
      ) {
        return false;
      }
      return true;
    });
  }, [proposals, scopeFilter, selectedHouseholdId, statusFilter]);

  useEffect(() => {
    if (!filteredProposals.some((p) => p.id === selectedId)) {
      setSelectedId(filteredProposals[0]?.id ?? '');
    }
  }, [filteredProposals, selectedId]);

  const activeProposal =
    filteredProposals.find((p) => p.id === selectedId) ?? filteredProposals[0] ?? null;

  const hasKycBlocker =
    activeProposal?.compliance.checks.some(
      (c) => c.policyId === 'POL-KYC-03' && c.status === 'FAIL',
    ) ?? false;

  const handleAction = async (decision: 'APPROVED' | 'REJECTED' | 'REVISION_REQUESTED') => {
    if (!activeProposal) return;
    await onDecision(activeProposal.id, decision, reviewerName, reviewNotes);
    setReviewNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Header & Filter Controls */}
      <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-semibold text-[#14171A]">
              Compliance Gate &amp; Human Approval Queue
            </h1>
            <p className="mt-0.5 text-xs text-[#5C6470]">
              Mandatory policy controls execute deterministically outside the AI model · Proposed actions require explicit human authorization
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 p-1 bg-[#F2F2EF] rounded-md">
              {(
                [
                  ['ALL', 'All'],
                  ['PENDING', 'Pending'],
                  ['APPROVED', 'Approved'],
                  ['CLOSED', 'Rejected / Revision'],
                ] as const
              ).map(([val, label]) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setStatusFilter(val)}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                    statusFilter === val
                      ? 'bg-white text-[#14171A] shadow-xs'
                      : 'text-[#5C6470] hover:text-[#14171A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#F2F2EF] rounded-md">
              <button
                type="button"
                onClick={() => setScopeFilter('ALL')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  scopeFilter === 'ALL'
                    ? 'bg-white text-[#14171A] shadow-xs'
                    : 'text-[#5C6470] hover:text-[#14171A]'
                }`}
              >
                All Households
              </button>
              <button
                type="button"
                onClick={() => setScopeFilter('HOUSEHOLD')}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  scopeFilter === 'HOUSEHOLD'
                    ? 'bg-white text-[#14171A] shadow-xs'
                    : 'text-[#5C6470] hover:text-[#14171A]'
                }`}
              >
                Selected Household
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Split Proposal Queue & Inspector */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left List */}
        <section className="lg:col-span-5 bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg divide-y divide-[#E6E6E1]">
          {filteredProposals.length === 0 ? (
            <div className="p-6 text-xs text-[#5C6470]">
              No proposals match the current filter. Run a Chief Wealth Banker scenario on the Command Desk to generate new proposals.
            </div>
          ) : (
            filteredProposals.map((prop) => {
              const selected = activeProposal?.id === prop.id;
              return (
                <button
                  key={prop.id}
                  type="button"
                  onClick={() => setSelectedId(prop.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    selected ? 'bg-[#F8F8F6]' : 'bg-white hover:bg-[#F8F8F6]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold text-[#14171A]">
                      {prop.title}
                    </span>
                    <span className={`font-mono-tabular text-[11px] font-semibold shrink-0 ${statusTextClass(prop.compliance.overallStatus)}`}>
                      {prop.compliance.overallStatus}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#5C6470]">
                    <span>
                      {prop.householdName} · {proposalLabel(prop.status)}
                    </span>
                    <span className="font-mono-tabular">
                      {prop.notionalUsd > 0 ? formatUsd(prop.notionalUsd, true) : 'Advisory'}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </section>

        {/* Right Detail & Authorization Gate */}
        <section className="lg:col-span-7 bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
          {!activeProposal ? (
            <div className="py-10 text-center text-xs text-[#5C6470]">
              Select a proposal on the left to inspect policy citations and authorize or reject the action.
            </div>
          ) : (
            <div className="space-y-5">
              <div className="pb-4 border-b border-[#E6E6E1]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[#5C6470]">
                    {activeProposal.householdName} · {activeProposal.category.replace(/_/g, ' ')} · Queued {formatTimestamp(activeProposal.createdAt)}
                  </span>
                  <span className={`text-xs font-semibold ${statusTextClass(activeProposal.compliance.overallStatus)}`}>
                    Compliance Gate: {activeProposal.compliance.overallStatus} ({activeProposal.compliance.policyVersion})
                  </span>
                </div>
                <h2 className="mt-1.5 font-display text-lg font-semibold text-[#14171A]">
                  {activeProposal.title}
                </h2>
                <p className="mt-2 text-sm text-[#14171A] leading-relaxed">
                  {activeProposal.summary}
                </p>
              </div>

              {/* Financial & Tax Impact Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-[#E6E6E1]">
                <div>
                  <div className="text-[11px] text-[#5C6470]">Notional Size</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-[#14171A]">
                    {activeProposal.notionalUsd > 0 ? formatUsd(activeProposal.notionalUsd) : 'Non-Trade'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5C6470]">Est. Tax Impact</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-[#14171A]">
                    {typeof activeProposal.estimatedTaxImpactUsd === 'number'
                      ? formatSignedUsd(activeProposal.estimatedTaxImpactUsd)
                      : 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5C6470]">Position Weight</div>
                  <div className="mt-0.5 font-mono-tabular text-sm font-semibold text-[#14171A]">
                    {typeof activeProposal.preTradeWeightPct === 'number' &&
                    typeof activeProposal.postTradeWeightPct === 'number'
                      ? `${activeProposal.preTradeWeightPct}% → ${activeProposal.postTradeWeightPct}%`
                      : 'N/A'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#5C6470]">Workflow Status</div>
                  <div className="mt-0.5 text-sm font-semibold text-[#14171A]">
                    {proposalLabel(activeProposal.status)}
                  </div>
                </div>
              </div>

              {/* Deterministic Compliance Checks */}
              <div>
                <h3 className="text-xs font-semibold text-[#5C6470] mb-2.5">
                  Deterministic Policy Checks
                </h3>
                <div className="divide-y divide-[#E6E6E1]">
                  {activeProposal.compliance.checks.map((chk) => (
                    <div key={chk.policyId} className="py-2.5 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        {statusIcon(chk.status)}
                        <div>
                          <div className="text-xs font-semibold text-[#14171A]">
                            {chk.policyId} · {chk.policyName}
                          </div>
                          <p className="mt-0.5 text-xs text-[#5C6470]">{chk.detail}</p>
                        </div>
                      </div>
                      <span className={`font-mono-tabular text-xs font-semibold shrink-0 ${statusTextClass(chk.status)}`}>
                        {chk.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* KYC Blocking Remediation Action */}
              {activeProposal.status === 'PENDING' && hasKycBlocker && (
                <div className="p-3.5 rounded-md bg-[#F8F8F6] border border-[#DC2626] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="h-4 w-4 text-[#DC2626] shrink-0 mt-0.5" />
                    <div className="text-xs text-[#14171A]">
                      <span className="font-semibold text-[#DC2626]">Execution Blocked by POL-KYC-03: </span>
                      Complete KYC &amp; Suitability verification for {activeProposal.householdName} to re-evaluate this gate.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={isSubmittingDecision}
                    onClick={() => onVerifyKyc(activeProposal.householdId)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0F3D3E] hover:bg-[#0A2D2E] rounded-md whitespace-nowrap shrink-0"
                  >
                    Complete KYC Refresh
                  </button>
                </div>
              )}

              {decisionError && (
                <div role="alert" className="p-3 rounded-md border border-[#DC2626] text-xs text-[#DC2626]">
                  {decisionError}
                </div>
              )}

              {/* Human Authorization Form or Recorded Outcome */}
              {activeProposal.status === 'PENDING' ? (
                <div className="pt-4 border-t border-[#E6E6E1] space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reviewer-name" className="block text-xs font-medium text-[#5C6470] mb-1">
                        Authorizing Principal
                      </label>
                      <input
                        id="reviewer-name"
                        type="text"
                        value={reviewerName}
                        onChange={(e) => setReviewerName(e.target.value)}
                        className="w-full rounded-md border border-[#E6E6E1] bg-[#F8F8F6] px-3 py-1.5 text-xs text-[#14171A] focus:border-[#0F3D3E] focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor="review-notes" className="block text-xs font-medium text-[#5C6470] mb-1">
                        Authorization Rationale / Audit Note
                      </label>
                      <input
                        id="review-notes"
                        type="text"
                        value={reviewNotes}
                        onChange={(e) => setReviewNotes(e.target.value)}
                        placeholder="e.g. Approved after client call & CPA tax-offset review"
                        className="w-full rounded-md border border-[#E6E6E1] bg-[#F8F8F6] px-3 py-1.5 text-xs text-[#14171A] focus:border-[#0F3D3E] focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isSubmittingDecision}
                      onClick={() => handleAction('REJECTED')}
                      className="px-3.5 py-2 text-xs font-semibold text-[#DC2626] bg-white border border-[#E6E6E1] hover:border-[#DC2626] rounded-md transition-colors whitespace-nowrap"
                    >
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingDecision}
                      onClick={() => handleAction('REVISION_REQUESTED')}
                      className="px-3.5 py-2 text-xs font-semibold text-[#14171A] bg-white border border-[#E6E6E1] hover:border-[#14171A] rounded-md transition-colors whitespace-nowrap"
                    >
                      Request Revision
                    </button>
                    <button
                      type="button"
                      disabled={isSubmittingDecision || activeProposal.compliance.overallStatus === 'FAIL'}
                      onClick={() => handleAction('APPROVED')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D3E] hover:bg-[#0A2D2E] disabled:opacity-45 rounded-md transition-colors whitespace-nowrap"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Approve &amp; Simulate Settlement</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="pt-4 border-t border-[#E6E6E1] text-xs text-[#5C6470]">
                  <span className="font-semibold text-[#14171A]">
                    {proposalLabel(activeProposal.status)}
                  </span>{' '}
                  by {activeProposal.reviewerName ?? 'Authorized Officer'} ·{' '}
                  {activeProposal.reviewedAt ? formatTimestamp(activeProposal.reviewedAt) : ''}
                  {activeProposal.reviewNotes && (
                    <p className="mt-1 text-[#14171A]">Rationale: {activeProposal.reviewNotes}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Immutable Audit Trail */}
      <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
        <div className="pb-3 border-b border-[#E6E6E1] flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Governance &amp; Audit Evidence Log
            </h2>
            <p className="text-xs text-[#5C6470]">
              Chronological record of agent delegations, policy checks, and human authorizations
            </p>
          </div>
          <span className="font-mono-tabular text-xs text-[#5C6470]">
            {auditLog.length} entries
          </span>
        </div>

        <div className="overflow-x-auto mt-2">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E6E6E1] text-[11px] font-semibold text-[#5C6470]">
                <th className="py-2 pr-3">Timestamp</th>
                <th className="py-2 px-3">Actor</th>
                <th className="py-2 px-3">Event</th>
                <th className="py-2 px-3">Policy</th>
                <th className="py-2 pl-3">Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E6E1] text-xs">
              {auditLog.slice(0, 15).map((entry) => (
                <tr key={entry.id} className="h-10 hover:bg-[#F8F8F6]">
                  <td className="py-2 pr-3 font-mono-tabular text-[#5C6470] whitespace-nowrap">
                    {formatTimestamp(entry.timestamp)}
                  </td>
                  <td className="py-2 px-3 font-medium text-[#14171A] whitespace-nowrap">
                    {entry.actor}
                  </td>
                  <td className="py-2 px-3 text-[#5C6470] whitespace-nowrap">
                    {entry.actionType.replace(/_/g, ' ')}
                  </td>
                  <td className="py-2 px-3 font-mono-tabular text-[#5C6470] whitespace-nowrap">
                    {entry.policyVersion}
                  </td>
                  <td className="py-2 pl-3 text-[#14171A]">{entry.summary}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
