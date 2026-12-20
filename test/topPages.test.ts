import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { pageKey } from '../src/pageKey.ts';
import { topPages } from '../src/topPages.ts';

const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';

test('tracking tags are dropped from a page address, other parameters stay', () => {
  assert.deepEqual(pageKey('/guide/?rdt_cid=621&utm_campaign=q1&utm_source=reddit'), { page: '/guide/', source: 'reddit' });
  assert.deepEqual(pageKey('/pricing?fbclid=IwAR1'), { page: '/pricing', source: 'facebook' });
  assert.deepEqual(pageKey('/mail/ai/review?status=ready&gclid=x'), { page: '/mail/ai/review?status=ready', source: 'google' });
  assert.deepEqual(pageKey('/mail/ai/review?status=ready'), { page: '/mail/ai/review?status=ready' });
});

test('top pages merge ad-tagged addresses into one page and say where the tagged views came from', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const view = (path: string, session: string) => store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: session, path, behavior: { pointerEntropy: 0.6 } });
    for (let i = 0; i < 3; i++) view(`/guide/?rdt_cid=${i}00000&utm_source=reddit`, `r${i}`);
    view('/guide/', 'organic');
    view('/review?status=ready', 'a');
    view('/review?status=done', 'b');
    store.ingest({ siteId: 's', surface: 'http_edge', eventName: 'pageview', userAgent: 'curl/8.4.0', path: '/terms/' });
    const pages = topPages(store.db, 's', '2000-01-01T00:00:00.000Z');
    const guide = pages.find((p) => p.path === '/guide/')!;
    assert.deepEqual([guide.humanViews, guide.taggedViews, guide.sources], [4, 3, [{ source: 'reddit', views: 3 }]]);
    assert.equal(pages[0]!.path, '/guide/');
    assert.deepEqual(pages.map((p) => p.path).sort(), ['/guide/', '/review?status=done', '/review?status=ready']);
  } finally {
    store.close();
  }
});
