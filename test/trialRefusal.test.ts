import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { TrialLimit } from '../src/trialLimit.ts';
import { call } from './httpHarness.ts';

test('a second trial from one network answers 429 with Retry-After and ways to get a site now', async () => {
  const saved = process.env.STRIPE_SECRET_KEY;
  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const ip = { 'cf-connecting-ip': '203.0.113.199' };
    assert.equal((await call(store, 'POST', '/api/trial', {}, ip)).status, 201);
    const refused = await call(store, 'POST', '/api/trial', {}, ip);
    assert.equal(refused.status, 429);
    const wait = Number(refused.headers['retry-after']);
    assert.ok(wait > 86_000 && wait <= 86_400, `retry-after ${wait}`);
    assert.equal(refused.json.retryAfterSeconds, wait);
    assert.match(refused.json.error, /already started from this network/);
    const ways = JSON.stringify(refused.json.instead);
    assert.match(ways, /POST [^ ]+\/api\/sites/);
    assert.match(ways, /\/credit/);
    assert.match(ways, /\/buy/);
  } finally {
    if (saved === undefined) delete process.env.STRIPE_SECRET_KEY;
    else process.env.STRIPE_SECRET_KEY = saved;
    store.close();
  }
});

test('the wait reported is until the later of this network\'s trial and the daily cap easing', () => {
  const limit = new TrialLimit(2);
  const t0 = Date.now();
  limit.record('a', t0);
  limit.record('b', t0 + 3_600_000);
  assert.equal(limit.retryAfterSeconds('c', t0 + 7_200_000), 79_200, 'the cap eases when the oldest trial is a day old');
  assert.equal(limit.retryAfterSeconds('b', t0 + 7_200_000), 82_800);
});

test('llms.txt lists every MCP tool and keeps HTTP, MCP and connector setup apart', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const text = (await call(store, 'GET', '/llms.txt')).text;
    for (const tool of ['get_recommendations', 'get_credit', 'list_sessions', 'rotate_token']) assert.match(text, new RegExp(`\`${tool}\``));
    assert.match(text, /## Read over HTTP[\s\S]*## Read over MCP[\s\S]*## Connect Claude or ChatGPT/);
    assert.equal(text.match(/recommendations\?siteId/g)?.length, 1, 'the recommendations URL appears once');
  } finally {
    store.close();
  }
});
