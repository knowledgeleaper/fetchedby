import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import test from 'node:test';
import { apiTokensFor } from '../src/apiTokens.ts';
import { connectedApps } from '../src/appReport.ts';
import { appsSection } from '../src/appsSection.ts';
import { AnalyticsStore } from '../src/db.ts';
import { useReportMailer } from '../src/reportMailer.ts';
import type { MailMessage } from '../src/sesMail.ts';
import { call } from './httpHarness.ts';

const FORM = { 'content-type': 'application/x-www-form-urlencoded' };
const query = (clientId: string, redirect: string, challenge: string) =>
  new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: redirect, code_challenge: challenge, code_challenge_method: 'S256', state: 's' }).toString();

test('each app is reported by how far it got and which tools it used; the public view names only apps in use', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const sent: MailMessage[] = [];
  process.env.AGENTPULSE_NOTIFY_EMAIL = 'ops@example.com';
  useReportMailer({ send: async (m) => { sent.push(m); } });
  try {
    const user = store.createAccountUser('test');
    const { token } = apiTokensFor(store.db).rotate(user.id);
    const glama = await call(store, 'POST', '/oauth/register', { client_name: 'Glama', redirect_uris: ['https://glama.ai/cb'] }, { 'user-agent': 'GlamaBot/1.0' });
    const peeker = await call(store, 'POST', '/oauth/register', { client_name: 'Peeker', redirect_uris: ['https://peek.example/cb'] });
    const claude = await call(store, 'POST', '/oauth/register', { client_name: 'Claude', redirect_uris: ['https://claude.ai/cb'] });

    const v = randomBytes(32).toString('base64url');
    const ch = createHash('sha256').update(v).digest('base64url');
    await call(store, 'GET', `/oauth/authorize?${query(peeker.json.client_id, 'https://peek.example/cb', ch)}`);
    await call(store, 'POST', '/oauth/authorize', `${query(peeker.json.client_id, 'https://peek.example/cb', ch)}&decision=deny`, FORM);

    const allowed = await call(store, 'POST', '/oauth/authorize', `${query(claude.json.client_id, 'https://claude.ai/cb', ch)}&decision=allow&token=${token}`, FORM);
    const code = new URL(allowed.headers.location).searchParams.get('code')!;
    const tokens = await call(store, 'POST', '/oauth/token',
      new URLSearchParams({ grant_type: 'authorization_code', code, client_id: claude.json.client_id, redirect_uri: 'https://claude.ai/cb', code_verifier: v }).toString(), FORM);
    const bearer = { authorization: `Bearer ${tokens.json.access_token}` };
    await call(store, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }, bearer);
    await call(store, 'POST', '/mcp', [
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'list_sites', arguments: {} } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'list_sites', arguments: {} } },
    ], bearer);

    const apps = Object.fromEntries(connectedApps(store.db).map((a) => [a.name, a]));
    assert.equal(apps.Glama.stage, 'registered');
    assert.match(apps.Glama.registeredFrom ?? '', /GlamaBot/);
    assert.equal(apps.Peeker.stage, 'opened_approval');
    assert.equal(apps.Peeker.cancelled, true);
    assert.equal(apps.Claude.stage, 'in_use');
    assert.equal(apps.Claude.host, 'claude.ai');
    assert.deepEqual(apps.Claude.topTools, [{ tool: 'list_sites', calls: 2 }]);
    assert.deepEqual(apps.Claude.accounts, [user.email]);
    assert.equal(glama.status, 201);

    await new Promise((r) => setImmediate(r));
    assert.equal(sent.length, 1, 'only finishing a connection sends a notice');
    assert.equal(sent[0].subject, 'App connected: Claude');

    const html = appsSection(store.db, 168, 'Last 7 days');
    assert.match(html, /3 apps have registered/);
    assert.match(html, /1 finished connecting/);
    assert.match(html, /<td>Claude<\/td>/);
    assert.doesNotMatch(html, /Glama|Peeker|@/, 'apps that never connected, and accounts, stay private');

    const owner = store.createUser('owner@example.com', 'password123', 'owner');
    const { token: ownerToken } = apiTokensFor(store.db).rotate(owner.id);
    assert.equal((await call(store, 'GET', '/api/apps', undefined, { authorization: `Bearer ${token}` })).status, 403);
    assert.equal((await call(store, 'GET', '/api/apps', undefined, { authorization: `Bearer ${ownerToken}` })).json.apps.length, 3);
    assert.equal((await call(store, 'GET', '/api/checks', undefined, { authorization: `Bearer ${token}` })).status, 403);
    assert.equal((await call(store, 'GET', '/api/checks', undefined, { authorization: `Bearer ${ownerToken}` })).json.checks, 0);
  } finally {
    useReportMailer(undefined);
    delete process.env.AGENTPULSE_NOTIFY_EMAIL;
    store.close();
  }
});
