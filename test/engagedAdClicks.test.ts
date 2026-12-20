import assert from 'node:assert/strict';
import test from 'node:test';
import { adConversionLogFor } from '../src/adConversionLog.ts';
import { AnalyticsStore } from '../src/db.ts';
import { engagedAdClicks } from '../src/engagedAdClicks.ts';

const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const SINCE = '2020-01-01T00:00:00.000Z';

function click(store: AnalyticsStore, session: string, clickId: string, scrollEvents: number, then?: string) {
  const path = `/?utm_campaign=us_test&rdt_cid=${clickId}`;
  store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: session, path, behavior: { pointerEntropy: 0.6 } });
  store.ingest({ siteId: 's', surface: 'web_js', eventName: 'page_exit', userAgent: chrome, sessionId: session, path, durationMs: 14_000, behavior: { pointerEntropy: 0.6, scrollEvents } });
  if (then) store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: session, path: then, behavior: { pointerEntropy: 0.6 } });
}

test('only ad clicks whose visit scrolled, moved on or acted count as engaged, each click once', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    click(store, 'idle', '1111111111111111111', 0);
    click(store, 'scrolled', '2222222222222222222', 6);
    click(store, 'browsed', '3333333333333333333', 0, '/pricing');
    click(store, 'forged', 'bad id"><script>', 9);
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: 'organic', path: '/', behavior: { pointerEntropy: 0.6 } });
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'page_exit', userAgent: chrome, sessionId: 'organic', path: '/', durationMs: 30_000, behavior: { pointerEntropy: 0.6, scrollEvents: 40 } });
    store.ingest({ siteId: 's', surface: 'http_edge', eventName: 'pageview', userAgent: 'curl/8.4.0', path: '/?rdt_cid=4444444444444444444' });

    const engaged = engagedAdClicks(store.db, 's', SINCE, 'rdt_cid');
    assert.deepEqual(engaged.map((c) => c.clickId).sort(), ['2222222222222222222', '3333333333333333333']);

    const log = adConversionLogFor(store.db);
    const first = engaged[0]!;
    log.record({ network: 'reddit', clickId: first.clickId, siteId: 's', sessionId: first.sessionId, event: 'ViewContent', clickedAt: first.clickedAt, sentAt: SINCE });
    log.record({ network: 'reddit', clickId: first.clickId, siteId: 's', sessionId: first.sessionId, event: 'ViewContent', clickedAt: first.clickedAt, sentAt: SINCE });
    assert.equal(log.sent('reddit', first.clickId), true);
    assert.equal(store.db.prepare('SELECT COUNT(*) AS n FROM ad_conversions').get()!.n, 1);
  } finally {
    store.close();
  }
});

test('engaged Reddit clicks are posted once as the chosen standard event, and test mode records nothing', async () => {
  const { redditCapiSettings } = await import('../src/redditCapi.ts');
  const { redditTarget } = await import('../src/redditCapi.ts');
  const { sendAdConversions } = await import('../src/adConversionSender.ts');
  const env = { AGENTPULSE_REDDIT_PIXEL_ID: 'a2_x', AGENTPULSE_REDDIT_CAPI_TOKEN: 'tok', AGENTPULSE_REDDIT_SITE: 's' };
  const target = redditTarget(env)!;
  const testTarget = redditTarget({ ...env, AGENTPULSE_REDDIT_TEST_ID: 't2_test' })!;
  assert.equal(redditCapiSettings({ AGENTPULSE_REDDIT_PIXEL_ID: 'a2_x', AGENTPULSE_REDDIT_CAPI_TOKEN: '<Conversions API access token>', AGENTPULSE_REDDIT_SITE: 's' }), undefined);
  assert.equal(redditCapiSettings({ AGENTPULSE_REDDIT_PIXEL_ID: 'a2_x', AGENTPULSE_REDDIT_CAPI_TOKEN: 't', AGENTPULSE_REDDIT_SITE: 's', AGENTPULSE_REDDIT_EVENT: 'CUSTOM' }), undefined);
  const settings = redditCapiSettings({ AGENTPULSE_REDDIT_PIXEL_ID: 'a2_x', AGENTPULSE_REDDIT_CAPI_TOKEN: 'tok', AGENTPULSE_REDDIT_SITE: 's' })!;
  assert.equal(settings.trackingType, 'PAGE_VISIT');

  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    click(store, 'idle', '1111111111111111111', 0);
    click(store, 'scrolled', '2222222222222222222', 6);
    const calls: Array<{ url: string; headers: Record<string, string>; body: any }> = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) });
      return new Response('{"data":{"message":"ok"}}', { status: 200 });
    }) as unknown as typeof fetch;
    const now = new Date(Date.now() + 60_000);

    assert.equal(await sendAdConversions(store.db, testTarget, now, fake), 1);
    assert.equal(calls[0]!.body.data.test_id, 't2_test');
    assert.equal(await sendAdConversions(store.db, target, now, fake), 1);
    assert.equal(await sendAdConversions(store.db, target, now, fake), 0);

    const real = calls[1]!;
    assert.equal(real.url, 'https://ads-api.reddit.com/api/v3/pixels/a2_x/conversion_events');
    assert.equal(real.headers.authorization, 'Bearer tok');
    const [event] = real.body.data.events;
    assert.equal(event.click_id, '2222222222222222222');
    assert.deepEqual(event.type, { tracking_type: 'PAGE_VISIT' });
    assert.equal(event.action_source, 'WEBSITE');
    assert.equal(typeof event.event_at, 'number');
    assert.equal(real.body.data.test_id, undefined);

    click(store, 'later', '5555555555555555555', 3);
    const failing = (async () => new Response('{"error":{"message":"bad"}}', { status: 400 })) as unknown as typeof fetch;
    await assert.rejects(sendAdConversions(store.db, target, now, failing), /400/);
    assert.equal(adConversionLogFor(store.db).sent('reddit', '5555555555555555555'), false);
  } finally {
    store.close();
  }
});

test('engaged Meta clicks carry fbc, the page and the browser, and only fbclid landings keep a user agent', async () => {
  const { metaCapiSettings, metaTarget } = await import('../src/metaCapi.ts');
  const { sendAdConversions } = await import('../src/adConversionSender.ts');
  const env = { AGENTPULSE_META_PIXEL_ID: '123', AGENTPULSE_META_CAPI_TOKEN: 'mtok', AGENTPULSE_META_SITE: 's' };
  assert.equal(metaCapiSettings({ ...env, AGENTPULSE_META_EVENT: 'PageVisitX' }), undefined);
  assert.equal(metaCapiSettings({ ...env, AGENTPULSE_META_EVENT: 'lead' })!.event, 'Lead');

  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    store.upsertSite({ siteId: 's', domain: 'Example.com' });
    const fbclid = 'IwAR3x_Ab-Cd.9';
    const visit = (session: string, path: string, scrollEvents: number) => {
      store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: session, path, behavior: { pointerEntropy: 0.6 } });
      store.ingest({ siteId: 's', surface: 'web_js', eventName: 'page_exit', userAgent: chrome, sessionId: session, path, durationMs: 14_000, behavior: { pointerEntropy: 0.6, scrollEvents } });
    };
    visit('meta', `/pricing?utm_source=fb&fbclid=${fbclid}`, 5);
    visit('plain', '/pricing', 5);
    const agents = store.db.prepare("SELECT session_id s, json_extract(props_json, '$.click_user_agent') ua FROM events WHERE event_name = 'pageview' ORDER BY s").all() as Array<{ s: string; ua: string | null }>;
    assert.deepEqual(agents.map((a) => [a.s, a.ua]), [['meta', chrome], ['plain', null]]);

    const calls: Array<{ url: string; body: any }> = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response('{"events_received":1}', { status: 200 });
    }) as unknown as typeof fetch;
    const now = new Date(Date.now() + 60_000);
    assert.equal(await sendAdConversions(store.db, metaTarget({ ...env, AGENTPULSE_META_TEST_CODE: 'TEST1' })!, now, fake), 1);
    assert.equal(calls[0]!.body.test_event_code, 'TEST1');
    assert.equal(await sendAdConversions(store.db, metaTarget(env)!, now, fake), 1);
    assert.equal(await sendAdConversions(store.db, metaTarget(env)!, now, fake), 0);

    const real = calls[1]!;
    assert.equal(real.url, 'https://graph.facebook.com/v27.0/123/events?access_token=mtok');
    assert.equal(real.body.test_event_code, undefined);
    const [event] = real.body.data;
    assert.equal(event.event_name, 'ViewContent');
    assert.equal(event.action_source, 'website');
    assert.equal(event.event_source_url, 'https://example.com/pricing');
    assert.equal(event.user_data.client_user_agent, chrome);
    assert.match(event.user_data.fbc, new RegExp(`^fb\\.1\\.\\d{13}\\.${fbclid.replace('.', '\\.')}$`));
    assert.equal(event.event_time, Math.floor(Number(event.user_data.fbc.split('.')[2]) / 1000));
  } finally {
    store.close();
  }
});

test('deleting a site removes its analytics and ad click records, and leaves other sites alone', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    store.upsertSite({ siteId: 'gone' });
    store.upsertSite({ siteId: 'kept' });
    for (const siteId of ['gone', 'kept']) {
      store.ingest({ siteId, surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: siteId, path: '/' });
      adConversionLogFor(store.db).record({ network: 'reddit', clickId: siteId, siteId, sessionId: siteId, event: 'PAGE_VISIT', clickedAt: SINCE, sentAt: SINCE });
    }
    assert.equal(store.deleteSite('gone'), true);
    const left = (table: string) => (store.db.prepare(`SELECT site_id s FROM ${table} ORDER BY s`).all() as Array<{ s: string }>).map((r) => r.s);
    assert.deepEqual(left('events'), ['kept']);
    assert.deepEqual(left('ad_conversions'), ['kept']);
    assert.equal(store.deleteSite('gone'), false);
  } finally {
    store.close();
  }
});

test('with a goal set, only ad clicks whose visit reached the goal are engaged; removing its rule goes back to the default', async () => {
  const { siteGoalsFor } = await import('../src/siteGoal.ts');
  const { trackingRulesFor } = await import('../src/trackingRuleStore.ts');
  const { parseTrackingRule } = await import('../src/trackingRule.ts');
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    click(store, 'scrolled', '2222222222222222222', 6);
    click(store, 'booked', '3333333333333333333', 0);
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'action', userAgent: chrome, sessionId: 'booked', path: '/', behavior: { pointerEntropy: 0.6 }, props: { action: 'Book a demo', kind: 'link', target: '/demo', selector: 'a.btn' } });
    const ids = () => engagedAdClicks(store.db, 's', SINCE, 'rdt_cid').map((c) => c.clickId).sort();
    assert.deepEqual(ids(), ['2222222222222222222', '3333333333333333333']);

    const parsed = parseTrackingRule({ name: 'Book demo', kind: 'click', text: 'Book a demo' });
    assert.ok('rule' in parsed);
    const rule = trackingRulesFor(store.db).add('s', parsed.rule, 'test');
    assert.ok(!('error' in rule));
    siteGoalsFor(store.db).set('s', rule.id, 'test');
    assert.deepEqual(ids(), ['3333333333333333333']);
    assert.equal(engagedAdClicks(store.db, 's', SINCE, 'rdt_cid', null).length, 2);

    trackingRulesFor(store.db).remove('s', rule.id, 'test');
    assert.deepEqual(ids(), ['2222222222222222222', '3333333333333333333']);
  } finally {
    store.close();
  }
});
