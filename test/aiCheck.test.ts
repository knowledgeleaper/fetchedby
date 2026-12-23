import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { runAiCheck } from '../src/aiCheck.ts';
import { aiCheckAdvice } from '../src/aiCheckAdvice.ts';
import { aiCheckRoute } from '../src/aiCheckRoutes.ts';
import { conversionScript } from '../src/conversionTag.ts';
import { AnalyticsStore } from '../src/db.ts';
import { pageSignals } from '../src/pageSignals.ts';
import { robotsVerdict } from '../src/robotsTxt.ts';
import { type FetchedPage, type PageFetcher, isPrivateAddress, publicUrl, safeFetch } from '../src/safeFetch.ts';

const ARTICLE = `<html><head><title>Shop</title></head><body><main>${'Handmade art books and prints. '.repeat(20)}</main><script src="/wp-content/x.js"></script></body></html>`;
const page = (status: number, body: string, headers: Record<string, string> = {}): FetchedPage => ({ status, url: 'https://shop.example/', headers, body });

function fakeSite(opts: { robots?: string; blockUa?: RegExp; html?: string; llms?: boolean }): PageFetcher {
  return async (url, ua) => {
    const path = new URL(url).pathname;
    if (path === '/robots.txt') return opts.robots ? page(200, opts.robots, { 'content-type': 'text/plain' }) : page(404, 'nope');
    if (path === '/llms.txt') return opts.llms ? page(200, '# Shop', { 'content-type': 'text/plain' }) : page(404, '<html>not found</html>');
    if (opts.blockUa?.test(ua)) return page(403, '<title>Just a moment...</title>', { server: 'cloudflare', 'cf-mitigated': 'challenge' });
    return page(200, opts.html ?? ARTICLE, { 'content-type': 'text/html' });
  };
}

test('robots.txt is read as agents read it: named groups, longest match, Allow on a tie, wildcards', () => {
  const txt = 'User-agent: *\nDisallow: /private\n\nUser-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nUser-agent: ClaudeBot\nDisallow: /\nAllow: /blog$\nAllow: /shop/*.html';
  assert.deepEqual(robotsVerdict(txt, 'GPTBot', '/'), { allowed: false, namedGroup: true });
  assert.deepEqual(robotsVerdict(txt, 'ccbot', '/a'), { allowed: false, namedGroup: true });
  assert.deepEqual(robotsVerdict(txt, 'ChatGPT-User', '/'), { allowed: true, namedGroup: false });
  assert.equal(robotsVerdict(txt, 'ChatGPT-User', '/private/x').allowed, false);
  assert.equal(robotsVerdict(txt, 'ClaudeBot', '/blog').allowed, true);
  assert.equal(robotsVerdict(txt, 'ClaudeBot', '/blog/post').allowed, false);
  assert.equal(robotsVerdict(txt, 'ClaudeBot', '/shop/a.html').allowed, true);
  assert.equal(robotsVerdict('User-agent: *\nDisallow:', 'GPTBot', '/').allowed, true);
});

test('page signals spot thin pages, challenges, noindex and the site builder', () => {
  const thin = pageSignals('<html><body><div id="root"></div><script>app()</script></body></html>', 200, {});
  assert.ok(thin.textChars < 20);
  assert.equal(pageSignals(ARTICLE, 200, {}).builtWith, 'WordPress');
  assert.equal(pageSignals('<title>Just a moment...</title>', 403, {}).challenge, true);
  assert.equal(pageSignals('<meta name="robots" content="noindex, nofollow">', 200, {}).noindex, true);
  assert.equal(pageSignals('', 200, { 'x-robots-tag': 'noai' }).noai, true);
});

test('only public web addresses are fetched', async () => {
  for (const bad of ['http://127.0.0.1/', 'http://10.1.2.3', 'http://[::1]/', 'ftp://example.com', 'http://example.com:8080/', 'http://user:pw@example.com', 'localhost', 'http://169.254.169.254/latest']) {
    assert.equal(publicUrl(bad), null, bad);
  }
  assert.equal(publicUrl('example.com/shop')?.toString(), 'https://example.com/shop');
  // Copied out of Markdown (an agent read `.../api/check?url=example.com` in llms.txt and kept the backtick)
  assert.equal(publicUrl('example.com`')?.toString(), 'https://example.com/');
  assert.equal(publicUrl('"<https://shop.example/a>".')?.toString(), 'https://shop.example/a');
  assert.equal(publicUrl('exa mple.com'), null);
  assert.equal(publicUrl('ex"ample.com'), null);
  assert.ok(isPrivateAddress('192.168.1.24') && isPrivateAddress('::ffff:127.0.0.1') && !isPrivateAddress('93.184.216.34'));
  const refused = await safeFetch('http://localhost.', 'test');
  assert.equal(refused.status, 0);
});

test('a readable WordPress page gets a yes, and the page offers the plugin', async () => {
  const report = await runAiCheck(new URL('https://shop.example/'), fakeSite({ robots: 'User-agent: GPTBot\nDisallow: /', llms: true }));
  const advice = aiCheckAdvice(report);
  assert.equal(advice.tone, 'good');
  assert.match(advice.headline, /^Yes/);
  assert.ok(advice.findings.some((f) => /training crawlers \(GPTBot\)/.test(f.text)));
  assert.ok(report.llmsTxtFound);
  assert.equal(report.agents.find((a) => a.agent.token === 'Google-Extended')?.fetch, undefined);
});

test('a firewall that turns away AI agents is reported, with the impostor caveat and Cloudflare advice', async () => {
  const report = await runAiCheck(new URL('https://shop.example/'), fakeSite({ blockUa: /ChatGPT-User|OAI-SearchBot/ }));
  const advice = aiCheckAdvice(report);
  assert.equal(advice.tone, 'warn');
  assert.match(advice.headline, /^Partly: 4 of 6/);
  assert.ok(advice.findings.some((f) => /turned away requests from ChatGPT-User, OAI-SearchBot/.test(f.text)));
  assert.ok(advice.findings.some((f) => /impostor/.test(f.text)) && advice.findings.some((f) => /Cloudflare/.test(f.text)));
});

test('a page that is empty until JavaScript runs, or robots.txt that shuts out AI search, is flagged', async () => {
  const thin = aiCheckAdvice(await runAiCheck(new URL('https://app.example/'), fakeSite({ html: '<div id="root"></div><script>x()</script>' })));
  assert.match(thin.headline, /almost no text/);
  const shut = aiCheckAdvice(await runAiCheck(new URL('https://app.example/'), fakeSite({ robots: 'User-agent: *\nDisallow: /' })));
  assert.equal(shut.tone, 'bad');
  assert.ok(shut.findings.some((f) => /AI answers and AI search will leave it out/.test(f.text)));
});

async function get(path: string, fetchPage: PageFetcher, ip = '203.0.113.9', referer?: string, store = new AnalyticsStore(':memory:', 'salt')) {
  const res = new PassThrough() as unknown as import('node:http').ServerResponse & { statusCode: number };
  let status = 0;
  let body = '';
  Object.assign(res, { writeHead: (s: number) => { status = s; return res; }, end: (b: string) => { body = b; } });
  const req = { method: 'GET', url: path, headers: referer ? { referer } : {} } as unknown as import('node:http').IncomingMessage;
  const handled = await aiCheckRoute({ store, links: { trial: true }, headTags: (c) => (c ? conversionScript(c) : ''), ip, fetchPage }, req, res, new URL(path, 'http://x').pathname);
  return { handled, status, body, store };
}

test('the /check page and /api/check answer, refuse private addresses, and log only the host and outcome', async () => {
  const site = fakeSite({});
  const html = await get('/check?url=shop.example', site, '203.0.113.1');
  assert.ok(html.handled);
  assert.match(html.body, /Yes: ChatGPT, Claude and Perplexity can read this page/);
  assert.match(html.body, /Get the WordPress plugin/);
  assert.match(html.body, /noindex/);
  assert.match(html.body, /fetchedby\.track\("lead",\{"via":"check","result":"good"\}\)/);
  assert.match(html.body, /fb-goal:check:shop\.example/);
  await get('/check?url=shop.example/shop', site, '203.0.113.1', 'https://fetchedby.com/check?utm_campaign=reddit-check-2027-01', html.store);
  await get('/check?url=shop.example/shop', site, '203.0.113.1', 'https://news.ycombinator.com/item?id=1', html.store);
  await get('/check?url=localhost', site, '203.0.113.1', undefined, html.store);
  const rows = html.store.db.prepare('SELECT host, path, tone, built_with, outcome, via, campaign FROM ai_checks ORDER BY id').all().map((r) => ({ ...r }));
  assert.deepEqual(rows, [
    { host: 'shop.example', path: '/', tone: 'good', built_with: 'WordPress', outcome: 'checked', via: 'page', campaign: null },
    { host: 'shop.example', path: '/shop', tone: 'good', built_with: 'WordPress', outcome: 'checked', via: 'page', campaign: 'reddit-check-2027-01' },
    { host: 'shop.example', path: '/shop', tone: 'good', built_with: 'WordPress', outcome: 'cached', via: 'page', campaign: 'news.ycombinator.com' },
    { host: '(invalid)', path: 'localhost', tone: '', built_with: null, outcome: 'invalid', via: 'page', campaign: null },
  ]);
  const blank = await get('/check', site);
  assert.doesNotMatch(blank.body, /fetchedby\.track/);
  assert.match(blank.body, /Example result/);
  assert.match(blank.body, /<h1>Can ChatGPT read your site\?<\/h1>/);
  assert.match(blank.body, /class="menu"/);
  assert.doesNotMatch(html.body, /Example result/);
  const fromAd = await get('/check?utm_campaign=reddit-check-2027-01&utm_content=firewall', site);
  assert.match(fromAd.body, /<h1>Is your firewall hiding your site from ChatGPT\?<\/h1>/);
  assert.doesNotMatch(blank.body, /noindex/);
  const api = await get('/api/check?url=http://192.168.1.1/', site);
  assert.equal(api.status, 400);
  const json = await get('/api/check?url=other.example', site, '203.0.113.2');
  assert.equal(JSON.parse(json.body).advice.tone, 'good');
});

test('the owner-only checks report groups by site and by source, leaving out refused attempts', async () => {
  const { recentChecks } = await import('../src/aiCheckReport.ts');
  const { aiCheckLogFor } = await import('../src/aiCheckLog.ts');
  const store = new AnalyticsStore(':memory:', 'salt');
  const log = aiCheckLogFor(store.db);
  const at = (m: number) => new Date(Date.UTC(2026, 11, 21, 12, m));
  log.record({ host: 'shop.example', path: '/', tone: 'warn', builtWith: 'WordPress', outcome: 'checked', via: 'page', campaign: 'reddit-check-2027-01' }, at(1));
  log.record({ host: 'shop.example', path: '/cart', tone: 'warn', builtWith: 'WordPress', outcome: 'cached', via: 'page', campaign: null }, at(2));
  log.record({ host: 'blog.example', path: '/', tone: 'good', outcome: 'checked', via: 'api', campaign: 'reddit-check-2027-01' }, at(3));
  log.record({ host: '(invalid)', path: 'nope', outcome: 'invalid', via: 'page' }, at(4));
  log.record({ host: 'old.example', tone: 'good', outcome: 'checked', via: 'page' }, new Date(Date.UTC(2026, 11, 1)));
  const r = recentChecks(store.db, '2026-12-20T00:00:00.000Z');
  assert.deepEqual({ checks: r.checks, sites: r.sites, wordpress: r.wordpress, refused: r.refused }, { checks: 3, sites: 2, wordpress: 1, refused: 1 });
  assert.deepEqual(r.bySource, [{ source: 'reddit-check-2027-01', checks: 2, sites: 2 }, { source: '(direct)', checks: 1, sites: 1 }]);
  assert.deepEqual(r.recent.map((s) => [s.host, s.checks, s.paths, s.sources]), [['blog.example', 1, [], ['reddit-check-2027-01']], ['shop.example', 2, ['/cart'], ['(direct)', 'reddit-check-2027-01']]]);
  store.close();
});

test('a firewall that turns away only training crawlers is a calm note, not a warning', async () => {
  const report = await runAiCheck(new URL('https://shop.example/'), fakeSite({ blockUa: /GPTBot|ClaudeBot/ }));
  const advice = aiCheckAdvice(report);
  assert.equal(advice.tone, 'good');
  assert.ok(!advice.findings.some((f) => f.tone === 'bad'));
  assert.ok(advice.findings.some((f) => f.tone === 'info' && /turns away AI training crawlers \(GPTBot, ClaudeBot\)/.test(f.text)));
  assert.ok(!advice.findings.some((f) => /impostor|Cloudflare/.test(f.text)));
  assert.equal(advice.readiness.parts[0].got, 4);
});
