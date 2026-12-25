import type { DatabaseSync } from 'node:sqlite';

export interface AdCampaign { campaign: string; network: string; since: string; ads: Record<string, string> }

// Starts after Reddit's pre-launch review burst (19:23Z), which isn't anyone clicking the ad
export const REDDIT_AD: AdCampaign = {
  campaign: 'reddit-test-2026-12',
  network: 'Reddit',
  since: '2026-12-17T20:30:00.000Z',
  ads: { live_ad: 'Live results', analytics: 'Analytics & SEO', wordpress: 'WordPress', agencies: 'Agencies', stores: 'Store owners' },
};

// Lands on /check; starts after Reddit's review clicks at 15:38Z
export const CHECK_AD: AdCampaign = {
  campaign: 'reddit-check-2027-01',
  network: 'Reddit',
  since: '2026-12-21T16:00:00.000Z',
  ads: { firewall: 'Is your firewall hiding your site?', check_question: 'Can ChatGPT read your site?' },
};

// Lands on /agencies; its review visits came untagged, so the first tagged click at 23:30Z is a real one
export const AGENCIES_AD: AdCampaign = {
  campaign: 'agencies-aeo-2027-01',
  network: 'Reddit',
  since: '2026-12-23T23:30:00.000Z',
  ads: { score: 'Show them a score out of 10', proof: 'Prove AEO worked' },
};

export interface AdOutcome { clicks: number; read: number; trialPage: number; ranCheck: number }
export interface AdShowcase extends AdOutcome {
  automated: number; noScript: number; leftQuickly: number; stayedIdle: number;
  byAd: Array<AdOutcome & { ad: string }>;
}

interface Arrival { actor: string; content: string | null; pages: number; longestMs: number | null; scrolls: number; actions: number; trialPage: number; ranCheck: number }

const READ_MS = 10_000;
const QUICK_MS = 3_000;

// One row per visit: the first tagged page view, plus what that session went on to do. Sessions are read in one
// pass over the campaign's dates because events has no session_id index; a lookup per visit took 20+ seconds.
const ARRIVALS_SQL = `
WITH tagged AS MATERIALIZED (
  SELECT COALESCE(session_id, 'event-' || id) AS visit, session_id, MIN(timestamp) AS first_at, actor_type, json_extract(props_json, '$.content') AS content
  FROM events
  WHERE site_id = ? AND event_name = 'pageview' AND timestamp >= ? AND json_extract(props_json, '$.campaign') = ?
  GROUP BY visit
),
sessions AS (
  SELECT session_id,
    COUNT(DISTINCT CASE WHEN event_name = 'pageview' THEN substr(path, 1, instr(path || '?', '?') - 1) END) AS pages,
    MAX(CASE WHEN event_name = 'page_exit' THEN duration_ms END) AS longestMs,
    SUM(CASE WHEN event_name = 'page_exit' THEN COALESCE(json_extract(props_json, '$.behavior.scrollEvents'), 0) ELSE 0 END) AS scrolls,
    SUM(event_name NOT IN ('pageview', 'page_exit')) AS actions,
    SUM(event_name = 'pageview' AND path LIKE '/try%') AS trialPage,
    SUM(event_name = 'lead' AND json_extract(props_json, '$.via') = 'check') AS ranCheck
  FROM events
  WHERE site_id = ? AND timestamp >= ? AND session_id IN (SELECT session_id FROM tagged WHERE session_id IS NOT NULL)
  GROUP BY session_id
)
SELECT t.actor_type AS actor, t.content, COALESCE(s.pages, 0) AS pages, s.longestMs, COALESCE(s.scrolls, 0) AS scrolls,
  COALESCE(s.actions, 0) AS actions, COALESCE(s.trialPage, 0) AS trialPage, COALESCE(s.ranCheck, 0) AS ranCheck
FROM tagged t LEFT JOIN sessions s ON s.session_id = t.session_id`;

const read = (a: Arrival) => (a.scrolls > 0 && (a.longestMs ?? 0) >= READ_MS) || a.pages > 1 || a.actions > 0;
const isClick = (a: Arrival) => a.actor === 'human' || a.actor === 'unconfirmed_browser';

function outcome(arrivals: Arrival[]): AdOutcome {
  const people = arrivals.filter((a) => a.actor === 'human');
  return {
    clicks: arrivals.filter(isClick).length, read: people.filter(read).length,
    trialPage: people.filter((a) => a.trialPage > 0).length, ranCheck: people.filter((a) => a.ranCheck > 0).length,
  };
}

export function adShowcase(db: DatabaseSync, siteId: string, ad: AdCampaign): AdShowcase {
  const arrivals = db.prepare(ARRIVALS_SQL).all(siteId, ad.since, ad.campaign, siteId, ad.since) as unknown as Arrival[];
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
