import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { sendInstallNudges } from '../src/installNudges.ts';
import type { MailMessage } from '../src/sesMail.ts';

const DAY = 86_400_000;
const NOW = new Date('2027-01-10T12:00:00.000Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * DAY).toISOString();

function trial(store: AnalyticsStore, siteId: string, email: string, createdDaysAgo: number, plan = 'trial') {
  const user = store.createUser(email, 'a-long-password-123');
  store.addOwnedSite({ siteId, name: `Site ${siteId}`, domain: `${siteId}.example` }, user.id, { plan, paidUntil: new Date(NOW.getTime() + 10 * DAY).toISOString() });
  store.db.prepare('UPDATE sites SET created_at = ? WHERE site_id = ?').run(daysAgo(createdDaysAgo), siteId);
}

test('a trial with no events two days in gets one install email, with its tag and a reply-to; others get none', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  trial(store, 'quiet', 'quiet@example.com', 3);
  trial(store, 'busy', 'busy@example.com', 3);
  trial(store, 'fresh', 'fresh@example.com', 1);
  trial(store, 'old', 'old@example.com', 9);
  trial(store, 'paid', 'paid@example.com', 3, 'monthly');
  trial(store, 'agent', 'agent-1@agentpulse.local', 3);
  store.ingest({ siteId: 'busy', surface: 'web_js', eventName: 'pageview', path: '/' });
  const sent: MailMessage[] = [];
  const ctx = { store, mailer: { send: async (m: MailMessage) => { sent.push(m); } }, publicUrl: 'https://fb.test', contactEmail: 'help@fb.test' };

  assert.deepEqual(await sendInstallNudges(ctx, NOW), { sent: 1, failed: 0 });
  assert.equal(sent.length, 1);
  const mail = sent[0];
  assert.equal(mail.to, 'quiet@example.com');
  assert.match(mail.subject, /Site quiet: FetchedBy hasn't seen a visit yet/);
  assert.match(mail.text, /data-site="quiet" data-endpoint="https:\/\/fb\.test\/api\/ingest"/);
  assert.match(mail.text, /on quiet\.example/);
  assert.match(mail.html, /https:\/\/fb\.test\/docs\/wordpress/);
  assert.equal(mail.replyTo, 'help@fb.test');
  assert.equal(mail.headers, undefined);

  assert.deepEqual(await sendInstallNudges(ctx, NOW), { sent: 0, failed: 0 }, 'only once per site');
  assert.deepEqual(await sendInstallNudges(ctx, new Date(NOW.getTime() + DAY)), { sent: 1, failed: 0 });
  assert.deepEqual(sent.map((m) => m.to), ['quiet@example.com', 'fresh@example.com'], 'the newer trial becomes due a day later');
});

test('a failed send is retried on the next run', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  trial(store, 'quiet', 'quiet@example.com', 3);
  let fail = true;
  const sent: MailMessage[] = [];
  const ctx = { store, mailer: { send: async (m: MailMessage) => { if (fail) throw new Error('SES down'); sent.push(m); } }, publicUrl: 'https://fb.test' };
  assert.deepEqual(await sendInstallNudges(ctx, NOW), { sent: 0, failed: 1 });
  fail = false;
  assert.deepEqual(await sendInstallNudges(ctx, NOW), { sent: 1, failed: 0 });
  assert.doesNotMatch(sent[0].text, /Reply to this email/);
});
