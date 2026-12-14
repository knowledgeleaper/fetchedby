import type { DatabaseSync } from 'node:sqlite';

export type AppStep = 'registered' | 'consent_shown' | 'approved' | 'cancelled' | 'token_issued' | 'refreshed' | 'mcp_initialize' | 'tool_call';

// One row per step an OAuth app takes; never tokens, credentials or what was asked
export class AppActivity {
  db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS app_activity (id INTEGER PRIMARY KEY, client_id TEXT NOT NULL, step TEXT NOT NULL,
               user_id INTEGER, detail TEXT, at TEXT NOT NULL);
             CREATE INDEX IF NOT EXISTS app_activity_client ON app_activity (client_id, at)`);
  }

  note(clientId: string, step: AppStep, opts: { userId?: number; detail?: string } = {}): void {
    this.db.prepare('INSERT INTO app_activity (client_id, step, user_id, detail, at) VALUES (?, ?, ?, ?, ?)')
      .run(clientId, step, opts.userId ?? null, opts.detail?.slice(0, 200) ?? null, new Date().toISOString());
  }

  // Reads the JSON-RPC body the MCP endpoint already answered, to log which tools an app used
  noteMcpCalls(clientId: string, userId: number, rawBody: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawBody);
    } catch {
      return;
    }
    for (const m of (Array.isArray(parsed) ? parsed : [parsed]) as { method?: unknown; params?: { name?: unknown } }[]) {
      if (m?.method === 'initialize') this.note(clientId, 'mcp_initialize', { userId });
      if (m?.method === 'tools/call') this.note(clientId, 'tool_call', { userId, detail: String(m.params?.name ?? '') });
    }
  }
}

const stores = new WeakMap<DatabaseSync, AppActivity>();
export function appActivityFor(db: DatabaseSync): AppActivity {
  let found = stores.get(db);
  if (!found) stores.set(db, (found = new AppActivity(db)));
  return found;
}
