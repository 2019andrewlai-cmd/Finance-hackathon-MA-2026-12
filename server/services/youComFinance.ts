import type { LiveFinancialFeedResponse, LiveMarketNewsItem } from '../../src/types/wealthpilot.ts';

interface YouComHit {
  url?: string;
  title?: string;
  description?: string;
  snippets?: string[];
  page_age?: string;
}

interface YouComApiResponse {
  results?: {
    web?: YouComHit[];
    news?: YouComHit[];
  };
}

function sanitizeHttpUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

function extractDomain(urlStr: string): string {
  try {
    return new URL(urlStr).hostname.replace(/^www\./, '');
  } catch {
    return 'Financial Source';
  }
}

export function getYouComApiKey(): string | null {
  const key = (process.env.YDC_API_KEY || process.env.YOU_API_KEY || '').trim();
  if (!key || key === 'MY_YOUCOM_API_KEY') {
    return null;
  }
  return key;
}

export async function fetchLiveFinancialNews(rawQuery: string): Promise<LiveFinancialFeedResponse> {
  const query = rawQuery.trim().slice(0, 300);
  const fetchedAt = new Date().toISOString();

  if (!query) {
    return {
      configured: Boolean(getYouComApiKey()),
      query: '',
      fetchedAt,
      items: [],
      message: 'A non-empty financial search query is required.',
    };
  }

  const apiKey = getYouComApiKey();
  if (!apiKey) {
    return {
      configured: false,
      query,
      fetchedAt,
      items: [],
      message:
        'Live You.com financial feed requires YDC_API_KEY in Settings > Secrets. Using deterministic market snapshots until configured.',
    };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch('https://ydc-index.io/v1/search', {
      method: 'POST',
      headers: {
        'X-API-Key': apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query,
        count: 6,
        freshness: 'week',
        safesearch: 'moderate',
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => '');
      throw new Error(
        `You.com API returned HTTP ${response.status}${errorText ? `: ${errorText.slice(0, 180)}` : ''}`,
      );
    }

    const payload = (await response.json()) as YouComApiResponse;
    const rawHits = [
      ...(payload.results?.news ?? []),
      ...(payload.results?.web ?? []),
    ];

    const seenUrls = new Set<string>();
    const items: LiveMarketNewsItem[] = [];

    for (const hit of rawHits) {
      const safeUrl = sanitizeHttpUrl(hit.url);
      if (!safeUrl || seenUrls.has(safeUrl)) continue;
      seenUrls.add(safeUrl);

      const snippet =
        (Array.isArray(hit.snippets) && hit.snippets.find((s) => typeof s === 'string' && s.trim())) ||
        (typeof hit.description === 'string' ? hit.description : '') ||
        '';

      items.push({
        title: (hit.title ?? 'Market Update').trim(),
        url: safeUrl,
        source: extractDomain(safeUrl),
        snippet: snippet.trim().slice(0, 280),
        publishedAt: hit.page_age,
      });

      if (items.length >= 6) break;
    }

    return {
      configured: true,
      query,
      fetchedAt,
      items,
      message: items.length === 0 ? 'No recent financial articles matched this query.' : undefined,
    };
  } finally {
    clearTimeout(timeout);
  }
}
