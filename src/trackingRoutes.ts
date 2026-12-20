import type { IncomingMessage, ServerResponse } from 'node:http';
import { adConversionLogFor } from './adConversionLog.ts';
import type { AnalyticsStore } from './db.ts';
import { appAccess, dashboardAccess, type McpScope, userAccess } from './mcpScope.ts';
import { callTrackingTool, goalComparison } from './mcpTrackingTools.ts';
import { sitePrivacyFor } from './sitePrivacy.ts';
import type { AuthContext } from './types.ts';

export interface TrackingRouteIo {
  store: AnalyticsStore;
  auth: AuthContext;
  publicUrl: string;
  appName: string;
  readBody: () => Promise<string>;
}

const ACTIONS: Record<string, string> = {
  preview: 'preview_tracking_rule',
  add: 'add_tracking_rule',
  remove: 'remove_tracking_rule',
  restore: 'restore_tracking_rule',
  goal: 'set_goal',
};

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

function scopeFor(io: TrackingRouteIo): McpScope {
  const { store, auth, publicUrl } = io;
  if (auth.via === 'session') return dashboardAccess(store, auth.user, publicUrl);
  if (auth.via === 'oauth') return appAccess(store, auth.user, publicUrl, { name: io.appName, tracking: Boolean(auth.tracking) });
  return userAccess(store, auth.user, publicUrl);
}

// A signed-in browser only changes rules from this site's own pages; JSON bodies also keep plain cross-site forms out
function fromOwnPage(req: IncomingMessage): boolean {
  const site = req.headers['sec-fetch-site'];
  return (!site || site === 'same-origin' || site === 'none') && String(req.headers['content-type'] ?? '').includes('application/json');
}

function canEdit(scope: McpScope, siteId: string): boolean {
  try {
    scope.trackingEditor?.assertEditable(siteId);
    return Boolean(scope.trackingEditor);
  } catch {
    return false;
  }
}

// GET /api/tracking?siteId= gives the dashboard everything at once; POST /api/tracking/<action> changes or previews a rule
export async function trackingRoute(io: TrackingRouteIo, req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const action = url.pathname === '/api/tracking' ? '' : url.pathname.startsWith('/api/tracking/') ? url.pathname.slice('/api/tracking/'.length) : undefined;
  if (action === undefined) return false;
  const scope = scopeFor(io);
  try {
    if (req.method === 'GET' && action === '') {
      const siteId = url.searchParams.get('siteId') || scope.defaultSiteId();
      scope.assertReadable(siteId);
      const rules = callTrackingTool(io.store, scope, 'list_tracking_rules', siteId, { includeRemoved: true, windowHours: 168 }) as Record<string, unknown>;
      const clickables = callTrackingTool(io.store, scope, 'list_clickables', siteId, { windowHours: 168 }) as { clickables: unknown[] };
      send(res, 200, {
        ...rules,
        canEdit: canEdit(scope, siteId),
        clickables: clickables.clickables.slice(0, 25),
        privacyMode: sitePrivacyFor(io.store.db).get(siteId),
        feedback: { last6Days: goalComparison(io.store, siteId), recent: adConversionLogFor(io.store.db).recent(siteId) },
      });
      return true;
    }
    if (req.method === 'POST' && action === 'privacy') {
      await setPrivacy(io, scope, req, res);
      return true;
    }
    const tool = ACTIONS[action];
    if (req.method !== 'POST' || !tool || !Object.hasOwn(ACTIONS, action)) {
      send(res, 404, { error: 'Unknown tracking action' });
      return true;
    }
    if (io.auth.via === 'session' && !fromOwnPage(req)) {
      send(res, 403, { error: 'Change tracking from the dashboard itself' });
      return true;
    }
    let args: Record<string, unknown>;
    try {
      args = JSON.parse((await io.readBody()) || '{}');
    } catch {
      send(res, 400, { error: 'Body must be JSON' });
      return true;
    }
    const siteId = typeof args.siteId === 'string' && args.siteId ? args.siteId : scope.defaultSiteId();
    scope.assertReadable(siteId);
    send(res, 200, callTrackingTool(io.store, scope, tool, siteId, args));
  } catch (err) {
    send(res, 400, { error: err instanceof Error ? err.message : String(err) });
  }
  return true;
}

// Only an owner signed in to the dashboard can switch privacy mode; connected apps and API tokens can't
async function setPrivacy(io: TrackingRouteIo, scope: McpScope, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (io.auth.via !== 'session' || !fromOwnPage(req)) {
    send(res, 403, { error: 'Privacy mode can only be changed in the dashboard' });
    return;
  }
  let args: Record<string, unknown>;
  try {
    args = JSON.parse((await io.readBody()) || '{}');
  } catch {
    send(res, 400, { error: 'Body must be JSON' });
    return;
  }
  const siteId = typeof args.siteId === 'string' && args.siteId ? args.siteId : scope.defaultSiteId();
  if (!canEdit(scope, siteId) || typeof args.on !== 'boolean') {
    send(res, 400, { error: 'Only an owner of the site can change privacy mode; send on: true or false' });
    return;
  }
  sitePrivacyFor(io.store.db).set(siteId, args.on, scope.trackingEditor!.actor);
  send(res, 200, { siteId, privacyMode: sitePrivacyFor(io.store.db).get(siteId) });
}
