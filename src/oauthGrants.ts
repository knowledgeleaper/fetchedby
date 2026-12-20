import { createHash, randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { hashToken } from './auth.ts';

export const ACCESS_TOKEN_SECONDS = 3600;
const CODE_MS = 10 * 60_000;
const REFRESH_MS = 90 * 86_400_000;

// tracking: the person also let this app change what FetchedBy tracks on their sites
export interface CodeRequest { clientId: string; userId: number; redirectUri: string; codeChallenge: string; tracking: boolean }
export interface IssuedTokens { accessToken: string; refreshToken: string; userId: number }
export interface Grant { userId: number; clientId: string; tracking: boolean }

const secret = (prefix: string) => `${prefix}_${randomBytes(32).toString('base64url')}`;
const s256 = (verifier: string) => createHash('sha256').update(verifier).digest('base64url');
const later = (ms: number) => new Date(Date.now() + ms).toISOString();

// Codes and tokens are stored only as hashes; a refresh token is replaced each time it's used
export class OAuthGrants {
  db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS oauth_codes (code_hash TEXT PRIMARY KEY, client_id TEXT NOT NULL, user_id INTEGER NOT NULL,
               redirect_uri TEXT NOT NULL, code_challenge TEXT NOT NULL, expires_at TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS oauth_tokens (access_hash TEXT PRIMARY KEY, refresh_hash TEXT UNIQUE NOT NULL, client_id TEXT NOT NULL,
               user_id INTEGER NOT NULL, access_expires_at TEXT NOT NULL, refresh_expires_at TEXT NOT NULL, created_at TEXT NOT NULL);
             CREATE INDEX IF NOT EXISTS oauth_tokens_user ON oauth_tokens (user_id)`);
    // Connections made before the tracking permission existed stay read-only
    for (const table of ['oauth_codes', 'oauth_tokens']) {
      const columns = (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>).map((c) => c.name);
      if (!columns.includes('tracking')) db.exec(`ALTER TABLE ${table} ADD COLUMN tracking INTEGER NOT NULL DEFAULT 0`);
    }
  }

  issueCode(r: CodeRequest): string {
    const code = secret('fbcode');
    this.db.prepare('INSERT INTO oauth_codes (code_hash, client_id, user_id, redirect_uri, code_challenge, expires_at, tracking) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(hashToken(code), r.clientId, r.userId, r.redirectUri, r.codeChallenge, later(CODE_MS), r.tracking ? 1 : 0);
    return code;
  }

  // A code works once, for the client and redirect it was issued to, with the verifier matching its challenge
  redeemCode(code: string, clientId: string, redirectUri: string, verifier: string): IssuedTokens | null {
    const hash = hashToken(code);
    const row = this.db.prepare('SELECT * FROM oauth_codes WHERE code_hash = ?').get(hash) as
      { client_id: string; user_id: number; redirect_uri: string; code_challenge: string; expires_at: string; tracking: number } | undefined;
    this.db.prepare('DELETE FROM oauth_codes WHERE code_hash = ? OR expires_at < ?').run(hash, new Date().toISOString());
    if (!row || row.expires_at < new Date().toISOString() || row.client_id !== clientId || row.redirect_uri !== redirectUri) return null;
    if (!verifier || s256(verifier) !== row.code_challenge) return null;
    return this.issueTokens(clientId, row.user_id, row.tracking === 1);
  }

  refresh(refreshToken: string, clientId: string): IssuedTokens | null {
    const row = this.db.prepare('SELECT client_id, user_id, refresh_expires_at, tracking FROM oauth_tokens WHERE refresh_hash = ?').get(hashToken(refreshToken)) as
      { client_id: string; user_id: number; refresh_expires_at: string; tracking: number } | undefined;
    if (!row || row.client_id !== clientId || row.refresh_expires_at < new Date().toISOString()) return null;
    this.db.prepare('DELETE FROM oauth_tokens WHERE refresh_hash = ?').run(hashToken(refreshToken));
    return this.issueTokens(clientId, row.user_id, row.tracking === 1);
  }

  userFor(accessToken: string): number | undefined {
    return this.grantFor(accessToken)?.userId;
  }

  grantFor(accessToken: string): Grant | undefined {
    const row = this.db.prepare('SELECT user_id, client_id, access_expires_at, tracking FROM oauth_tokens WHERE access_hash = ?').get(hashToken(accessToken)) as
      { user_id: number; client_id: string; access_expires_at: string; tracking: number } | undefined;
    return row && row.access_expires_at > new Date().toISOString() ? { userId: row.user_id, clientId: row.client_id, tracking: row.tracking === 1 } : undefined;
  }

  revokeAll(userId: number): number {
    return Number(this.db.prepare('DELETE FROM oauth_tokens WHERE user_id = ?').run(userId).changes);
  }

  private issueTokens(clientId: string, userId: number, tracking: boolean): IssuedTokens {
    const accessToken = secret('fbat');
    const refreshToken = secret('fbrt');
    this.db.prepare(`INSERT INTO oauth_tokens (access_hash, refresh_hash, client_id, user_id, access_expires_at, refresh_expires_at, created_at, tracking)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(hashToken(accessToken), hashToken(refreshToken), clientId, userId, later(ACCESS_TOKEN_SECONDS * 1000), later(REFRESH_MS), new Date().toISOString(), tracking ? 1 : 0);
    return { accessToken, refreshToken, userId };
  }
}

const stores = new WeakMap<DatabaseSync, OAuthGrants>();
export function oauthGrantsFor(db: DatabaseSync): OAuthGrants {
  let found = stores.get(db);
  if (!found) stores.set(db, (found = new OAuthGrants(db)));
  return found;
}
