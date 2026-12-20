import type { DatabaseSync } from 'node:sqlite';
import { pageKey } from './pageKey.ts';

export interface TopPage {
  path: string;
  humanViews: number;
  aiProxyFetches: number;
  indexerHits: number;
  errors: number;
  // People's views that arrived on a tagged link, by where the tag says they came from
  taggedViews: number;
  sources: Array<{ source: string; views: number }>;
}

const ADDRESSES_SQL = `SELECT path,
    SUM(CASE WHEN actor_type = 'human' AND event_name = 'pageview' THEN 1 ELSE 0 END) AS humanViews,
    SUM(CASE WHEN actor_type = 'ai_user_proxy' THEN 1 ELSE 0 END) AS aiProxyFetches,
    SUM(CASE WHEN actor_type = 'ai_search_indexer' THEN 1 ELSE 0 END) AS indexerHits,
    SUM(CASE WHEN status_code >= 400 THEN 1 ELSE 0 END) AS errors
  FROM events
  WHERE site_id = ? AND timestamp >= ? AND surface IN ('web_js', 'http_edge')
  GROUP BY path
  ORDER BY (humanViews + aiProxyFetches + indexerHits) DESC
  LIMIT 5000`;

type AddressRow = Omit<TopPage, 'path' | 'taggedViews' | 'sources'> & { path: string };

export function topPages(db: DatabaseSync, siteId: string, since: string, limit = 20): TopPage[] {
  const pages = new Map<string, TopPage & { bySource: Map<string, number> }>();
  for (const row of db.prepare(ADDRESSES_SQL).all(siteId, since) as unknown as AddressRow[]) {
    const { page, source } = pageKey(row.path);
    let p = pages.get(page);
    if (!p) pages.set(page, (p = { path: page, humanViews: 0, aiProxyFetches: 0, indexerHits: 0, errors: 0, taggedViews: 0, sources: [], bySource: new Map() }));
    p.humanViews += row.humanViews;
    p.aiProxyFetches += row.aiProxyFetches;
    p.indexerHits += row.indexerHits;
    p.errors += row.errors;
    if (source && row.humanViews) {
      p.taggedViews += row.humanViews;
      p.bySource.set(source, (p.bySource.get(source) ?? 0) + row.humanViews);
    }
  }
  return [...pages.values()]
    // Pages seen only by visitors none of the columns count would show as a row of zeros
    .filter((p) => p.humanViews + p.aiProxyFetches + p.indexerHits + p.errors > 0)
    .sort((a, b) => b.humanViews + b.aiProxyFetches + b.indexerHits - (a.humanViews + a.aiProxyFetches + a.indexerHits))
    .slice(0, limit)
    .map(({ bySource, ...p }) => ({ ...p, sources: [...bySource].map(([source, views]) => ({ source, views })).sort((a, b) => b.views - a.views).slice(0, 3) }));
}
