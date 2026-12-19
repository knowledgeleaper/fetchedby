import type { DatabaseSync } from 'node:sqlite';

export interface EngagedAdClick { clickId: string; sessionId: string; clickedAt: string }

// The ad network's click ID rides on the landing URL; the session it opened is what tells us a person engaged
const CLICKS_SQL = `
WITH clicks AS MATERIALIZED (
  SELECT session_id, MIN(timestamp) AS clicked_at, path
  FROM events
  WHERE site_id = ? AND event_name = 'pageview' AND timestamp >= ? AND actor_type = 'human'
    AND session_id IS NOT NULL AND instr(path, ? || '=') > 0
  GROUP BY session_id
),
sessions AS (
  SELECT session_id,
    COUNT(DISTINCT CASE WHEN event_name = 'pageview' THEN substr(path, 1, instr(path || '?', '?') - 1) END) AS pages,
    SUM(CASE WHEN event_name = 'page_exit' THEN COALESCE(json_extract(props_json, '$.behavior.scrollEvents'), 0) ELSE 0 END) AS scrolls,
    SUM(event_name NOT IN ('pageview', 'page_exit')) AS actions
  FROM events
  WHERE site_id = ? AND timestamp >= ? AND session_id IN (SELECT session_id FROM clicks)
  GROUP BY session_id
)
SELECT c.session_id AS sessionId, c.clicked_at AS clickedAt, c.path
FROM clicks c JOIN sessions s ON s.session_id = c.session_id
WHERE s.scrolls > 0 OR s.pages > 1 OR s.actions > 0`;

function clickIdIn(path: string, param: string): string | undefined {
  const query = path.split('?')[1];
  const id = query ? new URLSearchParams(query).get(param)?.trim() : undefined;
  return id && /^[\w.-]{1,128}$/.test(id) ? id : undefined;
}

export function engagedAdClicks(db: DatabaseSync, siteId: string, since: string, clickIdParam: string): EngagedAdClick[] {
  const rows = db.prepare(CLICKS_SQL).all(siteId, since, clickIdParam, siteId, since) as unknown as Array<{ sessionId: string; clickedAt: string; path: string }>;
  return rows.flatMap((r) => {
    const clickId = clickIdIn(r.path, clickIdParam);
    return clickId ? [{ clickId, sessionId: r.sessionId, clickedAt: r.clickedAt }] : [];
  });
}
