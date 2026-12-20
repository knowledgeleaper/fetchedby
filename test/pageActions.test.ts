import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { AnalyticsStore } from '../src/db.ts';
import { querySemanticMetric } from '../src/metrics.ts';

const TRACKER = readFileSync(new URL('../src/tracker.js', import.meta.url), 'utf8');

function element(tagName: string, attrs: Record<string, string> = {}, extra: Record<string, unknown> = {}) {
  const el: Record<string, any> = {
    tagName, textContent: '', ...extra,
    getAttribute: (k: string) => attrs[k] ?? null,
    hasAttribute: (k: string) => k in attrs,
  };
  el.closest = () => el;
  return el;
}

function page(attrs: Record<string, string> = {}) {
  const sent: Blob[] = [];
  const listeners: Record<string, Array<(e: unknown) => void>> = {};
  const on = (type: string, fn: (e: unknown) => void) => { (listeners[type] ??= []).push(fn); };
  const location = { pathname: '/pricing', search: '', host: 'shop.test', href: 'https://shop.test/pricing' };
  const context: Record<string, any> = {
    document: {
      currentScript: { getAttribute: (k: string) => ({ 'data-site': 's', ...attrs })[k] ?? null },
      querySelector: () => null, referrer: '', visibilityState: 'visible', addEventListener: on,
    },
    location, history: { pushState() {} },
    navigator: { webdriver: false, sendBeacon: (_u: string, b: Blob) => { sent.push(b); return true; } },
    localStorage: { getItem: () => null, setItem() {} },
    innerWidth: 1200, innerHeight: 800, crypto: globalThis.crypto, Blob, JSON, Date, Math, Number, Boolean, URL,
    setTimeout: () => 0,
  };
  context.window = context;
  context.addEventListener = on;
  runInNewContext(TRACKER, context);
  return {
    fire: (type: string, target: unknown) => listeners[type]?.forEach((fn) => fn({ target })),
    actions: async () => (await Promise.all(sent.map(async (b) => JSON.parse(await b.text())))).filter((e) => e.eventName === 'action').map((e) => e.props),
  };
}

test('the tracker records named clicks, buttons, outbound links, downloads and form submits, never form contents', async () => {
  const p = page();
  p.fire('click', element('BUTTON', { 'data-fb-action': 'add_to_cart' }));
  p.fire('click', element('BUTTON', {}, { textContent: '  Show   pricing  details ' }));
  p.fire('click', element('A', {}, { href: 'https://github.com/acme/repo?x=1' }));
  p.fire('click', element('A', {}, { href: 'https://shop.test/files/guide.pdf' }));
  p.fire('click', element('A', {}, { href: 'https://shop.test/about' }));
  p.fire('click', element('BUTTON', {}, { type: 'submit', form: {}, textContent: 'Send' }));
  p.fire('submit', element('FORM', { name: 'signup', action: '/join' }, { elements: [{ value: 'secret@example.com' }] }));
  assert.deepEqual(await p.actions(), [
    { action: 'add_to_cart', kind: 'click', selector: 'button' },
    { action: 'Show pricing details', kind: 'click', selector: 'button' },
    { action: 'outbound', kind: 'outbound', target: 'github.com/acme/repo', selector: 'a' },
    { action: 'download', kind: 'download', target: '/files/guide.pdf', selector: 'a' },
    { action: 'link', kind: 'link', target: '/about', selector: 'a' },
    { action: 'signup', kind: 'submit', target: '/join', selector: 'form' },
  ]);
});

test('each click carries a short element path for rules to target, masks emails and long numbers, and stops at 50 a page', async () => {
  const p = page();
  const hero = element('SECTION', { id: 'hero' });
  const wrap = element('DIV', { class: 'cta-row css-1x9f2k3 x' });
  wrap.parentElement = hero;
  const cta = element('A', { class: 'btn btn-primary big' }, { href: 'https://shop.test/demo?ref=1', textContent: 'Book a demo', parentElement: wrap });
  p.fire('click', cta);
  p.fire('click', element('BUTTON', {}, { textContent: 'Email jo@example.com about order 1234567' }));
  for (let i = 0; i < 60; i++) p.fire('click', element('BUTTON', {}, { textContent: 'More' }));
  const actions = await p.actions();
  assert.deepEqual(actions[0], { action: 'Book a demo', kind: 'link', target: '/demo', selector: 'section#hero > div.cta-row.x > a.btn.btn-primary' });
  assert.equal(actions[1].action, 'Email [email] about order #');
  assert.equal(actions.length, 50);
});

test('data-actions="off" records no actions', async () => {
  const p = page({ 'data-actions': 'off' });
  p.fire('click', element('BUTTON', { 'data-fb-action': 'add_to_cart' }));
  assert.deepEqual(await p.actions(), []);
});

test('page_actions splits each action into people and agents, alongside track() events', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const person = { siteId: 's', surface: 'web_js' as const, userAgent: 'Mozilla/5.0 Chrome/130.0', behavior: { pointerEntropy: 0.7 } };
    const agent = { siteId: 's', surface: 'web_js' as const, userAgent: 'Mozilla/5.0 HeadlessChrome/130.0', behavior: { webdriver: true } };
    store.ingest({ ...person, sessionId: 'a', eventName: 'pageview', path: '/' });
    store.ingest({ ...person, sessionId: 'a', eventName: 'action', path: '/', props: { action: 'add_to_cart', kind: 'click' } });
    store.ingest({ ...agent, sessionId: 'b', eventName: 'action', path: '/', props: { action: 'add_to_cart', kind: 'click' } });
    store.ingest({ ...person, sessionId: 'a', eventName: 'signup', path: '/', props: { plan: 'pro' } });
    store.ingest({ ...person, sessionId: 'a', eventName: 'action', path: '/', props: { action: 'About us', kind: 'link', target: '/about' } });
    const { data } = querySemanticMetric(store, 'page_actions', 's', 24) as { data: any };
    assert.equal(data.sessions, 2);
    const cart = data.actions.find((a: any) => a.action === 'add_to_cart');
    assert.deepEqual([cart.total, cart.human, cart.agent, cart.sessions, cart.sessionShare], [2, 1, 1, 2, 1]);
    assert.equal(data.actions.find((a: any) => a.action === 'signup').kind, 'custom');
    assert.equal(data.actions.some((a: any) => a.action === 'pageview'), false);
    assert.equal(data.actions.some((a: any) => a.kind === 'link'), false);
  } finally {
    store.close();
  }
});
