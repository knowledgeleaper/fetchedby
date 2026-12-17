import type { DatabaseSync } from 'node:sqlite';
import { isDataCentre } from './dataCentres.ts';
import { ensureNetworkColumns } from './eventNetwork.ts';
import { runHourly } from './hourlyJob.ts';

const LOOKBACK_MS = 6 * 3_600_000;
// Sessions need time to show a second page or a page exit before a lone view counts as a sweep
const SETTLE_MS = 10 * 60_000;
const OTHER_NETWORKS = 4;
const WINDOW_SECONDS = 120;

// Ad reviewers and page checkers open the same few pages at once from many cloud networks, one page each and never
// leaving it. A person on a VPN is in a data centre too, but not alongside four other networks within two minutes.
const LONE_CLOUD_VIEWS = `
  SELECT e.id, e.site_id, e.timestamp, e.asn FROM events e
  WHERE e.timestamp BETWEEN ? AND ? AND e.event_name = 'pageview' AND e.data_centre = 1
    AND e.actor_type IN ('human', 'unconfirmed_browser') AND e.session_id IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM events o WHERE o.site_id = e.site_id AND o.session_id = e.session_id AND o.id != e.id
                    AND o.event_name IN ('pageview', 'page_exit'))`;

export function recountCloudSweeps(db: DatabaseSync, now = new Date()): number {
  ensureNetworkColumns(db);
  const from = new Date(now.getTime() - LOOKBACK_MS).toISOString();
  const to = new Date(now.getTime() - SETTLE_MS).toISOString();
  const result = db.prepare(
    `WITH lone AS MATERIALIZED (${LONE_CLOUD_VIEWS})
     UPDATE events SET actor_type = 'browser_agent', actor_name = 'Cloud browser sweep', confidence = 0.8,
       props_json = json_set(props_json, '$.recounted_as_sweep', json('true'))
     WHERE id IN (
       SELECT l.id FROM lone l WHERE (
         SELECT COUNT(DISTINCT t.asn) FROM lone t WHERE t.site_id = l.site_id AND t.asn != l.asn
           AND t.timestamp BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ', l.timestamp, '-${WINDOW_SECONDS} seconds')
                               AND strftime('%Y-%m-%dT%H:%M:%fZ', l.timestamp, '+${WINDOW_SECONDS} seconds')
       ) >= ${OTHER_NETWORKS})`
  ).run(from, to);
  return Number(result.changes);
}

// Views stored before a network joined the hosting list keep their old flag until this catches them up
export function reflagDataCentres(db: DatabaseSync): number {
  ensureNetworkColumns(db);
  const unflagged = db.prepare(`SELECT DISTINCT asn, network FROM events WHERE data_centre = 0 AND network IS NOT NULL`).all() as Array<{ asn: number | null; network: string }>;
  const update = db.prepare(`UPDATE events SET data_centre = 1 WHERE data_centre = 0 AND asn IS ? AND network = ?`);
  let changed = 0;
  for (const n of unflagged) if (isDataCentre(n.asn, n.network)) changed += Number(update.run(n.asn, n.network).changes);
  return changed;
}

export const scheduleSweepRecount = (db: DatabaseSync) => runHourly(async () => {
  const reflagged = reflagDataCentres(db);
  const recounted = recountCloudSweeps(db);
  if (reflagged || recounted) console.log(JSON.stringify({ data_centre_reflagged: reflagged, cloud_sweep_views: recounted }));
});
