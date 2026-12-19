import type { DatabaseSync } from 'node:sqlite';

export interface AdCampaign { campaign: string; network: string; since: string; ads: Record<string, string> }

// Starts after Reddit's pre-launch review burst (19:23Z), which isn't anyone clicking the ad
export const REDDIT_AD: AdCampaign = {
  campaign: 'reddit-test-2026-12',
  network: 'Reddit',
  since: '2026-12-17T20:30:00.000Z',
  ads: { live_ad: 'Live results', analytics: 'Analytics & SEO', wordpress: 'WordPress', agencies: 'Agencies', stores: 'Store owners' },
};

export interface AdOutcome { clicks: number; read: number; trialPage: number }
export interface AdShowcase extends AdOutcome {
  automated: number; noScript: number; leftQuickly: number; stayedIdle: number;
  byAd: Array<AdOutcome & { ad: string }>;
}

interface Arrival { actor: string; content: string | null; pages: number; longestMs: number | null; scrolls: number; actions: number; trialPage: number }

const READ_MS = 10_000;
const QUICK_MS = 3_000;

// One row per visit: the first tagged page view, plus what that session went on to do
const ARRIVALS_SQL = `
WITH tagged AS (
  SELECT COALESCE(session_id, 'event-' || id) AS visit, session_id, MIN(timestamp) AS first_at, actor_type, json_extract(props_json, '$.content') AS content
  FROM events
  WHERE site_id = ? AND event_name = 'pageview' AND timestamp >= ? AND json_extract(props_json, '$.campaign') = ?
  GROUP BY visit
)
SELECT t.actor_type AS actor, t.content,
  (SELECT COUNT(DISTINCT substr(s.path, 1, instr(s.path || '?', '?') - 1)) FROM events s WHERE s.site_id = ? AND s.session_id = t.session_id AND s.event_name = 'pageview') AS pages,
  (SELECT MAX(s.duration_ms) FROM events s WHERE s.site_id = ? AND s.session_id = t.session_id AND s.event_name = 'page_exit') AS longestMs,
  (SELECT COALESCE(SUM(json_extract(s.props_json, '$.behavior.scrollEvents')), 0) FROM events s WHERE s.site_id = ? AND s.session_id = t.session_id AND s.event_name = 'page_exit') AS scrolls,
  (SELECT COUNT(*) FROM events s WHERE s.site_id = ? AND s.session_id = t.session_id AND s.event_name NOT IN ('pageview', 'page_exit')) AS actions,
  (SELECT COUNT(*) FROM events s WHERE s.site_id = ? AND s.session_id = t.session_id AND s.event_name = 'pageview' AND s.path LIKE '/try%') AS trialPage
FROM tagged t`;

const read = (a: Arrival) => (a.scrolls > 0 && (a.longestMs ?? 0) >= READ_MS) || a.pages > 1 || a.actions > 0;
const isClick = (a: Arrival) => a.actor === 'human' || a.actor === 'unconfirmed_browser';

function outcome(arrivals: Arrival[]): AdOutcome {
  const people = arrivals.filter((a) => a.actor === 'human');
  return { clicks: arrivals.filter(isClick).length, read: people.filter(read).length, trialPage: people.filter((a) => a.trialPage > 0).length };
}

export function adShowcase(db: DatabaseSync, siteId: string, ad: AdCampaign): AdShowcase {
  const arrivals = db.prepare(ARRIVALS_SQL).all(siteId, ad.since, ad.campaign, siteId, siteId, siteId, siteId, siteId) as unknown as Arrival[];
  const people = arrivals.filter((a) => a.actor === 'human');
  const idle = people.filter((a) => !read(a));
  const byAd = Object.entries(ad.ads)
    .map(([content, label]) => ({ ad: label, ...outcome(arrivals.filter((a) => a.content === content)) }))
    .filter((r) => r.clicks > 0)
    .sort((a, b) => b.read - a.read || b.clicks - a.clicks);
  return {
    ...outcome(arrivals),
    automated: arrivals.filter((a) => !isClick(a)).length,
    noScript: arrivals.filter((a) => a.actor === 'unconfirmed_browser').length,
    leftQuickly: idle.filter((a) => (a.longestMs ?? 0) <= QUICK_MS).length,
    stayedIdle: idle.filter((a) => (a.longestMs ?? 0) > QUICK_MS).length,
    byAd,
  };
}

const CACHE_MS = 60_000;
const cache = new Map<string, { at: number; data: AdShowcase }>();

export function cachedAdShowcase(db: DatabaseSync, siteId: string, ad: AdCampaign): AdShowcase {
  const key = `${siteId}:${ad.campaign}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.data;
  const data = adShowcase(db, siteId, ad);
  cache.set(key, { at: Date.now(), data });
  return data;
}
