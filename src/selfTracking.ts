import type { IncomingMessage } from 'node:http';
import { getBearerToken, getSessionCookieToken } from './auth.ts';
import type { AnalyticsStore } from './db.ts';
import { buildEdgeEvent } from './edge.ts';
import { trackerVersion } from './trackerScript.ts';
import { type Conversion, conversionScript } from './conversionTag.ts';
import { linkTagProps } from './linkTags.ts';
import { WORDPRESS_PLUGIN_PATH } from './wordpressPluginRoute.ts';
import { BOT_CHECK_PAGE_PATH, WHOAMI_PATH } from './botCheckHost.ts';
import { SERVER_CARD_PATH } from './mcpServerCard.ts';

// FetchedBy measures its own public site. Only content requests are recorded: the beacons the tracker sends
// (/api/ingest), the tracker itself, the API, health checks and the operator's own visits are not, so measuring
// can't feed on itself.
const TRACKED_PATHS = new Set([
  '/', '/demo', '/check', '/mcp-analytics', '/contact', '/agencies', '/agents', '/caught', '/buy', '/llms.txt', '/llm.txt', '/openapi.json', '/.well-known/x402', '/agents.json', '/.well-known/agents.json', '/robots.txt', '/stories/three-tools-three-answers', WORDPRESS_PLUGIN_PATH, BOT_CHECK_PAGE_PATH, WHOAMI_PATH, SERVER_CARD_PATH,
]);

export const selfSiteId = () => process.env.AGENTPULSE_SELF_SITE?.trim() || 'useagentpulse';

export const isTrackedPath = (path: string) => TRACKED_PATHS.has(path) || path === '/docs' || path.startsWith('/docs/');

const isOperator = (req: IncomingMessage) => Boolean(getSessionCookieToken(req) || getBearerToken(req));

export function clientIp(req: IncomingMessage): string {
  const forwarded = req.headers['cf-connecting-ip'] ?? req.headers['x-forwarded-for'];
  const value = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return value ? value.split(',')[0].trim() : req.socket.remoteAddress ?? '';
}

const header = (req: IncomingMessage, name: string) => {
  const value = req.headers[name];
  return Array.isArray(value) ? value[0] : value;
};

function externalReferrer(req: IncomingMessage): string | undefined {
  const referrer = header(req, 'referer');
  if (!referrer) return undefined;
  try {
    return new URL(referrer).host === header(req, 'host') ? undefined : referrer;
  } catch {
    return undefined;
  }
}

// Returns the traceId to put in the page so the browser pageview merges with this edge record, or undefined if not recorded
export function recordOwnRequest(store: AnalyticsStore, req: IncomingMessage, path: string, statusCode: number): string | undefined {
  if (req.method !== 'GET' || !isTrackedPath(path) || isOperator(req)) return undefined;
  try {
    const { traceId, payload } = buildEdgeEvent({
      siteId: selfSiteId(),
      method: 'GET',
      path,
      userAgent: header(req, 'user-agent'),
      ip: clientIp(req),
      referrer: externalReferrer(req),
      secFetch: { mode: header(req, 'sec-fetch-mode'), dest: header(req, 'sec-fetch-dest') },
      acceptHeader: header(req, 'accept'),
      signatureAgent: header(req, 'signature-agent'),
      statusCode,
    });
    store.ingest({ ...payload, props: { ...payload.props, ...linkTagProps(req.url) } });
    return traceId;
  } catch (err) {
    console.error(JSON.stringify({ self_tracking_failed: err instanceof Error ? err.message : String(err) }));
    return undefined;
  }
}

export interface SelfTagOptions { path?: string; conversion?: Conversion }

export function selfTrackerTags(traceId: string | undefined, publicUrl: string, opts: SelfTagOptions = {}): string {
  const trace = traceId ? `<meta name="agentpulse-trace" content="${traceId}">` : '';
  const path = opts.path ? ` data-path="${opts.path.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"` : '';
  return `${trace}<script defer src="/tracker.js?v=${trackerVersion}" data-site="${selfSiteId()}" data-endpoint="${publicUrl}/api/ingest"${path}></script>${opts.conversion ? conversionScript(opts.conversion) : ''}`;
}
