import type { DatabaseSync } from 'node:sqlite';

export type CheckOutcome = 'checked' | 'cached' | 'busy' | 'invalid';

export interface CheckLogEntry {
  host: string;
  path?: string;
  tone?: string;
  score?: number;
  builtWith?: string;
  outcome: CheckOutcome;
  via: 'page' | 'api' | 'dashboard';
  campaign?: string | null;
  goal?: 'in' | 'out';
}

const ADDED_COLUMNS = ['path TEXT', 'outcome TEXT', 'via TEXT', 'campaign TEXT', 'score INTEGER', 'goal TEXT'];

// Keeps the address checked, the outcome and the ad or page that led there, not who asked
export class AiCheckLog {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec('CREATE TABLE IF NOT EXISTS ai_checks (id INTEGER PRIMARY KEY, host TEXT NOT NULL, tone TEXT NOT NULL, built_with TEXT, checked_at TEXT NOT NULL)');
    const have = new Set((db.prepare('PRAGMA table_info(ai_checks)').all() as { name: string }[]).map((c) => c.name));
    for (const column of ADDED_COLUMNS) if (!have.has(column.split(' ')[0])) db.exec(`ALTER TABLE ai_checks ADD COLUMN ${column}`);
  }

  record(entry: CheckLogEntry, at = new Date()): void {
    this.db.prepare('INSERT INTO ai_checks (host, path, tone, built_with, outcome, via, campaign, score, goal, checked_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
      entry.host.slice(0, 253), (entry.path ?? '').slice(0, 200) || null, entry.tone ?? '', entry.builtWith || null,
      entry.outcome, entry.via, entry.campaign?.slice(0, 100) || null, entry.score ?? null, entry.goal ?? null, at.toISOString());
  }
}

const logs = new WeakMap<DatabaseSync, AiCheckLog>();
export const aiCheckLogFor = (db: DatabaseSync) => logs.get(db) ?? logs.set(db, new AiCheckLog(db)).get(db)!;
