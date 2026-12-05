import { GoogleGenAI, Type, type Content, type FunctionDeclaration, type Part } from '@google/genai';
import type {
  AgentId,
  AgentTraceStep,
  OrchestrationResponse,
  ProposalAction,
  ProposalCategory,
} from '../../src/types/wealthpilot.ts';
import {
  analyzeMarketExposure,
  assessTaxAndEstate,
  computePortfolioAnalytics,
  evaluateComplianceGate,
  runStressTests,
} from '../engines/financialEngines.ts';
import {
  addAuditEntry,
  addProposal,
  getActiveMarketSnapshot,
  getHouseholdById,
} from '../store/wealthStore.ts';
import { fetchLiveFinancialNews } from '../services/youComFinance.ts';

const AGENT_LABELS: Record<AgentId, string> = {
  chief_wealth_banker: 'Chief Wealth Banker Agent',
  client_intelligence: 'Client Intelligence Agent',
  market_intelligence: 'Market Intelligence Agent',
  portfolio_management: 'Portfolio Management Agent',
  risk_management: 'Risk Management Agent',
  tax_estate_planning: 'Tax & Estate Planning Agent',
  compliance_governance: 'Compliance & Governance Agent',
};

const specialistToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'get_client_360',
    description:
      'Invoke the Client Intelligence Agent to retrieve the household 360 profile, risk tolerance, drawdown limit, liquidity needs, KYC status, family entities/trusts, and recent life events.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        householdId: { type: Type.STRING, description: 'ID of the client household.' },
      },
      required: ['householdId'],
    },
  },
  {
    name: 'analyze_market_signals',
    description:
      'Invoke the Market Intelligence Agent to inspect current market volatility (VIX, VIX3M, VVIX), macro headlines, central bank stance, estimated impact on household holdings, and real-time You.com financial news.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        householdId: { type: Type.STRING, description: 'ID of the client household.' },
        newsQuery: {
          type: Type.STRING,
          description: 'Optional focused financial news query (e.g. NVDA semiconductor volatility or Federal Reserve rates).',
        },
      },
      required: ['householdId'],
    },
  },
  {
    name: 'evaluate_portfolio_mandate',
    description:
      'Invoke the Portfolio Management Agent to compute deterministic AUM, asset allocation vs. target mandate drift, sector exposure, custodian distribution, and single-issuer concentration breaches.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        householdId: { type: Type.STRING, description: 'ID of the client household.' },
      },
      required: ['householdId'],
    },
  },
  {
    name: 'run_risk_stress_test',
    description:
      'Invoke the Risk Management Agent to run deterministic quantitative stress tests (Tech Sell-Off, Broad Equity Drawdown, +150 bps Rate Surge) and check if losses breach client risk capacity.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        householdId: { type: Type.STRING, description: 'ID of the client household.' },
      },
      required: ['householdId'],
    },
  },
  {
    name: 'assess_tax_and_estate',
    description:
      'Invoke the Tax & Estate Planning Agent to compute unrealized short-term and long-term capital gains, screen tax-loss harvesting (TLH) candidates with wash-sale checks, detect asset-location inefficiencies, and identify trust/beneficiary or cross-border estate gaps.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        householdId: { type: Type.STRING, description: 'ID of the client household.' },
      },
      required: ['householdId'],
    },
  },
  {
    name: 'submit_compliance_proposal',
    description:
      'Invoke the Compliance & Governance Agent to deterministically validate a proposed trade, tax-loss harvest, liquidity buffer adjustment, KYC refresh, or estate counsel referral against institutional policies and queue it for human approval.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        householdId: { type: Type.STRING, description: 'ID of the client household.' },
        title: { type: Type.STRING, description: 'Concise action title for the approval queue.' },
        category: {
          type: Type.STRING,
          description:
            'One of: REBALANCE_TRADE, CONCENTRATION_TRIM, TAX_LOSS_HARVEST, LIQUIDITY_BUFFER, ESTATE_REFERRAL, KYC_REFRESH',
        },
        originatingAgent: {
          type: Type.STRING,
          description: 'Specialist agent proposing the action, e.g. portfolio_management, risk_management, or tax_estate_planning.',
        },
        summary: { type: Type.STRING, description: 'Clear rationale and expected outcome.' },
        ticker: { type: Type.STRING, description: 'Optional security ticker if trade-related.' },
        notionalUsd: { type: Type.NUMBER, description: 'Dollar size of trade or 0 for non-trade referrals.' },
        estimatedTaxImpactUsd: { type: Type.NUMBER, description: 'Estimated capital gains tax impact in USD (or negative for tax savings).' },
        postTradeWeightPct: { type: Type.NUMBER, description: 'Projected weight % of ticker after trade, if applicable.' },
      },
      required: ['householdId', 'title', 'category', 'originatingAgent', 'summary', 'notionalUsd'],
    },
  },
];

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizeCategory(raw: string): ProposalCategory {
  const allowed: ProposalCategory[] = [
    'REBALANCE_TRADE',
    'CONCENTRATION_TRIM',
    'TAX_LOSS_HARVEST',
    'LIQUIDITY_BUFFER',
    'ESTATE_REFERRAL',
    'KYC_REFRESH',
  ];
  return allowed.includes(raw as ProposalCategory) ? (raw as ProposalCategory) : 'REBALANCE_TRADE';
}

function normalizeAgentId(raw: string): AgentId {
  const allowed: AgentId[] = [
    'chief_wealth_banker',
    'client_intelligence',
    'market_intelligence',
    'portfolio_management',
    'risk_management',
    'tax_estate_planning',
    'compliance_governance',
  ];
  return allowed.includes(raw as AgentId) ? (raw as AgentId) : 'portfolio_management';
}

export interface StreamCallbacks {
  onTrace: (step: AgentTraceStep) => void;
  onProposal: (proposal: ProposalAction) => void;
}

export async function runChiefBankerOrchestration(
  householdId: string,
  userPrompt: string,
  callbacks: StreamCallbacks,
): Promise<OrchestrationResponse> {
  const household = getHouseholdById(householdId);
  if (!household) {
    throw new Error(`Unknown householdId: ${householdId}`);
  }

  const ai = getGeminiClient();
  const model = 'gemini-4-hydrogen';
  const market = getActiveMarketSnapshot();
  const trace: AgentTraceStep[] = [];
  const createdProposals: ProposalAction[] = [];

  const systemInstruction = [
    'You are the Chief Wealth Banker Agent orchestrating WealthPilot AI, a Swiss private banking and family office platform.',
    'You coordinate six specialist agents via tools: Client Intelligence (get_client_360), Market Intelligence (analyze_market_signals), Portfolio Management (evaluate_portfolio_mandate), Risk Management (run_risk_stress_test), Tax & Estate Planning (assess_tax_and_estate), and Compliance & Governance (submit_compliance_proposal).',
    `Current active householdId is "${household.id}" (${household.name}). Current market regime is "${market.regime}".`,
    'Rules you MUST follow:',
    '1. Always invoke the relevant specialist tools first so every figure (AUM, weights, drawdowns, tax gains/losses, KYC dates) comes strictly from deterministic backend calculations—never invent numbers.',
    '2. For comprehensive reviews or sell-off inquiries, consult Client Intelligence, Market Intelligence, Portfolio Management, Risk Management, and Tax & Estate Planning.',
    '3. Whenever actionable trades, tax-loss harvesting, KYC refreshes, or estate counsel referrals are warranted, call submit_compliance_proposal so the deterministic Compliance Gate evaluates them and queues them for human approval. Never claim an action is executed—state clearly that proposals are queued pending authorized human sign-off.',
    '4. Respect Tax & Estate Planning boundaries: flag tax/estate issues and recommend qualified CPA or Estate Counsel review rather than giving binding legal or tax advice.',
  ].join('\n');

  const contents: Content[] = [
    {
      role: 'user',
      parts: [{ text: `Household ID: ${household.id}\nAdvisor Request: ${userPrompt}` }],
    },
  ];

  let stepCounter = 0;

  for (let round = 0; round < 6; round++) {
    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: specialistToolDeclarations }],
      },
    });

    const candidateContent = response.candidates?.[0]?.content;
    if (candidateContent) {
      contents.push(candidateContent);
    }

    const functionCalls = response.functionCalls;
    if (!functionCalls || functionCalls.length === 0) {
      break;
    }

    const responseParts: Part[] = [];

    for (const call of functionCalls) {
      stepCounter += 1;
      const args = (call.args ?? {}) as Record<string, unknown>;
      const targetHouseholdId = typeof args.householdId === 'string' ? args.householdId : household.id;
      const targetHousehold = getHouseholdById(targetHouseholdId) ?? household;
      let toolResult: unknown;
      let step: AgentTraceStep;

      if (call.name === 'get_client_360') {
        toolResult = {
          id: targetHousehold.id,
          name: targetHousehold.name,
          primaryContacts: targetHousehold.primaryContacts,
          domicile: targetHousehold.domicile,
          taxResidency: targetHousehold.taxResidency,
          riskTolerance: targetHousehold.riskTolerance,
          maxDrawdownTolerancePct: targetHousehold.maxDrawdownTolerancePct,
          maxSingleIssuerPct: targetHousehold.maxSingleIssuerPct,
          minLiquidityReserveUsd: targetHousehold.minLiquidityReserveUsd,
          upcomingCashNeedDescription: targetHousehold.upcomingCashNeedDescription,
          upcomingCashNeedUsd: targetHousehold.upcomingCashNeedUsd,
          kycStatus: targetHousehold.kycStatus,
          kycLastVerifiedDate: targetHousehold.kycLastVerifiedDate,
          kycExpiryDate: targetHousehold.kycExpiryDate,
          primaryObjectives: targetHousehold.primaryObjectives,
          recentLifeEvents: targetHousehold.recentLifeEvents,
          entities: targetHousehold.entities,
        };
        step = {
          id: `trace-${Date.now()}-${stepCounter}`,
          stepOrder: stepCounter,
          agentId: 'client_intelligence',
          agentLabel: AGENT_LABELS.client_intelligence,
          toolName: call.name,
          status: targetHousehold.kycStatus === 'Review Required' ? 'warning' : 'completed',
          summary: `Loaded Client 360 for ${targetHousehold.name} (${targetHousehold.riskTolerance}, max drawdown ${targetHousehold.maxDrawdownTolerancePct}%).`,
          metricsHighlights: [
            `KYC: ${targetHousehold.kycStatus}`,
            `Cash Need: $${(targetHousehold.upcomingCashNeedUsd / 1e6).toFixed(2)}M`,
          ],
          timestamp: new Date().toISOString(),
        };
      } else if (call.name === 'analyze_market_signals') {
        const exposure = analyzeMarketExposure(targetHousehold, market);
        const topTickers = targetHousehold.holdings
          .filter((h) => h.assetClass === 'Equities')
          .slice(0, 3)
          .map((h) => h.ticker)
          .join(' ');
        const newsQuery =
          typeof args.newsQuery === 'string' && args.newsQuery.trim()
            ? args.newsQuery.trim()
            : `${topTickers} stock market volatility macro financial news`;

        let liveNewsResult: Awaited<ReturnType<typeof fetchLiveFinancialNews>>;
        try {
          liveNewsResult = await fetchLiveFinancialNews(newsQuery);
        } catch (err) {
          liveNewsResult = {
            configured: true,
            query: newsQuery,
            fetchedAt: new Date().toISOString(),
            items: [],
            message: err instanceof Error ? err.message : 'Live financial feed unavailable.',
          };
        }

        toolResult = {
          ...exposure,
          liveFinancialNews: liveNewsResult,
        };
        step = {
          id: `trace-${Date.now()}-${stepCounter}`,
          stepOrder: stepCounter,
          agentId: 'market_intelligence',
          agentLabel: AGENT_LABELS.market_intelligence,
          toolName: call.name,
          status: market.regime === 'ELEVATED_VOLATILITY' ? 'warning' : 'completed',
          summary: `Evaluated ${market.label}: VIX ${market.vix} vs VIX3M ${market.vix3m} (${market.termStructureSignal})${
            liveNewsResult.items.length > 0
              ? ` · Grounded with ${liveNewsResult.items.length} live You.com financial articles.`
              : '.'
          }`,
          metricsHighlights: [
            `Est. 5D Impact: ${exposure.estimatedFiveDayImpactPct}%`,
            `Beta: ${exposure.portfolioWeightedBeta}`,
            liveNewsResult.configured
              ? `You.com News: ${liveNewsResult.items.length} hits`
              : 'You.com Key Pending',
          ],
          timestamp: new Date().toISOString(),
        };
      } else if (call.name === 'evaluate_portfolio_mandate') {
        const analytics = computePortfolioAnalytics(targetHousehold);
        toolResult = analytics;
        const breaches = analytics.concentrationAlerts.filter((a) => a.breached);
        step = {
          id: `trace-${Date.now()}-${stepCounter}`,
          stepOrder: stepCounter,
          agentId: 'portfolio_management',
          agentLabel: AGENT_LABELS.portfolio_management,
          toolName: call.name,
          status: breaches.length > 0 ? 'warning' : 'completed',
          summary: `Aggregated $${(analytics.totalAum / 1e6).toFixed(2)}M across custodians; detected ${breaches.length} issuer cap breach(es).`,
          metricsHighlights: [
            `AUM: $${(analytics.totalAum / 1e6).toFixed(2)}M`,
            `Liquidity Cov: ${analytics.liquidityCoverageRatio}x`,
          ],
          timestamp: new Date().toISOString(),
        };
      } else if (call.name === 'run_risk_stress_test') {
        const stress = runStressTests(targetHousehold);
        toolResult = stress;
        const breachedScenarios = stress.filter((s) => s.exceedsRiskCapacity);
        const worst = [...stress].sort((a, b) => a.estimatedPortfolioImpactPct - b.estimatedPortfolioImpactPct)[0];
        step = {
          id: `trace-${Date.now()}-${stepCounter}`,
          stepOrder: stepCounter,
          agentId: 'risk_management',
          agentLabel: AGENT_LABELS.risk_management,
          toolName: call.name,
          status: breachedScenarios.length > 0 ? 'warning' : 'completed',
          summary: `Simulated ${stress.length} adverse shocks; ${breachedScenarios.length} exceed client ${targetHousehold.maxDrawdownTolerancePct}% drawdown limit.`,
          metricsHighlights: [
            `Worst Shock: ${worst?.estimatedPortfolioImpactPct ?? 0}%`,
            `Capacity Breaches: ${breachedScenarios.length}`,
          ],
          timestamp: new Date().toISOString(),
        };
      } else if (call.name === 'assess_tax_and_estate') {
        const taxEstate = assessTaxAndEstate(targetHousehold);
        toolResult = taxEstate;
        const tlhCount = taxEstate.tlhCandidates.filter((c) => c.tlhEligible).length;
        step = {
          id: `trace-${Date.now()}-${stepCounter}`,
          stepOrder: stepCounter,
          agentId: 'tax_estate_planning',
          agentLabel: AGENT_LABELS.tax_estate_planning,
          toolName: call.name,
          status: taxEstate.estateAndBeneficiaryGaps.length > 0 ? 'warning' : 'completed',
          summary: `Screened tax lots & entities: found ${tlhCount} TLH candidate(s), ${taxEstate.assetLocationFlags.length} location flag(s), and ${taxEstate.estateAndBeneficiaryGaps.length} estate gap(s).`,
          metricsHighlights: [
            `Net Unrealized: $${(taxEstate.netUnrealizedUsd / 1e6).toFixed(2)}M`,
            `Estate Gaps: ${taxEstate.estateAndBeneficiaryGaps.length}`,
          ],
          timestamp: new Date().toISOString(),
        };
      } else if (call.name === 'submit_compliance_proposal') {
        const category = normalizeCategory(String(args.category ?? 'REBALANCE_TRADE'));
        const originatingAgent = normalizeAgentId(String(args.originatingAgent ?? 'portfolio_management'));
        const notionalUsd = typeof args.notionalUsd === 'number' ? Math.max(0, args.notionalUsd) : 0;
        const estimatedTaxImpactUsd =
          typeof args.estimatedTaxImpactUsd === 'number' ? args.estimatedTaxImpactUsd : undefined;
        const postTradeWeightPct =
          typeof args.postTradeWeightPct === 'number' ? args.postTradeWeightPct : undefined;
        const ticker = typeof args.ticker === 'string' && args.ticker.trim() ? args.ticker.trim().toUpperCase() : undefined;

        const analytics = computePortfolioAnalytics(targetHousehold);
        const existingHolding = ticker ? analytics.topHoldings.find((h) => h.ticker === ticker) : undefined;

        const compliance = evaluateComplianceGate(targetHousehold, {
          category,
          ticker,
          notionalUsd,
          estimatedTaxImpactUsd,
          postTradeWeightPct,
        });

        const proposal: ProposalAction = {
          id: `prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          householdId: targetHousehold.id,
          householdName: targetHousehold.name,
          title: String(args.title ?? 'Proposed Wealth Action'),
          category,
          originatingAgent,
          summary: String(args.summary ?? ''),
          ticker,
          notionalUsd,
          estimatedTaxImpactUsd,
          preTradeWeightPct: existingHolding?.weightPct,
          postTradeWeightPct,
          createdAt: new Date().toISOString(),
          status: 'PENDING',
          compliance,
        };

        addProposal(proposal);
        createdProposals.push(proposal);
        callbacks.onProposal(proposal);
        toolResult = {
          queuedProposalId: proposal.id,
          complianceStatus: compliance.overallStatus,
          policyVersion: compliance.policyVersion,
          checks: compliance.checks,
        };

        step = {
          id: `trace-${Date.now()}-${stepCounter}`,
          stepOrder: stepCounter,
          agentId: 'compliance_governance',
          agentLabel: AGENT_LABELS.compliance_governance,
          toolName: call.name,
          status: compliance.overallStatus === 'PASS' ? 'completed' : 'warning',
          summary: `Evaluated "${proposal.title}" under ${compliance.policyVersion}: ${compliance.overallStatus}.`,
          metricsHighlights: [
            `Gate: ${compliance.overallStatus}`,
            `Checks: ${compliance.checks.length}`,
          ],
          timestamp: new Date().toISOString(),
        };
      } else {
        toolResult = { error: `Unknown tool: ${call.name ?? 'unknown_tool'}` };
        step = {
          id: `trace-${Date.now()}-${stepCounter}`,
          stepOrder: stepCounter,
          agentId: 'chief_wealth_banker',
          agentLabel: AGENT_LABELS.chief_wealth_banker,
          toolName: call.name ?? 'unknown_tool',
          status: 'warning',
          summary: `Unrecognized tool request: ${call.name ?? 'unknown_tool'}`,
          metricsHighlights: [],
          timestamp: new Date().toISOString(),
        };
      }

      trace.push(step);
      callbacks.onTrace(step);

      responseParts.push({
        functionResponse: {
          id: call.id,
          name: call.name,
          response: { result: toolResult },
        },
      });
    }

    contents.push({
      role: 'user',
      parts: responseParts,
    });
  }

  // Final structured synthesis pass from the Chief Wealth Banker
  const synthesisResponse = await ai.models.generateContent({
    model,
    contents: [
      ...contents,
      {
        role: 'user',
        parts: [
          {
            text: 'Consolidate all specialist agent outputs gathered above into a structured Chief Wealth Banker executive briefing JSON. Cite only deterministic metrics returned by the tools, highlight any inter-agent conflicts resolved (e.g., risk reduction vs. tax drag or KYC blocks), and clearly separate advisory tax/estate referrals from executable trade proposals.',
          },
        ],
      },
    ],
    config: {
      systemInstruction:
        'You are the Chief Wealth Banker Agent delivering a crisp, factual private banking synthesis in JSON.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveBrief: {
            type: Type.STRING,
            description: '2-3 sentence executive synthesis covering key findings, risk posture, and authorization status.',
          },
          specialistFindings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                agentId: {
                  type: Type.STRING,
                  description:
                    'One of: client_intelligence, market_intelligence, portfolio_management, risk_management, tax_estate_planning, compliance_governance',
                },
                agentLabel: { type: Type.STRING },
                headline: { type: Type.STRING },
                bullets: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['agentId', 'agentLabel', 'headline', 'bullets'],
            },
          },
          conflictsResolved: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Tensions or conflicts surfaced between specialists and how they were resolved or escalated.',
          },
          recommendedNextSteps: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Prioritized next steps requiring authorized human review.',
          },
        },
        required: ['executiveBrief', 'specialistFindings', 'conflictsResolved', 'recommendedNextSteps'],
      },
    },
  });

  const parsed = JSON.parse((synthesisResponse.text ?? '{}').trim()) as {
    executiveBrief?: string;
    specialistFindings?: Array<{
      agentId: string;
      agentLabel: string;
      headline: string;
      bullets: string[];
    }>;
    conflictsResolved?: string[];
    recommendedNextSteps?: string[];
  };

  const runId = `run-${Date.now()}`;
  addAuditEntry({
    actor: 'Chief Wealth Banker Agent',
    actionType: 'ORCHESTRATION_RUN',
    householdId: household.id,
    summary: `Completed coordinated ${trace.length}-step specialist review for "${userPrompt.slice(0, 90)}${userPrompt.length > 90 ? '...' : ''}".`,
  });

  return {
    runId,
    householdId: household.id,
    prompt: userPrompt,
    executiveBrief: parsed.executiveBrief ?? 'Review completed across specialist agents.',
    specialistFindings: (parsed.specialistFindings ?? []).map((f) => ({
      agentId: normalizeAgentId(f.agentId),
      agentLabel: f.agentLabel,
      headline: f.headline,
      bullets: f.bullets ?? [],
    })),
    conflictsResolved: parsed.conflictsResolved ?? [],
    recommendedNextSteps: parsed.recommendedNextSteps ?? [],
    trace,
    createdProposals,
    modelUsed: 'Gemini 4 Hydrogen',
    generatedAt: new Date().toISOString(),
  };
}
