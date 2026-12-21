import type { DatabaseSync } from 'node:sqlite';

export interface QuietTrial { siteId: string; name: string; domain: string | null; createdAt: string }

// One install reminder per site, ever
export class InstallNudgeLog {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS install_nudges (
      site_id TEXT PRIMARY KEY REFERENCES sites(site_id) ON DELETE CASCADE,
      sent_at TEXT NOT NULL,
      recipients INTEGER NOT NULL)`);
  }

  // Trials still running, created inside the window, that have never recorded an event and haven't been reminded
  quietTrials(createdFrom: string, createdTo: string, now: string): QuietTrial[] {
    return this.db.prepare(`SELECT t.site_id AS siteId, COALESCE(t.name, t.site_id) AS name, t.domain, t.created_at AS createdAt
      FROM sites t JOIN subscriptions s ON s.site_id = t.site_id
      WHERE s.plan = 'trial' AND s.paid_until > ? AND t.created_at >= ? AND t.created_at <= ?
        AND NOT EXISTS (SELECT 1 FROM events e WHERE e.site_id = t.site_id)
        AND NOT EXISTS (SELECT 1 FROM install_nudges n WHERE n.site_id = t.site_id)
      ORDER BY t.created_at`).all(now, createdFrom, createdTo) as unknown as QuietTrial[];
  }

  record(siteId: string, recipients: number, at: string): void {
    this.db.prepare('INSERT OR IGNORE INTO install_nudges (site_id, sent_at, recipients) VALUES (?, ?, ?)').run(siteId, at, recipients);
  }
}

const logs = new WeakMap<DatabaseSync, InstallNudgeLog>();
export const installNudgeLogFor = (db: DatabaseSync) => logs.get(db) ?? logs.set(db, new InstallNudgeLog(db)).get(db)!;
