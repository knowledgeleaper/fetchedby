import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { mcpWaitlistFor } from '../src/mcpWaitlist.ts';
import { useReportMailer } from '../src/reportMailer.ts';
import type { MailMessage } from '../src/sesMail.ts';
import { call } from './httpHarness.ts';

const FORM = { 'content-type': 'application/x-www-form-urlencoded' };

test('the MCP analytics page shows our connector funnel without naming other companies, and takes waitlist sign-ups', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const sent: MailMessage[] = [];
  process.env.AGENTPULSE_NOTIFY_EMAIL = 'ops@example.com';
  useReportMailer({ send: async (m) => { sent.push(m); } });
  try {
    await call(store, 'POST', '/oauth/register', { client_name: 'Claude', redirect_uris: ['https://claude.ai/cb'] });
    await call(store, 'POST', '/oauth/register', { client_name: 'Claude', redirect_uris: ['https://claude.ai/cb'] });
    await call(store, 'POST', '/oauth/register', { client_name: 'Acme Secret Probe', redirect_uris: ['https://acme.example/cb'] });

    const page = await call(store, 'GET', '/mcp-analytics');
    assert.equal(page.status, 200);
    assert.match(page.text, /Which AI apps use your MCP server/);
    assert.match(page.text, /<td>Claude<\/td><td class="num">1<\/td>/, 'two registrations seconds apart are one attempt');
    assert.match(page.text, /<td>Other apps<\/td>/);
    assert.doesNotMatch(page.text, /Acme/);

    const bad = await call(store, 'POST', '/mcp-analytics', 'email=nope', FORM);
    assert.equal(bad.headers.location, '/mcp-analytics?waitlist=invalid');

    const bot = await call(store, 'POST', '/mcp-analytics', 'email=bot%40spam.example&website=x', FORM);
    assert.equal(bot.headers.location, '/mcp-analytics?waitlist=joined');
    assert.equal(mcpWaitlistFor(store.db).count(), 0, 'the hidden field catches bots');

    const ok = await call(store, 'POST', '/mcp-analytics', 'email=Dev%40Example.com&server=https%3A%2F%2Fexample.com%2Fmcp&note=drop-offs', FORM);
    assert.equal(ok.status, 303);
    assert.equal(ok.headers.location, '/mcp-analytics?waitlist=joined');
    await new Promise((r) => setImmediate(r));
    assert.equal(mcpWaitlistFor(store.db).count(), 1);
    assert.equal(sent.length, 1);
    assert.match(sent[0].subject, /MCP analytics waitlist/);
    assert.doesNotMatch(sent[0].text ?? '', /Paid with/);

    const thanks = await call(store, 'GET', '/mcp-analytics?waitlist=joined');
    assert.match(thanks.text, /on the list/);
    assert.match(thanks.text, /mcp-waitlist/);
    assert.doesNotMatch(thanks.text, /<form class="waitlist"/);
  } finally {
    delete process.env.AGENTPULSE_NOTIFY_EMAIL;
    useReportMailer(null);
  }
});
