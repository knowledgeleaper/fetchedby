import { days, n } from '../insightData.ts';
import type { InsightRule } from '../insights.ts';

export const aiCantRead: InsightRule = {
  id: 'ai_cant_read',
  evaluate: (ctx) => {
    const rows = ctx.store.db.prepare(
      `SELECT path, CASE WHEN status_code >= 400 THEN 'error ' || status_code ELSE 'an empty page (content needs JavaScript)' END AS issue,
              COUNT(*) AS n, GROUP_CONCAT(DISTINCT actor_name) AS who
       FROM events WHERE site_id = ? AND timestamp >= ? AND actor_type IN ('ai_user_proxy', 'ai_search_indexer')
         AND (status_code >= 400 OR json_extract(props_json, '$.behavior.emptyShell') = 1)
       GROUP BY 1, 2 HAVING n >= 2 ORDER BY n DESC LIMIT 5`,
    ).all(ctx.siteId, ctx.cutoff) as Array<{ path: string; issue: string; n: number; who: string | null }>;
    if (!rows.length) return null;
    const total = rows.reduce((s, r) => s + r.n, 0);
    return {
      id: 'ai_cant_read',
      level: 'act',
      title: 'AI assistants can\'t read some of your pages',
      finding: `When ChatGPT, Perplexity and other AI assistants fetched these pages, they got nothing useful: ${rows.slice(0, 3).map((r) => `${r.path} (${r.issue}, ${n(r.n)} times${r.who ? `, by ${r.who.split(',').slice(0, 2).join(', ')}` : ''})`).join('; ')}. They can't recommend or quote what they can't read.`,
      advice: [
        'Serve the main content as HTML from the server (server-side rendering or prerendering), not only after JavaScript runs.',
        'Fix or redirect pages that return errors, and check that your firewall or bot protection isn\'t blocking AI assistants you want.',
        'Add an llms.txt with your key pages and what they\'re for.',
      ],
      basis: `${n(total)} failed AI fetches in the last ${days(ctx)}`,
    };
  },
};
