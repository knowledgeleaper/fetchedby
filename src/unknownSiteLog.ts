import type { DatabaseSync } from 'node:sqlite';

export interface UnknownSiteHit { siteId: string; host: string; surface: string }

// Keeps a summary of events refused for site IDs that don't exist: a mistyped ID on a real install shows up here
// with the website it came from. Capped so junk can't grow it without bound.
const MAX_ROWS = 5000;

export class UnknownSiteLog {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS unknown_site_ingest (
      site_id TEXT NOT NULL, host TEXT NOT NULL, surface TEXT NOT NULL,
      first_seen TEXT NOT NULL, last_seen TEXT NOT NULL, events INTEGER NOT NULL,
      PRIMARY KEY (site_id, host, surface))`);
  }

  record(hit: UnknownSiteHit, count: number, at = new Date().toISOString()): void {
    const key = [hit.siteId.slice(0, 100), hit.host.slice(0, 253), hit.surface.slice(0, 20)];
    const updated = this.db.prepare('UPDATE unknown_site_ingest SET last_seen = ?, events = events + ? WHERE site_id = ? AND host = ? AND surface = ?').run(at, count, ...key);
    if (updated.changes) return;
    const rows = (this.db.prepare('SELECT COUNT(*) AS n FROM unknown_site_ingest').get() as { n: number }).n;
    if (rows >= MAX_ROWS) return;
    this.db.prepare('INSERT INTO unknown_site_ingest (site_id, host, surface, first_seen, last_seen, events) VALUES (?, ?, ?, ?, ?, ?)').run(...key, at, at, count);
  }
}

const logs = new WeakMap<DatabaseSync, UnknownSiteLog>();
export const unknownSiteLogFor = (db: DatabaseSync) => logs.get(db) ?? logs.set(db, new UnknownSiteLog(db)).get(db)!;
