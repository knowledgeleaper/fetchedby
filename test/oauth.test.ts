import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import test from 'node:test';
import { apiTokensFor } from '../src/apiTokens.ts';
import { AnalyticsStore } from '../src/db.ts';
import { call } from './httpHarness.ts';

const FORM = { 'content-type': 'application/x-www-form-urlencoded' };
const REDIRECT = 'https://claude.ai/api/mcp/auth_callback';
const rpc = (method: string) => ({ jsonrpc: '2.0', id: 1, method, params: { protocolVersion: '2025-06-18' } });

async function registeredClient(store: AnalyticsStore) {
  const reg = await call(store, 'POST', '/oauth/register', { client_name: 'Claude', redirect_uris: [REDIRECT] });
  assert.equal(reg.status, 201);
  return reg.json.client_id as string;
}

function pkce() {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
}

const authorizeQuery = (clientId: string, challenge: string) =>
  new URLSearchParams({ response_type: 'code', client_id: clientId, redirect_uri: REDIRECT, code_challenge: challenge, code_challenge_method: 'S256', state: 'xyz' }).toString();

test('Claude finds the OAuth server from the MCP 401, and connects with the owner\'s API token', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const user = store.createAccountUser('test');
    const { token } = apiTokensFor(store.db).rotate(user.id);

    const denied = await call(store, 'POST', '/mcp', rpc('initialize'));
    assert.equal(denied.status, 401);
    assert.match(denied.headers['www-authenticate'], /resource_metadata="http.*\/\.well-known\/oauth-protected-resource"/);
    const resource = await call(store, 'GET', '/.well-known/oauth-protected-resource');
    assert.equal(resource.json.resource.endsWith('/mcp'), true);
    const meta = await call(store, 'GET', '/.well-known/oauth-authorization-server');
    assert.deepEqual(meta.json.code_challenge_methods_supported, ['S256']);

    const clientId = await registeredClient(store);
    const { verifier, challenge } = pkce();
    const page = await call(store, 'GET', `/oauth/authorize?${authorizeQuery(clientId, challenge)}`);
    assert.equal(page.status, 200);
    assert.match(page.text, /Connect Claude to FetchedBy/);
    assert.match(page.text, /tracker\.js[^>]*data-path="\/oauth\/authorize"/);

    const wrong = await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=allow&token=nope`, FORM);
    assert.equal(wrong.status, 401);
    const allowed = await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=allow&token=${token}`, FORM);
    assert.equal(allowed.status, 302);
    const back = new URL(allowed.headers.location);
    assert.equal(back.origin + back.pathname, REDIRECT);
    assert.equal(back.searchParams.get('state'), 'xyz');
    const code = back.searchParams.get('code')!;

    const exchange = (v: string) => call(store, 'POST', '/oauth/token',
      new URLSearchParams({ grant_type: 'authorization_code', code, client_id: clientId, redirect_uri: REDIRECT, code_verifier: v }).toString(), FORM);
    assert.equal((await exchange('not-the-verifier')).status, 400, 'a wrong verifier fails, and burns the code');
    const again = await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=allow&token=${token}`, FORM);
    const code2 = new URL(again.headers.location).searchParams.get('code')!;
    const tokens = await call(store, 'POST', '/oauth/token',
      new URLSearchParams({ grant_type: 'authorization_code', code: code2, client_id: clientId, redirect_uri: REDIRECT, code_verifier: verifier }).toString(), FORM);
    assert.equal(tokens.status, 200);
    assert.equal(tokens.json.token_type, 'Bearer');

    const mcp = await call(store, 'POST', '/mcp', rpc('initialize'), { authorization: `Bearer ${tokens.json.access_token}` });
    assert.equal(mcp.status, 200);

    const refreshed = await call(store, 'POST', '/oauth/token',
      new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.json.refresh_token, client_id: clientId }).toString(), FORM);
    assert.equal(refreshed.status, 200);
    assert.equal((await call(store, 'POST', '/mcp', rpc('initialize'), { authorization: `Bearer ${tokens.json.access_token}` })).status, 401, 'refreshing replaces the old access token');
    assert.equal((await call(store, 'POST', '/oauth/token',
      new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tokens.json.refresh_token, client_id: clientId }).toString(), FORM)).status, 400, 'a refresh token works once');
  } finally {
    store.close();
  }
});

test('unregistered redirects, missing PKCE, cancelling and cross-site approval are refused', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    assert.equal((await call(store, 'POST', '/oauth/register', { client_name: 'Evil', redirect_uris: ['http://evil.example/cb'] })).status, 400);
    const clientId = await registeredClient(store);
    const { challenge } = pkce();
    const elsewhere = authorizeQuery(clientId, challenge).replace(encodeURIComponent(REDIRECT), encodeURIComponent('https://evil.example/cb'));
    assert.equal((await call(store, 'GET', `/oauth/authorize?${elsewhere}`)).status, 400);
    const noPkce = await call(store, 'GET', `/oauth/authorize?response_type=code&client_id=${clientId}&redirect_uri=${encodeURIComponent(REDIRECT)}`);
    assert.equal(new URL(noPkce.headers.location).searchParams.get('error'), 'invalid_request');
    const cancel = await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=deny`, FORM);
    assert.equal(new URL(cancel.headers.location).searchParams.get('error'), 'access_denied');
    const forged = await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=allow`, { ...FORM, origin: 'https://evil.example' });
    assert.equal(forged.status, 403);
    assert.equal((await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=allow`, { ...FORM, origin: 'null', 'sec-fetch-site': 'cross-site' })).status, 403);
    const ownPage = await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=deny`, { ...FORM, origin: 'null', 'sec-fetch-site': 'same-origin' });
    assert.equal(new URL(ownPage.headers.location).searchParams.get('error'), 'access_denied', 'Chrome\'s Origin: null from our own page is accepted');
  } finally {
    store.close();
  }
});

test('directory readiness: read-only tool annotations, no rotate_token or get_credit over OAuth, and privacy and terms pages', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const user = store.createAccountUser('test');
    const { token } = apiTokensFor(store.db).rotate(user.id);
    const list = async (auth: string) => (await call(store, 'POST', '/mcp', { jsonrpc: '2.0', id: 2, method: 'tools/list' }, { authorization: `Bearer ${auth}` })).json.result.tools as Array<{ name: string; annotations: { readOnlyHint: boolean } }>;
    const withToken = await list(token);
    const CHANGING = ['rotate_token', 'add_tracking_rule', 'remove_tracking_rule', 'restore_tracking_rule', 'set_goal'];
    assert.ok(withToken.every((t) => t.annotations && (t.annotations.readOnlyHint || CHANGING.includes(t.name))));
    assert.ok(withToken.some((t) => t.name === 'add_tracking_rule'));
    assert.ok(withToken.some((t) => t.name === 'rotate_token'));
    assert.ok(withToken.some((t) => t.name === 'get_credit'));

    const clientId = await registeredClient(store);
    const { verifier, challenge } = pkce();
    const allowed = await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=allow&token=${token}`, FORM);
    const code = new URL(allowed.headers.location).searchParams.get('code')!;
    const tokens = await call(store, 'POST', '/oauth/token',
      new URLSearchParams({ grant_type: 'authorization_code', code, client_id: clientId, redirect_uri: REDIRECT, code_verifier: verifier }).toString(), FORM);
    const overOAuth = await list(tokens.json.access_token);
    assert.equal(overOAuth.some((t) => t.name === 'rotate_token' || t.name === 'get_credit'), false);
    const creditCall = await call(store, 'POST', '/mcp', { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'get_credit', arguments: {} } }, { authorization: `Bearer ${tokens.json.access_token}` });
    assert.match(JSON.stringify(creditCall.json), /no prepaid credit/);
    assert.ok(overOAuth.every((t) => t.annotations.readOnlyHint));

    for (const path of ['/privacy', '/terms']) {
      const page = await call(store, 'GET', path);
      assert.equal(page.status, 200);
      assert.match(page.text, /Last updated/);
    }
    assert.match((await call(store, 'GET', '/privacy')).text, /never sent/);
    const deletion = await call(store, 'GET', '/data-deletion');
    assert.equal(deletion.status, 200);
    assert.match(deletion.text, /Deleting your data[\s\S]*delete the access token/);
    assert.notEqual((await call(store, 'GET', '/constructor')).status, 200);
    assert.match((await call(store, 'GET', '/terms')).text, /DecaData, a Delaware corporation[\s\S]*State of Delaware/);
  } finally {
    store.close();
  }
});

test('someone without an account starts a trial from the approval page and comes back signed in to finish connecting', async () => {
  const saved = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const clientId = await registeredClient(store);
    const { challenge } = pkce();
    const page = await call(store, 'GET', `/oauth/authorize?${authorizeQuery(clientId, challenge)}`);
    const href = page.text.match(/href="(\/try\?connect=[^"]+)"/)?.[1]?.replaceAll('&amp;', '&');
    assert.ok(href, 'the signed-out approval page offers a trial');

    const trialPage = await call(store, 'GET', href!);
    assert.match(trialPage.text, /One step to connect Claude/);
    assert.doesNotMatch(trialPage.text, /name="password"|name="ref"|Suggest another/, 'only the fields connecting needs');
    assert.doesNotMatch(trialPage.text, /class="try"/, 'no header link that drops the connection');
    const connect = new URL(href!, 'https://x').searchParams.get('connect')!;
    assert.match(trialPage.text, /name="connect"/);
    const siteId = trialPage.text.match(/name="siteId" value="([^"]+)"/)?.[1];
    assert.ok(siteId, 'a site ID is chosen for them');

    const started = await call(store, 'POST', '/try', `siteId=connect-trial&connect=${encodeURIComponent(connect)}`, { ...FORM, 'cf-connecting-ip': '198.51.100.9' });
    assert.equal(started.status, 201);
    const back = started.text.match(/href="(\/oauth\/authorize\?[^"]+)"[^>]*>Continue connecting/)?.[1]?.replaceAll('&amp;', '&');
    assert.equal(back, connect);
    const cookie = (started.headers['set-cookie'] ?? '').split(';')[0]!;
    assert.match(cookie, /=/, 'signed in without needing a password');

    const approval = await call(store, 'GET', back!, undefined, { cookie });
    assert.match(approval.text, /Signed in as/);
    assert.doesNotMatch(approval.text, /Create a free account/);
    const allowed = await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=allow`, { ...FORM, cookie });
    assert.equal(allowed.status, 302);
    assert.ok(new URL(allowed.headers.location).searchParams.get('code'));

    const withEmail = await call(store, 'POST', '/try', `siteId=connect-email&email=owner%40example.com&connect=${encodeURIComponent(connect)}`, { ...FORM, 'cf-connecting-ip': '198.51.100.10' });
    assert.equal(withEmail.status, 303, 'an owner who gave only an email goes straight back to Allow');
    assert.equal(withEmail.headers.location, connect);
    const emailCookie = (withEmail.headers['set-cookie'] ?? '').split(';')[0]!;
    assert.match((await call(store, 'GET', connect, undefined, { cookie: emailCookie })).text, /Signed in as/);

    const offsite = await call(store, 'GET', '/try?connect=' + encodeURIComponent('https://evil.example/oauth/authorize?x=1'));
    assert.doesNotMatch(offsite.text, /name="connect"/, 'only this site\'s own approval page is a return address');
  } finally {
    store.close();
    if (saved === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = saved;
  }
});

test('an app can change tracking rules only if the person ticked the box, only on sites they own, and every change names it', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const owner = store.createAccountUser('owner');
    store.addOwnedSite({ siteId: 'shop' }, owner.id, { plan: 'month', paidUntil: '2999-01-01T00:00:00.000Z' });
    store.addOwnedSite({ siteId: 'other' }, store.createAccountUser('else').id, { plan: 'month', paidUntil: '2999-01-01T00:00:00.000Z' });
    store.setSiteMembership(owner.id, 'other', 'viewer');
    const { token } = apiTokensFor(store.db).rotate(owner.id);
    const clientId = await registeredClient(store);

    const connect = async (extra: string) => {
      const { verifier, challenge } = pkce();
      const allowed = await call(store, 'POST', '/oauth/authorize', `${authorizeQuery(clientId, challenge)}&decision=allow&token=${token}${extra}`, FORM);
      const code = new URL(allowed.headers.location).searchParams.get('code')!;
      return (await call(store, 'POST', '/oauth/token',
        new URLSearchParams({ grant_type: 'authorization_code', code, client_id: clientId, redirect_uri: REDIRECT, code_verifier: verifier }).toString(), FORM)).json;
    };
    const tool = async (access: string, name: string, args: Record<string, unknown>) =>
      (await call(store, 'POST', '/mcp', { jsonrpc: '2.0', id: 9, method: 'tools/call', params: { name, arguments: args } }, { authorization: `Bearer ${access}` })).json.result;
    const names = async (access: string) =>
      ((await call(store, 'POST', '/mcp', { jsonrpc: '2.0', id: 8, method: 'tools/list' }, { authorization: `Bearer ${access}` })).json.result.tools as Array<{ name: string }>).map((t) => t.name);
    const rule = { siteId: 'shop', name: 'Book demo', kind: 'click', text: 'Book a demo' };

    const page = await call(store, 'GET', `/oauth/authorize?${authorizeQuery(clientId, pkce().challenge)}`);
    assert.match(page.text, /name="tracking" value="yes"(?![^>]*checked)/);

    const readOnly = await connect('');
    assert.equal((await names(readOnly.access_token)).includes('add_tracking_rule'), false);
    assert.ok((await names(readOnly.access_token)).includes('preview_tracking_rule'));
    const refused = await tool(readOnly.access_token, 'add_tracking_rule', rule);
    assert.equal(refused.isError, true);
    assert.match(refused.content[0].text, /can read analytics but not change tracking/);

    const editor = await connect('&tracking=yes');
    assert.ok((await names(editor.access_token)).includes('add_tracking_rule'));
    const added = await tool(editor.access_token, 'add_tracking_rule', rule);
    assert.equal(added.isError, undefined);
    const saved = JSON.parse(added.content[0].text).rule;
    assert.equal(saved.createdBy, `Claude for ${owner.email}`);
    assert.match((await tool(editor.access_token, 'add_tracking_rule', { ...rule, siteId: 'other' })).content[0].text, /Only an owner/);
    assert.match((await tool(editor.access_token, 'add_tracking_rule', { ...rule, kind: 'scroll' })).content[0].text, /threshold/);

    const refreshed = (await call(store, 'POST', '/oauth/token', new URLSearchParams({ grant_type: 'refresh_token', refresh_token: editor.refresh_token, client_id: clientId }).toString(), FORM)).json;
    const removed = await tool(refreshed.access_token, 'remove_tracking_rule', { siteId: 'shop', id: saved.id });
    assert.equal(removed.isError, undefined);
    const history = JSON.parse((await tool(readOnly.access_token, 'list_tracking_rules', { siteId: 'shop', includeRemoved: true })).content[0].text).rules;
    assert.equal(history[0].removedBy, `Claude for ${owner.email}`);
  } finally {
    store.close();
  }
});
