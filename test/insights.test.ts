import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { siteInsights } from '../src/insights.ts';
import { querySemanticMetric } from '../src/metrics.ts';
import { weeklyEmail } from '../src/weeklyEmail.ts';
import { weeklyReport } from '../src/weeklyReport.ts';

const person = { siteId: 's', surface: 'web_js' as const, userAgent: 'Mozilla/5.0 Chrome/130.0', behavior: { pointerEntropy: 0.7 } };
const agent = { siteId: 's', surface: 'web_js' as const, userAgent: 'Mozilla/5.0 HeadlessChrome/130.0', behavior: { webdriver: true } };
const ids = (store: AnalyticsStore) => siteInsights(store, 's').map((i) => i.id);

test('agents attempting checkout without a recorded purchase is flagged to act on, with its evidence', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    for (const [i, action] of ['Checkout', 'Checkout', 'snipcart-billing-form'].entries()) {
      store.ingest({ ...agent, sessionId: `a${i}`, eventName: 'action', path: '/books/one?utm_source=chatgpt.com', props: { action, kind: i === 2 ? 'submit' : 'click' } });
    }
    const [first] = siteInsights(store, 's');
    assert.equal(first.id, 'agent_checkout_trouble');
    assert.equal(first.level, 'act');
    assert.match(first.finding, /3 checkout, cart or order attempts over 3 visits/);
    assert.doesNotMatch(first.finding, /utm_source/);

    store.ingest({ ...agent, sessionId: 'a0', eventName: 'purchase', path: '/thanks' });
    assert.equal(siteInsights(store, 's')[0].level, 'watch', 'once agents complete purchases it is no longer a failure');
  } finally {
    store.close();
  }
});

test('quiet sites get no advice, and a busy site without goals is told to track them', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    store.ingest({ ...person, sessionId: 'p', eventName: 'pageview', path: '/' });
    assert.deepEqual(ids(store), []);
    for (let i = 0; i < 50; i++) store.ingest({ ...person, sessionId: `p${i}`, eventName: 'pageview', path: i % 2 ? '/' : '/pricing' });
    assert.ok(ids(store).includes('no_conversion_tracking'));
    assert.ok(ids(store).includes('intent_without_conversion'), '25 people reached /pricing and none converted');
    assert.ok(ids(store).includes('dead_end_landings'));
    store.ingest({ ...person, sessionId: 'p1', eventName: 'signup', path: '/pricing' });
    assert.equal(ids(store).includes('no_conversion_tracking'), false);
  } finally {
    store.close();
  }
});

test('AI fetch failures, AI referrals and bot-heavy traffic each produce advice; the metric and weekly email carry it', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    store.upsertSite({ siteId: 's', name: 'Shop' });
    for (let i = 0; i < 2; i++) store.ingest({ siteId: 's', surface: 'http_edge', eventName: 'pageview', path: '/app', userAgent: 'ChatGPT-User/1.0', statusCode: 200, behavior: { emptyShell: true } });
    for (let i = 0; i < 2; i++) store.ingest({ ...person, sessionId: `c${i}`, eventName: 'pageview', path: '/guide', referrer: 'https://chatgpt.com/' });
    for (let i = 0; i < 100; i++) store.ingest({ siteId: 's', surface: 'http_edge', eventName: 'pageview', path: `/p${i}`, userAgent: 'python-requests/2.31' });
    const found = ids(store);
    for (const id of ['ai_cant_read', 'ai_assistant_referrals', 'automated_traffic']) assert.ok(found.includes(id), id);

    const metric = querySemanticMetric(store, 'recommendations', 's', 168).data as Array<{ id: string; basis: string }>;
    assert.ok(metric.every((m) => m.basis.includes('last 7 days')));

    const mail = weeklyEmail('owner@example.com', 's', weeklyReport(store, 's'), { publicUrl: 'https://fetchedby.com', unsubscribe: 'https://fetchedby.com/u' });
    assert.match(mail.html, /What to do this week/);
    assert.match(mail.text, /AI assistants can't read some of your pages/);
  } finally {
    store.close();
  }
});

test('a site counted only by the page script is told AI fetchers are missing, until server logs arrive', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    for (let i = 0; i < 19; i++) store.ingest({ ...person, sessionId: `b${i}`, eventName: 'pageview', path: '/' });
    assert.equal(ids(store).includes('browser_only_counting'), false);
    store.ingest({ ...person, sessionId: 'b19', eventName: 'pageview', path: '/' });
    assert.ok(ids(store).includes('browser_only_counting'));
    store.ingest({ siteId: person.siteId, surface: 'http_edge', eventName: 'pageview', path: '/', userAgent: 'ChatGPT-User/1.0', statusCode: 200 });
    assert.equal(ids(store).includes('browser_only_counting'), false);
  } finally {
    store.close();
  }
});
