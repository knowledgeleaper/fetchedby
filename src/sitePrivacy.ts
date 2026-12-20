import type { DatabaseSync } from 'node:sqlite';

export interface PrivacySetting { on: boolean; setAt?: string; setBy?: string }

// Privacy mode: page views and counts only, like the privacy-focused tools; no click detail and no ad click feedback
export class SitePrivacy {
  private readonly db: DatabaseSync;
  private readonly on = new Set<string>();

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec('CREATE TABLE IF NOT EXISTS site_privacy (site_id TEXT PRIMARY KEY, set_at TEXT NOT NULL, set_by TEXT NOT NULL)');
    for (const row of db.prepare('SELECT site_id FROM site_privacy').all() as Array<{ site_id: string }>) this.on.add(row.site_id);
  }

  // Read on every ingested event, so kept in memory
  isOn(siteId: string): boolean {
    return this.on.has(siteId);
  }

  get(siteId: string): PrivacySetting {
    const row = this.db.prepare('SELECT set_at, set_by FROM site_privacy WHERE site_id = ?').get(siteId) as { set_at: string; set_by: string } | undefined;
    return row ? { on: true, setAt: row.set_at, setBy: row.set_by } : { on: false };
  }

  set(siteId: string, on: boolean, actor: string, now = new Date()): void {
    if (!on) {
      this.db.prepare('DELETE FROM site_privacy WHERE site_id = ?').run(siteId);
      this.on.delete(siteId);
      return;
    }
    this.db.prepare('INSERT OR REPLACE INTO site_privacy (site_id, set_at, set_by) VALUES (?, ?, ?)').run(siteId, now.toISOString(), actor.slice(0, 80));
    this.on.add(siteId);
  }

  forget(siteId: string): void {
    this.on.delete(siteId);
  }
}

const stores = new WeakMap<DatabaseSync, SitePrivacy>();

export function sitePrivacyFor(db: DatabaseSync): SitePrivacy {
  let found = stores.get(db);
  if (!found) stores.set(db, (found = new SitePrivacy(db)));
  return found;
}
