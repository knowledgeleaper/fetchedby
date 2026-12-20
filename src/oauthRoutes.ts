import type { IncomingMessage, ServerResponse } from 'node:http';
import { appActivityFor } from './appActivity.ts';
import { notifyAppConnected } from './appConnectedNotice.ts';
import { AttemptLimiter } from './attemptLimiter.ts';
import type { AnalyticsStore } from './db.ts';
import { backToClient, checkAuthorize, userFromCredentials, type AuthorizeRequest } from './oauthAuthorize.ts';
import { oauthClientsFor } from './oauthClients.ts';
import { renderConsentPage } from './oauthConsentPage.ts';
import { ACCESS_TOKEN_SECONDS, oauthGrantsFor, type IssuedTokens } from './oauthGrants.ts';
import { authorizationServer, OAUTH_SCOPE, protectedResource } from './oauthMetadata.ts';
import { lookupNetwork } from './networkLookup.ts';
import type { PublicPageLinks } from './publicPage.ts';
import type { UserRecord } from './types.ts';

export interface OAuthRouteIo {
  store: AnalyticsStore;
  publicUrl: string;
  links: PublicPageLinks;
  // Someone already signed in to the dashboard only has to press Allow
  signedIn: UserRecord | null;
  clientIp: string;
  // Pageview tag for the approval page; never carries the authorize query (state, PKCE challenge)
  trackerTags: () => string;
  readBody: () => Promise<string>;
}

const failedSignIns = new AttemptLimiter(10, 15 * 60_000);
const registrations = new AttemptLimiter(30, 60 * 60_000);
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, content-type, mcp-protocol-version', 'access-control-allow-methods': 'GET, POST, OPTIONS' };

function json(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...CORS });
  res.end(JSON.stringify(body));
}

function html(res: ServerResponse, status: number, body: string): void {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY' });
  res.end(body);
}

function redirect(res: ServerResponse, location: string): void {
  res.writeHead(302, { location, 'cache-control': 'no-store' });
  res.end();
}

async function readParams(io: OAuthRouteIo, req: IncomingMessage): Promise<URLSearchParams> {
  const raw = await io.readBody();
  if (!String(req.headers['content-type'] ?? '').includes('json')) return new URLSearchParams(raw);
  try {
    return new URLSearchParams(Object.entries(JSON.parse(raw || '{}') as Record<string, unknown>).map(([k, v]) => [k, String(v)]));
  } catch {
    return new URLSearchParams();
  }
}

const allowedRedirect = (uri: unknown) => {
  try {
    const url = new URL(String(uri));
    return url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname));
  } catch {
    return false;
  }
};

async function register(io: OAuthRouteIo, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (registrations.blocked(io.clientIp)) return json(res, 429, { error: 'slow_down', error_description: 'Too many registrations; try again later.' });
  let body: { client_name?: unknown; redirect_uris?: unknown };
  try {
    body = JSON.parse((await io.readBody()) || '{}');
  } catch {
    return json(res, 400, { error: 'invalid_client_metadata', error_description: 'Body must be JSON' });
  }
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris : [];
  if (!uris.length || uris.length > 10 || !uris.every(allowedRedirect)) {
    return json(res, 400, { error: 'invalid_redirect_uri', error_description: 'redirect_uris must be https, or http on localhost' });
  }
  registrations.note(io.clientIp);
  const name = String(body.client_name ?? 'An app').replace(/[\u0000-\u001f]/g, '').slice(0, 80) || 'An app';
  const client = oauthClientsFor(io.store.db).register(name, uris.map(String));
  const network = lookupNetwork(io.clientIp)?.network;
  appActivityFor(io.store.db).note(client.clientId, 'registered', { detail: [String(req.headers['user-agent'] ?? 'no user agent'), network].filter(Boolean).join(' · ') });
  json(res, 201, {
    client_id: client.clientId, client_name: client.name, redirect_uris: client.redirectUris, client_id_issued_at: Math.floor(Date.now() / 1000),
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none',
  });
}

function consent(io: OAuthRouteIo, res: ServerResponse, request: AuthorizeRequest, status = 200, error?: string): void {
  html(res, status, renderConsentPage({
    clientName: request.client.name, redirectHost: new URL(request.redirectUri).host, params: request.params,
    signedInAs: io.signedIn?.email, error, links: io.links, trackerTags: io.trackerTags(),
  }));
}

// Browsers send Origin: null under some referrer policies, so their own Sec-Fetch-Site verdict counts too
function fromOwnPage(req: IncomingMessage, publicUrl: string): boolean {
  const site = req.headers['sec-fetch-site'];
  if (site) return site === 'same-origin' || site === 'none';
  const origin = req.headers.origin;
  return !origin || origin === new URL(publicUrl).origin;
}

async function authorize(io: OAuthRouteIo, req: IncomingMessage, res: ServerResponse, url: URL): Promise<void> {
  const form = req.method === 'POST' ? await readParams(io, req) : url.searchParams;
  const check = checkAuthorize(io.store, form);
  if ('fatal' in check) return html(res, 400, `<!doctype html><title>FetchedBy</title><p>${check.fatal}</p>`);
  if ('redirectError' in check) return redirect(res, backToClient(check.redirectError.uri, { error: check.redirectError.error, state: check.redirectError.state }));
  const request = check.ok;
  const activity = appActivityFor(io.store.db);
  if (req.method !== 'POST') {
    activity.note(request.client.clientId, 'consent_shown', { userId: io.signedIn?.id });
    return consent(io, res, request);
  }
  // Belt and braces with the SameSite session cookie: only this site's own page can approve
  if (!fromOwnPage(req, io.publicUrl)) return html(res, 403, '<!doctype html><title>FetchedBy</title><p>Approve the connection from the FetchedBy page itself.</p>');
  if (form.get('decision') !== 'allow') {
    activity.note(request.client.clientId, 'cancelled', { userId: io.signedIn?.id });
    return redirect(res, backToClient(request.redirectUri, { error: 'access_denied', state: request.state }));
  }

  if (failedSignIns.blocked(io.clientIp)) return consent(io, res, request, 429, 'Too many tries. Wait 15 minutes and try again.');
  const user = io.signedIn ?? userFromCredentials(io.store, { token: form.get('token') ?? '', email: form.get('email') ?? '', password: form.get('password') ?? '' });
  if (!user) {
    failedSignIns.note(io.clientIp);
    return consent(io, res, request, 401, 'That token, or email and password, didn\'t match an account.');
  }
  const tracking = form.get('tracking') === 'yes';
  activity.note(request.client.clientId, 'approved', { userId: user.id, detail: tracking ? 'can change tracking' : undefined });
  const code = oauthGrantsFor(io.store.db).issueCode({ clientId: request.client.clientId, userId: user.id, redirectUri: request.redirectUri, codeChallenge: request.codeChallenge, tracking });
  redirect(res, backToClient(request.redirectUri, { code, state: request.state }));
}

async function token(io: OAuthRouteIo, req: IncomingMessage, res: ServerResponse): Promise<void> {
  const p = await readParams(io, req);
  const grants = oauthGrantsFor(io.store.db);
  const clientId = p.get('client_id') ?? '';
  let issued: IssuedTokens | null = null;
  if (p.get('grant_type') === 'authorization_code') issued = grants.redeemCode(p.get('code') ?? '', clientId, p.get('redirect_uri') ?? '', p.get('code_verifier') ?? '');
  else if (p.get('grant_type') === 'refresh_token') issued = grants.refresh(p.get('refresh_token') ?? '', clientId);
  else return json(res, 400, { error: 'unsupported_grant_type' });
  if (!issued) return json(res, 400, { error: 'invalid_grant' });
  const firstToken = p.get('grant_type') === 'authorization_code';
  appActivityFor(io.store.db).note(clientId, firstToken ? 'token_issued' : 'refreshed', { userId: issued.userId });
  if (firstToken) void notifyAppConnected(io.store, io.publicUrl, clientId, issued.userId);
  json(res, 200, { access_token: issued.accessToken, token_type: 'Bearer', expires_in: ACCESS_TOKEN_SECONDS, refresh_token: issued.refreshToken, scope: OAUTH_SCOPE });
}

// Answers the OAuth and discovery paths and returns true, or returns false for any other path
export async function oauthRoute(io: OAuthRouteIo, req: IncomingMessage, res: ServerResponse, pathname: string, url: URL): Promise<boolean> {
  const isWellKnown = pathname.startsWith('/.well-known/oauth-') || pathname === '/.well-known/openid-configuration';
  if (!isWellKnown && !pathname.startsWith('/oauth/')) return false;
  if (req.method === 'OPTIONS') {
    res.writeHead(204, CORS);
    res.end();
    return true;
  }
  if (pathname.startsWith('/.well-known/oauth-protected-resource')) json(res, 200, protectedResource(io.publicUrl));
  else if (isWellKnown) json(res, 200, authorizationServer(io.publicUrl));
  else if (pathname === '/oauth/register' && req.method === 'POST') await register(io, req, res);
  else if (pathname === '/oauth/authorize' && (req.method === 'GET' || req.method === 'POST')) await authorize(io, req, res, url);
  else if (pathname === '/oauth/token' && req.method === 'POST') await token(io, req, res);
  else json(res, 404, { error: 'not_found' });
  return true;
}
