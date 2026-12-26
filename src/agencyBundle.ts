import type { AnalyticsStore } from './db.ts';
import { type AgencyPlan, agencyPlansFor } from './agencyPlans.ts';
import { extendedUntil, isLapsed } from './plans.ts';

export const AGENCY_PLAN = 'agency';

export interface AgencyOffer { usd: number; days: number; sites: number }

export const agencyOfferFromEnv = (env: NodeJS.ProcessEnv = process.env): AgencyOffer => ({
  usd: Number(env.AGENCY_USD || '49'),
  days: Number(env.AGENCY_DAYS || '30'),
  sites: Number(env.AGENCY_SITES || '10'),
});

export const activeAgencyPlan = (store: AnalyticsStore, userId: number, now = Date.now()): AgencyPlan | null => {
  const plan = agencyPlansFor(store.db).get(userId);
  return plan && !isLapsed(plan.paidUntil, now) ? plan : null;
};

const ownedSiteIds = (store: AnalyticsStore, userId: number): string[] =>
  (store.db.prepare(`SELECT m.site_id FROM site_memberships m JOIN sites s ON s.site_id = m.site_id
    WHERE m.user_id = ? AND m.role = 'owner' ORDER BY s.created_at, m.site_id`).all(userId) as Array<{ site_id: string }>).map((r) => r.site_id);

export const agencySitesOf = (store: AnalyticsStore, userId: number): string[] =>
  ownedSiteIds(store, userId).filter((id) => store.getSubscription(id)?.plan === AGENCY_PLAN);

// The bundle covers the account's sites in the order they were made, up to the limit; sites already paid past the bundle keep their own plan
function coverSites(store: AnalyticsStore, plan: AgencyPlan): string[] {
  const covered: string[] = [];
  for (const siteId of ownedSiteIds(store, plan.userId)) {
    if (covered.length >= plan.siteLimit) break;
    const current = store.getSubscription(siteId);
    if (current && current.plan !== AGENCY_PLAN && Date.parse(current.paidUntil) > Date.parse(plan.paidUntil)) continue;
    store.setPaidUntil(siteId, AGENCY_PLAN, plan.paidUntil);
    covered.push(siteId);
  }
  return covered;
}

// Renewing early stacks on the time left, like site plans
export function grantAgencyPlan(store: AnalyticsStore, userId: number, offer: AgencyOffer): { plan: AgencyPlan; covered: string[] } {
  const plans = agencyPlansFor(store.db);
  const plan = { userId, paidUntil: extendedUntil(plans.get(userId)?.paidUntil ?? null, offer.days), siteLimit: offer.sites };
  plans.set(plan);
  return { plan, covered: coverSites(store, plan) };
}

export type AgencySlot = { siteLimit: number; used: number; paidUntil: string };

export function agencySlot(store: AnalyticsStore, userId: number): AgencySlot | null {
  const plan = activeAgencyPlan(store, userId);
  return plan ? { siteLimit: plan.siteLimit, used: agencySitesOf(store, userId).length, paidUntil: plan.paidUntil } : null;
}
