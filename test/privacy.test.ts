import assert from 'node:assert/strict';
import test from 'node:test';
import { apiTokensFor } from '../src/apiTokens.ts';
import { AnalyticsStore } from '../src/db.ts';
import { engagedAdClicks } from '../src/engagedAdClicks.ts';
import { pruneOldPeopleData } from '../src/retention.ts';
import { sitePrivacyFor } from '../src/sitePrivacy.ts';
import { call } from './httpHarness.ts';

const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const SINCE = '2020-01-01T00:00:00.000Z';
const PAID = { plan: 'month', paidUntil: '2999-01-01T00:00:00.000Z' };

function adVisit(session: string, extra: Record<string, unknown> = {}) {
  const path = `/?fbclid=${session}abc`;
  return [
    { siteId: 'shop', surface: 'web_js', eventName: 'pageview', sessionId: session, path, userAgent: chrome, behavior: { pointerEntropy: 0.6 }, ...extra },
    { siteId: 'shop', surface: 'web_js', eventName: 'page_exit', sessionId: session, path, userAgent: chrome, durationMs: 9_000, behavior: { pointerEntropy: 0.6, scrollEvents: 3 }, ...extra },
  ];
}

test('a visitor sending Global Privacy Control is never reported to ad networks, by header or by the page script', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  store.upsertSite({ siteId: 'shop' });
  try {
    await call(store, 'POST', '/api/ingest', adVisit('1'));
    await call(store, 'POST', '/api/ingest', adVisit('2'), { 'sec-gpc': '1' });
    await call(store, 'POST', '/api/ingest', adVisit('3', { gpc: true }));
    assert.deepEqual(engagedAdClicks(store.db, 'shop', SINCE, 'fbclid').map((c) => c.sessionId), ['1']);
    const optedOut = store.db.prepare("SELECT props_json FROM events WHERE session_id = '2' AND event_name = 'pageview'").get() as { props_json: string };
    assert.equal(JSON.parse(optedOut.props_json).ad_opt_out, true);
    assert.equal(JSON.parse(optedOut.props_json).click_user_agent, undefined);
  } finally {
    store.close();
  }
});

test('privacy mode drops clicks and form sends, keeps page views and track() events, and stops ad feedback', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  store.upsertSite({ siteId: 'shop' });
  try {
    await call(store, 'POST', '/api/ingest', adVisit('before'));
    sitePrivacyFor(store.db).set('shop', true, 'test');
    const r = await call(store, 'POST', '/api/ingest', [
      ...adVisit('after'),
      { siteId: 'shop', surface: 'web_js', eventName: 'action', sessionId: 'after', path: '/', userAgent: chrome, props: { action: 'Buy', kind: 'click' } },
      { siteId: 'shop', surface: 'web_js', eventName: 'signup', sessionId: 'after', path: '/', userAgent: chrome },
    ]);
    assert.equal(r.json.accepted, 3);
    const names = (store.db.prepare("SELECT event_name FROM events WHERE session_id = 'after' ORDER BY id").all() as Array<{ event_name: string }>).map((e) => e.event_name);
    assert.deepEqual(names, ['pageview', 'page_exit', 'signup']);
    assert.deepEqual(engagedAdClicks(store.db, 'shop', SINCE, 'fbclid'), []);
    sitePrivacyFor(store.db).set('shop', false, 'test');
    assert.deepEqual(engagedAdClicks(store.db, 'shop', SINCE, 'fbclid').map((c) => c.sessionId), ['before']);
  } finally {
    store.close();
  }
});

test('only an owner in the dashboard can switch privacy mode', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const owner = store.createAccountUser('owner');
    store.addOwnedSite({ siteId: 'shop', domain: 'shop.test' }, owner.id, PAID);
    const viewer = store.createAccountUser('viewer');
    store.setSiteMembership(viewer.id, 'shop', 'viewer');
    const session = (userId: number) => ({ cookie: `ap_session=${store.createSession(userId).token}`, 'sec-fetch-site': 'same-origin' });

    const on = await call(store, 'POST', '/api/tracking/privacy', { siteId: 'shop', on: true }, session(owner.id));
    assert.equal(on.status, 200);
    assert.equal(on.json.privacyMode.setBy, `${owner.email} in the dashboard`);
    assert.equal((await call(store, 'GET', '/api/tracking?siteId=shop', undefined, session(owner.id))).json.privacyMode.on, true);

    const ownerToken = { authorization: `Bearer ${apiTokensFor(store.db).rotate(owner.id).token}` };
    assert.equal((await call(store, 'POST', '/api/tracking/privacy', { siteId: 'shop', on: false }, ownerToken)).status, 403);
    assert.equal((await call(store, 'POST', '/api/tracking/privacy', { siteId: 'shop', on: false }, session(viewer.id))).status, 400);
    assert.equal((await call(store, 'POST', '/api/tracking/privacy', { siteId: 'shop', on: false }, { ...session(owner.id), 'sec-fetch-site': 'cross-site' })).status, 403);
    assert.equal(sitePrivacyFor(store.db).isOn('shop'), true);

    store.deleteSite('shop');
    assert.equal(sitePrivacyFor(store.db).isOn('shop'), false);
  } finally {
    store.close();
  }
});

test('retention removes people\'s visits and ad click records older than 25 months and keeps agents\' visits', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const now = new Date('2029-03-15T00:00:00.000Z');
    const old = '2027-01-01T00:00:00.000Z';
    const recent = '2027-03-01T00:00:00.000Z';
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: 'p', behavior: { pointerEntropy: 0.6 }, timestamp: old });
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: 'q', behavior: { pointerEntropy: 0.6 }, timestamp: recent });
    store.ingest({ siteId: 's', surface: 'edge', eventName: 'pageview', userAgent: 'GPTBot/1.0', timestamp: old });
    assert.equal(pruneOldPeopleData(store.db, now), 1);
    const left = (store.db.prepare('SELECT actor_type, timestamp FROM events ORDER BY timestamp').all() as Array<{ actor_type: string; timestamp: string }>).map((e) => `${e.actor_type} ${e.timestamp.slice(0, 7)}`);
    assert.deepEqual(left, ['ai_trainer 2027-01', 'human 2027-03']);
  } finally {
    store.close();
  }
});
