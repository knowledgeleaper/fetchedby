import type { DatabaseSync } from 'node:sqlite';
import { siteGoalsFor } from './siteGoal.ts';
import { sitePrivacyFor } from './sitePrivacy.ts';
import { ruleMatches } from './trackingRuleMatches.ts';
import type { TrackingRule } from './trackingRuleStore.ts';

export interface EngagedAdClick { clickId: string; sessionId: string; clickedAt: string; pageUrl?: string; userAgent?: string }

// The ad network's click ID rides on the landing URL; the session it opened is what tells us a person engaged
const CLICK_SESSIONS = `
WITH clicks AS MATERIALIZED (
  SELECT session_id, MIN(timestamp) AS clicked_at, path, json_extract(props_json, '$.click_user_agent') AS user_agent
  FROM events
  WHERE site_id = ? AND event_name = 'pageview' AND timestamp >= ? AND actor_type = 'human'
    AND session_id IS NOT NULL AND instr(path, ? || '=') > 0
    AND json_extract(props_json, '$.ad_opt_out') IS NULL
  GROUP BY session_id
)`;

// With no goal set, a person engaged if they scrolled, opened another page or used anything on it
const CLICKS_SQL = `${CLICK_SESSIONS},
sessions AS (
  SELECT session_id,
    COUNT(DISTINCT CASE WHEN event_name = 'pageview' THEN substr(path, 1, instr(path || '?', '?') - 1) END) AS pages,
    SUM(CASE WHEN event_name = 'page_exit' THEN COALESCE(json_extract(props_json, '$.behavior.scrollEvents'), 0) ELSE 0 END) AS scrolls,
    SUM(event_name NOT IN ('pageview', 'page_exit')) AS actions
  FROM events
  WHERE site_id = ? AND timestamp >= ? AND session_id IN (SELECT session_id FROM clicks)
  GROUP BY session_id
)
SELECT c.session_id AS sessionId, c.clicked_at AS clickedAt, c.path, c.user_agent AS userAgent
FROM clicks c JOIN sessions s ON s.session_id = c.session_id
WHERE s.scrolls > 0 OR s.pages > 1 OR s.actions > 0`;

const ALL_CLICKS_SQL = `${CLICK_SESSIONS}
SELECT session_id AS sessionId, clicked_at AS clickedAt, path, user_agent AS userAgent FROM clicks`;

function clickIdIn(path: string, param: string): string | undefined {
  const query = path.split('?')[1];
  const id = query ? new URLSearchParams(query).get(param)?.trim() : undefined;
  return id && /^[\w.-]{1,512}$/.test(id) ? id : undefined;
}

function siteOrigin(db: DatabaseSync, siteId: string): string | undefined {
  const row = db.prepare('SELECT domain FROM sites WHERE site_id = ?').get(siteId) as { domain: string | null } | undefined;
  const host = row?.domain?.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  return host ? `https://${host}` : undefined;
}

type ClickRow = { sessionId: string; clickedAt: string; path: string; userAgent: string | null };

// With a goal, a click counts only when a person in the same visit did the goal's action at or after the click
function goalClicks(db: DatabaseSync, siteId: string, since: string, clickIdParam: string, goal: TrackingRule): ClickRow[] {
  const reached = new Map<string, string>();
  for (const m of ruleMatches(db, siteId, goal, since)) {
    if (m.actorType === 'human' && m.sessionId && !reached.has(m.sessionId)) reached.set(m.sessionId, m.at);
  }
  const rows = db.prepare(ALL_CLICKS_SQL).all(siteId, since, clickIdParam) as unknown as ClickRow[];
  return rows.filter((r) => {
    const at = reached.get(r.sessionId);
    return at !== undefined && at >= r.clickedAt;
  });
}

// goal: the site's own goal unless given; null means the default definition
export function engagedAdClicks(db: DatabaseSync, siteId: string, since: string, clickIdParam: string, goal: TrackingRule | null = siteGoalsFor(db).activeRule(siteId) ?? null): EngagedAdClick[] {
  if (sitePrivacyFor(db).isOn(siteId)) return [];
  const origin = siteOrigin(db, siteId);
  const rows = goal ? goalClicks(db, siteId, since, clickIdParam, goal) : (db.prepare(CLICKS_SQL).all(siteId, since, clickIdParam, siteId, since) as unknown as ClickRow[]);
  return rows.flatMap((r) => {
    const clickId = clickIdIn(r.path, clickIdParam);
    if (!clickId) return [];
    const pageUrl = origin ? origin + r.path.split('?')[0] : undefined;
    return [{ clickId, sessionId: r.sessionId, clickedAt: r.clickedAt, pageUrl, userAgent: r.userAgent ?? undefined }];
  });
}
