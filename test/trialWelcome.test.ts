import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { plansFromEnv } from '../src/plans.ts';
import type { FetchedPage, PageFetcher } from '../src/safeFetch.ts';
import type { MailMessage } from '../src/sesMail.ts';
import { TrialLimit } from '../src/trialLimit.ts';
import { trialRoute } from '../src/trialRoutes.ts';
import { x402ConfigFromEnv } from '../src/x402.ts';

const ARTICLE = `<html><head><title>Shop</title></head><body><main>${'Handmade art books and prints. '.repeat(20)}</main></body></html>`;
const page = (status: number, body: string, type = 'text/html'): FetchedPage => ({ status, url: 'https://shop.example/', headers: { 'content-type': type }, body });
const shop: PageFetcher = async (url) => (new URL(url).pathname === '/robots.txt' ? page(200, 'User-agent: *\nAllow: /', 'text/plain') : page(200, ARTICLE));
const down: PageFetcher = async (url) => ({ status: 0, url, headers: {}, body: '', error: 'ECONNREFUSED' });

async function startTrial(body: string, fetchPage: PageFetcher, onEnd: () => void = () => {}) {
  const store = new AnalyticsStore(':memory:', 'salt');
  const sent: MailMessage[] = [];
  const out = { status: 0 };
  const res = new PassThrough() as unknown as import('node:http').ServerResponse;
  Object.assign(res, { writeHead: (s: number) => { out.status = s; return res; }, end: onEnd });
  const req = { method: 'POST', url: '/try', headers: {} } as unknown as import('node:http').IncomingMessage;
  await trialRoute({
    ctx: { store, config: x402ConfigFromEnv(), plans: plansFromEnv(), publicUrl: 'https://fetchedby.test' },
    limit: new TrialLimit(50), links: {}, address: '203.0.113.9', mailer: { send: async (m) => { sent.push(m); } },
    headTags: () => '', readBody: async () => body, sessionCookie: () => 'sid=x', cookieRef: '', fetchPage,
  }, req, res, '/try');
  return { status: out.status, sent };
}

test('a trial with a domain gets one welcome email carrying the AI check, the tag and the report confirm link', async () => {
  const { status, sent } = await startTrial('siteId=welcome-shop&domain=shop.example&email=me%40example.com&reports=1', shop);
  assert.equal(status, 201);
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /^shop\.example scores [\d.]+\/10 for AI agents: your FetchedBy trial$/);
  assert.match(sent[0].text, /https:\/\/fetchedby\.test\/reports\/confirm\?t=/);
  assert.match(sent[0].text, /data-site="welcome-shop"/);
  assert.match(sent[0].text, /utm_source=trial-welcome/);
});

test('without the weekly report the welcome carries the recovery confirm link instead', async () => {
  const { sent } = await startTrial('siteId=welcome-pw&domain=shop.example&email=me%40example.com&password=long-enough-pw', shop);
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /for AI agents/);
  assert.match(sent[0].text, /\/account\/confirm-email\?t=/);
});

test('when the check cannot run, the plain confirmation email goes out', async () => {
  const { sent } = await startTrial('siteId=welcome-down&domain=shop.example&email=me%40example.com&reports=1', down);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, 'Confirm your weekly FetchedBy report for welcome-down');
});

test('the new owner gets their page before the AI check on their site finishes', async () => {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let checkDone = false;
  const slow: PageFetcher = async (url) => { await held; checkDone = true; return shop(url); };
  let endedBeforeCheck: boolean | undefined;
  const started = startTrial('siteId=welcome-slow&domain=shop.example&email=me%40example.com&reports=1', slow, () => { endedBeforeCheck = !checkDone; });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(endedBeforeCheck, true, 'the page was sent while the check was still running');
  release();
  const { status, sent } = await started;
  assert.equal(status, 201);
  assert.equal(sent.length, 1, 'the welcome email still goes out afterwards');
});
