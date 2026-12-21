import type { DatabaseSync } from 'node:sqlite';

// Keeps the address checked and the outcome, not who asked
export class AiCheckLog {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec('CREATE TABLE IF NOT EXISTS ai_checks (id INTEGER PRIMARY KEY, host TEXT NOT NULL, tone TEXT NOT NULL, built_with TEXT, checked_at TEXT NOT NULL)');
  }

  record(host: string, tone: string, builtWith: string, at = new Date()): void {
    this.db.prepare('INSERT INTO ai_checks (host, tone, built_with, checked_at) VALUES (?, ?, ?, ?)').run(host, tone, builtWith || null, at.toISOString());
  }
}

const logs = new WeakMap<DatabaseSync, AiCheckLog>();
export const aiCheckLogFor = (db: DatabaseSync) => logs.get(db) ?? logs.set(db, new AiCheckLog(db)).get(db)!;
