import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export interface OAuthClient { clientId: string; name: string; redirectUris: string[] }

// Claude.ai, ChatGPT and local tools register themselves (RFC 7591); none gets a secret, since PKCE protects the code
export class OAuthClients {
  db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS oauth_clients (client_id TEXT PRIMARY KEY, name TEXT NOT NULL, redirect_uris TEXT NOT NULL, created_at TEXT NOT NULL)`);
  }

  register(name: string, redirectUris: string[]): OAuthClient {
    const clientId = `fbc_${randomBytes(16).toString('hex')}`;
    this.db.prepare('INSERT INTO oauth_clients (client_id, name, redirect_uris, created_at) VALUES (?, ?, ?, ?)')
      .run(clientId, name, JSON.stringify(redirectUris), new Date().toISOString());
    return { clientId, name, redirectUris };
  }

  get(clientId: string): OAuthClient | undefined {
    const row = this.db.prepare('SELECT client_id, name, redirect_uris FROM oauth_clients WHERE client_id = ?').get(clientId) as
      { client_id: string; name: string; redirect_uris: string } | undefined;
    return row ? { clientId: row.client_id, name: row.name, redirectUris: JSON.parse(row.redirect_uris) as string[] } : undefined;
  }
}

const stores = new WeakMap<DatabaseSync, OAuthClients>();
export function oauthClientsFor(db: DatabaseSync): OAuthClients {
  let found = stores.get(db);
  if (!found) stores.set(db, (found = new OAuthClients(db)));
  return found;
}
