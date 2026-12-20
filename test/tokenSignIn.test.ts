import assert from 'node:assert/strict';
import test from 'node:test';
import { apiTokensFor } from '../src/apiTokens.ts';
import { AnalyticsStore } from '../src/db.ts';
import { call } from './httpHarness.ts';

const SAME = { 'sec-fetch-site': 'same-origin' };
const cookieFrom = (headers: Record<string, string>) => String(headers['set-cookie'] ?? '').split(';')[0];

test('an API token opens the dashboard once: sign in, set a password, then only email and password work', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const user = store.createAccountUser('agent');
    const token = apiTokensFor(store.db).rotate(user.id).token;

    assert.equal((await call(store, 'POST', '/api/auth/token', { token: 'nope' }, SAME)).status, 401);
    assert.equal((await call(store, 'POST', '/api/auth/token', { token }, { 'sec-fetch-site': 'cross-site' })).status, 400);

    const signedIn = await call(store, 'POST', '/api/auth/token', { token }, SAME);
    assert.equal(signedIn.status, 200);
    assert.equal(signedIn.json.next, '/account/setup');
    const session = { cookie: cookieFrom(signedIn.headers), ...SAME };

    const dashboard = await call(store, 'GET', '/', undefined, session);
    assert.equal(dashboard.status, 302);
    assert.equal(dashboard.headers.location, '/account/setup');
    assert.match((await call(store, 'GET', '/account/setup', undefined, session)).text, /Set your email and password/);

    assert.match((await call(store, 'POST', '/api/account/setup', { email: 'owner@shop.test', password: 'short' }, session)).json.error, /10 characters/);
    assert.equal((await call(store, 'POST', '/api/account/setup', { email: 'owner@shop.test', password: 'a-long-password' }, { cookie: session.cookie, 'sec-fetch-site': 'cross-site' })).status, 403);
    const saved = await call(store, 'POST', '/api/account/setup', { email: 'Owner@Shop.test', password: 'a-long-password' }, session);
    assert.equal(saved.status, 200);

    assert.equal((await call(store, 'GET', '/', undefined, session)).status, 200);
    assert.equal((await call(store, 'GET', '/account/setup', undefined, session)).headers.location, '/');
    const again = await call(store, 'POST', '/api/auth/token', { token }, SAME);
    assert.equal(again.status, 409);
    assert.match(again.json.error, /already has a password/);
    assert.equal((await call(store, 'POST', '/api/account/setup', { email: 'x@y.test', password: 'another-password' }, session)).status, 400);
    assert.equal((await call(store, 'POST', '/api/auth/login', { email: 'owner@shop.test', password: 'a-long-password' })).status, 200);
    assert.equal((await call(store, 'GET', '/api/sites', undefined, { authorization: `Bearer ${token}` })).status, 200);
  } finally {
    store.close();
  }
});

test('setting the first password refuses an email another account uses, and the setup page needs a session', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    store.createUser('taken@shop.test', 'a-long-password');
    const user = store.createAccountUser('agent');
    const token = apiTokensFor(store.db).rotate(user.id).token;
    const session = { cookie: cookieFrom((await call(store, 'POST', '/api/auth/token', { token }, SAME)).headers), ...SAME };
    assert.match((await call(store, 'POST', '/api/account/setup', { email: 'taken@shop.test', password: 'a-long-password' }, session)).json.error, /already has an account/);
    assert.equal((await call(store, 'GET', '/account/setup')).headers.location, '/login');
    assert.equal((await call(store, 'POST', '/api/account/setup', { email: 'a@b.test', password: 'a-long-password' }, { authorization: `Bearer ${token}` })).status, 403);
  } finally {
    store.close();
  }
});
