import type { DatabaseSync } from 'node:sqlite';
import { earnCommission, estimatedCardFee, referrerOf } from './referralEarnings.ts';
import { type CheckoutSession, paymentFeeCents, type StripeConfig } from './stripeClient.ts';

// Card payments: the fee comes from Stripe, and is only looked up when there's a referrer to pay
export async function earnFromCard(db: DatabaseSync, stripe: StripeConfig, s: CheckoutSession, who: { userId?: number; siteId?: string }, email: string | null): Promise<void> {
  if (!referrerOf(db, who)) return;
  const fee = s.payment_intent ? await paymentFeeCents(stripe, s.payment_intent) : null;
  earnCommission(db, {
    paymentRef: `stripe:${s.id}`, grossCents: s.amount_total, feeCents: fee ?? estimatedCardFee(s.amount_total), feeEstimated: fee === null,
    ...who, payerEmail: email,
  });
}

// USDC over x402 has no processing fee on our side
export function earnFromUsdc(db: DatabaseSync, paymentRef: string, usd: number, who: { userId?: number; siteId?: string }): void {
  earnCommission(db, { paymentRef, grossCents: Math.round(usd * 100), feeCents: 0, ...who });
}
