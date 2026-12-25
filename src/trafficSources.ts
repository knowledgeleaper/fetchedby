import { CLICK_ID_SOURCE_SQL, clickIdSource } from './adClickIds.ts';
import type { AnalyticsStore } from './db.ts';
import type { SemanticMetricDefinition } from './metrics.ts';
import { CONVERSION_SQL } from './insightData.ts';
import { siteHostsFor } from './siteHosts.ts';

const KNOWN_HOSTS: Array<[RegExp, string]> = [
  [/^news\.ycombinator\.com$|^hn\.algolia\.com$/, 'Hacker News'],
  [/(^|\.)reddit\.com$/, 'Reddit'],
  [/^lobste\.rs$/, 'Lobsters'],
  [/^t\.co$|(^|\.)x\.com$|(^|\.)twitter\.com$/, 'X'],
  [/(^|\.)bsky\.app$/, 'Bluesky'],
  [/(^|\.)linkedin\.com$|^lnkd\.in$/, 'LinkedIn'],
  [/(^|\.)github\.com$/, 'GitHub'],
  [/(^|\.)gemini\.google\.com$/, 'Gemini'],
  [/(^|\.)google\.[a-z.]+$/, 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
  [/^chatgpt\.com$|^chat\.openai\.com$/, 'ChatGPT'],
  [/(^|\.)perplexity\.ai$/, 'Perplexity'],
  [/^claude\.ai$/, 'Claude'],
  [/(^|\.)kagi\.com$/, 'Kagi'],
  [/(^|\.)producthunt\.com$/, 'Product Hunt'],
  [/(^|\.)facebook\.com$|^fb\.com$/, 'Facebook'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)threads\.(net|com)$/, 'Threads'],
  [/(^|\.)youtube\.com$|^youtu\.be$/, 'YouTube'],
  [/(^|\.)baidu\.com$/, 'Baidu'],
  [/(^|\.)yandex\.[a-z.]+$/, 'Yandex'],
  [/(^|\.)copilot\.microsoft\.com$/, 'Copilot'],
];

const KNOWN_TAGS: Record<string, string> = {
  hn: 'Hacker News', hackernews: 'Hacker News', ycombinator: 'Hacker News',
  reddit: 'Reddit', lobsters: 'Lobsters', twitter: 'X', x: 'X', bluesky: 'Bluesky', linkedin: 'LinkedIn',
  github: 'GitHub', google: 'Google', bing: 'Bing', tiktok: 'TikTok', chatgpt: 'ChatGPT', perplexity: 'Perplexity', newsletter: 'Newsletter',
  producthunt: 'Product Hunt', ph: 'Product Hunt', facebook: 'Facebook', fb: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', threads: 'Threads',
};

export const DIRECT = 'Direct or unknown';
export const OTHER = 'Other sites';

export function sourceTag(path: string | undefined): string | undefined {
  const query = path?.split('?')[1];
  if (!query) return undefined;
  const params = new URLSearchParams(query);
  // A bare utm= is what people type when tagging a link by hand
  const tag = params.get('utm_source') ?? params.get('utm') ?? params.get('ref') ?? params.get('source');
  return (tag ? tag.trim().toLowerCase().slice(0, 64) || undefined : undefined) ?? clickIdSource(params);
}

export function campaignTag(path: string | undefined): string | undefined {
  const query = path?.split('?')[1];
  const campaign = query ? new URLSearchParams(query).get('utm_campaign')?.trim().slice(0, 64) : undefined;
  return campaign || undefined;
}

export function referrerHost(referrer: string | null | undefined): string | undefined {
  if (!referrer) return undefined;
  try {
    return new URL(referrer).hostname.replace(/^www\./, '').toLowerCase() || undefined;
  } catch {
    return undefined;
  }
}

export const knownSourceName = (host: string) => KNOWN_HOSTS.find(([re]) => re.test(host))?.[1];

// Owners see raw hosts and tags; a public page sees only well-known names, since anyone can forge a referrer
export function sourceLabel(tag: string | null, host: string | undefined, publicView: boolean): string {
  // Some sites tag their links with their own domain, e.g. ChatGPT's utm_source=chatgpt.com
  if (tag) return KNOWN_TAGS[tag] ?? knownSourceName(tag.replace(/^www\./, '')) ?? (publicView ? OTHER : tag);
  if (!host) return DIRECT;
  return knownSourceName(host) ?? (publicView ? OTHER : host);
}

export interface Visits { name: string; visits: number }
export interface SourceRow { source: string; people: number; agents: number; unconfirmed: number; conversions?: number; landingPages?: Visits[]; campaigns?: Visits[] }

interface ArrivalGroup { referrer: string | null; tag: string | null; campaign: string | null; landing: string; people: number; agents: number; unconfirmed: number; conversions: number }

function ownHosts(store: AnalyticsStore, siteId: string): Set<string> {
  const site = store.db.prepare('SELECT domain FROM sites WHERE site_id = ?').get(siteId) as { domain: string | null } | undefined;
  const domain = referrerHost(site?.domain ? `https://${site.domain.replace(/^https?:\/\//, '')}` : undefined);
  return new Set([...(domain ? [domain] : []), ...siteHostsFor(store.db).forSite(siteId)]);
}

function addVisits(list: Visits[], name: string | null, visits: number): void {
  if (!name || !visits) return;
  const found = list.find((v) => v.name === name);
  if (found) found.visits += visits;
  else list.push({ name, visits });
}

const top = (list: Visits[]) => list.sort((a, b) => b.visits - a.visits).slice(0, 5);

// The public view leaves out landing pages and campaigns: they're the site owner's business
export function arrivalsBySource(store: AnalyticsStore, siteId: string, cutoff: string, publicView: boolean): SourceRow[] {
  const own = ownHosts(store, siteId);
  const rows = store.db
    .prepare(
      `SELECT referrer, COALESCE(json_extract(props_json, '$.source_tag'), ${CLICK_ID_SOURCE_SQL}) AS tag, json_extract(props_json, '$.campaign') AS campaign,
              CASE WHEN instr(path, '?') > 0 THEN substr(path, 1, instr(path, '?') - 1) ELSE COALESCE(path, '/') END AS landing,
              SUM(actor_type = 'human') AS people, SUM(actor_type = 'unconfirmed_browser') AS unconfirmed,
              SUM(actor_type NOT IN ('human', 'unconfirmed_browser')) AS agents,
              SUM(session_id IN (SELECT session_id FROM events WHERE site_id = ? AND session_id IS NOT NULL AND event_name IN (${CONVERSION_SQL}))) AS conversions
       FROM events WHERE site_id = ? AND timestamp >= ? AND event_name = 'pageview'
       GROUP BY referrer, tag, campaign, landing`
    )
    // An uncorrelated IN list is built once per query; a correlated EXISTS rescanned the site for every page view
    .all(siteId, siteId, cutoff) as unknown as ArrivalGroup[];

  const totals = new Map<string, SourceRow & { landingPages: Visits[]; campaigns: Visits[] }>();
  for (const r of rows) {
    const host = referrerHost(r.referrer);
    // Moving between pages of the same site isn't an arrival
    if (!r.tag && host && own.has(host)) continue;
    const source = sourceLabel(r.tag, host, publicView);
    const row = totals.get(source) ?? { source, people: 0, agents: 0, unconfirmed: 0, conversions: 0, landingPages: [], campaigns: [] };
    row.conversions += Number(r.conversions);
    row.people += r.people;
    row.agents += r.agents;
    row.unconfirmed += Number(r.unconfirmed);
    addVisits(row.landingPages, r.landing, r.people + Number(r.unconfirmed));
    addVisits(row.campaigns, r.campaign, r.people + Number(r.unconfirmed));
    totals.set(source, row);
  }
  return [...totals.values()]
    .map(({ landingPages, campaigns, conversions, ...row }) => (publicView ? row : { ...row, conversions, landingPages: top(landingPages), campaigns: top(campaigns) }))
    .sort((a, b) => b.people + b.agents + b.unconfirmed - (a.people + a.agents + a.unconfirmed));
}

export const trafficSources: SemanticMetricDefinition = {
  name: 'traffic_sources',
  description:
    'Where page views arrived from, by people and by agents: referring site (e.g. news.ycombinator.com) or a utm_source / ref tag in the URL, with sessions that reached a goal (signup, purchase…), and each source\'s top landing pages and utm_campaign values (counted for people and unconfirmed browsers). Navigation within the site, with or without www, is excluded; no referrer counts as direct.',
  compute: (store, siteId, windowHours) =>
    arrivalsBySource(store, siteId, new Date(Date.now() - windowHours * 3_600_000).toISOString(), false),
};
