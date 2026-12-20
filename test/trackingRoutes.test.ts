import assert from 'node:assert/strict';
import test from 'node:test';
import { apiTokensFor } from '../src/apiTokens.ts';
import { AnalyticsStore } from '../src/db.ts';
import { call } from './httpHarness.ts';

const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const PAID = { plan: 'month', paidUntil: '2999-01-01T00:00:00.000Z' };

test('the dashboard tracking API lists, previews, adds, makes a goal of, removes and restores rules for site owners', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const owner = store.createAccountUser('owner');
    store.addOwnedSite({ siteId: 'shop', domain: 'shop.test' }, owner.id, PAID);
    const viewer = store.createAccountUser('viewer');
    store.setSiteMembership(viewer.id, 'shop', 'viewer');
    store.ingest({ siteId: 'shop', surface: 'web_js', eventName: 'action', userAgent: chrome, sessionId: 'a', path: '/pricing', behavior: { pointerEntropy: 0.6 }, props: { action: 'Book a demo', kind: 'link', target: '/demo', selector: 'section#hero > a.btn', depth: 8 } });

    const session = { cookie: `ap_session=${store.createSession(owner.id).token}`, 'sec-fetch-site': 'same-origin' };
    const viewerAuth = { authorization: `Bearer ${apiTokensFor(store.db).rotate(viewer.id).token}` };

    const page = await call(store, 'GET', '/api/tracking?siteId=shop', undefined, session);
    assert.equal(page.status, 200);
    assert.equal(page.json.canEdit, true);
    assert.equal(page.json.clickables[0].text, 'Book a demo');
    assert.match(page.json.goal.engagedVisit, /^default/);

    const rule = { siteId: 'shop', name: 'Book demo', kind: 'click', page: '/pricing', selector: '#hero a.btn' };
    const preview = await call(store, 'POST', '/api/tracking/preview', rule, session);
    assert.equal(preview.json.counted.peopleSessions, 1);
    const added = await call(store, 'POST', '/api/tracking/add', rule, session);
    assert.equal(added.json.rule.createdBy, `${owner.email} in the dashboard`);
    const goal = await call(store, 'POST', '/api/tracking/goal', { siteId: 'shop', id: added.json.rule.id }, session);
    assert.equal(goal.json.goal.engagedVisit, 'goal: Book demo');
    assert.equal((await call(store, 'POST', '/api/tracking/remove', { siteId: 'shop', id: added.json.rule.id }, session)).status, 200);
    assert.equal((await call(store, 'POST', '/api/tracking/restore', { siteId: 'shop', id: added.json.rule.id }, session)).status, 200);

    const fromElsewhere = await call(store, 'POST', '/api/tracking/add', { ...rule, name: 'Sneaky' }, { ...session, 'sec-fetch-site': 'cross-site' });
    assert.equal(fromElsewhere.status, 403);
    const asForm = await call(store, 'POST', '/api/tracking/add', `name=Sneaky&kind=page&page=/x&siteId=shop`, { ...session, 'content-type': 'application/x-www-form-urlencoded' });
    assert.equal(asForm.status, 403);

    assert.equal((await call(store, 'GET', '/api/tracking?siteId=shop', undefined, viewerAuth)).json.canEdit, false);
    const refused = await call(store, 'POST', '/api/tracking/add', { ...rule, name: 'Viewer rule' }, viewerAuth);
    assert.equal(refused.status, 400);
    assert.match(refused.json.error, /Only an owner/);
    assert.equal((await call(store, 'GET', '/api/tracking?siteId=other', undefined, viewerAuth)).status, 400);
    assert.equal((await call(store, 'POST', '/api/tracking/constructor', rule, session)).status, 404);
    assert.equal((await call(store, 'GET', '/api/tracking')).status, 401);
  } finally {
    store.close();
  }
});

test('the dashboard loads its tracking script', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const script = await call(store, 'GET', '/dashboard-tracking.js');
    assert.equal(script.status, 200);
    assert.match(script.text, /window\.loadTracking/);
  } finally {
    store.close();
  }
});
