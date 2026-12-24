import assert from 'node:assert/strict';
import test from 'node:test';
import { runAiCheck } from '../src/aiCheck.ts';
import { aiCheckRoute, clearAiCheckCache } from '../src/aiCheckRoutes.ts';
import { aiShieldAdvice } from '../src/aiShieldAdvice.ts';
import { AnalyticsStore } from '../src/db.ts';
import { type FetchedPage, type PageFetcher } from '../src/safeFetch.ts';
import { tdmReserved } from '../src/tdmReservation.ts';

const ARTICLE = `<html><head><title>Blog</title></head><body><main>${'Essays and photographs. '.repeat(20)}</main></body></html>`;
const page = (status: number, body: string, headers: Record<string, string> = {}): FetchedPage => ({ status, url: 'https://blog.example/', headers, body });
const ALL_AI = ['ChatGPT-User', 'Claude-User', 'Perplexity-User', 'OAI-SearchBot', 'Claude-SearchBot', 'PerplexityBot', 'GPTBot', 'ClaudeBot', 'Google-Extended', 'Applebot-Extended', 'CCBot'];

function fakeSite(opts: { robots?: string; blockUa?: RegExp; html?: string; headers?: Record<string, string>; tdmrep?: string }): PageFetcher {
  return async (url, ua) => {
    const path = new URL(url).pathname;
    if (path === '/robots.txt') return opts.robots ? page(200, opts.robots, { 'content-type': 'text/plain' }) : page(404, 'nope');
    if (path === '/.well-known/tdmrep.json') return opts.tdmrep ? page(200, opts.tdmrep, { 'content-type': 'application/json' }) : page(404, 'nope');
    if (path === '/llms.txt') return page(404, 'nope');
    if (opts.blockUa?.test(ua)) return page(403, '<title>Just a moment...</title>', { server: 'cloudflare', 'cf-mitigated': 'challenge' });
    return page(200, opts.html ?? ARTICLE, { 'content-type': 'text/html', ...opts.headers });
  };
}

test('TDM reservation is read from the header, the meta tag or tdmrep.json', () => {
  assert.equal(tdmReserved('', { 'tdm-reservation': '1' }, ''), true);
  assert.equal(tdmReserved('<meta name="tdm-reservation" content="1">', {}, ''), true);
  assert.equal(tdmReserved('', {}, '[{"location":"/","tdm-reservation":1}]'), true);
  assert.equal(tdmReserved('', {}, '[{"location":"/","tdm-reservation":0}]'), false);
  assert.equal(tdmReserved('', {}, '<html>not json</html>'), false);
});

test('a wide-open site scores 0 for keeping AI out, with every agent in the robots.txt lines to add', async () => {
  const advice = aiShieldAdvice(await runAiCheck(new URL('https://blog.example/'), fakeSite({})));
  assert.equal(advice.tone, 'bad');
  assert.match(advice.headline, /^No:/);
  assert.equal(advice.shield.score, 0);
  const group = (tokens: string[]) => `${tokens.map((t) => `User-agent: ${t}`).join('\n')}\nDisallow: /`;
  assert.equal(advice.robotsAddition, `# AI training\n${group(ALL_AI.slice(6))}\n\n# AI answers and search (this also keeps you out of their answers)\n${group(ALL_AI.slice(0, 6))}`);
  assert.ok(advice.findings.some((f) => f.tone === 'bad' && /training crawlers may read this page: GPTBot, ClaudeBot, Google-Extended/.test(f.text)));
});

test('robots.txt that asks training crawlers out without a firewall gets the gap pointed out', async () => {
  const robots = 'User-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: Google-Extended\nUser-agent: Applebot-Extended\nUser-agent: CCBot\nDisallow: /';
  const advice = aiShieldAdvice(await runAiCheck(new URL('https://blog.example/'), fakeSite({ robots })));
  assert.equal(advice.tone, 'warn');
  assert.match(advice.headline, /^AI training is kept out/);
  assert.ok(advice.findings.some((f) => /asks GPTBot, ClaudeBot to stay out, but your server still gave them the page/.test(f.text)));
  // robots 3 of 3 for training, none stopped by the server, nothing else
  assert.equal(advice.shield.score, 3);
  assert.doesNotMatch(advice.robotsAddition ?? '', /GPTBot/);
});

test('robots.txt, a firewall and both opt-out tags make a 10', async () => {
  const report = await runAiCheck(new URL('https://blog.example/'), fakeSite({
    robots: 'User-agent: *\nDisallow: /', blockUa: /GPTBot|ClaudeBot|ChatGPT-User|Claude-User|Perplexity|OAI-SearchBot|Claude-SearchBot/,
    html: ARTICLE.replace('<title>', '<meta name="robots" content="noai, noimageai"><title>'), tdmrep: '[{"location":"/","tdm-reservation":1}]',
  }));
  const advice = aiShieldAdvice(report);
  assert.equal(advice.shield.score, 10);
  assert.equal(advice.tone, 'good');
  assert.equal(advice.robotsAddition, null);
  assert.ok(advice.signals.every((f) => f.tone === 'good'));
});

test('a server that turns away even a browser gets no firewall credit, only robots.txt', async () => {
  const advice = aiShieldAdvice(await runAiCheck(new URL('https://blog.example/'), fakeSite({ robots: 'User-agent: *\nDisallow: /', blockUa: /./ })));
  assert.deepEqual(advice.shield.parts.map((p) => p.got), [3, 0, 2, 0, 0]);
  assert.equal(advice.tone, 'good');
  assert.ok(advice.findings.some((f) => /even a normal browser/.test(f.text)));
  assert.ok(!advice.findings.some((f) => /Your server turned away GPTBot/.test(f.text)));
});

async function call(path: string, fetchPage: PageFetcher) {
  const store = new AnalyticsStore(':memory:');
  const res = {} as import('node:http').ServerResponse;
  let body = '';
  Object.assign(res, { writeHead: () => res, end: (b: string) => { body = b; } });
  const req = { method: 'GET', url: path, headers: {} } as unknown as import('node:http').IncomingMessage;
  await aiCheckRoute({ store, links: { trial: true }, headTags: () => '', ip: '203.0.113.7', fetchPage }, req, res, new URL(path, 'http://x').pathname);
  return { store, body };
}

test('the check page and API answer for either goal from the same fetches, and log which one was asked', async () => {
  clearAiCheckCache();
  const site = fakeSite({});
  const out = await call('/check?url=blog.example&goal=out', site);
  assert.match(out.body, /Can you keep AI out of your site\?/);
  assert.match(out.body, /AI kept out/);
  assert.match(out.body, /Add this to robots.txt/);
  assert.match(out.body, /value="out" checked/);
  const api = await call('/api/check?url=blog.example&goal=out', site);
  assert.equal(JSON.parse(api.body).shield.shield.score, 0);
  const inside = await call('/api/check?url=blog.example', site);
  assert.equal(JSON.parse(inside.body).advice.readiness.score > 0, true);
  const logged = out.store.db.prepare('SELECT goal, score FROM ai_checks').get() as { goal: string; score: number };
  assert.deepEqual({ ...logged }, { goal: 'out', score: 0 });
  const blank = await call('/check?goal=out', site);
  assert.match(blank.body, /Block AI crawlers/);
  assert.match(blank.body, /Told to stay out, got the page anyway/);
});
