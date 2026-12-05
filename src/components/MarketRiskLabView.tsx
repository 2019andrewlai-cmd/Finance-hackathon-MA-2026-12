import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Globe,
  Loader2,
  Search,
  ShieldAlert,
} from 'lucide-react';
import type {
  HouseholdProfile,
  LiveFinancialFeedResponse,
  MarketRegimeId,
  MarketSnapshot,
  PortfolioAnalytics,
  StressScenarioResult,
} from '../types/wealthpilot';
import { formatPct, formatSignedUsd, formatTimestamp, formatUsd } from '../utils/formatters';

interface MarketRiskLabViewProps {
  household: HouseholdProfile;
  analytics: PortfolioAnalytics;
  market: MarketSnapshot;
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
  onToggleMarketRegime: (regime: MarketRegimeId) => void;
}

export const MarketRiskLabView: React.FC<MarketRiskLabViewProps> = ({
  household,
  analytics,
  market,
  marketExposure,
  stressTests,
  onToggleMarketRegime,
}) => {
  const [selectedStressId, setSelectedStressId] = useState<string>(
    stressTests[0]?.scenarioId ?? 'TECH_SELLOFF_20',
  );
  const [liveQuery, setLiveQuery] = useState('');
  const [liveFeed, setLiveFeed] = useState<LiveFinancialFeedResponse | null>(null);
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [feedError, setFeedError] = useState<string | null>(null);

  const fetchLiveFeed = useCallback(
    async (customQuery?: string) => {
      setIsLoadingFeed(true);
      setFeedError(null);
      try {
        const res = await fetch('/api/market-intelligence/live', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            householdId: household.id,
            query: customQuery ?? '',
          }),
        });
        const data = (await res.json()) as LiveFinancialFeedResponse & { error?: string };
        if (!res.ok) {
          throw new Error(data.error ?? `Failed to load live financial feed (${res.status})`);
        }
        setLiveFeed(data);
      } catch (err) {
        setFeedError(err instanceof Error ? err.message : 'Unable to fetch live financial news.');
      } finally {
        setIsLoadingFeed(false);
      }
    },
    [household.id],
  );

  useEffect(() => {
    fetchLiveFeed('');
  }, [fetchLiveFeed]);

  const activeStress =
    stressTests.find((s) => s.scenarioId === selectedStressId) ?? stressTests[0];

  return (
    <div className="space-y-6">
      {/* Market Intelligence Panel */}
      <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E6E6E1]">
          <div>
            <h1 className="font-display text-xl font-semibold text-[#14171A]">
              Market Intelligence &amp; Volatility Regime
            </h1>
            <p className="mt-0.5 text-xs text-[#5C6470]">
              {market.label} · Data timestamp {formatTimestamp(market.asOfTimestamp)}
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F2F2EF] rounded-md shrink-0">
            <button
              type="button"
              onClick={() => onToggleMarketRegime('ELEVATED_VOLATILITY')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                market.regime === 'ELEVATED_VOLATILITY'
                  ? 'bg-white text-[#DC2626] shadow-xs'
                  : 'text-[#5C6470] hover:text-[#14171A]'
              }`}
            >
              Elevated Volatility (VIX 31.4)
            </button>
            <button
              type="button"
              onClick={() => onToggleMarketRegime('CALM_EXPANSION')}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                market.regime === 'CALM_EXPANSION'
                  ? 'bg-white text-[#16A34A] shadow-xs'
                  : 'text-[#5C6470] hover:text-[#14171A]'
              }`}
            >
              Normal Expansion (VIX 14.8)
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div>
            <div className="text-xs text-[#5C6470]">Spot VIX</div>
            <div className={`mt-1 font-mono-tabular text-lg font-semibold ${market.vix > 25 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
              {market.vix.toFixed(1)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5C6470]">VIX3M</div>
            <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#14171A]">
              {market.vix3m.toFixed(1)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5C6470]">VVIX</div>
            <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#14171A]">
              {market.vvix.toFixed(1)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5C6470]">S&amp;P 500 (5D)</div>
            <div className={`mt-1 font-mono-tabular text-lg font-semibold ${market.sp500FiveDayPct < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
              {formatPct(market.sp500FiveDayPct, true)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5C6470]">NASDAQ 100 (5D)</div>
            <div className={`mt-1 font-mono-tabular text-lg font-semibold ${market.nasdaqFiveDayPct < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
              {formatPct(market.nasdaqFiveDayPct, true)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#5C6470]">US 10Y / IG Spread</div>
            <div className="mt-1 font-mono-tabular text-lg font-semibold text-[#14171A]">
              {market.us10YTreasuryPct.toFixed(2)}% / {market.creditSpreadBps} bps
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-[#E6E6E1]">
          <div className="space-y-2">
            <div className="text-xs font-semibold text-[#5C6470]">
              Macro &amp; Central Bank Brief · {market.termStructureSignal}
            </div>
            <p className="text-sm text-[#14171A] leading-relaxed">{market.macroHeadline}</p>
            <p className="text-xs text-[#5C6470]">{market.centralBankNote}</p>
            <p className="text-[11px] text-[#5C6470]">
              Boundary: Market intelligence signals distinguish observed prices from forecasts and never serve as automatic trade instructions.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs mb-2">
              <span className="font-semibold text-[#5C6470]">
                Estimated 5-Day Portfolio Sensitivity ({household.name})
              </span>
              <span className={`font-mono-tabular font-semibold ${marketExposure.estimatedFiveDayImpactUsd < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}`}>
                {formatPct(marketExposure.estimatedFiveDayImpactPct, true)} ({formatSignedUsd(marketExposure.estimatedFiveDayImpactUsd, true)})
              </span>
            </div>
            <div className="divide-y divide-[#E6E6E1]">
              {marketExposure.mostAffectedHoldings.map((item) => (
                <div key={item.ticker} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-[#14171A]">{item.ticker}</span>
                    <span className="ml-2 text-[#5C6470]">{item.sector}</span>
                  </div>
                  <div className="font-mono-tabular text-right">
                    <span className={item.estImpactUsd < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'}>
                      {formatPct(item.estMovePct, true)} ({formatSignedUsd(item.estImpactUsd, true)})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Risk Management: Concentration + Stress Testing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Concentration Monitor */}
        <section className="lg:col-span-5 bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5">
          <div className="pb-3 border-b border-[#E6E6E1]">
            <h2 className="font-display text-base font-semibold text-[#14171A]">
              Single-Issuer Concentration Monitor
            </h2>
            <p className="text-xs text-[#5C6470]">
              Mandate limit: {formatPct(household.maxSingleIssuerPct)} max single equity issuer · Portfolio beta{' '}
              <span className="font-mono-tabular">{analytics.weightedBeta}</span>
            </p>
          </div>

          <div className="divide-y divide-[#E6E6E1] mt-2">
            {analytics.concentrationAlerts.length === 0 ? (
              <div className="py-6 flex items-center gap-2 text-xs text-[#16A34A]">
                <CheckCircle2 className="h-4 w-4" />
                <span>All equity issuers are well below the {formatPct(household.maxSingleIssuerPct)} mandate cap.</span>
              </div>
            ) : (
              analytics.concentrationAlerts.map((alert) => (
                <div key={alert.ticker} className="py-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      {alert.breached ? (
                        <AlertTriangle className="h-4 w-4 text-[#DC2626] shrink-0" />
                      ) : (
                        <ShieldAlert className="h-4 w-4 text-[#D97706] shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-[#14171A]">
                        {alert.ticker} · {alert.name}
                      </span>
                    </div>
                    <span className={`font-mono-tabular text-xs font-semibold ${alert.breached ? 'text-[#DC2626]' : 'text-[#D97706]'}`}>
                      {formatPct(alert.weightPct)}
                    </span>
                  </div>
                  <div className="pl-6 flex items-center justify-between text-[11px] text-[#5C6470]">
                    <span>
                      {alert.breached
                        ? `Breaches ${formatPct(alert.limitPct)} cap by +${formatPct(alert.excessPct)}`
                        : `Approaching ${formatPct(alert.limitPct)} limit`}
                    </span>
                    <span className="font-mono-tabular">{formatUsd(alert.marketValue, true)}</span>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Quantitative Stress Tests */}
        <section className="lg:col-span-7 bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E6E1]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#14171A]">
                Deterministic Portfolio Stress Tests
              </h2>
              <p className="text-xs text-[#5C6470]">
                Client documented drawdown tolerance: -{formatPct(household.maxDrawdownTolerancePct)}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {stressTests.map((sc) => {
              const selected = activeStress?.scenarioId === sc.scenarioId;
              return (
                <button
                  key={sc.scenarioId}
                  type="button"
                  onClick={() => setSelectedStressId(sc.scenarioId)}
                  className={`w-full text-left p-3.5 rounded-md border transition-colors ${
                    selected
                      ? 'bg-[#F8F8F6] border-[#0F3D3E]'
                      : 'bg-white border-[#E6E6E1] hover:bg-[#F8F8F6]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-[#14171A]">{sc.scenarioName}</span>
                    <span
                      className={`font-mono-tabular text-xs font-semibold ${
                        sc.exceedsRiskCapacity ? 'text-[#DC2626]' : 'text-[#14171A]'
                      }`}
                    >
                      {formatPct(sc.estimatedPortfolioImpactPct, true)} ({formatSignedUsd(sc.estimatedPortfolioImpactUsd, true)})
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#5C6470]">
                    <span className="truncate">{sc.assumptions}</span>
                    <span
                      className={`font-semibold shrink-0 ${
                        sc.exceedsRiskCapacity ? 'text-[#DC2626]' : 'text-[#16A34A]'
                      }`}
                    >
                      {sc.exceedsRiskCapacity ? 'Exceeds Risk Capacity' : 'Within Capacity'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {activeStress && (
            <div className="pt-4 border-t border-[#E6E6E1]">
              <div className="flex items-center justify-between text-xs mb-2">
                <span className="font-semibold text-[#5C6470]">
                  Largest Loss Contributors · {activeStress.scenarioName}
                </span>
                <span className="font-mono-tabular text-[#5C6470]">
                  Post-Shock AUM: {formatUsd(activeStress.projectedPostShockAum, true)}
                </span>
              </div>
              <div className="divide-y divide-[#E6E6E1]">
                {activeStress.topImpactedHoldings.map((h) => (
                  <div key={h.ticker} className="py-2 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#14171A]">
                      {h.ticker} · {h.name}
                    </span>
                    <span className="font-mono-tabular text-[#DC2626]">
                      {formatPct(h.impactPct, true)} ({formatSignedUsd(h.impactUsd, true)})
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Live Financial Intelligence (You.com) */}
      <section className="bg-[#FFFFFF] border border-[#E6E6E1] rounded-lg p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-[#E6E6E1]">
          <div>
            <div className="flex items-center gap-2">
              <Globe className="h-4 w-4 text-[#0F3D3E]" />
              <h2 className="font-display text-base font-semibold text-[#14171A]">
                Real-Time Financial News &amp; Research (You.com)
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-[#5C6470]">
              Live web and market intelligence grounded to {household.name} equity exposures
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              fetchLiveFeed(liveQuery);
            }}
            className="flex flex-wrap items-center gap-2"
          >
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#5C6470] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={liveQuery}
                onChange={(e) => setLiveQuery(e.target.value)}
                placeholder="Search ticker, Fed, yields..."
                aria-label="Search real-time financial news"
                className="pl-8 pr-3 py-1.5 text-xs bg-[#F8F8F6] border border-[#E6E6E1] rounded-md text-[#14171A] focus:border-[#0F3D3E] focus:bg-white focus:outline-none w-56"
              />
            </div>
            <button
              type="submit"
              disabled={isLoadingFeed}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0F3D3E] hover:bg-[#0A2D2E] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              {isLoadingFeed ? 'Fetching...' : 'Search Live Feed'}
            </button>
            <button
              type="button"
              disabled={isLoadingFeed}
              onClick={() => {
                setLiveQuery('');
                fetchLiveFeed('');
              }}
              className="px-3 py-1.5 text-xs font-medium text-[#14171A] bg-white border border-[#E6E6E1] hover:border-[#0F3D3E] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap"
            >
              Scan Household Tickers
            </button>
          </form>
        </div>

        {isLoadingFeed && (
          <div className="py-6 flex items-center gap-2 text-xs text-[#5C6470]">
            <Loader2 className="h-4 w-4 animate-spin text-[#0F3D3E]" />
            <span>Querying You.com real-time financial search...</span>
          </div>
        )}

        {!isLoadingFeed && feedError && (
          <div role="alert" className="p-3.5 rounded-md border border-[#DC2626] text-xs text-[#DC2626]">
            {feedError}
          </div>
        )}

        {!isLoadingFeed && !feedError && liveFeed && !liveFeed.configured && (
          <div className="p-4 rounded-md bg-[#F8F8F6] border border-[#E6E6E1] text-xs text-[#5C6470]">
            <span className="font-semibold text-[#14171A]">You.com Secret Required: </span>
            {liveFeed.message ??
              'Add YDC_API_KEY in Settings > Secrets to activate live financial news retrieval.'}
          </div>
        )}

        {!isLoadingFeed && !feedError && liveFeed && liveFeed.configured && liveFeed.items.length === 0 && (
          <div className="py-4 text-xs text-[#5C6470]">
            {liveFeed.message ?? 'No recent financial articles matched this query.'}
          </div>
        )}

        {!isLoadingFeed && !feedError && liveFeed && liveFeed.items.length > 0 && (
          <div className="space-y-2">
            <div className="text-[11px] text-[#5C6470]">
              Query: <span className="font-medium text-[#14171A]">{liveFeed.query}</span> · Retrieved{' '}
              <span className="font-mono-tabular">{formatTimestamp(liveFeed.fetchedAt)}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              {liveFeed.items.map((item) => (
                <article
                  key={item.url}
                  className="p-3.5 rounded-md border border-[#E6E6E1] bg-[#F8F8F6] flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C6470]">
                      <span className="font-medium text-[#0F3D3E]">{item.source}</span>
                      {item.publishedAt && (
                        <span className="font-mono-tabular">{formatTimestamp(item.publishedAt)}</span>
                      )}
                    </div>
                    <h3 className="mt-1 text-xs font-semibold text-[#14171A] leading-snug">
                      {item.title}
                    </h3>
                    {item.snippet && (
                      <p className="mt-1.5 text-xs text-[#5C6470] leading-relaxed">
                        {item.snippet}
                      </p>
                    )}
                  </div>
                  <a
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0F3D3E] hover:underline w-fit"
                  >
                    <span>Read source</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </article>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
