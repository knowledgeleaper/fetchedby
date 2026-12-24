import type { IncomingMessage, ServerResponse } from 'node:http';
import { runAiCheck } from './aiCheck.ts';
import { aiCheckAdvice } from './aiCheckAdvice.ts';
import { aiCheckLogFor } from './aiCheckLog.ts';
import type { AnalyticsStore } from './db.ts';
import { IngestRateLimit } from './ingestRateLimit.ts';
import { dashboardAccess, type McpScope, userAccess } from './mcpScope.ts';
import { type PageFetcher, publicUrl, safeFetch } from './safeFetch.ts';
import { fromOwnPage } from './sameOriginJson.ts';
import { siteAiChecksFor } from './siteAiChecks.ts';
import type { AuthContext } from './types.ts';

export const SITE_AI_CHECK_PATH = '/api/ai-check';

export interface SiteAiCheckIo {
  store: AnalyticsStore;
  auth: AuthContext;
  publicUrl: string;
  readBody: () => Promise<string>;
  fetchPage?: PageFetcher;
}

// Each check makes about ten requests to the customer's own site, so one site can't be checked back to back
const perSite = new IngestRateLimit(1 / 120, 3);

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

const scopeFor = (io: SiteAiCheckIo): McpScope =>
  io.auth.via === 'session' ? dashboardAccess(io.store, io.auth.user, io.publicUrl) : userAccess(io.store, io.auth.user, io.publicUrl);

function addressFor(store: AnalyticsStore, siteId: string, asked: unknown): URL | null {
  if (typeof asked === 'string' && asked.trim()) return publicUrl(asked.trim().slice(0, 500));
  const known = siteAiChecksFor(store.db).latest(siteId)?.url ?? store.getSite(siteId)?.domain;
  return known ? publicUrl(known) : null;
}

async function runFor(io: SiteAiCheckIo, siteId: string, url: URL) {
  const report = await runAiCheck(url, io.fetchPage ?? safeFetch);
  const advice = aiCheckAdvice(report);
  const check = { siteId, url: report.url, checkedAt: report.checkedAt, advice };
  siteAiChecksFor(io.store.db).save(check);
  aiCheckLogFor(io.store.db).record({ host: url.hostname, path: url.pathname, outcome: 'checked', via: 'dashboard', tone: advice.tone, score: advice.readiness.score, builtWith: report.browser.signals.builtWith });
  return check;
}

// GET shows the site's latest check and the address it will use; POST runs a new one, from the dashboard or with an API token
export async function siteAiCheckRoute(io: SiteAiCheckIo, req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  if (url.pathname !== SITE_AI_CHECK_PATH) return false;
  try {
    const scope = scopeFor(io);
    if (req.method === 'GET') {
      const siteId = url.searchParams.get('siteId') || scope.defaultSiteId();
      scope.assertReadable(siteId);
      send(res, 200, { latest: siteAiChecksFor(io.store.db).latest(siteId), address: addressFor(io.store, siteId, undefined)?.toString() ?? null });
      return true;
    }
    if (req.method !== 'POST') return false;
    if (io.auth.via === 'session' && !fromOwnPage(req)) {
      send(res, 403, { error: 'Run the check from the dashboard itself' });
      return true;
    }
    const args = JSON.parse((await io.readBody()) || '{}') as { siteId?: unknown; url?: unknown };
    const siteId = typeof args.siteId === 'string' && args.siteId ? args.siteId : scope.defaultSiteId();
    scope.assertReadable(siteId);
    const target = addressFor(io.store, siteId, args.url);
    if (!target) {
      send(res, 400, { error: "Add your site's public address, like example.com." });
      return true;
    }
    if (perSite.take(siteId, 1)) {
      send(res, 429, { error: 'This site was just checked. Try again in a couple of minutes.' });
      return true;
    }
    send(res, 200, { latest: await runFor(io, siteId, target) });
  } catch (err) {
    send(res, 400, { error: err instanceof SyntaxError ? 'Body must be JSON' : err instanceof Error ? err.message : String(err) });
  }
  return true;
}
