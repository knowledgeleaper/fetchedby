import type { IncomingMessage } from 'node:http';
import type { AnalyticsStore } from './db.ts';
import { normaliseSiteId } from './siteIds.ts';
import type { IngestPayload } from './types.ts';
import { unknownSiteLogFor } from './unknownSiteLog.ts';

export interface SortedItems { known: IngestPayload[]; unknownIds: string[] }

function requestHost(req: IncomingMessage): string {
  for (const name of ['origin', 'referer']) {
    const value = req.headers[name];
    if (typeof value !== 'string') continue;
    try {
      return new URL(value).host;
    } catch {
      continue;
    }
  }
  return '';
}

// Events only count for sites that exist; a site ID differing only in case or spaces is matched. The rest are refused
// and summarised in the unknown-site log.
export function sortBySiteExistence(store: AnalyticsStore, items: IngestPayload[], req: IncomingMessage): SortedItems {
  const known: IngestPayload[] = [];
  const refused = new Map<string, { siteId: string; host: string; surface: string; count: number }>();
  const exists = new Map<string, boolean>();
  for (const item of items) {
    const siteId = item.siteId === undefined ? 'default' : normaliseSiteId(item.siteId);
    if (!exists.has(siteId)) exists.set(siteId, siteId !== '' && Boolean(store.getSite(siteId)));
    if (exists.get(siteId)) {
      known.push({ ...item, siteId });
      continue;
    }
    const host = (typeof item.pageHost === 'string' && item.pageHost) || requestHost(req) || '(none)';
    const surface = typeof item.surface === 'string' ? item.surface : 'unknown';
    const key = `${siteId}\n${host}\n${surface}`;
    const entry = refused.get(key) ?? { siteId: siteId || '(blank)', host, surface, count: 0 };
    entry.count++;
    refused.set(key, entry);
  }
  const log = unknownSiteLogFor(store.db);
  for (const { count, ...hit } of refused.values()) log.record(hit, count);
  return { known, unknownIds: [...new Set([...refused.values()].map((r) => r.siteId))] };
}
