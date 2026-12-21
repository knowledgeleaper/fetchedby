import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { querySemanticMetric } from '../src/metrics.ts';
import { call } from './httpHarness.ts';
import { withStripe } from './stripeStub.ts';

const FORM = { 'content-type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': '203.0.113.40', 'user-agent': 'Mozilla/5.0 Chrome/130.0' };

test('the trial confirmation page sends a signup goal once, and traffic sources count it for the visitor\'s source', async () => {
  // Trials are offered on a server set up for paid plans, as in production
  const stripe = withStripe(new Map());
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const started = await call(store, 'POST', '/try', 'siteId=ph-visitor', FORM);
    assert.equal(started.status, 201);
    assert.match(started.text, /data-path="\/try\/started"/);
    assert.match(started.text, /fetchedby\.track\("signup",\{"via":"trial"\}\)/);
    assert.match(started.text, /sessionStorage\.getItem\("fb-goal:ph-visitor"\)/);

    // What the visitor's browser then sends: a landing from Product Hunt, and the goal in the same session
    store.upsertSite({ siteId: 'useagentpulse' });
    const visitor = { siteId: 'useagentpulse', surface: 'web_js', sessionId: 'v1', userAgent: 'Mozilla/5.0 Chrome/130.0', behavior: { pointerEntropy: 0.6 }, pageHost: 'fetchedby.com' };
    await call(store, 'POST', '/api/ingest', [
      { ...visitor, eventName: 'pageview', path: '/', referrer: 'https://www.producthunt.com/posts/fetchedby' },
      { ...visitor, eventName: 'signup', path: '/try/started', props: { via: 'trial' } },
      { ...visitor, sessionId: 'v2', eventName: 'pageview', path: '/', referrer: 'https://www.producthunt.com/' },
    ]);
    const sources = querySemanticMetric(store, 'traffic_sources', 'useagentpulse', 24).data as Array<{ source: string; people: number; conversions: number }>;
    const ph = sources.find((s) => s.source === 'Product Hunt')!;
    assert.equal(ph.people, 2);
    assert.equal(ph.conversions, 1);
  } finally {
    store.close();
    stripe.restore();
  }
});
