import { days, n, pct } from '../insightData.ts';
import type { InsightRule } from '../insights.ts';

const MIN_SESSIONS = 10;
const LEAVE_RATE = 0.75;

// A landing page where people view one page and do nothing else
export const deadEndLandings: InsightRule = {
  id: 'dead_end_landings',
  evaluate: (ctx) => {
    const rows = ctx.store.db.prepare(
      `WITH s AS (
         SELECT session_id,
                (SELECT path FROM events f WHERE f.site_id = e.site_id AND f.session_id = e.session_id AND f.event_name = 'pageview' ORDER BY timestamp, id LIMIT 1) AS landing,
                SUM(event_name = 'pageview') AS views, SUM(event_name NOT IN ('pageview', 'page_exit')) AS acts
         FROM events e
         WHERE site_id = ? AND timestamp >= ? AND surface = 'web_js' AND actor_type = 'human' AND session_id IS NOT NULL
         GROUP BY session_id)
       SELECT CASE WHEN instr(landing, '?') > 0 THEN substr(landing, 1, instr(landing, '?') - 1) ELSE landing END AS page,
              COUNT(*) AS sessions, SUM(views <= 1 AND acts = 0) AS left_
       FROM s WHERE landing IS NOT NULL GROUP BY page HAVING sessions >= ${MIN_SESSIONS} ORDER BY sessions DESC LIMIT 20`,
    ).all(ctx.siteId, ctx.cutoff) as Array<{ page: string; sessions: number; left_: number }>;
    const deadEnds = rows.filter((r) => r.left_ / r.sessions >= LEAVE_RATE).slice(0, 3);
    if (!deadEnds.length) return null;
    const total = deadEnds.reduce((s, r) => s + r.sessions, 0);
    return {
      id: 'dead_end_landings',
      level: 'watch',
      title: 'People arrive on some pages and leave without doing anything',
      finding: deadEnds.map((r) => `${pct(r.left_, r.sessions)} of the ${n(r.sessions)} people who landed on ${r.page} left without visiting another page or clicking anything`).join('; ') + '.',
      advice: [
        'Check that the page delivers what the link or search result promised, in the first screen.',
        'Give it one obvious next step (a button to the product, pricing or sign-up), not a menu of everything.',
        'Look at where those visitors came from in Traffic Sources: a mismatched link may be the real problem.',
      ],
      basis: `${n(total)} visits by people in the last ${days(ctx)}`,
    };
  },
};
