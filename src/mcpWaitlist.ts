import type { DatabaseSync } from 'node:sqlite';

export interface WaitlistEntry {
  email: string;
  server: string;
  note: string;
  campaign: string | null;
}

// People who asked for MCP analytics before it exists; one row per email, the latest answers win
export class McpWaitlist {
  db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS mcp_waitlist (email TEXT PRIMARY KEY, server TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
               campaign TEXT, joined_at TEXT NOT NULL, updated_at TEXT NOT NULL)`);
  }

  join(entry: WaitlistEntry): void {
    const now = new Date().toISOString();
    this.db.prepare(`INSERT INTO mcp_waitlist (email, server, note, campaign, joined_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(email) DO UPDATE SET server = excluded.server, note = excluded.note, updated_at = excluded.updated_at`)
      .run(entry.email, entry.server, entry.note, entry.campaign, now, now);
  }

  count(): number {
    return Number((this.db.prepare('SELECT count(*) AS n FROM mcp_waitlist').get() as { n: number }).n);
  }
}

const lists = new WeakMap<DatabaseSync, McpWaitlist>();
export function mcpWaitlistFor(db: DatabaseSync): McpWaitlist {
  let found = lists.get(db);
  if (!found) lists.set(db, (found = new McpWaitlist(db)));
  return found;
}
