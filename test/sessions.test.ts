import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { AnalyticsStore } from '../src/db.ts';
import { querySemanticMetric } from '../src/metrics.ts';
import { listSessionJourneys } from '../src/sessionJourneys.ts';
import { call, withEnv } from './httpHarness.ts';

const TRACKER = readFileSync(new URL('../src/tracker.js', import.meta.url), 'utf8');

function at(minutesAgo: number) {
  return new Date(Date.now() - minutesAgo * 60_000).toISOString();
}

function seed(store: AnalyticsStore) {
  const human = { siteId: 's', surface: 'web_js' as const, userAgent: 'Mozilla/5.0 Chrome/130.0', behavior: { pointerEntropy: 0.7 } };
  store.ingest({ ...human, sessionId: 'a', eventName: 'pageview', path: '/', timestamp: at(10) });
  store.ingest({ ...human, sessionId: 'a', eventName: 'pageview', path: '/pricing', timestamp: at(8) });
  store.ingest({ ...human, sessionId: 'a', eventName: 'page_exit', path: '/pricing', durationMs: 120_000, timestamp: at(6) });
  store.ingest({ ...human, sessionId: 'b', eventName: 'pageview', path: '/docs', timestamp: at(5) });
}

test('session_summary reports sessions, pages per session, bounce rate, duration and entry/exit pages', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    seed(store);
    const { data } = querySemanticMetric(store, 'session_summary', 's', 24) as { data: any };
    assert.equal(data.sessions, 2);
    const human = data.byActorType.find((r: { actorType: string }) => r.actorType === 'human');
    assert.equal(human.pagesPerSession, 1.5);
    assert.equal(human.bounceRate, 0.5);
    assert.equal(human.avgDurationSec, 120);
    assert.deepEqual(data.entryPages.map((p: { path: string }) => p.path).sort(), ['/', '/docs']);
    assert.deepEqual(data.exitPages.map((p: { path: string }) => p.path).sort(), ['/docs', '/pricing']);
  } finally {
    store.close();
  }
});

test('session journeys list pages in order with time on page, newest session first', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    seed(store);
    const [latest, earlier] = listSessionJourneys(store, 's', 10);
    assert.equal(latest.sessionId, 'b');
    assert.equal(earlier.sessionId, 'a');
    assert.equal(earlier.actorType, 'human');
    assert.equal(earlier.durationSec, 240);
    assert.deepEqual(earlier.steps.map((s) => `${s.eventName} ${s.path}`), ['pageview /', 'pageview /pricing', 'page_exit /pricing']);
  } finally {
    store.close();
  }
});

test('GET /api/sessions needs a token that can read the site', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const restoreEnv = withEnv({ AGENTPULSE_API_TOKEN: 'test-owner-token' });
  try {
    seed(store);
    assert.equal((await call(store, 'GET', '/api/sessions?siteId=s')).status, 401);
    const r = await call(store, 'GET', '/api/sessions?siteId=s', undefined, { authorization: 'Bearer test-owner-token' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.json.sessions.map((x: { sessionId: string }) => x.sessionId), ['b', 'a']);
  } finally {
    store.close();
    restoreEnv();
  }
});

function fakeBrowser(storage: Map<string, string>, attrs: Record<string, string> = {}, page: { search?: string; referrer?: string } = {}) {
  const sent: any[] = [];
  const listeners: Record<string, Array<() => void>> = {};
  const timers: Array<() => void> = [];
  const location = { pathname: '/', search: page.search ?? '', host: 'shop.test' };
  const history = { pushState(_s: unknown, _t: string, path: string) { [location.pathname, location.search = ''] = path.split(/(?=\?)/); } };
  const on = (type: string, fn: () => void) => { (listeners[type] ??= []).push(fn); };
  const context: Record<string, any> = {
    document: {
      currentScript: { getAttribute: (k: string) => ({ 'data-site': 'site-1', 'data-endpoint': 'https://ap.test/api/ingest', ...attrs })[k] ?? null },
      querySelector: () => null, referrer: page.referrer ?? '', visibilityState: 'visible', addEventListener: on,
    },
    location, history,
    navigator: { webdriver: false, sendBeacon: (_url: string, blob: Blob) => { sent.push(blob); return true; } },
    localStorage: { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, v: string) => storage.set(k, v) },
    innerWidth: 1200, innerHeight: 800, crypto: globalThis.crypto, Blob, JSON, URL, Date, Math, Number, Boolean,
    setTimeout: (fn: () => void) => timers.push(fn),
  };
  context.window = context;
  context.addEventListener = on;
  runInNewContext(TRACKER, context);
  return {
    location, history, fire: (type: string) => listeners[type]?.forEach((fn) => fn()), runTimers: () => timers.splice(0).forEach((fn) => fn()),
    events: async () => Promise.all(sent.map(async (b: Blob) => ({ type: b.type, ...JSON.parse(await b.text()) }))),
  };
}

test('the tracker stores nothing in the browser, sends no session id, and records time on page on exit', async () => {
  const storage = new Map<string, string>();
  const page = fakeBrowser(storage);
  page.runTimers();
  page.history.pushState({}, '', '/pricing');
  page.fire('pagehide');
  const events = await page.events();
  assert.deepEqual(events.map((e) => `${e.eventName} ${e.path}`), ['pageview /', 'page_exit /', 'pageview /pricing', 'page_exit /pricing']);
  assert.ok(events.every((e) => e.sessionId === undefined && e.sessionsOff === undefined && e.gpc === undefined));
  assert.equal(events[0].type, 'text/plain');
  assert.equal(storage.size, 0);
});

test('data-query="tags" keeps campaign tags and drops keys and tokens from the path and referrer', async () => {
  const page = fakeBrowser(new Map(), { 'data-query': 'tags' }, { search: '?key=abc123&login=admin&utm_source=news&gclid=g1', referrer: 'https://mail.test/open?token=t1' });
  page.runTimers();
  page.history.pushState({}, '', '/account?nonce=n1&utm_campaign=jan');
  page.fire('pagehide');
  const events = await page.events();
  assert.deepEqual(events.map((e) => e.path), ['/?utm_source=news&gclid=g1', '/?utm_source=news&gclid=g1', '/account?utm_campaign=jan', '/account?utm_campaign=jan']);
  assert.equal(events[0].referrer, 'https://mail.test/open');
  assert.doesNotMatch(JSON.stringify(events), /abc123|admin|n1|t1/);
});

test('data-sessions="off" asks the server for no sessions', async () => {
  const page = fakeBrowser(new Map(), { 'data-sessions': 'off' });
  page.runTimers();
  assert.equal((await page.events())[0].sessionsOff, true);
});

test('the server groups a visitor\'s page script events into sessions that end after 30 idle minutes', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const visitor = { siteId: 's', surface: 'web_js' as const, userAgent: 'Mozilla/5.0 Chrome/130.0', ip: '203.0.113.9', behavior: { pointerEntropy: 0.7 } };
    const day = new Date().toISOString().slice(0, 10);
    const t = (minute: number) => `${day}T${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}:00.000Z`;
    const a = store.ingest({ ...visitor, eventName: 'pageview', path: '/', timestamp: t(60) });
    const b = store.ingest({ ...visitor, eventName: 'pageview', path: '/pricing', timestamp: t(85) });
    const c = store.ingest({ ...visitor, eventName: 'pageview', path: '/', timestamp: t(120) });
    const other = store.ingest({ ...visitor, ip: '198.51.100.4', eventName: 'pageview', path: '/', timestamp: t(86) });
    const off = store.ingest({ ...visitor, sessionsOff: true, eventName: 'pageview', path: '/', timestamp: t(87) });
    const agent = store.ingest({ siteId: 's', surface: 'edge', eventName: 'pageview', path: '/', userAgent: 'GPTBot/1.0', timestamp: t(88) });
    assert.ok(a.sessionId);
    assert.equal(b.sessionId, a.sessionId);
    assert.notEqual(c.sessionId, a.sessionId);
    assert.ok(other.sessionId && other.sessionId !== a.sessionId);
    assert.equal(off.sessionId, null);
    assert.equal(agent.sessionId, null);
    assert.equal(store.ingest({ ...visitor, sessionId: 'from-an-old-tracker', eventName: 'pageview', path: '/', timestamp: t(89) }).sessionId, 'from-an-old-tracker');
  } finally {
    store.close();
  }
});
