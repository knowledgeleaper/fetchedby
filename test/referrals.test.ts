import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { referralAttributionsFor } from '../src/referralAttributions.ts';
import { referralCommissionsFor } from '../src/referralCommissions.ts';
import { earnCommission } from '../src/referralEarnings.ts';
import { referrersFor } from '../src/referrers.ts';
import { call } from './httpHarness.ts';
import { withStripe } from './stripeStub.ts';

const FORM = { 'content-type': 'application/x-www-form-urlencoded' };

function setup() {
  const stripe = withStripe(new Map());
  const store = new AnalyticsStore(':memory:', 'salt');
  const sam = referrersFor(store.db).add('sam', 'Sam Lee', 'sam@example.com');
  return { stripe, store, sam, done: () => { store.close(); stripe.restore(); } };
}

async function buy(store: AnalyticsStore, stripe: ReturnType<typeof withStripe>, form: string, headers: Record<string, string> = {}) {
  const started = await call(store, 'POST', '/buy', form, { ...FORM, ...headers });
  const id = started.headers.location.split('/').pop()!;
  stripe.pay(id);
  await call(store, 'GET', `/buy/done?session_id=${id}`);
  return id;
}

test('a referral link sets a cookie, and a trial started afterwards belongs to the referrer', async () => {
  const { store, sam, done } = setup();
  try {
    const click = await call(store, 'GET', '/r/sam');
    assert.equal(click.status, 302);
    assert.match(String(click.headers['set-cookie']), /fb_ref=sam/);
    assert.equal((await call(store, 'GET', '/r/nobody')).headers['set-cookie'], undefined);

    const trial = await call(store, 'POST', '/try', 'siteId=friend-site', { ...FORM, cookie: 'fb_ref=sam', 'cf-connecting-ip': '203.0.113.30' });
    assert.equal(trial.status, 201);
    assert.deepEqual({ ...referralAttributionsFor(store.db).countFor('sam') }, { accounts: 1, paying: 0 });

    const stats = await call(store, 'GET', `/referrals/${sam.statsToken}`);
    assert.equal(stats.status, 200);
    assert.match(stats.text, /Sign-ups<\/span><strong>1</);
    assert.match(stats.text, /<strong>1<\/strong>/);
    assert.equal((await call(store, 'GET', '/referrals/wrong-token')).status, 404);
  } finally {
    done();
  }
});

test('card purchases and renewals by a referred customer earn 30% net of the card fee, once each', async () => {
  const { store, stripe, done } = setup();
  try {
    const first = await buy(store, stripe, 'kind=signup&siteId=shop&plan=weekly', { cookie: 'fb_ref=sam' });
    await call(store, 'GET', `/buy/done?session_id=${first}`);
    await buy(store, stripe, 'kind=renewal&siteId=shop&plan=monthly');
    const totals = referralCommissionsFor(store.db).totals('sam');
    // $2: estimated fee 36c, net 164c, 30% = 49c. $5: fee 45c, net 455c, 30% = 137c
    assert.equal(totals.payments, 2);
    assert.equal(totals.earnedCents, 49 + 137);
    assert.equal(totals.owedCents, 186);

    await buy(store, stripe, 'kind=signup&siteId=other&plan=weekly&ref=nobody');
    assert.equal(referralCommissionsFor(store.db).totals('sam').payments, 2, 'an unknown code earns nobody anything');
  } finally {
    done();
  }
});

test('the typed code beats the cookie, buying through your own link earns nothing, and the window is 12 months', async () => {
  const { store, stripe, done } = setup();
  try {
    referrersFor(store.db).add('kim', 'Kim', 'buyer@example.com');
    await buy(store, stripe, 'kind=signup&siteId=own&plan=weekly&ref=kim', { cookie: 'fb_ref=sam' });
    assert.equal(referralAttributionsFor(store.db).countFor('kim').accounts, 1);
    assert.equal(referralCommissionsFor(store.db).totals('kim').payments, 0, 'the stub buyer is buyer@example.com, the same as kim');

    const user = store.createAccountUser('test');
    referralAttributionsFor(store.db).attribute(user.id, 'sam');
    const start = new Date('2027-01-01T00:00:00Z');
    assert.equal(earnCommission(store.db, { paymentRef: 'p1', grossCents: 5000, feeCents: 175, userId: user.id, at: start }), 1448);
    assert.equal(earnCommission(store.db, { paymentRef: 'p1', grossCents: 5000, feeCents: 175, userId: user.id, at: start }), 0, 'the same payment earns once');
    assert.equal(earnCommission(store.db, { paymentRef: 'p2', grossCents: 500, feeCents: 0, userId: user.id, at: new Date('2027-12-01T00:00:00Z') }), 150);
    assert.equal(earnCommission(store.db, { paymentRef: 'p3', grossCents: 500, feeCents: 0, userId: user.id, at: new Date('2028-01-02T00:00:00Z') }), 0);

    const commissions = referralCommissionsFor(store.db);
    assert.equal(commissions.markPaid('sam', '2027-06-01T00:00:00.000Z', '2027-06-02T00:00:00.000Z'), 1);
    assert.equal(commissions.totals('sam').owedCents, 150);
    commissions.reverse('p1', '2027-06-03T00:00:00.000Z');
    assert.equal(commissions.reversedButPaid('sam'), 1448);
  } finally {
    done();
  }
});
