import type { DatabaseSync } from 'node:sqlite';
import { parseSelector, selectorMatches } from './selectorMatch.ts';
import type { ParsedRule } from './trackingRule.ts';

export interface RuleMatch { sessionId: string | null; at: string; actorType: string; path: string }

export interface RuleSummary { matches: number; people: number; peopleSessions: number; agents: number; sessions: number; sessionShare: number }

const CANDIDATES: Record<ParsedRule['kind'], string> = {
  click: "event_name = 'action' AND COALESCE(json_extract(props_json, '$.kind'), 'click') IN ('click', 'link', 'outbound', 'download')",
  submit: "event_name = 'action' AND json_extract(props_json, '$.kind') = 'submit'",
  page: "event_name = 'pageview'",
  scroll: "event_name = 'page_exit' AND COALESCE(json_extract(props_json, '$.behavior.scrollDepth'), 0) >= :threshold",
  time: "event_name = 'page_exit' AND COALESCE(duration_ms, 0) >= :threshold * 1000",
};

const MAX_CANDIDATES = 100_000;

function glob(pattern: string, caseless = false): RegExp {
  const body = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
  return new RegExp(`^${body}$`, caseless ? 'i' : '');
}

const pagePath = (path: string) => path.split('?')[0]!;

export function ruleMatches(db: DatabaseSync, siteId: string, rule: ParsedRule, since: string): RuleMatch[] {
  const rows = db.prepare(`SELECT session_id, timestamp, actor_type, path, props_json FROM events
      WHERE site_id = :site AND timestamp >= :since AND surface = 'web_js' AND ${CANDIDATES[rule.kind]}
      ORDER BY timestamp LIMIT ${MAX_CANDIDATES}`)
    .all({ site: siteId, since, ...(rule.kind === 'scroll' || rule.kind === 'time' ? { threshold: rule.threshold ?? 0 } : {}) }) as Array<{ session_id: string | null; timestamp: string; actor_type: string; path: string; props_json: string }>;
  const page = rule.page === '*' ? undefined : glob(rule.page);
  const selector = rule.selector ? parseSelector(rule.selector) : undefined;
  const text = rule.text ? glob(rule.text, true) : undefined;
  const target = rule.target ? glob(rule.target.replace(/^https?:\/\//, ''), true) : undefined;
  return rows.flatMap((r) => {
    if (page && !page.test(pagePath(r.path))) return [];
    if (selector || text || target) {
      const props = JSON.parse(r.props_json || '{}') as { selector?: string; action?: string; target?: string };
      if (selector && !selectorMatches(selector, props.selector)) return [];
      if (text && !text.test(String(props.action ?? ''))) return [];
      if (target && !target.test(String(props.target ?? ''))) return [];
    }
    return [{ sessionId: r.session_id, at: r.timestamp, actorType: r.actor_type, path: pagePath(r.path) }];
  });
}

export function summarizeMatches(db: DatabaseSync, siteId: string, since: string, matches: RuleMatch[]): RuleSummary {
  const sessions = (db.prepare(`SELECT COUNT(DISTINCT session_id) AS n FROM events WHERE site_id = ? AND timestamp >= ? AND surface = 'web_js' AND session_id IS NOT NULL AND actor_type = 'human'`)
    .get(siteId, since) as { n: number }).n;
  const people = matches.filter((m) => m.actorType === 'human');
  const peopleSessions = new Set(people.map((m) => m.sessionId).filter(Boolean)).size;
  return {
    matches: matches.length,
    people: people.length,
    peopleSessions,
    agents: matches.filter((m) => m.actorType !== 'human' && m.actorType !== 'unconfirmed_browser').length,
    sessions,
    sessionShare: sessions ? Number((peopleSessions / sessions).toFixed(3)) : 0,
  };
}
