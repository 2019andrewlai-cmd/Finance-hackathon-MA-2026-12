import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import type { MarketRegimeId } from './src/types/wealthpilot.ts';
import { runChiefBankerOrchestration } from './server/agents/orchestrator.ts';
import {
  applyProposalDecision,
  getFullWorkspaceSnapshot,
  getHouseholdById,
  resetStore,
  setActiveMarketRegime,
  verifyHouseholdKyc,
} from './server/store/wealthStore.ts';
import { fetchLiveFinancialNews } from './server/services/youComFinance.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/state', (_req, res) => {
  res.json(getFullWorkspaceSnapshot());
});

app.post('/api/market-regime', (req, res) => {
  const regime = req.body?.regime;
  if (regime !== 'ELEVATED_VOLATILITY' && regime !== 'CALM_EXPANSION') {
    res.status(400).json({ error: 'Invalid market regime. Expected ELEVATED_VOLATILITY or CALM_EXPANSION.' });
    return;
  }
  setActiveMarketRegime(regime as MarketRegimeId);
  res.json(getFullWorkspaceSnapshot());
});

app.post('/api/market-intelligence/live', async (req, res) => {
  const householdId = typeof req.body?.householdId === 'string' ? req.body.householdId.trim() : '';
  const customQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';

  let effectiveQuery = customQuery;
  if (!effectiveQuery && householdId) {
    const household = getHouseholdById(householdId);
    if (household) {
      const topTickers = household.holdings
        .filter((h) => h.assetClass === 'Equities')
        .slice(0, 3)
        .map((h) => h.ticker)
        .join(' ');
      effectiveQuery = `${topTickers} market news earnings volatility`;
    }
  }
  if (!effectiveQuery) {
    effectiveQuery = 'global equity markets VIX treasury yields central bank news';
  }

  try {
    const feed = await fetchLiveFinancialNews(effectiveQuery);
    res.json(feed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to fetch live financial data.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/households/:id/verify-kyc', (req, res) => {
  const { id } = req.params;
  const verifiedBy =
    typeof req.body?.verifiedBy === 'string' && req.body.verifiedBy.trim()
      ? req.body.verifiedBy.trim().slice(0, 80)
      : 'Senior Compliance Officer';
  try {
    verifyHouseholdKyc(id, verifiedBy);
    res.json(getFullWorkspaceSnapshot());
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to verify KYC';
    res.status(404).json({ error: message });
  }
});

app.post('/api/proposals/:id/decision', (req, res) => {
  const { id } = req.params;
  const decision = req.body?.decision;
  const reviewerName =
    typeof req.body?.reviewerName === 'string' && req.body.reviewerName.trim()
      ? req.body.reviewerName.trim().slice(0, 80)
      : 'Managing Director · Geneva Desk';
  const reviewNotes =
    typeof req.body?.reviewNotes === 'string' ? req.body.reviewNotes.slice(0, 500) : '';

  if (decision !== 'APPROVED' && decision !== 'REJECTED' && decision !== 'REVISION_REQUESTED') {
    res.status(400).json({ error: 'Invalid decision. Must be APPROVED, REJECTED, or REVISION_REQUESTED.' });
    return;
  }

  try {
    applyProposalDecision(id, decision, reviewerName, reviewNotes);
    res.json(getFullWorkspaceSnapshot());
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to process proposal decision';
    res.status(400).json({ error: message });
  }
});

app.post('/api/orchestrate', async (req, res) => {
  const householdId = typeof req.body?.householdId === 'string' ? req.body.householdId.trim() : '';
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';

  if (!householdId || !getHouseholdById(householdId)) {
    res.status(400).json({ error: 'Valid householdId is required.' });
    return;
  }
  if (!prompt || prompt.length > 2000) {
    res.status(400).json({ error: 'Prompt must be between 1 and 2000 characters.' });
    return;
  }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendEvent = (event: string, data: unknown) => {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  try {
    const result = await runChiefBankerOrchestration(householdId, prompt, {
      onTrace: (step) => sendEvent('trace', step),
      onProposal: (proposal) => sendEvent('proposal', proposal),
    });
    sendEvent('complete', {
      result,
      workspace: getFullWorkspaceSnapshot(),
    });
    res.end();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Orchestration failed.';
    sendEvent('error', { error: message });
    res.end();
  }
});

app.post('/api/reset', (_req, res) => {
  resetStore();
  res.json(getFullWorkspaceSnapshot());
});

async function startServer() {
  const port = Number(process.env.PORT || 3000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`WealthPilot AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start WealthPilot AI server:', err);
  process.exit(1);
});
