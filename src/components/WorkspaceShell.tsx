import React, { useState } from 'react';
import {
  Activity,
  Briefcase,
  CheckSquare,
  Compass,
  Menu,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  HouseholdProfile,
  MarketRegimeId,
  MarketSnapshot,
  PortfolioAnalytics,
} from '../types/wealthpilot';
import { formatUsd } from '../utils/formatters';

export type WorkspaceTab = 'command' | 'client360' | 'market_risk' | 'approvals';

export interface EnrichedHousehold {
  profile: HouseholdProfile;
  analytics: PortfolioAnalytics;
}

interface WorkspaceShellProps {
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  households: EnrichedHousehold[];
  selectedHouseholdId: string;
  onSelectHousehold: (id: string) => void;
  activeMarket: MarketSnapshot;
  onToggleMarketRegime: (regime: MarketRegimeId) => void;
  pendingApprovalCount: number;
  onQuickScenarioReview: () => void;
  onResetDemo: () => void;
  isOrchestrating: boolean;
  children: React.ReactNode;
}

const TAB_LABELS: Record<WorkspaceTab, string> = {
  command: 'Chief Banker Command Desk',
  client360: 'Client 360, Portfolio & Tax',
  market_risk: 'Market Signals & Risk Lab',
  approvals: 'Compliance & Approval Queue',
};

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  activeTab,
  onSelectTab,
  households,
  selectedHouseholdId,
  onSelectHousehold,
  activeMarket,
  onToggleMarketRegime,
  pendingApprovalCount,
  onQuickScenarioReview,
  onResetDemo,
  isOrchestrating,
  children,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems: Array<{
    id: WorkspaceTab;
    label: string;
    icon: React.ReactNode;
    trailing?: string;
  }> = [
    { id: 'command', label: 'Command Desk', icon: <Compass className="h-4 w-4" /> },
    { id: 'client360', label: 'Client 360 & Tax', icon: <Briefcase className="h-4 w-4" /> },
    { id: 'market_risk', label: 'Market & Risk Lab', icon: <Activity className="h-4 w-4" /> },
    {
      id: 'approvals',
      label: 'Approval Queue',
      icon: <CheckSquare className="h-4 w-4" />,
      trailing: pendingApprovalCount > 0 ? String(pendingApprovalCount) : undefined,
    },
  ];

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#FFFFFF] border-r border-[#E6E6E1]">
      <div>
        <div className="px-5 py-5 border-b border-[#E6E6E1]">
          <div className="flex items-center justify-between">
            <span className="font-display text-lg font-semibold tracking-tight text-[#14171A] whitespace-nowrap shrink-0">
              WealthPilot AI
            </span>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-[#5C6470] hover:text-[#14171A] rounded-md focus-visible:outline-2 focus-visible:outline-[#0F3D3E]"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-1 text-xs text-[#5C6470]">
            Private Banking &amp; Family Office
          </p>
        </div>

        <nav className="px-3 py-4 space-y-1" aria-label="Workspace navigation">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 text-sm font-medium rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#0F3D3E] whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'bg-[#0F3D3E] text-white'
                    : 'text-[#14171A] hover:bg-[#F2F2EF]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.trailing && (
                  <span
                    className={`font-mono-tabular text-xs font-semibold ${
                      isActive ? 'text-white/90' : 'text-[#D97706]'
                    }`}
                  >
                    {item.trailing}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-[#E6E6E1]">
          <div className="text-xs font-medium text-[#5C6470] mb-2.5">
            Client Households
          </div>
          <div className="space-y-1.5">
            {households.map(({ profile, analytics }) => {
              const selected = profile.id === selectedHouseholdId;
              return (
                <button
                  key={profile.id}
                  type="button"
                  onClick={() => {
                    onSelectHousehold(profile.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#0F3D3E] ${
                    selected
                      ? 'bg-[#F8F8F6] border-[#0F3D3E]'
                      : 'bg-white border-[#E6E6E1] hover:bg-[#F8F8F6]'
                  }`}
                >
                  <div className="text-xs font-semibold text-[#14171A] truncate">
                    {profile.name}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#5C6470]">
                    <span className="font-mono-tabular">{formatUsd(analytics.totalAum, true)}</span>
                    <span>
                      {profile.kycStatus === 'Review Required' ? 'KYC Due' : profile.riskTolerance}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="px-4 py-4 border-t border-[#E6E6E1] space-y-3">
        <div>
          <div className="text-xs font-medium text-[#5C6470] mb-1.5">Market Regime Feed</div>
          <div className="grid grid-cols-2 gap-1 p-1 bg-[#F2F2EF] rounded-md">
            <button
              type="button"
              onClick={() => onToggleMarketRegime('ELEVATED_VOLATILITY')}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap ${
                activeMarket.regime === 'ELEVATED_VOLATILITY'
                  ? 'bg-white text-[#DC2626] shadow-xs'
                  : 'text-[#5C6470] hover:text-[#14171A]'
              }`}
            >
              Stress (VIX 31)
            </button>
            <button
              type="button"
              onClick={() => onToggleMarketRegime('CALM_EXPANSION')}
              className={`px-2 py-1.5 text-xs font-medium rounded transition-colors duration-150 whitespace-nowrap ${
                activeMarket.regime === 'CALM_EXPANSION'
                  ? 'bg-white text-[#16A34A] shadow-xs'
                  : 'text-[#5C6470] hover:text-[#14171A]'
              }`}
            >
              Normal (VIX 15)
            </button>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[#E6E6E1]">
          <span className="flex items-center gap-1.5 text-xs text-[#5C6470]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#0F3D3E]" />
            <span>Human-Gated</span>
          </span>
          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#5C6470] hover:text-[#14171A] transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Reset Demo</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8F8F6] text-[#14171A]">
      {/* Desktop Fixed Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[85vw] h-full">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-[#FFFFFF]/95 backdrop-blur-xs border-b border-[#E6E6E1] px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#14171A] hover:bg-[#F2F2EF] rounded-md focus-visible:outline-2 focus-visible:outline-[#0F3D3E]"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-sm truncate">
              <span className="text-[#5C6470] hidden sm:inline">WealthPilot AI</span>
              <span className="text-[#5C6470] hidden sm:inline" aria-hidden="true">/</span>
              <span className="font-display font-semibold text-[#14171A] truncate">
                {TAB_LABELS[activeTab]}
              </span>
            </nav>
          </div>

          <button
            type="button"
            onClick={onQuickScenarioReview}
            disabled={isOrchestrating}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#0F3D3E] hover:bg-[#0A2D2E] disabled:opacity-60 rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F3D3E]"
          >
            {isOrchestrating ? 'Running Review...' : 'Run Scenario Review'}
          </button>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
