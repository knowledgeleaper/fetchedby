import type { IncomingMessage, ServerResponse } from 'node:http';
import { renderAccountSetupPage } from './accountSetupPage.ts';
import type { AnalyticsStore } from './db.ts';
import type { PublicPageLinks } from './publicPage.ts';
import { fromOwnPage } from './sameOriginJson.ts';
import { needsPassword, setFirstPassword, signInWithToken } from './tokenSignIn.ts';
import type { AuthContext } from './types.ts';

export interface TokenSignInIo {
  store: AnalyticsStore;
  auth: AuthContext | null;
  links: PublicPageLinks;
  readBody: () => Promise<string>;
  sessionCookie: (userId: number) => string;
}

export const SETUP_PATH = '/account/setup';

function send(res: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(JSON.stringify(body));
}

async function jsonBody(io: TokenSignInIo): Promise<Record<string, unknown> | null> {
  try {
    const parsed = JSON.parse((await io.readBody()) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

// Answers token sign-in and first-password setup, returning true, or false for any other path
export async function tokenSignInRoute(io: TokenSignInIo, req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> {
  if (req.method === 'POST' && pathname === '/api/auth/token') {
    const body = await jsonBody(io);
    if (!body || !fromOwnPage(req)) {
      send(res, 400, { error: 'Send JSON: {"token":"…"}' });
      return true;
    }
    const outcome = signInWithToken(io.store, String(body.token ?? ''));
    if ('error' in outcome) {
      send(res, outcome.status, { error: outcome.error });
      return true;
    }
    send(res, 200, { next: SETUP_PATH }, { 'set-cookie': io.sessionCookie(outcome.userId) });
    return true;
  }

  if (req.method === 'GET' && pathname === SETUP_PATH) {
    if (io.auth?.via !== 'session') {
      res.writeHead(302, { location: '/login' });
      res.end();
      return true;
    }
    if (!needsPassword(io.auth.user.email)) {
      res.writeHead(302, { location: '/' });
      res.end();
      return true;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(renderAccountSetupPage(io.links));
    return true;
  }

  if (req.method === 'POST' && pathname === '/api/account/setup') {
    if (io.auth?.via !== 'session' || !fromOwnPage(req)) {
      send(res, 403, { error: 'Sign in with your API token first' });
      return true;
    }
    const body = await jsonBody(io);
    const outcome = setFirstPassword(io.store, io.auth.user.id, String(body?.email ?? ''), String(body?.password ?? ''));
    send(res, 'error' in outcome ? 400 : 200, outcome);
    return true;
  }
  return false;
}
