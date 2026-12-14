import { bare, CONVERSION_SQL, count, days, n, NOT_AN_AGENT, plural } from '../insightData.ts';
import type { InsightRule } from '../insights.ts';

const BUYING = /checkout|cart|basket|billing|payment|\bpay\b|order|\bbuy\b|purchase|reserv/i;

export const agentCheckoutTrouble: InsightRule = {
  id: 'agent_checkout_trouble',
  evaluate: (ctx) => {
    const rows = ctx.store.db.prepare(
      `SELECT json_extract(props_json, '$.action') AS action, json_extract(props_json, '$.kind') AS kind,
              CASE WHEN instr(path, '?') > 0 THEN substr(path, 1, instr(path, '?') - 1) ELSE path END AS path,
              COUNT(*) AS n, GROUP_CONCAT(DISTINCT COALESCE(session_id, actor_id)) AS visits
       FROM events WHERE site_id = ? AND timestamp >= ? AND event_name = 'action' AND actor_type NOT IN ${NOT_AN_AGENT}
       GROUP BY 1, 2, 3`,
    ).all(ctx.siteId, ctx.cutoff) as Array<{ action: string | null; kind: string | null; path: string; n: number; visits: string | null }>;
    const buying = rows.filter((r) => BUYING.test(r.action ?? '') || (r.kind === 'submit' && BUYING.test(r.path)));
    const attempts = buying.reduce((s, r) => s + r.n, 0);
    if (attempts < 3) return null;
    const visits = new Set(buying.flatMap((r) => (r.visits ?? '').split(',').filter(Boolean))).size;
    const converted = count(ctx, `event_name IN (${CONVERSION_SQL}) AND actor_type NOT IN ${NOT_AN_AGENT}`);
    const top = buying.sort((a, b) => b.n - a.n).slice(0, 3).map((r) => `"${r.action}" on ${bare(r.path)} (${n(r.n)})`).join(', ');
    return {
      id: 'agent_checkout_trouble',
      level: converted ? 'watch' : 'act',
      title: converted ? 'AI agents are buying from you' : 'AI agents are trying to buy, and probably failing',
      finding: `Browser agents made ${n(attempts)} checkout, cart or order attempts over ${plural(visits, 'visit')}: ${top}.${converted ? ` ${n(converted)} conversions by agents were recorded.` : ' No completed purchase by an agent was recorded.'}`,
      advice: [
        'Run your own checkout with a browser agent (ChatGPT agent, Claude in Chrome) and watch where it gets stuck.',
        'Give buttons and fields plain, visible labels; avoid checkouts that only work in pop-ups, iframes or with hover.',
        'Don\'t block automated browsers at payment unless you mean to: agents increasingly buy on behalf of real customers.',
        'Send fetchedby.track(\'purchase\') from the order confirmation page so FetchedBy can tell completed orders from failed attempts.',
      ],
      basis: `${n(attempts)} agent actions in the last ${days(ctx)}`,
    };
  },
};
