import { creditSummary } from './creditSummary.ts';
import type { AnalyticsStore } from './db.ts';
import { isLapsed } from './plans.ts';
import type { SiteRecord, UserRecord } from './types.ts';

export interface McpScope {
  sites(): SiteRecord[];
  defaultSiteId(): string;
  // Throws with a message the calling agent can act on
  assertReadable(siteId: string): void;
  // Present only when the caller authenticated with a database token it can replace
  rotateToken?: () => { token: string; revoked: number };
  // The prepaid balance of the account behind the token; absent for a local connection
  credit?: () => unknown;
  // Present only when the connection may change tracking rules; names who made each change in the rule history
  trackingEditor?: TrackingEditor;
}

export interface TrackingEditor {
  actor: string;
  // Throws with a message the calling agent can act on
  assertEditable(siteId: string): void;
}

export const fullAccess = (store: AnalyticsStore): McpScope => ({
  sites: () => store.listSites(),
  defaultSiteId: () => 'default',
  assertReadable: () => {},
  trackingEditor: { actor: 'local MCP connection', assertEditable: () => {} },
});

function ownerEditor(store: AnalyticsStore, user: UserRecord, actor: string): TrackingEditor {
  return {
    actor,
    assertEditable: (siteId) => {
      if (!store.canAccessSite(user, siteId, 'owner')) throw new Error(`Only an owner of site '${siteId}' can change its tracking rules.`);
    },
  };
}

// Apps a person connects through OAuth (ChatGPT, Claude) read analytics, and change tracking only if the person allowed it
// when connecting; prepaid credit is for agents holding their own API token
export function appAccess(store: AnalyticsStore, user: UserRecord, publicUrl: string, app: { name: string; tracking: boolean }): McpScope {
  const { credit: _credit, rotateToken: _rotate, trackingEditor: _editor, ...readOnly } = userAccess(store, user, publicUrl);
  return app.tracking ? { ...readOnly, trackingEditor: ownerEditor(store, user, `${app.name} for ${user.email}`) } : readOnly;
}

export function userAccess(
  store: AnalyticsStore,
  user: UserRecord,
  publicUrl: string,
  rotateToken?: () => { token: string; revoked: number }
): McpScope {
  const sites = () => store.listSitesForUser(user);
  return {
    sites,
    rotateToken,
    trackingEditor: ownerEditor(store, user, `API token of ${user.email}`),
    credit: () => creditSummary(store, user.id, publicUrl) ?? { balanceUsd: 0, note: `No credit yet. Your owner can buy some at ${publicUrl}/credit, or POST ${publicUrl}/api/credit/topup {"usd":10} for a payment link.` },
    defaultSiteId: () => {
      const own = sites();
      return own.length === 1 ? own[0].siteId : 'default';
    },
    assertReadable: (siteId) => {
      if (!store.canAccessSite(user, siteId, 'viewer')) {
        throw new Error(`No access to site '${siteId}'. Call list_sites to see the sites this token can read.`);
      }
      if (user.role === 'owner') return;
      const plan = store.getSubscription(siteId);
      if (plan && isLapsed(plan.paidUntil)) {
        throw new Error(
          `Site '${siteId}''s plan lapsed on ${plan.paidUntil}; events are still being collected. ` +
            `Renew at POST ${publicUrl}/api/sites/${siteId}/renew (from prepaid credit, or pay its 402 with x402), then call this tool again.`
        );
      }
    },
  };
}

// Someone signed in to the dashboard: changes are logged as theirs, made in the dashboard
export function dashboardAccess(store: AnalyticsStore, user: UserRecord, publicUrl: string): McpScope {
  return { ...userAccess(store, user, publicUrl), trackingEditor: ownerEditor(store, user, `${user.email} in the dashboard`) };
}
