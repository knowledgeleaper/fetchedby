import type { SemanticMetricDefinition } from './metrics.ts';

// Auto-captured clicks and submits ('action') plus anything sent with track(); page views, exits and plain moves between
// the site's own pages are not actions
export const pageActions: SemanticMetricDefinition = {
  name: 'page_actions',
  description:
    'What visitors did on pages: auto-captured clicks, outbound links, downloads and form submits, plus custom track() events. Per action: total, by people vs agents vs unconfirmed browsers, sessions, and the share of sessions that did it.',
  compute: (store, siteId, windowHours) => {
    const cutoff = new Date(Date.now() - windowHours * 3600 * 1000).toISOString();
    const sessions = (store.db
      .prepare(`SELECT COUNT(DISTINCT session_id) AS n FROM events WHERE site_id = ? AND timestamp >= ? AND surface = 'web_js' AND session_id IS NOT NULL`)
      .get(siteId, cutoff) as { n: number }).n;
    const actions = store.db
      .prepare(
        `SELECT COALESCE(json_extract(props_json, '$.action'), event_name) AS action,
                CASE WHEN event_name = 'action' THEN COALESCE(json_extract(props_json, '$.kind'), 'click') ELSE 'custom' END AS kind,
                COUNT(*) AS total,
                SUM(actor_type = 'human') AS human,
                SUM(actor_type NOT IN ('human', 'unconfirmed_browser')) AS agent,
                SUM(actor_type = 'unconfirmed_browser') AS unconfirmed,
                COUNT(DISTINCT session_id) AS sessions,
                MAX(json_extract(props_json, '$.target')) AS target
         FROM events
         WHERE site_id = ? AND timestamp >= ? AND surface = 'web_js' AND event_name NOT IN ('pageview', 'page_exit')
           AND COALESCE(json_extract(props_json, '$.kind'), '') != 'link'
         GROUP BY 1, 2
         ORDER BY total DESC
         LIMIT 50`
      )
      .all(siteId, cutoff) as { sessions: number }[];
    return {
      sessions,
      actions: actions.map((a) => ({ ...a, sessionShare: sessions ? Number((a.sessions / sessions).toFixed(3)) : 0 })),
    };
  },
};
