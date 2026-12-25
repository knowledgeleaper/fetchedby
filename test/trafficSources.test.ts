import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { clearDemoCache } from '../src/demoData.ts';
import { querySemanticMetric } from '../src/metrics.ts';
import { arrivalsBySource, sourceLabel, sourceTag } from '../src/trafficSources.ts';
import { call } from './httpHarness.ts';

const chrome = 'Mozilla/5.0 Chrome/130.0';

test('sources are named from the referrer or a ref / utm_source tag', () => {
  assert.equal(sourceTag('/?ref=HN'), 'hn');
  assert.equal(sourceTag('/docs?utm_source=newsletter&utm_medium=email'), 'newsletter');
  assert.equal(sourceTag('/?utm=tribe'), 'tribe');
  assert.equal(sourceTag('/docs'), undefined);
  assert.equal(sourceLabel('hn', undefined, true), 'Hacker News');
  assert.equal(sourceLabel('chatgpt.com', undefined, true), 'ChatGPT');
  assert.equal(sourceLabel('www.producthunt.com', undefined, false), 'Product Hunt');
  assert.equal(sourceLabel(null, 'news.ycombinator.com', true), 'Hacker News');
  assert.equal(sourceLabel(null, 'old.reddit.com', true), 'Reddit');
  assert.equal(sourceLabel(null, undefined, true), 'Direct or unknown');
  assert.equal(sourceLabel(null, 'cheap-pills.example', true), 'Other sites');
  assert.equal(sourceLabel(null, 'cheap-pills.example', false), 'cheap-pills.example');
});

test('a visit from Hacker News is counted once, keeps its session, and shows on the demo', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const page = await call(store, 'GET', '/?ref=hn', undefined, { 'user-agent': chrome, referer: 'https://news.ycombinator.com/', host: 'fetchedby.com' });
    const traceId = /name="agentpulse-trace" content="([^"]+)"/.exec(page.text)![1];
    await call(store, 'POST', '/api/ingest', {
      siteId: 'useagentpulse', traceId, sessionId: 'sess-1', surface: 'web_js', eventName: 'pageview',
      path: '/?ref=hn', referrer: 'https://news.ycombinator.com/', behavior: { pointerEntropy: 0.6 },
    });
    // Clicking through to the docs is navigation, not a new arrival
    await call(store, 'GET', '/docs', undefined, { 'user-agent': chrome, referer: 'https://fetchedby.com/?ref=hn', host: 'fetchedby.com' });
    await call(store, 'GET', '/llms.txt', undefined, { 'user-agent': 'ChatGPT-User/1.0', referer: 'https://spam.example/' });

    const rows = store.db.prepare("SELECT path, session_id AS sessionId, referrer FROM events WHERE site_id = 'useagentpulse' ORDER BY id").all() as Array<{ path: string; sessionId: string | null; referrer: string | null }>;
    assert.equal(rows.length, 3);
    assert.deepEqual({ ...rows[0] }, { path: '/', sessionId: 'sess-1', referrer: 'https://news.ycombinator.com/' });
    assert.equal(rows[1].referrer, null);

    const sources = querySemanticMetric(store, 'traffic_sources', 'useagentpulse', 24).data as Array<{ source: string; people: number; agents: number }>;
    assert.deepEqual(sources.find((s) => s.source === 'Hacker News'), { source: 'Hacker News', people: 1, agents: 0, unconfirmed: 0, conversions: 0, landingPages: [{ name: '/', visits: 1 }], campaigns: [] });
    assert.ok(sources.find((s) => s.source === 'spam.example'));

    clearDemoCache();
    const demo = await call(store, 'GET', '/demo?range=24h', undefined, { authorization: 'Bearer operator' });
    assert.match(demo.text, /<td>Hacker News<\/td>/);
    assert.match(demo.text, /<td>Other sites<\/td>/);
    assert.doesNotMatch(demo.text, /spam\.example/);
  } finally {
    store.close();
  }
});

test('a site\'s own hosts, learned from its tag, are not sources; campaigns and landing pages are kept', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    store.upsertSite({ siteId: 'blog' });
    const human = { siteId: 'blog', surface: 'web_js', eventName: 'pageview', userAgent: chrome, behavior: { pointerEntropy: 0.6 }, pageHost: 'www.blog.test' };
    await call(store, 'POST', '/api/ingest', [
      { ...human, sessionId: 'a', path: '/launch?utm_source=producthunt&utm_campaign=launch-day' },
      { ...human, sessionId: 'b', path: '/pricing', referrer: 'https://www.producthunt.com/posts/fetchedby' },
      { ...human, sessionId: 'c', path: '/docs', referrer: 'https://blog.test/' },
      { ...human, sessionId: 'd', path: '/', referrer: 'https://www.facebook.com/' },
    ]);
    const sources = querySemanticMetric(store, 'traffic_sources', 'blog', 24).data as Array<{ source: string; people: number; landingPages: { name: string }[]; campaigns: { name: string }[] }>;
    assert.equal(sources.some((s) => s.source === 'blog.test'), false, 'a link from blog.test to www.blog.test is navigation');
    const ph = sources.find((s) => s.source === 'Product Hunt')!;
    assert.equal(ph.people, 2);
    assert.deepEqual(ph.landingPages.map((p) => p.name).sort(), ['/launch', '/pricing']);
    assert.deepEqual(ph.campaigns.map((c) => c.name), ['launch-day']);
    assert.ok(sources.find((s) => s.source === 'Facebook'));
  } finally {
    store.close();
  }
});

test('an ad click with no referrer and no utm_source is credited by its click ID, including page views stored before', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    assert.equal(sourceTag('/check?rdt_cid=123&utm_campaign=c'), 'reddit');
    assert.equal(sourceTag('/?fbclid=x'), 'facebook');
    assert.equal(sourceTag('/?utm_source=newsletter&gclid=x'), 'newsletter');
    store.upsertSite({ siteId: 'shop' });
    const visit = { siteId: 'shop', surface: 'web_js' as const, eventName: 'pageview', userAgent: 'Mozilla/5.0 (iPhone) Safari/604.1', behavior: { pointerEntropy: 0.6 } };
    store.ingest({ ...visit, sessionId: 'a', path: '/check?rdt_cid=1&utm_campaign=reddit-check' });
    store.ingest({ ...visit, sessionId: 'b', path: '/check?utm_campaign=reddit-check&rdt_cid=2' });
    store.db.prepare("UPDATE events SET props_json = json_remove(props_json, '$.source_tag') WHERE session_id = 'b'").run();
    const rows = arrivalsBySource(store, 'shop', '2000-01-01', true);
    assert.deepEqual(rows.map((r) => [r.source, r.people + r.unconfirmed]), [['Reddit', 2]]);
  } finally {
    store.close();
  }
});
