import assert from 'node:assert/strict';
import test from 'node:test';
import { botCheckRoute } from '../src/botCheckHost.ts';
import { AnalyticsStore } from '../src/db.ts';
import { call } from './httpHarness.ts';

const HOSTS = ['amibotornot.com', 'www.amibotornot.com'];
const MAIN = 'https://fetchedby.com';

test('amibotornot.com serves its own front page and llms.txt, keeps the API, and sends other pages to the main site', () => {
  const route = (path: string, host = 'amibotornot.com', search = '') => botCheckRoute('GET', host, path, search, MAIN, HOSTS);
  assert.deepEqual(route('/'), { page: 'home' });
  assert.deepEqual(route('/llms.txt'), { page: 'llms' });
  assert.equal(route('/api/whoami'), null);
  assert.equal(route('/tracker.js'), null);
  assert.equal(route('/og/amibotornot.png'), null);
  assert.deepEqual(route('/check', 'amibotornot.com', '?goal=out'), { redirect: 'https://fetchedby.com/check?goal=out' });
  assert.deepEqual(route('/', 'www.amibotornot.com', '?a=1'), { redirect: 'https://amibotornot.com/?a=1' });
  assert.equal(route('/', 'fetchedby.com'), null);
  assert.equal(botCheckRoute('POST', 'amibotornot.com', '/', '', MAIN, HOSTS), null);
});

test('the front page records the visit apart from the main site and whoami classifies a bare request', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const page = await call(store, 'GET', '/', undefined, { host: 'amibotornot.com', 'user-agent': 'python-requests/2.32' });
    assert.equal(page.status, 200);
    assert.match(page.text, /Am I a bot or not\?/);
    assert.match(page.text, /utm_source=amibotornot/);
    assert.match(page.text, /data-path="\/amibotornot"/);
    assert.match(page.text, /<meta property="og:image" content="https:\/\/amibotornot\.com\/og\/amibotornot\.png">/);
    assert.match(page.text, /<meta name="twitter:card" content="summary_large_image">/);
    const image = await call(store, 'GET', '/og/amibotornot.png', undefined, { host: 'amibotornot.com' });
    assert.equal(image.headers['content-type'], 'image/png');
    const recorded = store.db.prepare("SELECT path FROM events WHERE site_id = 'useagentpulse'").all() as { path: string }[];
    assert.deepEqual(recorded.map((r) => r.path), ['/amibotornot']);

    const who = await call(store, 'GET', '/api/whoami', undefined, { host: 'amibotornot.com', 'user-agent': 'python-requests/2.32' });
    assert.equal(who.status, 200);
    assert.notEqual(who.json.verdict.actorType, 'human');
    assert.match(who.json.traceId, /^[0-9a-f-]{36}$/);
    assert.equal(who.headers['access-control-allow-origin'], '*');

    const llms = await call(store, 'GET', '/llms.txt', undefined, { host: 'amibotornot.com' });
    assert.match(llms.text, /^# Am I bot or not\?/);
  } finally {
    store.close?.();
  }
});
