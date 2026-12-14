import type { AnalyticsStore } from './db.ts';
import { oauthClientsFor, type OAuthClient } from './oauthClients.ts';
import type { UserRecord } from './types.ts';

export interface AuthorizeRequest { client: OAuthClient; redirectUri: string; codeChallenge: string; state: string; params: Record<string, string> }
export type AuthorizeCheck = { ok: AuthorizeRequest } | { fatal: string } | { redirectError: { uri: string; error: string; state: string } };

const PASSED_ON = ['response_type', 'client_id', 'redirect_uri', 'code_challenge', 'code_challenge_method', 'state', 'scope', 'resource'];

// Problems with the client or its redirect are shown on the page; anything else goes back to the client, as OAuth asks
export function checkAuthorize(store: AnalyticsStore, source: URLSearchParams): AuthorizeCheck {
  const client = oauthClientsFor(store.db).get(source.get('client_id') ?? '');
  if (!client) return { fatal: 'This app isn\'t registered with FetchedBy. Try connecting again from the app.' };
  const asked = source.get('redirect_uri');
  const redirectUri = asked ?? (client.redirectUris.length === 1 ? client.redirectUris[0] : '');
  if (!client.redirectUris.includes(redirectUri)) return { fatal: 'The app asked to send you somewhere it didn\'t register.' };
  const state = source.get('state') ?? '';
  if (source.get('response_type') !== 'code') return { redirectError: { uri: redirectUri, error: 'unsupported_response_type', state } };
  const codeChallenge = source.get('code_challenge') ?? '';
  if (!codeChallenge || (source.get('code_challenge_method') ?? 'plain') !== 'S256') return { redirectError: { uri: redirectUri, error: 'invalid_request', state } };
  const params = Object.fromEntries(PASSED_ON.filter((k) => source.has(k)).map((k) => [k, source.get(k)!]));
  return { ok: { client, redirectUri, codeChallenge, state, params } };
}

export function backToClient(uri: string, query: Record<string, string>): string {
  const url = new URL(uri);
  for (const [k, v] of Object.entries(query)) if (v) url.searchParams.set(k, v);
  return url.toString();
}

export interface Credentials { token: string; email: string; password: string }

// The env operator token is user 0, as everywhere else
export function userFromCredentials(store: AnalyticsStore, c: Credentials): UserRecord | { id: 0 } | null {
  const token = c.token.trim();
  if (token) {
    if (process.env.AGENTPULSE_API_TOKEN && token === process.env.AGENTPULSE_API_TOKEN) return { id: 0 };
    return store.getUserByApiToken(token);
  }
  return c.email && c.password ? store.authenticateUser(c.email, c.password) : null;
}
