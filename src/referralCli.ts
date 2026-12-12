import { randomBytes } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { referralAttributionsFor } from './referralAttributions.ts';
import { normaliseRefCode } from './referralCode.ts';
import { referralCommissionsFor } from './referralCommissions.ts';
import { referralLink, statsLink } from './referralRoutes.ts';
import { referrersFor } from './referrers.ts';

export const REFERRAL_COMMANDS = ['referrer-add', 'referrers', 'referrer-off', 'referrals', 'referral-paid', 'referral-reverse'];

type Flag = (name: string) => string | undefined;
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

function add(db: DatabaseSync, flag: Flag, publicUrl: string): number {
  const name = flag('--name')?.trim();
  const email = flag('--email')?.trim();
  const code = normaliseRefCode(flag('--code') ?? `${(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 20)}-${randomBytes(2).toString('hex')}`);
  if (!name || !email?.includes('@') || !code) {
    console.error('Usage: referrer-add --name "Sam Lee" --email sam@example.com [--code sam] (code: 2-32 lowercase letters, numbers or -)');
    return 1;
  }
  const referrers = referrersFor(db);
  if (referrers.byCode(code)) {
    console.error(`The code "${code}" is taken.`);
    return 1;
  }
  const r = referrers.add(code, name, email);
  console.log(`${r.name} <${r.email}>\n  Share:      ${referralLink(publicUrl, r.code)}  (or the code "${r.code}")\n  Their stats: ${statsLink(publicUrl, r.statsToken)}  (private: send only to them)`);
  return 0;
}

function list(db: DatabaseSync, publicUrl: string): number {
  const commissions = referralCommissionsFor(db);
  for (const r of referrersFor(db).list()) {
    const t = commissions.totals(r.code);
    const c = referralAttributionsFor(db).countFor(r.code);
    console.log(`${r.code}${r.active ? '' : ' (off)'}  ${r.name} <${r.email}>  sign-ups ${c.accounts}, paying ${c.paying}, earned ${usd(t.earnedCents)}, owed ${usd(t.owedCents - commissions.reversedButPaid(r.code))}\n  ${statsLink(publicUrl, r.statsToken)}`);
  }
  return 0;
}

function report(db: DatabaseSync, flag: Flag): number {
  const month = flag('--month');
  const lines = referralCommissionsFor(db).byMonth().filter((l) => !month || l.month === month);
  if (!lines.length) console.log('No referral commission yet.');
  for (const l of lines) console.log(`${l.month}  ${l.code.padEnd(24)} ${String(l.payments).padStart(3)} payments  gross ${usd(l.grossCents)}  fees ${usd(l.feeCents)}  earned ${usd(l.earnedCents)}  unpaid ${usd(l.owedCents)}`);
  return 0;
}

// Marks everything a referrer earned before the given day as paid out, after you've sent the money
function paid(db: DatabaseSync, flag: Flag): number {
  const code = normaliseRefCode(flag('--code'));
  const through = flag('--through');
  if (!code || !through || !/^\d{4}-\d{2}-\d{2}$/.test(through)) {
    console.error('Usage: referral-paid --code sam --through 2027-01-01 (marks commission earned before that day as paid)');
    return 1;
  }
  console.log(`Marked ${referralCommissionsFor(db).markPaid(code, `${through}T00:00:00.000Z`, new Date().toISOString())} payments as paid out for ${code}.`);
  return 0;
}

export function runReferralCommand(command: string, db: DatabaseSync, flag: Flag, publicUrl: string): number {
  if (command === 'referrer-add') return add(db, flag, publicUrl);
  if (command === 'referrers') return list(db, publicUrl);
  if (command === 'referrals') return report(db, flag);
  if (command === 'referral-paid') return paid(db, flag);
  if (command === 'referrer-off') {
    const done = referrersFor(db).setActive(normaliseRefCode(flag('--code')), false);
    console.log(done ? 'Switched off: the link and code no longer attach new sign-ups; existing ones keep earning.' : 'No such code.');
    return done ? 0 : 1;
  }
  // For a payment refunded in the Stripe dashboard: the reference is stripe:<checkout session id>, as in the payments table
  const ref = flag('--payment');
  const done = ref ? referralCommissionsFor(db).reverse(ref, new Date().toISOString()) : false;
  console.log(done ? `Reversed the commission on ${ref}.` : 'Usage: referral-reverse --payment stripe:cs_... (no commission found for that payment)');
  return done ? 0 : 1;
}
