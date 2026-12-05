import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { ApprovalQueueView } from './components/ApprovalQueueView';
import { Client360TaxView } from './components/Client360TaxView';
import { CommandDeskView } from './components/CommandDeskView';
import { MarketRiskLabView } from './components/MarketRiskLabView';
import { WorkspaceShell, type WorkspaceTab } from './components/WorkspaceShell';
import type {
  AgentTraceStep,
  AuditLogEntry,
  HouseholdProfile,
  MarketRegimeId,
  MarketSnapshot,
  OneClickScenario,
  OrchestrationResponse,
  PortfolioAnalytics,
  ProposalAction,
  StressScenarioResult,
  TaxEstateAssessment,
} from './types/wealthpilot';

interface EnrichedHouseholdBundle {
  profile: HouseholdProfile;
  analytics: PortfolioAnalytics;
  marketExposure: {
    portfolioWeightedBeta: number;
    estimatedFiveDayImpactPct: number;
    estimatedFiveDayImpactUsd: number;
    mostAffectedHoldings: Array<{
      ticker: string;
      name: string;
      sector: string;
      marketValue: number;
      estMovePct: number;
      estImpactUsd: number;
    }>;
  };
  stressTests: StressScenarioResult[];
  taxEstate: TaxEstateAssessment;
}

interface WorkspaceSnapshot {
  activeMarketRegime: MarketRegimeId;
  marketSnapshots: Record<MarketRegimeId, MarketSnapshot>;
  scenarios: OneClickScenario[];
  households: EnrichedHouseholdBundle[];
  proposals: ProposalAction[];
  auditLog: AuditLogEntry[];
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceSnapshot | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('command');
  const [selectedHouseholdId, setSelectedHouseholdId] = useState<string>('hh-vandenberg');
  const [promptInput, setPromptInput] = useState<string>('');

  const [isOrchestrating, setIsOrchestrating] = useState(false);
  const [liveTrace, setLiveTrace] = useState<AgentTraceStep[]>([]);
  const [liveProposals, setLiveProposals] = useState<ProposalAction[]>([]);
  const [lastResult, setLastResult] = useState<OrchestrationResponse | null>(null);
  const [orchestrationError, setOrchestrationError] = useState<string | null>(null);

  const [isUpdatingState, setIsUpdatingState] = useState(false);
  const [decisionError, setDecisionError] = useState<string | null>(null);

  const fetchWorkspace = useCallback(async () => {
    try {
      setLoadError(null);
      const res = await fetch('/api/state');
      if (!res.ok) {
        throw new Error(`Failed to load workspace (${res.status})`);
      }
      const data = (await res.json()) as WorkspaceSnapshot;
      setWorkspace(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to reach WealthPilot backend');
    }
  }, []);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  const handleToggleMarketRegime = async (regime: MarketRegimeId) => {
    try {
      const res = await fetch('/api/market-regime', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ regime }),
      });
      if (!res.ok) throw new Error('Failed to update market regime');
      const updated = (await res.json()) as WorkspaceSnapshot;
      setWorkspace(updated);
    } catch (err) {
      setOrchestrationError(err instanceof Error ? err.message : 'Market regime update failed');
    }
  };

  const handleVerifyKyc = async (householdId: string) => {
    setIsUpdatingState(true);
    setDecisionError(null);
    try {
      const res = await fetch(`/api/households/${encodeURIComponent(householdId)}/verify-kyc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ verifiedBy: 'Senior Compliance Officer · Geneva' }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? 'Failed to complete KYC refresh');
      }
      const updated = (await res.json()) as WorkspaceSnapshot;
      setWorkspace(updated);
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'KYC verification failed');
    } finally {
      setIsUpdatingState(false);
    }
  };

  const handleProposalDecision = async (
    proposalId: string,
    decision: 'APPROVED' | 'REJECTED' | 'REVISION_REQUESTED',
    reviewerName: string,
    reviewNotes: string,
  ) => {
    setIsUpdatingState(true);
    setDecisionError(null);
    try {
      const res = await fetch(`/api/proposals/${encodeURIComponent(proposalId)}/decision`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ decision, reviewerName, reviewNotes }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? 'Failed to record authorization decision');
      }
      const updated = (await res.json()) as WorkspaceSnapshot;
      setWorkspace(updated);
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Decision submission failed');
    } finally {
      setIsUpdatingState(false);
    }
  };

  const handleResetDemo = async () => {
    try {
      const res = await fetch('/api/reset', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to reset demo data');
      const updated = (await res.json()) as WorkspaceSnapshot;
      setWorkspace(updated);
      setLiveTrace([]);
      setLiveProposals([]);
      setLastResult(null);
      setOrchestrationError(null);
      setDecisionError(null);
    } catch (err) {
      setOrchestrationError(err instanceof Error ? err.message : 'Reset failed');
    }
  };

  const handleRunOrchestration = async (
    prompt: string,
    overrideHouseholdId?: string,
    overrideRegime?: MarketRegimeId,
  ) => {
    const targetHouseholdId = overrideHouseholdId ?? selectedHouseholdId;
    if (overrideHouseholdId) {
      setSelectedHouseholdId(overrideHouseholdId);
    }
    if (overrideRegime && workspace && workspace.activeMarketRegime !== overrideRegime) {
      await handleToggleMarketRegime(overrideRegime);
    }

    setActiveTab('command');
    setIsOrchestrating(true);
    setOrchestrationError(null);
    setLiveTrace([]);
    setLiveProposals([]);

    try {
      const res = await fetch('/api/orchestrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          householdId: targetHouseholdId,
          prompt,
        }),
      });

      if (!res.ok || !res.body) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error ?? `Orchestration request failed (${res.status})`);
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const rawEvents = buffer.split('\n\n');
        buffer = rawEvents.pop() ?? '';

        for (const rawEvent of rawEvents) {
          const lines = rawEvent.split('\n');
          let eventType = 'message';
          let dataLine = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            else if (line.startsWith('data:')) dataLine += line.slice(5).trim();
          }
          if (!dataLine) continue;

          const payload = JSON.parse(dataLine) as Record<string, unknown>;
          if (eventType === 'trace') {
            setLiveTrace((prev) => [...prev, payload as unknown as AgentTraceStep]);
          } else if (eventType === 'proposal') {
            setLiveProposals((prev) => [...prev, payload as unknown as ProposalAction]);
          } else if (eventType === 'complete') {
            const completePayload = payload as {
              result: OrchestrationResponse;
              workspace: WorkspaceSnapshot;
            };
            setLastResult(completePayload.result);
            setWorkspace(completePayload.workspace);
          } else if (eventType === 'error') {
            throw new Error(String(payload.error ?? 'Orchestration error'));
          }
        }
      }
    } catch (err) {
      setOrchestrationError(err instanceof Error ? err.message : 'Unable to complete orchestration');
    } finally {
      setIsOrchestrating(false);
    }
  };

  const handleQuickScenarioReview = () => {
    if (!workspace) return;
    const matchedScenario =
      workspace.scenarios.find((s) => s.recommendedHouseholdId === selectedHouseholdId) ??
      workspace.scenarios[0];
    if (matchedScenario) {
      setPromptInput(matchedScenario.prompt);
      handleRunOrchestration(
        matchedScenario.prompt,
        matchedScenario.recommendedHouseholdId,
        matchedScenario.recommendedRegime,
      );
    }
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#F8F8F6] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-[#E6E6E1] rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2 text-[#DC2626] font-semibold text-sm">
            <AlertTriangle className="h-5 w-5" />
            <span>Unable to Load WealthPilot Workspace</span>
          </div>
          <p className="text-xs text-[#5C6470]">{loadError}</p>
          <button
            type="button"
            onClick={fetchWorkspace}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0F3D3E] rounded-md"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry Connection</span>
          </button>
        </div>
      </div>
    );
  }

  if (!workspace) {
    return (
      <div className="min-h-screen bg-[#F8F8F6] flex items-center justify-center p-6">
        <div className="max-w-3xl w-full space-y-4">
          <div className="h-16 bg-white border border-[#E6E6E1] rounded-lg animate-pulse" />
          <div className="h-44 bg-white border border-[#E6E6E1] rounded-lg animate-pulse" />
          <div className="h-64 bg-white border border-[#E6E6E1] rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  const activeBundle =
    workspace.households.find((h) => h.profile.id === selectedHouseholdId) ??
    workspace.households[0];
  const activeMarket = workspace.marketSnapshots[workspace.activeMarketRegime];
  const pendingApprovalCount = workspace.proposals.filter((p) => p.status === 'PENDING').length;

  return (
    <WorkspaceShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      households={workspace.households}
      selectedHouseholdId={activeBundle.profile.id}
      onSelectHousehold={(id) => {
        setSelectedHouseholdId(id);
        setDecisionError(null);
      }}
      activeMarket={activeMarket}
      onToggleMarketRegime={handleToggleMarketRegime}
      pendingApprovalCount={pendingApprovalCount}
      onQuickScenarioReview={handleQuickScenarioReview}
      onResetDemo={handleResetDemo}
      isOrchestrating={isOrchestrating}
    >
      {activeTab === 'command' && (
        <CommandDeskView
          household={activeBundle.profile}
          analytics={activeBundle.analytics}
          taxEstate={activeBundle.taxEstate}
          market={activeMarket}
          scenarios={workspace.scenarios}
          promptInput={promptInput}
          onPromptInputChange={setPromptInput}
          onRunOrchestration={handleRunOrchestration}
          isOrchestrating={isOrchestrating}
          liveTrace={liveTrace}
          liveProposals={liveProposals}
          lastResult={lastResult}
          orchestrationError={orchestrationError}
          onNavigateToApprovals={() => setActiveTab('approvals')}
        />
      )}

      {activeTab === 'client360' && (
        <Client360TaxView
          household={activeBundle.profile}
          analytics={activeBundle.analytics}
          taxEstate={activeBundle.taxEstate}
          onVerifyKyc={handleVerifyKyc}
          isUpdatingKyc={isUpdatingState}
        />
      )}

      {activeTab === 'market_risk' && (
        <MarketRiskLabView
          household={activeBundle.profile}
          analytics={activeBundle.analytics}
          market={activeMarket}
          marketExposure={activeBundle.marketExposure}
          stressTests={activeBundle.stressTests}
          onToggleMarketRegime={handleToggleMarketRegime}
        />
      )}

      {activeTab === 'approvals' && (
        <ApprovalQueueView
          proposals={workspace.proposals}
          auditLog={workspace.auditLog}
          selectedHouseholdId={activeBundle.profile.id}
          onDecision={handleProposalDecision}
          onVerifyKyc={handleVerifyKyc}
          isSubmittingDecision={isUpdatingState}
          decisionError={decisionError}
        />
      )}
    </WorkspaceShell>
  );
}
