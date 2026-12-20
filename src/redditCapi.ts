import type { AdConversionTarget } from './adConversionTarget.ts';
import type { EngagedAdClick } from './engagedAdClicks.ts';

export const REDDIT_TRACKING_TYPES = ['PAGE_VISIT', 'ADD_TO_CART', 'PURCHASE', 'LEAD', 'SIGN_UP'] as const;
export type RedditTrackingType = typeof REDDIT_TRACKING_TYPES[number];

export interface RedditCapiSettings { pixelId: string; token: string; siteId: string; trackingType: RedditTrackingType; testId?: string }

const isTrackingType = (v: string): v is RedditTrackingType => (REDDIT_TRACKING_TYPES as readonly string[]).includes(v);

export function redditCapiSettings(env = process.env): RedditCapiSettings | undefined {
  const pixelId = env.AGENTPULSE_REDDIT_PIXEL_ID?.trim();
  const token = env.AGENTPULSE_REDDIT_CAPI_TOKEN?.trim();
  const siteId = env.AGENTPULSE_REDDIT_SITE?.trim();
  if (!pixelId || !token || !siteId || token.startsWith('<')) return undefined;
  const event = env.AGENTPULSE_REDDIT_EVENT?.trim().toUpperCase() || 'PAGE_VISIT';
  if (!isTrackingType(event)) return undefined;
  return { pixelId, token, siteId, trackingType: event, testId: env.AGENTPULSE_REDDIT_TEST_ID?.trim() || undefined };
}

export function redditConversionBody(clicks: EngagedAdClick[], s: RedditCapiSettings): string {
  const events = clicks.map((c) => ({
    event_at: Date.parse(c.clickedAt),
    action_source: 'WEBSITE',
    click_id: c.clickId,
    type: { tracking_type: s.trackingType },
    metadata: { conversion_id: `fetchedby-${c.clickId}` },
  }));
  return JSON.stringify({ data: s.testId ? { test_id: s.testId, events } : { events } });
}

// Reddit throttles generic user agents hard, so name the sender
const USER_AGENT = 'server:fetchedby:0.1.0';

export async function postRedditConversions(clicks: EngagedAdClick[], s: RedditCapiSettings, fetchImpl: typeof fetch = fetch): Promise<void> {
  const res = await fetchImpl(`https://ads-api.reddit.com/api/v3/pixels/${encodeURIComponent(s.pixelId)}/conversion_events`, {
    method: 'POST',
    headers: { authorization: `Bearer ${s.token}`, 'content-type': 'application/json', 'user-agent': USER_AGENT },
    body: redditConversionBody(clicks, s),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.ok) return;
  const detail = await res.text().catch(() => '');
  throw new Error(`Reddit conversions API ${res.status}: ${detail.slice(0, 300)}`);
}

export function redditTarget(env = process.env): AdConversionTarget | undefined {
  const s = redditCapiSettings(env);
  if (!s) return undefined;
  return {
    network: 'reddit', clickIdParam: 'rdt_cid', siteId: s.siteId, event: s.trackingType, test: Boolean(s.testId),
    accepts: () => true,
    post: (clicks, fetchImpl) => postRedditConversions(clicks, s, fetchImpl),
  };
}
