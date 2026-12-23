import { AGENCY_PLAN, agencySlot } from './agencyBundle.ts';
import type { CreditAttempt } from './creditPurchases.ts';
import { parseSignup, type SignupInput } from './paidSiteSignup.ts';
import type { PaidContext } from './planOffer.ts';
import { EXAMPLE_SITE_ID_RULE, EXAMPLE_SITE_IDS } from './siteIds.ts';
import { suggestSiteId } from './siteIdSuggestions.ts';
import type { UserRecord } from './types.ts';
import { reply } from './x402Charge.ts';

// An account with the agency bundle adds client sites without paying per site, until the bundle's limit
export function agencySiteSignup(ctx: PaidContext, user: UserRecord, rawBody: string): CreditAttempt {
  const slot = agencySlot(ctx.store, user.id);
  if (!slot) return { fallback: null };
  let input: SignupInput;
  try {
    input = parseSignup(rawBody);
  } catch (err) {
    return { reply: reply(400, { error: err instanceof Error ? err.message : 'Invalid site payload' }) };
  }
  const { siteId } = input.site;
  if (EXAMPLE_SITE_IDS.has(siteId)) return { reply: reply(400, { error: EXAMPLE_SITE_ID_RULE }) };
  if (ctx.store.getSite(siteId)) {
    return { reply: reply(409, { error: `Site '${siteId}' already exists`, suggestion: suggestSiteId((id) => Boolean(ctx.store.getSite(id))) }) };
  }
  if (slot.used >= slot.siteLimit) {
    return { reply: reply(409, { error: `Your agency bundle covers ${slot.siteLimit} sites and all are in use. Email us for a bigger bundle, or buy this site its own plan.` }) };
  }
  const site = ctx.store.addOwnedSite(input.site, user.id, { plan: AGENCY_PLAN, paidUntil: slot.paidUntil });
  const u = ctx.publicUrl;
  return {
    reply: reply(201, {
      site,
      plan: { id: AGENCY_PLAN, paidUntil: slot.paidUntil, sitesUsed: slot.used + 1, siteLimit: slot.siteLimit },
      note: 'Covered by your agency bundle. Use the same token or sign-in for this site.',
      tracker: `<script src="${u}/tracker.js" data-site="${siteId}" data-endpoint="${u}/api/ingest" defer></script>`,
    }),
  };
}
