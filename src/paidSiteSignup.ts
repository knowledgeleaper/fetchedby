import { notifyAdmin } from './adminNotifier.ts';
import { SITE_SIGNUP_DESCRIPTION, SITE_SIGNUP_ROUTE, siteSignupBazaar } from './bazaar.ts';
import { type PaidContext, planLabel, planOffer } from './planOffer.ts';
import { extendedUntil, parsePlan, PLAN_CHOICES, type PlanId } from './plans.ts';
import { normaliseRefCode } from './referralCode.ts';
import { attributeSignup } from './referralEarnings.ts';
import { earnFromUsdc } from './referralPayments.ts';
import { EXAMPLE_SITE_ID_RULE, EXAMPLE_SITE_IDS, normaliseSiteId, SITE_ID_PATTERN } from './siteIds.ts';
import { suggestSiteId } from './siteIdSuggestions.ts';
import type { UpsertSiteInput } from './types.ts';
import { challenge, charge, type HttpReply, reply } from './x402Charge.ts';
import { selling } from './x402.ts';

export interface SignupInput { site: UpsertSiteInput; plan: PlanId; ref: string }

export function parseSignup(raw: string): SignupInput {
  const parsed = JSON.parse(raw || '{}') as Partial<UpsertSiteInput> & { plan?: unknown; ref?: unknown };
  const siteId = normaliseSiteId(parsed.siteId);
  if (!SITE_ID_PATTERN.test(siteId)) {
    throw new Error('siteId is required: 1-64 letters, numbers, ".", "_" or "-" (stored in lowercase)');
  }
  const plan = parsePlan(parsed.plan);
  if (!plan) throw new Error(`plan must be one of ${PLAN_CHOICES}`);
  const name = typeof parsed.name === 'string' ? parsed.name.trim().slice(0, 120) : undefined;
  const domain = typeof parsed.domain === 'string' ? parsed.domain.trim().slice(0, 253) : undefined;
  return { site: { siteId, name, domain }, plan, ref: normaliseRefCode(parsed.ref) };
}

function isEmptyProbe(raw: string): boolean {
  try {
    const parsed = JSON.parse(raw || '{}');
    return !parsed || typeof parsed !== 'object' || !('siteId' in parsed);
  } catch {
    return false;
  }
}

// The published example, never the buyer's own site: the Bazaar lists it publicly and may replay it to check for a 402
const exampleBazaar = (plan: string) => siteSignupBazaar({ siteId: 'my-site', name: 'My Site', domain: 'example.com', plan });

function probeChallenge(ctx: PaidContext, note = ''): HttpReply {
  const plan = ctx.plans.monthly;
  const offer = planOffer(ctx, plan, SITE_SIGNUP_ROUTE, SITE_SIGNUP_DESCRIPTION, { bazaar: exampleBazaar(plan.id) });
  return challenge(offer, `${note}Create a site: ${planLabel(plan)} (or "weekly"/"annual"), up to 100,000 events a month. ` +
    `POST JSON {"siteId":"my-site","plan":"monthly"} and pay with a PAYMENT-SIGNATURE header`);
}

export async function paidSiteSignup(ctx: PaidContext, rawBody: string, paymentHeader: string | undefined): Promise<HttpReply> {
  if (!selling(ctx.config)) {
    return reply(401, { error: 'Authentication required. Paid sign-up is not configured on this server.' });
  }

  // Scanners and validators probe with an empty POST: show them the standard offer, but never take a payment for it
  if (!paymentHeader && isEmptyProbe(rawBody)) return probeChallenge(ctx);

  let input: SignupInput;
  try {
    input = parseSignup(rawBody);
  } catch (err) {
    return reply(400, { error: err instanceof Error ? err.message : 'Invalid site payload' });
  }
  const taken = Boolean(ctx.store.getSite(input.site.siteId));
  // Unpaid requests always get the offer, so a replayed example or an earlier buyer's request still sees a 402
  if (!paymentHeader && (taken || EXAMPLE_SITE_IDS.has(input.site.siteId))) {
    const suggestion = suggestSiteId((id) => Boolean(ctx.store.getSite(id)));
    const offer = probeChallenge(ctx, `Site '${input.site.siteId}' ${taken ? 'already exists' : 'is an example'}; to buy, use another siteId such as '${suggestion}'. `);
    return { ...offer, body: { ...(offer.body as Record<string, unknown>), siteIdTaken: true, suggestion } };
  }
  if (EXAMPLE_SITE_IDS.has(input.site.siteId)) return reply(400, { error: EXAMPLE_SITE_ID_RULE });
  // Refuse before payment so nobody pays for a name that is taken
  if (taken) {
    const suggestion = suggestSiteId((id) => Boolean(ctx.store.getSite(id)));
    return reply(409, { error: `Site '${input.site.siteId}' already exists`, suggestion });
  }

  const plan = ctx.plans[input.plan];
  const offer = planOffer(ctx, plan, SITE_SIGNUP_ROUTE, SITE_SIGNUP_DESCRIPTION, {
    bazaar: exampleBazaar(plan.id),
  });
  const paidUntil = extendedUntil(null, plan.days);

  const outcome = await charge(
    ctx.store,
    ctx.config,
    offer,
    paymentHeader,
    `Create site '${input.site.siteId}': ${planLabel(plan)}, up to 100,000 events a month. Pay with a PAYMENT-SIGNATURE header`,
    {
      fulfil: (payer) => ctx.store.provisionAgentSite(input.site, payer, { plan: plan.id, paidUntil }),
      undo: (granted) => ctx.store.removeAgentSite(granted.user.id, granted.site.siteId),
      record: (granted, receipt) =>
        ctx.store.recordPayment({
          paymentHash: receipt.paymentHash, payer: receipt.payer, usd: plan.usd, network: offer.reqs.network,
          kind: 'signup', plan: plan.id, transactionId: receipt.transaction, settlement: receipt.settlement,
          userId: granted.user.id, siteId: granted.site.siteId,
        }),
    }
  );
  if (!outcome.paid) return outcome.reply;

  const { site, token } = outcome.granted;
  const referrer = attributeSignup(ctx.store.db, outcome.granted.user.id, input.ref);
  earnFromUsdc(ctx.store.db, outcome.receipt.paymentHash, plan.usd, { userId: outcome.granted.user.id });
  void notifyAdmin(ctx.publicUrl, { kind: 'site', via: 'usdc', siteId: site.siteId, plan: plan.id, usd: plan.usd, paidUntil,
    referrer, detail: `Paid by ${outcome.receipt.payer}` });
  return reply(201, {
    site,
    token,
    plan: { id: plan.id, paidUntil, renew: `${ctx.publicUrl}/api/sites/${site.siteId}/renew` },
    mcp: { url: `${ctx.publicUrl}/mcp`, transport: 'streamable-http', header: `Authorization: Bearer ${token}` },
    tracker: `<script src="${ctx.publicUrl}/tracker.js" data-site="${site.siteId}" data-endpoint="${ctx.publicUrl}/api/ingest" defer></script>`,
    payment: { payer: outcome.receipt.payer, usd: plan.usd, transaction: outcome.receipt.transaction || null, settlement: outcome.receipt.settlement },
  }, outcome.headers);
}
