import type { DatabaseSync } from 'node:sqlite';
import { FREE_HISTORY_DAYS, FREE_PLAN } from './freePlan.ts';

// What people did is kept for a fixed time; what agents and crawlers did is kept while the account exists
export const PEOPLE_RETENTION_MONTHS = 25;
const PEOPLE = "('human', 'unconfirmed_browser')";
const BATCH = 5_000;
const DAY_MS = 86_400_000;

export function peopleCutoff(now = new Date()): string {
  const cutoff = new Date(now);
  cutoff.setUTCMonth(cutoff.getUTCMonth() - PEOPLE_RETENTION_MONTHS);
  return cutoff.toISOString();
}

export function pruneOldPeopleData(db: DatabaseSync, now = new Date()): number {
  const cutoff = peopleCutoff(now);
  let removed = 0;
  const sites = db.prepare('SELECT site_id FROM sites').all() as Array<{ site_id: string }>;
  // Small batches keep each write short, so ingest isn't held up
  const batch = db.prepare(`DELETE FROM events WHERE id IN (SELECT id FROM events WHERE site_id = ? AND actor_type IN ${PEOPLE} AND timestamp < ? LIMIT ${BATCH})`);
  for (const { site_id } of sites) {
    for (let n = BATCH; n === BATCH; removed += n) n = Number(batch.run(site_id, cutoff).changes);
  }
  const hasConversions = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'ad_conversions'").get();
  if (hasConversions) removed += Number(db.prepare('DELETE FROM ad_conversions WHERE clicked_at < ?').run(cutoff).changes);
  return removed;
}

// Free sites keep a rolling window of everything, which is what keeps the free plan nearly free to run
export function pruneFreePlanHistory(db: DatabaseSync, now = new Date()): number {
  const cutoff = new Date(now.getTime() - FREE_HISTORY_DAYS * DAY_MS).toISOString();
  const sites = db.prepare('SELECT site_id FROM subscriptions WHERE plan = ?').all(FREE_PLAN) as Array<{ site_id: string }>;
  const batch = db.prepare(`DELETE FROM events WHERE id IN (SELECT id FROM events WHERE site_id = ? AND timestamp < ? LIMIT ${BATCH})`);
  let removed = 0;
  for (const { site_id } of sites) {
    for (let n = BATCH; n === BATCH; removed += n) n = Number(batch.run(site_id, cutoff).changes);
  }
  return removed;
}

export function scheduleRetention(db: DatabaseSync): string {
  const run = () => {
    try {
      const removed = pruneOldPeopleData(db) + pruneFreePlanHistory(db);
      if (removed) console.log(JSON.stringify({ event: 'retention_pruned', removed }));
    } catch (err) {
      console.error(JSON.stringify({ event: 'retention_failed', error: err instanceof Error ? err.message : String(err) }));
    }
  };
  setTimeout(run, 60_000).unref();
  setInterval(run, DAY_MS).unref();
  return `people's visits kept ${PEOPLE_RETENTION_MONTHS} months; free sites keep ${FREE_HISTORY_DAYS} days`;
}
