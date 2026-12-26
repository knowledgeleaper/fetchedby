import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CheckGoal } from './checkGoal.ts';

export interface CheckWatch {
  token: string; url: string; goal: CheckGoal; email: string;
  askedAt: string; confirmedAt: string | null; lastScore: number | null; lastCheckedAt: string | null;
}
export type WatchRequest = { kind: 'new' | 'resend'; watch: CheckWatch } | { kind: 'watching' | 'recently_asked' | 'too_many' };

// Stops one address being used to point weekly checks at a long list of sites
export const MAX_PER_EMAIL = 5;
const RESEND_AFTER_MS = 3_600_000;

const COLUMNS = 'token, url, goal, email, asked_at AS askedAt, confirmed_at AS confirmedAt, last_score AS lastScore, last_checked_at AS lastCheckedAt';

export class CheckWatches {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS check_watches (
      token TEXT PRIMARY KEY,
      url TEXT NOT NULL,
      goal TEXT NOT NULL,
      email TEXT NOT NULL COLLATE NOCASE,
      asked_at TEXT NOT NULL,
      confirmed_at TEXT,
      last_score REAL,
      last_checked_at TEXT,
      UNIQUE (url, goal, email))`);
  }

  byToken(token: string): CheckWatch | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM check_watches WHERE token = ?`).get(token) as CheckWatch | undefined;
  }

  request(url: string, goal: CheckGoal, email: string, now = new Date()): WatchRequest {
    const existing = this.db.prepare(`SELECT ${COLUMNS} FROM check_watches WHERE url = ? AND goal = ? AND email = ?`).get(url, goal, email) as CheckWatch | undefined;
    if (existing?.confirmedAt) return { kind: 'watching' };
    if (existing) {
      if (now.getTime() - Date.parse(existing.askedAt) < RESEND_AFTER_MS) return { kind: 'recently_asked' };
      this.db.prepare('UPDATE check_watches SET asked_at = ? WHERE token = ?').run(now.toISOString(), existing.token);
      return { kind: 'resend', watch: this.byToken(existing.token)! };
    }
    const count = (this.db.prepare('SELECT COUNT(*) AS n FROM check_watches WHERE email = ?').get(email) as { n: number }).n;
    if (count >= MAX_PER_EMAIL) return { kind: 'too_many' };
    const token = randomBytes(24).toString('base64url');
    this.db.prepare('INSERT INTO check_watches (token, url, goal, email, asked_at) VALUES (?, ?, ?, ?, ?)').run(token, url, goal, email, now.toISOString());
    return { kind: 'new', watch: this.byToken(token)! };
  }

  confirm(token: string, score: number, now = new Date()): void {
    const at = now.toISOString();
    this.db.prepare('UPDATE check_watches SET confirmed_at = COALESCE(confirmed_at, ?), last_score = ?, last_checked_at = ? WHERE token = ?').run(at, score, at, token);
  }

  due(checkedBefore: string, limit = 50): CheckWatch[] {
    return this.db.prepare(`SELECT ${COLUMNS} FROM check_watches WHERE confirmed_at IS NOT NULL AND last_checked_at < ? ORDER BY last_checked_at LIMIT ?`).all(checkedBefore, limit) as unknown as CheckWatch[];
  }

  recordCheck(token: string, score: number, now = new Date()): void {
    this.db.prepare('UPDATE check_watches SET last_score = ?, last_checked_at = ? WHERE token = ?').run(score, now.toISOString(), token);
  }

  remove(token: string): boolean {
    return Number(this.db.prepare('DELETE FROM check_watches WHERE token = ?').run(token).changes) > 0;
  }
}

const watches = new WeakMap<DatabaseSync, CheckWatches>();
export const checkWatchesFor = (db: DatabaseSync) => watches.get(db) ?? watches.set(db, new CheckWatches(db)).get(db)!;
