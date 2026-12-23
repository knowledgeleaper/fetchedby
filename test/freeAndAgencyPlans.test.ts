import assert from 'node:assert/strict';
import test from 'node:test';
import { agencySlot, grantAgencyPlan } from '../src/agencyBundle.ts';
import { AnalyticsStore } from '../src/db.ts';
import { EventQuota } from '../src/eventQuota.ts';
import { FREE_MONTHLY_EVENTS, moveEndedTrialsToFree } from '../src/freePlan.ts';
import { planLapsed } from '../src/plans.ts';
import { pruneFreePlanHistory } from '../src/retention.ts';
import { call } from './httpHarness.ts';
import { withStripe } from './stripeStub.ts';
import type { CheckoutSession } from '../src/stripeClient.ts';

const DAY = 86_400_000;
const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

test('an ended trial moves to the free plan: readable, capped at 10,000 events, and only the last 30 days kept', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const now = new Date('2027-03-01T00:00:00Z');
  const ended = new Date(now.getTime() - DAY).toISOString();
  store.provisionAgentSite({ siteId: 'ended' }, '0xtrial', { plan: 'trial', paidUntil: ended });
  store.provisionAgentSite({ siteId: 'running' }, '0xtrial', { plan: 'trial', paidUntil: new Date(now.getTime() + DAY).toISOString() });
  store.provisionAgentSite({ siteId: 'paid' }, '0xpay', { plan: 'monthly', paidUntil: ended });

  assert.deepEqual(moveEndedTrialsToFree(store.db, now), ['ended']);
  const free = store.getSubscription('ended')!;
  assert.equal(free.plan, 'free');
  assert.equal(planLapsed(free, now.getTime()), false, 'the free plan never lapses');
  assert.equal(planLapsed(store.getSubscription('paid')!, now.getTime()), true, 'a paid plan still lapses');
  assert.equal(store.getSubscription('running')!.plan, 'trial');

  const quota = new EventQuota(store.db, 100_000);
  assert.equal(quota.limitFor('ended'), FREE_MONTHLY_EVENTS);
  assert.equal(quota.limitFor('paid'), 100_000);

  const old = new Date(now.getTime() - 40 * DAY).toISOString();
  const recent = new Date(now.getTime() - 5 * DAY).toISOString();
  for (const siteId of ['ended', 'paid']) {
    store.ingest({ siteId, surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: 'a', timestamp: old });
    store.ingest({ siteId, surface: 'edge', eventName: 'pageview', userAgent: 'GPTBot/1.0', timestamp: recent });
  }
  assert.equal(pruneFreePlanHistory(store.db, now), 1);
  const count = (siteId: string) => (store.db.prepare('SELECT count(*) AS n FROM events WHERE site_id = ?').get(siteId) as { n: number }).n;
  assert.equal(count('ended'), 1);
  assert.equal(count('paid'), 2, 'paid sites keep their history');
});

test('the agency bundle is bought by card, covers the account\'s sites, and lets it add client sites up to the limit', async () => {
  const sessions = new Map<string, CheckoutSession>();
  const stripe = withStripe(sessions);
  try {
    const store = new AnalyticsStore(':memory:', 'salt');
    const { user } = store.provisionAgentSite({ siteId: 'client-one' }, '0xtrial', { plan: 'trial', paidUntil: new Date(Date.now() + DAY).toISOString() });
    store.setUserCredentials(user.id, 'agency@example.com', 'a-long-password');
    const signedIn = { cookie: `ap_session=${store.createSession(user.id).token}`, 'sec-fetch-site': 'same-origin' };
    const FORM = { 'content-type': 'application/x-www-form-urlencoded' };

    assert.equal((await call(store, 'POST', '/buy/agency', '', FORM)).status, 401, 'signed out, there is no account to put it on');
    const page = await call(store, 'GET', '/buy/agency', undefined, signedIn);
    assert.match(page.text, /Up to <strong>10 client sites<\/strong>/);

    const started = await call(store, 'POST', '/buy/agency', '', { ...FORM, ...signedIn });
    assert.equal(started.status, 303);
    const [id] = [...sessions.keys()];
    assert.equal(sessions.get(id)!.amount_total, 2500);
    stripe.pay(id);

    const done = await call(store, 'GET', `/buy/agency/done?session_id=${id}`, undefined, signedIn);
    assert.match(done.text, /covers <strong>1 of 10<\/strong> sites/);
    assert.equal(store.getSubscription('client-one')!.plan, 'agency');
    assert.equal((await call(store, 'GET', `/buy/agency/done?session_id=${id}`)).status, 200, 'a second visit does not charge or grant twice');

    const added = await call(store, 'POST', '/api/sites', { siteId: 'client-two', name: 'Client two' }, signedIn);
    assert.equal(added.status, 201);
    assert.equal(store.getSubscription('client-two')!.plan, 'agency');
    assert.equal(agencySlot(store, user.id)!.used, 2);
    assert.match((await call(store, 'GET', '/', undefined, signedIn)).text, /Agency bundle: 2 of 10 client sites/);

    grantAgencyPlan(store, user.id, { usd: 25, days: 30, sites: 2 });
    const full = await call(store, 'POST', '/api/sites', { siteId: 'client-three' }, signedIn);
    assert.equal(full.status, 409);
    assert.match(full.json.error, /covers 2 sites/);
  } finally {
    stripe.restore();
  }
});
