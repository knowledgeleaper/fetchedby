import type { DatabaseSync } from 'node:sqlite';

export interface Clickable {
  kind: string;
  text: string;
  selector: string | null;
  target: string | null;
  page: string;
  depth: number | null;
  people: number;
  peopleSessions: number;
  agents: number;
}

// What visitors clicked and sent, grouped by element, so an agent can pick one to track rather than guess at the page's code
const CLICKABLES_SQL = `SELECT
    COALESCE(json_extract(props_json, '$.kind'), 'click') AS kind,
    COALESCE(json_extract(props_json, '$.action'), '') AS text,
    json_extract(props_json, '$.selector') AS selector,
    json_extract(props_json, '$.target') AS target,
    CASE WHEN instr(path, '?') > 0 THEN substr(path, 1, instr(path, '?') - 1) ELSE path END AS page,
    CAST(ROUND(AVG(json_extract(props_json, '$.depth'))) AS INTEGER) AS depth,
    SUM(actor_type = 'human') AS people,
    COUNT(DISTINCT CASE WHEN actor_type = 'human' THEN session_id END) AS peopleSessions,
    SUM(actor_type NOT IN ('human', 'unconfirmed_browser')) AS agents
  FROM events
  WHERE site_id = ? AND timestamp >= ? AND surface = 'web_js' AND event_name = 'action'
  GROUP BY kind, text, selector, target, page
  ORDER BY peopleSessions DESC, people DESC
  LIMIT 400`;

const pageGlob = (pattern: string) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);

export function listClickables(db: DatabaseSync, siteId: string, since: string, page?: string, limit = 50): Clickable[] {
  const rows = db.prepare(CLICKABLES_SQL).all(siteId, since) as unknown as Clickable[];
  const onPage = page && page !== '*' ? pageGlob(page) : undefined;
  return rows.filter((r) => !onPage || onPage.test(r.page)).slice(0, limit);
}
