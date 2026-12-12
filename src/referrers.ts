import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export interface Referrer { code: string; name: string; email: string; statsToken: string; createdAt: string; active: boolean }

const COLUMNS = 'code, name, email, stats_token AS statsToken, created_at AS createdAt, active';
const toReferrer = (r: Record<string, unknown> | undefined): Referrer | undefined =>
  r ? { code: String(r.code), name: String(r.name), email: String(r.email), statsToken: String(r.statsToken), createdAt: String(r.createdAt), active: Number(r.active) === 1 } : undefined;

export class Referrers {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS referrers (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE,
      stats_token TEXT NOT NULL UNIQUE,
      created_at TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1);
    CREATE TABLE IF NOT EXISTS referral_clicks (
      code TEXT NOT NULL REFERENCES referrers(code) ON DELETE CASCADE,
      day TEXT NOT NULL,
      clicks INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (code, day))`);
  }

  add(code: string, name: string, email: string, now = new Date()): Referrer {
    const statsToken = randomBytes(18).toString('base64url');
    this.db.prepare('INSERT INTO referrers (code, name, email, stats_token, created_at) VALUES (?, ?, ?, ?, ?)').run(code, name, email, statsToken, now.toISOString());
    return this.byCode(code)!;
  }

  byCode(code: string): Referrer | undefined {
    return toReferrer(this.db.prepare(`SELECT ${COLUMNS} FROM referrers WHERE code = ?`).get(code) as Record<string, unknown> | undefined);
  }

  active(code: string): Referrer | undefined {
    const r = this.byCode(code);
    return r?.active ? r : undefined;
  }

  byStatsToken(token: string): Referrer | undefined {
    return toReferrer(this.db.prepare(`SELECT ${COLUMNS} FROM referrers WHERE stats_token = ?`).get(token) as Record<string, unknown> | undefined);
  }

  list(): Referrer[] {
    return (this.db.prepare(`SELECT ${COLUMNS} FROM referrers ORDER BY code`).all() as Array<Record<string, unknown>>).map((r) => toReferrer(r)!);
  }

  setActive(code: string, active: boolean): boolean {
    return Number(this.db.prepare('UPDATE referrers SET active = ? WHERE code = ?').run(active ? 1 : 0, code).changes) > 0;
  }

  click(code: string, now = new Date()): void {
    this.db.prepare(`INSERT INTO referral_clicks (code, day, clicks) VALUES (?, ?, 1)
      ON CONFLICT(code, day) DO UPDATE SET clicks = clicks + 1`).run(code, now.toISOString().slice(0, 10));
  }

  clicks(code: string): number {
    return Number((this.db.prepare('SELECT COALESCE(SUM(clicks), 0) AS n FROM referral_clicks WHERE code = ?').get(code) as { n: number }).n);
  }
}

const stores = new WeakMap<DatabaseSync, Referrers>();

export function referrersFor(db: DatabaseSync): Referrers {
  let found = stores.get(db);
  if (!found) {
    found = new Referrers(db);
    stores.set(db, found);
  }
  return found;
}
