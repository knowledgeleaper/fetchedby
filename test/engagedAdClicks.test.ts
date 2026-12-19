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
  const { sendRedditConversions } = await import('../src/redditConversionSender.ts');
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

    assert.equal(await sendRedditConversions(store.db, { ...settings, testId: 't2_test' }, now, fake), 1);
    assert.equal(calls[0]!.body.data.test_id, 't2_test');
    assert.equal(await sendRedditConversions(store.db, settings, now, fake), 1);
    assert.equal(await sendRedditConversions(store.db, settings, now, fake), 0);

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
    await assert.rejects(sendRedditConversions(store.db, settings, now, failing), /400/);
    assert.equal(adConversionLogFor(store.db).sent('reddit', '5555555555555555555'), false);
  } finally {
    store.close();
  }
});
