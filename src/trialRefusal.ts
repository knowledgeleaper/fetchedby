import type { PaidContext } from './planOffer.ts';

export interface TrialRefusal { status: number; headers: Record<string, string>; body: Record<string, unknown> }

// A refused agent gets the time it can try again and every way to get a site now, so the signup isn't lost
export function trialRefusal(ctx: PaidContext, error: string, retryAfter: number): TrialRefusal {
  const u = ctx.publicUrl;
  const { weekly, monthly } = ctx.plans;
  const instead: { how: string; request?: string; link?: string }[] = [
    { how: `Buy a site now with USDC over x402: from $${weekly.usd} for 7 days or $${monthly.usd} for 30 days. No account or trial needed.`, request: `POST ${u}/api/sites {"siteId":"my-site","plan":"weekly"} (answers 402 with the payment requirements)` },
  ];
  if (ctx.cardCheckout) {
    instead.push({ how: 'Ask your owner to buy prepaid credit by card and give you its token; POST /api/sites then takes the price from the credit.', link: `${u}/credit` });
    instead.push({ how: 'Or your owner can buy a site by card directly.', link: `${u}/buy` });
  }
  return {
    status: 429,
    headers: { 'retry-after': String(retryAfter) },
    body: { error, retryAfterSeconds: retryAfter, retryAt: new Date(Date.now() + retryAfter * 1000).toISOString(), instead, docs: `${u}/llms.txt` },
  };
}
