import type { DatabaseSync } from 'node:sqlite';
import type { AiCheckAdvice } from './aiCheckAdvice.ts';

export interface SiteAiCheck { siteId: string; url: string; checkedAt: string; advice: AiCheckAdvice }

// The latest AI check of each customer site, so the dashboard shows it without re-running it on every visit
export class SiteAiChecks {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec('CREATE TABLE IF NOT EXISTS site_ai_checks (site_id TEXT PRIMARY KEY, url TEXT NOT NULL, checked_at TEXT NOT NULL, advice_json TEXT NOT NULL)');
  }

  latest(siteId: string): SiteAiCheck | null {
    const row = this.db.prepare('SELECT url, checked_at, advice_json FROM site_ai_checks WHERE site_id = ?').get(siteId) as
      { url: string; checked_at: string; advice_json: string } | undefined;
    return row ? { siteId, url: row.url, checkedAt: row.checked_at, advice: JSON.parse(row.advice_json) } : null;
  }

  save(check: SiteAiCheck): void {
    this.db.prepare(`INSERT INTO site_ai_checks (site_id, url, checked_at, advice_json) VALUES (?, ?, ?, ?)
      ON CONFLICT(site_id) DO UPDATE SET url = excluded.url, checked_at = excluded.checked_at, advice_json = excluded.advice_json`)
      .run(check.siteId, check.url, check.checkedAt, JSON.stringify(check.advice));
  }
}

const stores = new WeakMap<DatabaseSync, SiteAiChecks>();
export const siteAiChecksFor = (db: DatabaseSync) => stores.get(db) ?? stores.set(db, new SiteAiChecks(db)).get(db)!;
