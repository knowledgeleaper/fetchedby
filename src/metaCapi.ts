import type { AdConversionTarget } from './adConversionTarget.ts';
import type { EngagedAdClick } from './engagedAdClicks.ts';

// Standard events Meta can optimise ad delivery for; custom names can't be used as an optimisation goal
export const META_EVENTS = ['ViewContent', 'Lead', 'CompleteRegistration', 'Contact', 'StartTrial', 'Subscribe', 'Schedule', 'SubmitApplication', 'AddToCart', 'InitiateCheckout', 'Purchase'] as const;
const GRAPH_VERSION = 'v27.0';

export interface MetaCapiSettings { pixelId: string; token: string; siteId: string; event: string; testCode?: string }

export function metaCapiSettings(env = process.env): MetaCapiSettings | undefined {
  const pixelId = env.AGENTPULSE_META_PIXEL_ID?.trim();
  const token = env.AGENTPULSE_META_CAPI_TOKEN?.trim();
  const siteId = env.AGENTPULSE_META_SITE?.trim();
  if (!pixelId || !token || !siteId || token.startsWith('<')) return undefined;
  const wanted = env.AGENTPULSE_META_EVENT?.trim() || 'ViewContent';
  const event = META_EVENTS.find((e) => e.toLowerCase() === wanted.toLowerCase());
  if (!event) return undefined;
  return { pixelId, token, siteId, event, testCode: env.AGENTPULSE_META_TEST_CODE?.trim() || undefined };
}

// Meta wants the click time, in milliseconds, inside fbc and the fbclid exactly as it arrived
export function metaConversionBody(clicks: EngagedAdClick[], s: MetaCapiSettings): string {
  const data = clicks.map((c) => {
    const at = Date.parse(c.clickedAt);
    return {
      event_name: s.event,
      event_time: Math.floor(at / 1000),
      action_source: 'website',
      event_id: `fetchedby-${c.clickId}`,
      event_source_url: c.pageUrl,
      user_data: { fbc: `fb.1.${at}.${c.clickId}`, client_user_agent: c.userAgent },
    };
  });
  return JSON.stringify(s.testCode ? { data, test_event_code: s.testCode } : { data });
}

export async function postMetaConversions(clicks: EngagedAdClick[], s: MetaCapiSettings, fetchImpl: typeof fetch = fetch): Promise<void> {
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(s.pixelId)}/events?access_token=${encodeURIComponent(s.token)}`;
  const res = await fetchImpl(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: metaConversionBody(clicks, s),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.ok) return;
  const detail = await res.text().catch(() => '');
  throw new Error(`Meta conversions API ${res.status}: ${detail.slice(0, 300)}`);
}

export function metaTarget(env = process.env): AdConversionTarget | undefined {
  const s = metaCapiSettings(env);
  if (!s) return undefined;
  return {
    network: 'meta', clickIdParam: 'fbclid', siteId: s.siteId, event: s.event, test: Boolean(s.testCode),
    // Website events without the page and the browser's user agent are refused
    accepts: (c) => Boolean(c.pageUrl && c.userAgent),
    post: (clicks, fetchImpl) => postMetaConversions(clicks, s, fetchImpl),
  };
}
