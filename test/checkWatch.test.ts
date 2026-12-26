import assert from 'node:assert/strict';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { aiCheckRoute } from '../src/aiCheckRoutes.ts';
import { checkWatchRoute } from '../src/checkWatchRoutes.ts';
import { recheckWatchedSites } from '../src/checkWatchSweep.ts';
import { checkWatchesFor } from '../src/checkWatches.ts';
import { AnalyticsStore } from '../src/db.ts';
import type { FetchedPage, PageFetcher } from '../src/safeFetch.ts';
import type { MailMessage } from '../src/sesMail.ts';

const ARTICLE = `<html><head><title>Shop</title></head><body><main>${'Handmade art books and prints. '.repeat(20)}</main></body></html>`;
const page = (status: number, body: string, type = 'text/html'): FetchedPage => ({ status, url: 'https://shop.example/', headers: { 'content-type': type }, body });

function site(robots: () => string): PageFetcher {
  return async (url) => (new URL(url).pathname === '/robots.txt' ? page(200, robots(), 'text/plain') : page(200, ARTICLE));
}

function fakeRes() {
  const out = { status: 0, body: '' };
  const res = new PassThrough() as unknown as import('node:http').ServerResponse;
  Object.assign(res, { writeHead: (s: number) => { out.status = s; return res; }, end: (b: string) => { out.body = b; } });
  return { res, out };
}

const req = (method: string, path: string) => ({ method, url: path, headers: {} }) as unknown as import('node:http').IncomingMessage;

test('the check offers an email report; it is double opt-in, rechecks weekly, mails only on a change, and stops in one click', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const sent: MailMessage[] = [];
  let robots = 'User-agent: *\nAllow: /';
  const fetchPage = site(() => robots);
  const io = (body = '', ip = '203.0.113.7') => ({
    store, mailer: { send: async (m: MailMessage) => { sent.push(m); } }, publicUrl: 'https://fetchedby.test', links: {},
    headTags: () => '', ip, readBody: async () => body, fetchPage,
  });
  const route = async (method: string, path: string, body = '') => {
    const { res, out } = fakeRes();
    const url = new URL(path, 'http://x');
    assert.ok(await checkWatchRoute(io(body), req(method, path), res, url.pathname, url));
    return out;
  };
  try {
    const checkPage = fakeRes();
    await aiCheckRoute({ store, links: {}, headTags: () => '', ip: '203.0.113.8', fetchPage, watchable: true }, req('GET', '/check?url=shop.example'), checkPage.res, '/check');
    assert.match(checkPage.out.body, /<form method="post" action="\/check\/watch">/);
    assert.match(checkPage.out.body, /name="url" value="https:\/\/shop\.example\/"/);

    assert.equal((await route('POST', '/check/watch', 'email=nope&url=shop.example')).status, 400);
    const asked = await route('POST', '/check/watch', 'email=owner%40shop.example&url=shop.example&goal=out');
    assert.equal(asked.status, 202);
    assert.match(asked.body, /Check your inbox/);
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /^Confirm: email me the keep-AI-out check for shop\.example$/);
    const token = sent[0].text.match(/t=([\w-]+)/)![1];
    assert.equal(checkWatchesFor(store.db).due(new Date(Date.now() + 1e10).toISOString()).length, 0, 'nothing is rechecked before confirming');

    const confirmed = await route('GET', `/check/watch/confirm?t=${token}`);
    assert.match(confirmed.body, /on its way/);
    assert.equal(sent.length, 2);
    assert.match(sent[1].subject, /^shop\.example: [\d.]+\/10 on the keep-AI-out check$/);
    assert.match(sent[1].text, /Stop these emails: https:\/\/fetchedby\.test\/check\/watch\/stop\?t=/);
    assert.ok(sent[1].headers?.['List-Unsubscribe']);

    const later = new Date(Date.now() + 8 * 86_400_000);
    assert.deepEqual(await recheckWatchedSites({ store, mailer: io().mailer, publicUrl: 'https://fetchedby.test', fetchPage }, later), { checked: 1, emailed: 0 });
    robots = 'User-agent: GPTBot\nUser-agent: ClaudeBot\nUser-agent: CCBot\nUser-agent: Google-Extended\nDisallow: /';
    const muchLater = new Date(later.getTime() + 8 * 86_400_000);
    assert.deepEqual(await recheckWatchedSites({ store, mailer: io().mailer, publicUrl: 'https://fetchedby.test', fetchPage }, muchLater), { checked: 1, emailed: 1 });
    assert.match(sent[2].subject, /^shop\.example changed: [\d.]+\/10 \(was [\d.]+\/10\)$/);

    assert.match((await route('POST', `/check/watch/stop?t=${token}`)).body, /Stopped/);
    assert.equal(checkWatchesFor(store.db).byToken(token), undefined);
  } finally {
    store.close();
  }
});
