import type { AnalyticsStore } from './db.ts';
import { CONVERSION_SQL } from './insightData.ts';
import { LINK_SCANNER_ASNS } from './linkScanners.ts';
import type { SemanticMetricDefinition } from './metrics.ts';

export interface VariantRow { content: string; people: number; conversions: number }
export interface CampaignRow {
  campaign: string; source: string | null; medium: string | null;
  arrivals: number; people: number; unconfirmed: number; linkScanners: number; otherAutomated: number;
  peopleShare: number; conversions: number; variants: VariantRow[];
}

interface CampaignGroup { campaign: string; source: string | null; medium: string | null; content: string | null; people: number; unconfirmed: number; scanners: number; other: number; conversions: number }

const BARE_PATH = (t: string) => `substr(${t}.path, 1, instr(${t}.path || '?', '?') - 1)`;
// Microsoft Safe Links and similar run real Chrome from cloud networks shared with ordinary customers, so they're
// caught by behaviour: opening a second tagged link within seconds, which nobody reading the email does.
const BURST_SQL = `(e.data_centre = 1 AND EXISTS (
  SELECT 1 FROM events b WHERE b.site_id = e.site_id AND b.event_name = 'pageview' AND b.asn = e.asn
    AND b.timestamp BETWEEN strftime('%Y-%m-%dT%H:%M:%fZ', e.timestamp, '-5 seconds') AND strftime('%Y-%m-%dT%H:%M:%fZ', e.timestamp, '+5 seconds')
    AND ${BARE_PATH('b')} != ${BARE_PATH('e')} AND json_extract(b.props_json, '$.campaign') IS NOT NULL))`;
const SCANNER_SQL = `(e.asn IN (${LINK_SCANNER_ASNS.join(',')}) OR ${BURST_SQL})`;

export function campaignArrivals(store: AnalyticsStore, siteId: string, cutoff: string): CampaignRow[] {
  const groups = store.db
    .prepare(
      `SELECT json_extract(props_json, '$.campaign') AS campaign, json_extract(props_json, '$.source_tag') AS source,
              json_extract(props_json, '$.medium') AS medium, json_extract(props_json, '$.content') AS content,
              SUM(actor_type = 'human' AND NOT COALESCE(${SCANNER_SQL}, 0)) AS people,
              SUM(actor_type = 'unconfirmed_browser' AND NOT COALESCE(${SCANNER_SQL}, 0)) AS unconfirmed,
              SUM(COALESCE(${SCANNER_SQL}, 0)) AS scanners,
              SUM(actor_type NOT IN ('human', 'unconfirmed_browser') AND NOT COALESCE(${SCANNER_SQL}, 0)) AS other,
              COUNT(DISTINCT CASE WHEN actor_type = 'human' AND session_id IN (SELECT session_id FROM events WHERE site_id = ? AND session_id IS NOT NULL AND event_name IN (${CONVERSION_SQL})) THEN session_id END) AS conversions
       FROM events e
       WHERE e.site_id = ? AND e.timestamp >= ? AND e.event_name = 'pageview' AND json_extract(e.props_json, '$.campaign') IS NOT NULL
       GROUP BY campaign, source, medium, content`
    )
    .all(siteId, siteId, cutoff) as unknown as CampaignGroup[];

  const rows = new Map<string, CampaignRow>();
  const names = new Set(groups.map((g) => g.campaign));
  for (const g of groups) {
    g.campaign = fullCampaignName(g.campaign, names);
    const key = JSON.stringify([g.campaign, g.source, g.medium]);
    const row = rows.get(key) ?? { campaign: g.campaign, source: g.source, medium: g.medium, arrivals: 0, people: 0, unconfirmed: 0, linkScanners: 0, otherAutomated: 0, peopleShare: 0, conversions: 0, variants: [] };
    row.people += Number(g.people);
    row.unconfirmed += Number(g.unconfirmed);
    row.linkScanners += Number(g.scanners);
    row.otherAutomated += Number(g.other);
    row.conversions += Number(g.conversions);
    if (g.content) row.variants.push({ content: g.content, people: Number(g.people), conversions: Number(g.conversions) });
    rows.set(key, row);
  }
  return [...rows.values()]
    .map((r) => {
      const arrivals = r.people + r.unconfirmed + r.linkScanners + r.otherAutomated;
      return { ...r, arrivals, peopleShare: arrivals ? Number((r.people / arrivals).toFixed(3)) : 0, variants: r.variants.sort((a, b) => b.people - a.people).slice(0, 5) };
    })
    .sort((a, b) => b.arrivals - a.arrivals);
}

// Mail clients wrap long links at a hyphen, so a click can arrive tagged "dec-2026-" for "dec-2026-12"
function fullCampaignName(name: string, names: Set<string>): string {
  if (!/[-_.]$/.test(name)) return name;
  const longer = [...names].filter((n) => n !== name && n.startsWith(name));
  return longer.length === 1 ? longer[0] : name;
}

export const campaigns: SemanticMetricDefinition = {
  name: 'campaigns',
  description:
    'Arrivals from links tagged with utm_campaign (email, CRM, ads), split into people, unconfirmed browsers, email-security link scanners (Mimecast, Proofpoint, Cisco, Barracuda, and cloud scanners such as Microsoft Safe Links that open several tagged links within seconds) and other automated visitors, with peopleShare (the real-click rate: people / all arrivals), human sessions that reached a goal, and the top utm_content variants. Grouped by campaign, utm_source and utm_medium.',
  compute: (store, siteId, windowHours) => campaignArrivals(store, siteId, new Date(Date.now() - windowHours * 3_600_000).toISOString()),
};
