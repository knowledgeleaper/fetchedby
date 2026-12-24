import assert from 'node:assert/strict';
import type { IncomingMessage, ServerResponse } from 'node:http';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import type { FetchedPage, PageFetcher } from '../src/safeFetch.ts';
import { siteAiCheckRoute } from '../src/siteAiCheckRoutes.ts';

const ARTICLE = `<html><head><script type="application/ld+json">{"@type":"Organization"}</script></head><body><main>${'Handmade art books and prints. '.repeat(20)}</main><a href="mailto:hi@shop.example">Email</a></body></html>`;
const page = (status: number, body: string): FetchedPage => ({ status, url: 'https://shop.example/', headers: { 'content-type': 'text/html' }, body });
const shop: PageFetcher = async (url) => {
  const path = new URL(url).pathname;
  return path === '/robots.txt' || path === '/llms.txt' ? page(404, 'nope') : page(200, ARTICLE);
};

async function ask(store: AnalyticsStore, userId: number, method: string, path: string, body?: unknown, crossSite = false) {
  const user = store.getUserById(userId)!;
  const req = { method, headers: { 'content-type': 'application/json', 'sec-fetch-site': crossSite ? 'cross-site' : 'same-origin' } } as unknown as IncomingMessage;
  let status = 0;
  let text = '';
  const res = { writeHead: (s: number) => { status = s; }, end: (t: string) => { text = t; } } as unknown as ServerResponse;
  const handled = await siteAiCheckRoute({ store, auth: { user, via: 'session' }, publicUrl: 'https://fetchedby.test', readBody: async () => JSON.stringify(body ?? {}), fetchPage: shop }, req, res, new URL(path, 'https://fetchedby.test'));
  return { handled, status, json: text ? JSON.parse(text) : null };
}

test('a customer scores their own site from the dashboard, and the result is kept for next time', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const { user } = store.provisionAgentSite({ siteId: 'shop', domain: 'shop.example' }, '0xtrial', { plan: 'trial', paidUntil: new Date(Date.now() + 86_400_000).toISOString() });
  const { user: stranger } = store.provisionAgentSite({ siteId: 'other' }, '0xother', { plan: 'trial', paidUntil: new Date(Date.now() + 86_400_000).toISOString() });

  const before = await ask(store, user.id, 'GET', '/api/ai-check?siteId=shop');
  assert.equal(before.json.latest, null);
  assert.equal(before.json.address, 'https://shop.example/', 'the site\'s domain is the default address');

  assert.equal((await ask(store, user.id, 'POST', '/api/ai-check', { siteId: 'shop' }, true)).status, 403, 'only from the dashboard page itself');
  const run = await ask(store, user.id, 'POST', '/api/ai-check', { siteId: 'shop' });
  assert.equal(run.status, 200);
  assert.equal(run.json.latest.advice.tone, 'good');
  assert.equal(run.json.latest.advice.readiness.score, 9, 'everything but a date and llms.txt');

  const after = await ask(store, user.id, 'GET', '/api/ai-check?siteId=shop');
  assert.equal(after.json.latest.advice.readiness.score, 9);
  assert.equal((store.db.prepare("SELECT via FROM ai_checks WHERE host = 'shop.example'").get() as { via: string }).via, 'dashboard');

  assert.equal((await ask(store, stranger.id, 'GET', '/api/ai-check?siteId=shop')).status, 400, 'another account can\'t see it');
  assert.match((await ask(store, stranger.id, 'POST', '/api/ai-check', { siteId: 'other' })).json.error, /public address/);
});

test('the launch email goes once to each real account address, with each of its sites scored', async () => {
  const { launchRecipients, sendAiCheckLaunch } = await import('../src/aiCheckLaunch.ts');
  const store = new AnalyticsStore(':memory:', 'salt');
  const trial = { plan: 'trial', paidUntil: new Date(Date.now() + 86_400_000).toISOString() };
  const { user } = store.provisionAgentSite({ siteId: 'shop', name: 'The Shop', domain: 'shop.example' }, '0xa', trial);
  store.setUserCredentials(user.id, 'owner@shop.example', 'a-long-password');
  store.provisionAgentSite({ siteId: 'agent-only' }, '0xb', trial);
  const { user: tester } = store.provisionAgentSite({ siteId: 'my-test' }, '0xc', trial);
  store.setUserCredentials(tester.id, 'me@test.example', 'a-long-password');

  const recipients = launchRecipients(store.db, ['my-test']);
  assert.deepEqual(recipients, [{ email: 'owner@shop.example', siteIds: ['shop'] }], 'no made-up agent addresses, no skipped test sites');

  const sent: Array<{ to: string; subject: string; text: string }> = [];
  const mailer = { send: async (m: { to: string; subject: string; text: string }) => { sent.push(m); } };
  assert.equal(await sendAiCheckLaunch(store, mailer, recipients, { skipSites: ['my-test'], publicUrl: 'https://fetchedby.test', fetchPage: shop }), 1);
  assert.match(sent[0].subject, /AI readiness score/);
  assert.match(sent[0].text, /The Shop: 9\/10/);
  assert.match(sent[0].text, /\/\?siteId=shop/);
  assert.deepEqual(launchRecipients(store.db, ['my-test']), [], 'nobody gets it twice');
  assert.equal((await ask(store, user.id, 'GET', '/api/ai-check?siteId=shop')).json.latest.advice.readiness.score, 9, 'the dashboard already shows the score the email quoted');
});
