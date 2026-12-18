import type { DatabaseSync } from 'node:sqlite';
import { CRAWLER_OPERATOR_ASNS, crawlerOperator } from './crawlerOperators.ts';
import { ensureNetworkColumns } from './eventNetwork.ts';

// Views stored as people before their network was known to run only one company's crawlers
export function recountOperatorCrawls(db: DatabaseSync): number {
  ensureNetworkColumns(db);
  let changed = 0;
  const update = db.prepare(
    `UPDATE events SET actor_type = 'browser_agent', actor_name = ? || ' crawler (' || actor_name || ')', confidence = 0.88,
       props_json = json_set(props_json, '$.recounted_as_operator_crawl', json('true'))
     WHERE asn = ? AND surface = 'web_js' AND event_name = 'pageview' AND actor_type = 'human'`
  );
  for (const asn of CRAWLER_OPERATOR_ASNS) changed += Number(update.run(crawlerOperator(asn) ?? 'Operator', asn).changes);
  return changed;
}
