import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { parseSelector, selectorMatches } from '../src/selectorMatch.ts';
import { parseTrackingRule, type ParsedRule } from '../src/trackingRule.ts';
import { ruleMatches, summarizeMatches } from '../src/trackingRuleMatches.ts';
import { trackingRulesFor } from '../src/trackingRuleStore.ts';

const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const SINCE = '2000-01-01T00:00:00.000Z';

const parsed = (raw: Parameters<typeof parseTrackingRule>[0]): ParsedRule => {
  const out = parseTrackingRule(raw);
  if ('error' in out) throw new Error(out.error);
  return out.rule;
};

test('selectors match the recorded element path by tag, id and class, with ancestors in order', () => {
  const recorded = 'section#hero > div.cta-row > a.btn.btn-primary';
  const matches = (s: string) => selectorMatches(parseSelector(s)!, recorded);
  assert.equal(matches('a.btn-primary'), true);
  assert.equal(matches('.btn'), true);
  assert.equal(matches('#hero a'), true);
  assert.equal(matches('section#hero > div > a.btn'), true);
  assert.equal(matches('button.btn'), false);
  assert.equal(matches('#footer a'), false);
  assert.equal(matches('a.btn-secondary'), false);
  assert.equal(parseSelector('a[href*=x]'), undefined);
  assert.equal(parseSelector('a:hover'), undefined);
  assert.equal(parseSelector('a b c d e'), undefined);
});

test('rules are checked before they are stored', () => {
  assert.match((parseTrackingRule({ name: 'x', kind: 'click' }) as { error: string }).error, /needs a selector/);
  assert.match((parseTrackingRule({ name: 'x', kind: 'scroll', page: '/pricing' }) as { error: string }).error, /threshold/);
  assert.match((parseTrackingRule({ name: 'x', kind: 'page' }) as { error: string }).error, /needs a page/);
  assert.match((parseTrackingRule({ name: 'x', kind: 'click', selector: 'a', page: 'pricing' }) as { error: string }).error, /page must be/);
  assert.match((parseTrackingRule({ name: 'x', kind: 'click', text: '*a*b*c*d*e' }) as { error: string }).error, /four \*/);
  assert.match((parseTrackingRule({ name: '<script>', kind: 'page', page: '/x' }) as { error: string }).error, /name/);
  assert.deepEqual(parsed({ name: '  Book   demo ', kind: 'click', text: 'Book a demo', page: '/pricing' }),
    { name: 'Book demo', kind: 'click', page: '/pricing', selector: undefined, text: 'Book a demo', target: undefined, threshold: undefined });
});

test('rules match recorded clicks, pages, scroll depth and time, splitting people from agents', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const person = { siteId: 's', surface: 'web_js' as const, userAgent: chrome, behavior: { pointerEntropy: 0.6 } };
    const agent = { siteId: 's', surface: 'web_js' as const, userAgent: 'Mozilla/5.0 HeadlessChrome/130.0', behavior: { webdriver: true } };
    store.ingest({ ...person, sessionId: 'a', eventName: 'pageview', path: '/pricing?utm_source=reddit' });
    store.ingest({ ...person, sessionId: 'a', eventName: 'action', path: '/pricing?utm_source=reddit', props: { action: 'Book a demo', kind: 'link', target: '/demo', selector: 'section#hero > a.btn.btn-primary' } });
    store.ingest({ ...person, sessionId: 'a', eventName: 'page_exit', path: '/pricing', durationMs: 45_000, behavior: { pointerEntropy: 0.6, scrollDepth: 80 } });
    store.ingest({ ...person, sessionId: 'b', eventName: 'pageview', path: '/blog/one' });
    store.ingest({ ...person, sessionId: 'b', eventName: 'page_exit', path: '/blog/one', durationMs: 5_000, behavior: { pointerEntropy: 0.6, scrollDepth: 30 } });
    store.ingest({ ...agent, sessionId: 'c', eventName: 'action', path: '/pricing', props: { action: 'Book a demo', kind: 'link', target: '/demo', selector: 'section#hero > a.btn.btn-primary' } });
    store.ingest({ ...person, sessionId: 'd', eventName: 'action', path: '/pricing', props: { action: 'Book a demo', kind: 'link', target: '/demo', selector: 'footer > a.btn' } });

    const count = (raw: Parameters<typeof parseTrackingRule>[0]) => ruleMatches(store.db, 's', parsed(raw), SINCE).map((m) => m.sessionId).sort();
    assert.deepEqual(count({ name: 'Hero demo', kind: 'click', page: '/pricing', selector: '#hero a.btn-primary' }), ['a', 'c']);
    assert.deepEqual(count({ name: 'Any demo', kind: 'click', text: 'book a demo' }), ['a', 'c', 'd']);
    assert.deepEqual(count({ name: 'To demo', kind: 'click', target: '/demo' }), ['a', 'c', 'd']);
    assert.deepEqual(count({ name: 'Blog', kind: 'page', page: '/blog/*' }), ['b']);
    assert.deepEqual(count({ name: 'Read pricing', kind: 'scroll', page: '/pricing', threshold: 50 }), ['a']);
    assert.deepEqual(count({ name: 'Stayed', kind: 'time', threshold: 30 }), ['a']);

    const hero = parsed({ name: 'Hero demo', kind: 'click', selector: '#hero a' });
    const summary = summarizeMatches(store.db, 's', SINCE, ruleMatches(store.db, 's', hero, SINCE));
    assert.deepEqual([summary.matches, summary.people, summary.peopleSessions, summary.agents], [2, 1, 1, 1]);
    assert.equal(summary.sessions, 3);
  } finally {
    store.close();
  }
});

test('rules are kept per site with a history: removing stamps them, restoring brings them back, deleting the site clears them', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    store.upsertSite({ siteId: 's' });
    const rules = trackingRulesFor(store.db);
    const added = rules.add('s', parsed({ name: 'Book demo', kind: 'click', text: 'Book a demo' }), 'claude (user 1)');
    assert.ok(!('error' in added));
    assert.match((rules.add('s', parsed({ name: 'book DEMO', kind: 'page', page: '/x' }), 'me') as { error: string }).error, /already/);
    assert.equal(rules.remove('s', added.id, 'me'), true);
    assert.equal(rules.remove('s', added.id, 'me'), false);
    assert.deepEqual(rules.list('s'), []);
    assert.equal(rules.list('s', { includeRemoved: true })[0]!.removedBy, 'me');
    assert.equal(rules.list('other').length, 0);
    const back = rules.restore('s', added.id);
    assert.ok(!('error' in back) && !back.removedAt);
    store.deleteSite('s');
    assert.deepEqual(rules.list('s', { includeRemoved: true }), []);
  } finally {
    store.close();
  }
});

test('list_clickables groups what was clicked by element and page, most-used by people first', async () => {
  const { listClickables } = await import('../src/clickables.ts');
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const click = (session: string, path: string, props: Record<string, unknown>) =>
      store.ingest({ siteId: 's', surface: 'web_js', eventName: 'action', userAgent: chrome, sessionId: session, path, behavior: { pointerEntropy: 0.6 }, props });
    const demo = { action: 'Book a demo', kind: 'link', target: '/demo', selector: 'section#hero > a.btn', depth: 10 };
    click('a', '/pricing?utm_source=x', demo);
    click('b', '/pricing', demo);
    click('b', '/blog/one', { action: 'Subscribe', kind: 'click', selector: 'form > button', depth: 90 });
    const all = listClickables(store.db, 's', SINCE);
    assert.deepEqual(all.map((c) => [c.text, c.page, c.peopleSessions]), [['Book a demo', '/pricing', 2], ['Subscribe', '/blog/one', 1]]);
    assert.equal(all[0]!.selector, 'section#hero > a.btn');
    assert.deepEqual(listClickables(store.db, 's', SINCE, '/blog/*').map((c) => c.text), ['Subscribe']);
  } finally {
    store.close();
  }
});

test('set_goal picks a rule as the engaged visit, reports the before and after, and clear goes back to the default', async () => {
  const { callTrackingTool } = await import('../src/mcpTrackingTools.ts');
  const { fullAccess } = await import('../src/mcpScope.ts');
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const scope = fullAccess(store);
    const call = (name: string, args: Record<string, unknown>) => callTrackingTool(store, scope, name, 's', args) as any;
    const visit = (session: string, scrollEvents: number, then?: Record<string, unknown>) => {
      const path = `/?rdt_cid=${session}000000`;
      store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: session, path, behavior: { pointerEntropy: 0.6 } });
      store.ingest({ siteId: 's', surface: 'web_js', eventName: 'page_exit', userAgent: chrome, sessionId: session, path, durationMs: 9_000, behavior: { pointerEntropy: 0.6, scrollEvents } });
      if (then) store.ingest({ siteId: 's', surface: 'web_js', eventName: 'action', userAgent: chrome, sessionId: session, path: '/', behavior: { pointerEntropy: 0.6 }, props: then });
    };
    visit('1', 4);
    visit('2', 0, { action: 'Sign up', kind: 'link', target: '/signup', selector: 'a' });
    const { rule } = call('add_tracking_rule', { name: 'Signup', kind: 'click', target: '/signup' });
    assert.throws(() => call('set_goal', { id: 999 }), /active rule/);
    const set = call('set_goal', { id: rule.id });
    assert.equal(set.goal.engagedVisit, 'goal: Signup');
    assert.deepEqual(set.last6Days.find((n: any) => n.network === 'reddit'), { network: 'reddit', countedNow: 1, countedByDefault: 2 });
    assert.equal(call('list_tracking_rules', {}).goal.ruleId, rule.id);
    const cleared = call('set_goal', { clear: true });
    assert.match(cleared.goal.engagedVisit, /^default/);
    assert.equal(cleared.last6Days[0].countedNow, 2);
  } finally {
    store.close();
  }
});
