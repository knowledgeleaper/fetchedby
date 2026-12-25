import assert from 'node:assert/strict';
import test from 'node:test';
import { adShowcase, type AdCampaign } from '../src/adShowcase.ts';
import { adLandingIntro } from '../src/adLandingIntro.ts';
import { adShowcaseSection } from '../src/adShowcaseSection.ts';
import { checkAdSection } from '../src/checkAdSection.ts';
import { AnalyticsStore } from '../src/db.ts';

const AD: AdCampaign = { campaign: 'ad-test', network: 'Reddit', since: '2020-01-01T00:00:00.000Z', ads: { docs: 'Docs', demo: 'Demo' } };
const chrome = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36';
const link = (content: string) => `/demo?utm_source=reddit&utm_medium=paid&utm_campaign=ad-test&utm_content=${content}`;

function visit(store: AnalyticsStore, session: string, content: string, exitMs: number, scrollEvents: number, then?: string) {
  store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: session, path: link(content), behavior: { pointerEntropy: 0.6 } });
  store.ingest({ siteId: 's', surface: 'web_js', eventName: 'page_exit', userAgent: chrome, sessionId: session, path: link(content), durationMs: exitMs, behavior: { pointerEntropy: 0.6, scrollEvents } });
  if (then) store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, sessionId: session, path: then, behavior: { pointerEntropy: 0.6 } });
}

test('ad clicks are sorted into people who read, glanced or idled, apart from the bots checking the ad', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    visit(store, 'quick', 'demo', 1_000, 0);
    visit(store, 'idle', 'demo', 14_000, 0);
    visit(store, 'skim', 'demo', 2_000, 8);
    visit(store, 'reader', 'docs', 41_000, 864);
    visit(store, 'trial', 'demo', 5_000, 0, '/try');
    store.ingest({ siteId: 's', surface: 'http_edge', eventName: 'pageview', userAgent: 'curl/8.4.0', path: link('demo') });
    visit(store, 'untagged', 'demo', 30_000, 50);
    store.db.prepare(`UPDATE events SET props_json = json_remove(props_json, '$.campaign') WHERE session_id = 'untagged'`).run();

    const s = adShowcase(store.db, 's', AD);
    assert.equal(s.clicks, 5);
    assert.equal(s.automated, 1);
    assert.equal(s.read, 2);
    assert.equal(s.trialPage, 1);
    assert.equal(s.leftQuickly, 2);
    assert.equal(s.stayedIdle, 1);
    assert.deepEqual(s.byAd, [
      { ad: 'Demo', clicks: 4, read: 1, trialPage: 1, ranCheck: 0 },
      { ad: 'Docs', clicks: 1, read: 1, trialPage: 0, ranCheck: 0 },
    ]);

    const html = adShowcaseSection(s, AD, true);
    assert.match(html, /This page's Reddit ad, live/);
    assert.match(html, /your visit is in here/);
    assert.match(html, /1 of the 5 went on to the free-trial page/);
    const intro = adLandingIntro(s, AD, { trial: true } as never);
    assert.match(intro, /<h1>5 clicks on our Reddit ads\. 2 were people who read the page\.<\/h1>/);
    assert.match(intro, /href="\/try"/);
    const elsewhere = adShowcaseSection(s, AD, false);
    assert.match(elsewhere, /2 of 5/);
    assert.doesNotMatch(elsewhere, /your visit is in here/);
  } finally {
    store.close();
  }
});

test('no clicks yet means no section', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    assert.equal(adShowcaseSection(adShowcase(store.db, 's', AD), AD, false), '');
  } finally {
    store.close();
  }
});

test('the AI-check ad counts visitors whose check finished, by ad', () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    visit(store, 'bounce', 'demo', 1_000, 0);
    visit(store, 'looked', 'demo', 20_000, 4);
    visit(store, 'checker', 'docs', 15_000, 0);
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'lead', userAgent: chrome, sessionId: 'checker', path: '/check', props: { via: 'check', result: 'warn' }, behavior: { pointerEntropy: 0.6 } });
    const s = adShowcase(store.db, 's', AD);
    assert.equal(s.ranCheck, 1);
    const html = checkAdSection(s, AD, { id: 'agencies-ad-live', heading: 'Our agency ad, live', lands: 'A {network} ad lands on the agency page.' });
    assert.match(html, /<section id="agencies-ad-live">\n<h2>Our agency ad, live<\/h2>/);
    assert.match(html, /<p class="hero">1 of 3<\/p>/);
    assert.match(html, /<td>Docs<\/td><td class="num">1<\/td><td class="num">1<\/td>/);
    assert.match(html, /Stayed, but didn't run a check/);
  } finally {
    store.close();
  }
});
