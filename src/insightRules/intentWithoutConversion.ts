import { CONVERSION_SQL, days, n } from '../insightData.ts';
import type { InsightRule } from '../insights.ts';

const INTENT = /(^|\/)(pricing|plans?|buy|checkout|cart|basket|signup|sign-up|register|join|try|trial|subscribe|contact|quote|book|demo)(\/|$|\.|\?)/i;
const MIN_SESSIONS = 10;

// People reached a page that means they're close to acting, and nobody acted
export const intentWithoutConversion: InsightRule = {
  id: 'intent_without_conversion',
  evaluate: (ctx) => {
    const rows = ctx.store.db.prepare(
      `SELECT session_id AS s, path, event_name AS ev, json_extract(props_json, '$.kind') AS kind
       FROM events WHERE site_id = ? AND timestamp >= ? AND surface = 'web_js' AND actor_type = 'human' AND session_id IS NOT NULL
         AND (event_name = 'pageview' OR event_name IN (${CONVERSION_SQL}) OR (event_name = 'action' AND json_extract(props_json, '$.kind') = 'submit'))`,
    ).all(ctx.siteId, ctx.cutoff) as Array<{ s: string; path: string; ev: string; kind: string | null }>;
    const intentSessions = new Map<string, string>();
    const converted = new Set<string>();
    for (const r of rows) {
      if (r.ev === 'pageview' && INTENT.test(r.path) && !intentSessions.has(r.s)) intentSessions.set(r.s, r.path.split('?')[0]);
      if (r.ev !== 'pageview') converted.add(r.s);
    }
    if (intentSessions.size < MIN_SESSIONS || [...intentSessions.keys()].some((s) => converted.has(s))) return null;
    const pages = [...new Set(intentSessions.values())].slice(0, 3);
    return {
      id: 'intent_without_conversion',
      level: 'act',
      title: 'People reach your buying pages but nobody converts',
      finding: `${n(intentSessions.size)} people reached ${pages.join(', ')}, and none of them submitted a form or recorded a sign-up or purchase.`,
      advice: [
        'Try the page as a first-time visitor on a phone: is the price clear, and does the main button work?',
        'Remove steps and fields that aren\'t essential, and say what happens after they click.',
        'If people do convert somewhere FetchedBy can\'t see (a payment page on another site, a phone call), send fetchedby.track(\'purchase\') or track(\'signup\') when it happens, so this advice reflects reality.',
      ],
      basis: `${n(intentSessions.size)} sessions by people in the last ${days(ctx)}`,
    };
  },
};
