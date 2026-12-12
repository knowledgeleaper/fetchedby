import type { DatabaseSync } from 'node:sqlite';
import { referralAttributionsFor } from './referralAttributions.ts';
import { referralCommissionsFor } from './referralCommissions.ts';
import { referrersFor } from './referrers.ts';

export const COMMISSION_RATE = 0.3;
export const COMMISSION_DAYS = 365;

// Stripe's US card price, used only when the real fee can't be read
export const estimatedCardFee = (grossCents: number) => Math.round(grossCents * 0.029) + 30;

export interface EarnedPayment {
  paymentRef: string;
  grossCents: number;
  feeCents: number;
  feeEstimated?: boolean;
  // Exactly one of these: the paying account, or the site a renewal was for
  userId?: number;
  siteId?: string;
  payerEmail?: string | null;
  at?: Date;
}

// Ties a new account to a referrer; unknown or retired codes are ignored rather than refused, so a typo never blocks a sign-up
export function attributeSignup(db: DatabaseSync, userId: number, code: string): string | null {
  if (!code || !referrersFor(db).active(code)) return null;
  referralAttributionsFor(db).attribute(userId, code);
  return code;
}

export function referrerOf(db: DatabaseSync, who: { userId?: number; siteId?: string }): string | null {
  referrersFor(db);
  const attributions = referralAttributionsFor(db);
  const found = who.userId !== undefined ? attributions.forUser(who.userId) : who.siteId ? attributions.forSite(who.siteId) : undefined;
  return found?.code ?? null;
}

// Returns the commission in cents, or 0 when the payment isn't a referred one or falls outside the window
export function earnCommission(db: DatabaseSync, p: EarnedPayment): number {
  const referrers = referrersFor(db);
  const attributions = referralAttributionsFor(db);
  const found = p.userId !== undefined ? attributions.forUser(p.userId) : p.siteId ? attributions.forSite(p.siteId) : undefined;
  if (!found) return 0;
  const referrer = referrers.byCode(found.code);
  if (!referrer) return 0;
  // Buying through your own link isn't a referral
  if (p.payerEmail && p.payerEmail.toLowerCase() === referrer.email.toLowerCase()) return 0;
  const at = p.at ?? new Date();
  const firstPaid = found.firstPaidAt ? Date.parse(found.firstPaidAt) : at.getTime();
  if (at.getTime() - firstPaid > COMMISSION_DAYS * 86_400_000) return 0;
  attributions.markFirstPaid(found.userId, at.toISOString());
  const commissionCents = Math.max(0, Math.round((p.grossCents - p.feeCents) * COMMISSION_RATE));
  const added = referralCommissionsFor(db).add({
    paymentRef: p.paymentRef, code: found.code, userId: found.userId, grossCents: p.grossCents, feeCents: p.feeCents,
    feeEstimated: Boolean(p.feeEstimated), commissionCents, earnedAt: at.toISOString(),
  });
  return added ? commissionCents : 0;
}
