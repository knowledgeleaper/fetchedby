import type { DatabaseSync } from 'node:sqlite';

// One row per click ID sent, so a click is reported to the ad network once however many runs see it
export class AdConversionLog {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS ad_conversions (
      network TEXT NOT NULL,
      click_id TEXT NOT NULL,
      site_id TEXT NOT NULL,
      session_id TEXT NOT NULL,
      event TEXT NOT NULL,
      clicked_at TEXT NOT NULL,
      sent_at TEXT NOT NULL,
      PRIMARY KEY (network, click_id))`);
  }

  sent(network: string, clickId: string): boolean {
    return Boolean(this.db.prepare('SELECT 1 FROM ad_conversions WHERE network = ? AND click_id = ?').get(network, clickId));
  }

  recent(siteId: string, limit = 15): Array<{ network: string; event: string; clickedAt: string; sentAt: string }> {
    return this.db.prepare('SELECT network, event, clicked_at AS clickedAt, sent_at AS sentAt FROM ad_conversions WHERE site_id = ? ORDER BY sent_at DESC LIMIT ?')
      .all(siteId, limit) as Array<{ network: string; event: string; clickedAt: string; sentAt: string }>;
  }

  record(row: { network: string; clickId: string; siteId: string; sessionId: string; event: string; clickedAt: string; sentAt: string }): void {
    this.db.prepare('INSERT OR IGNORE INTO ad_conversions (network, click_id, site_id, session_id, event, clicked_at, sent_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(row.network, row.clickId, row.siteId, row.sessionId, row.event, row.clickedAt, row.sentAt);
  }
}

const logs = new WeakMap<DatabaseSync, AdConversionLog>();

export function adConversionLogFor(db: DatabaseSync): AdConversionLog {
  let found = logs.get(db);
  if (!found) {
    found = new AdConversionLog(db);
    logs.set(db, found);
  }
  return found;
}
