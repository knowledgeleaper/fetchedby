import { type AgencyOffer, agencyOfferFromEnv, grantAgencyPlan } from './agencyBundle.ts';
import { type CheckoutRecord, cardCheckoutsFor } from './cardCheckouts.ts';
import { fulfilCardPayment } from './cardFulfilment.ts';
import type { PaidContext } from './planOffer.ts';
import { type CheckoutSession, createCheckoutSession, getCheckoutSession, type StripeConfig } from './stripeClient.ts';

export type AgencyCheckoutStart = { url: string } | { status: number; error: string };

const SESSION_ID = /^cs_[A-Za-z0-9_]{10,200}$/;

export async function startAgencyCheckout(ctx: PaidContext, stripe: StripeConfig, userId: number, offer = agencyOfferFromEnv()): Promise<AgencyCheckoutStart> {
  try {
    const session = await createCheckoutSession(stripe, {
      mode: 'payment',
      line_items: [{ quantity: 1, price_data: { currency: 'usd', unit_amount: Math.round(offer.usd * 100),
        product_data: { name: `FetchedBy agency bundle: up to ${offer.sites} sites, ${offer.days} days` } } }],
      success_url: `${ctx.publicUrl}/buy/agency/done?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${ctx.publicUrl}/buy/agency`,
      metadata: { kind: 'agency', userId: String(userId), usd: String(offer.usd) },
    });
    return session.url ? { url: session.url } : { status: 502, error: 'The card processor did not return a checkout page. Try again.' };
  } catch (err) {
    console.error(JSON.stringify({ stripe_agency_checkout_failed: err instanceof Error ? err.message : String(err) }));
    return { status: 502, error: 'Could not reach the card processor. Try again in a minute.' };
  }
}

export const agencyPaidInFull = (s: CheckoutSession, offer = agencyOfferFromEnv()): boolean =>
  s.payment_status === 'paid' && s.currency === 'usd' && s.amount_total === Math.round(offer.usd * 100) && Number(s.metadata?.userId) > 0;

// Synchronous from check to write, like site purchases, so the webhook and the success page can't both apply one payment
export function applyAgencyPayment(ctx: PaidContext, s: CheckoutSession, offer: AgencyOffer = agencyOfferFromEnv()): CheckoutRecord {
  const checkouts = cardCheckoutsFor(ctx.store.db);
  const done = checkouts.get(s.id);
  if (done) return done;
  const userId = Number(s.metadata.userId);
  const email = s.customer_details?.email ?? null;
  const known = Boolean(ctx.store.getUserById(userId));
  if (known) {
    grantAgencyPlan(ctx.store, userId, offer);
    ctx.store.recordPayment({
      paymentHash: `stripe:${s.id}`, payer: email ?? 'card', usd: offer.usd, network: 'stripe', kind: 'agency', plan: 'agency',
      transactionId: s.payment_intent ?? '', settlement: 'settled', userId, siteId: null,
    });
  }
  checkouts.add({ sessionId: s.id, kind: 'agency', siteId: '', outcome: known ? 'bundled' : 'refunded', userId: known ? userId : null, email });
  return checkouts.get(s.id)!;
}

export async function agencyDoneView(ctx: PaidContext, stripe: StripeConfig, sessionId: string): Promise<CheckoutRecord | 'unpaid' | 'unknown'> {
  if (!SESSION_ID.test(sessionId)) return 'unknown';
  const existing = cardCheckoutsFor(ctx.store.db).get(sessionId);
  if (existing) return existing.kind === 'agency' ? existing : 'unknown';
  const session = await getCheckoutSession(stripe, sessionId).catch(() => undefined);
  if (!session || session.metadata?.kind !== 'agency') return 'unknown';
  return (await fulfilCardPayment(ctx, stripe, session)) ?? 'unpaid';
}
