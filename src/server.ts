import { readFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { fileURLToPath } from 'node:url';
import { buildSessionCookie, clearSessionCookie, getBearerToken, getSessionCookieToken } from './auth.ts';
import type { AnalyticsStore } from './db.ts';
import { renderDocsPageHtml } from './docs.ts';
import { buildOverviewReport, querySemanticMetric, SEMANTIC_METRICS } from './metrics.ts';
import { agentsJson, robotsTxt, wellKnownX402 } from './agentDiscovery.ts';
import { IngestRateLimit } from './ingestRateLimit.ts';
import { DEMO_RANGES, demoData, parseRange } from './demoData.ts';
import { renderDemoPage } from './demoPage.ts';
import { agentBenchmark, BENCHMARK_DAYS } from './agentBenchmark.ts';
import { renderAgentsPage } from './agentsPage.ts';
import { answerConfession, answerVerdict } from './caughtApi.ts';
import { renderCaughtPage } from './caughtPage.ts';
import { CHECK_PATH } from './aiCheckPage.ts';
import { aiCheckRoute } from './aiCheckRoutes.ts';
import { checkWatchRoute, WATCH_PATH } from './checkWatchRoutes.ts';
import { MCP_ANALYTICS_PATH } from './mcpAnalyticsPage.ts';
import { CONTACT_PATH, renderContactPage } from './contactPage.ts';
import { AGENCY_PATH, renderAgencyPage } from './agencyPage.ts';
import { mcpAnalyticsRoute } from './mcpAnalyticsRoutes.ts';
import type { Conversion } from './conversionTag.ts';
import { sortBySiteExistence } from './knownSiteItems.ts';
import { confessionsFor } from './confessions.ts';
import { cardRoute } from './cardRoutes.ts';
import { trialLimit } from './trialLimit.ts';
import { trialRoute } from './trialRoutes.ts';
import { reportMailer } from './reportMailer.ts';
import { accountRoute } from './accountRoutes.ts';
import { refFromCookie } from './referralCode.ts';
import { referralRoute } from './referralRoutes.ts';
import { agentModeSessions } from './modeToggles.ts';
import { reportRoute } from './reportRoutes.ts';
import { type CreditAttempt, type CreditNote, creditRenewal, creditSiteSignup } from './creditPurchases.ts';
import { agencySiteSignup } from './agencySites.ts';
import { type AgencySlot, agencySlot } from './agencyBundle.ts';
import { AGENCY_BUY_PATH } from './agencyBuyPage.ts';
import { agencyRoute } from './agencyRoutes.ts';
import type { HttpReply } from './x402Charge.ts';
import { creditRoute } from './creditRoutes.ts';
import { legacyHostsFromEnv, movedTo } from './legacyHost.ts';
import { amIBotLlmsTxt, renderAmIBotPage } from './amIBotPage.ts';
import { BOT_CHECK_PAGE_PATH, botCheckHostsFromEnv, botCheckRoute, WHOAMI_PATH } from './botCheckHost.ts';
import { pathWithLinkTags } from './linkTags.ts';
import { answerWhoAmI } from './whoAmI.ts';
import { shareImage } from './shareImages.ts';
import { mcpServerCard, SERVER_CARD_PATH } from './mcpServerCard.ts';
import { eventQuotaFor } from './eventQuota.ts';
import { stripeConfigFromEnv } from './stripeClient.ts';
import { renderLandingPage } from './landingPage.ts';
import { llmsTxt } from './llmsTxt.ts';
import { appActivityFor } from './appActivity.ts';
import { connectedApps } from './appReport.ts';
import { recentChecks } from './aiCheckReport.ts';
import { AGENCIES_AD, cachedAdShowcase, CHECK_AD, REDDIT_AD } from './adShowcase.ts';
import { adLandingIntro } from './adLandingIntro.ts';
import { adShowcaseSection } from './adShowcaseSection.ts';
import { checkAdSection, type CheckAdCopy } from './checkAdSection.ts';

const CHECK_AD_COPY: CheckAdCopy = { id: 'check-ad-live', heading: 'Our AI-check ad, live', lands: 'A second {network} ad sends people straight to the free <a href="/check">AI check</a>.' };
const AGENCIES_AD_COPY: CheckAdCopy = { id: 'agencies-ad-live', heading: 'Our agency ad, live', lands: 'A third {network} ad, aimed at SEO and AEO agencies, lands on <a href="/agencies">the agency page</a>, which opens with the free site score.' };
import { appsSection } from './appsSection.ts';
import { answerMcpPost, MCP_METHOD_NOT_ALLOWED, mcpUnauthorized, type McpHttpReply } from './mcpHttp.ts';
import { appAccess, userAccess } from './mcpScope.ts';
import { trackerScript } from './trackerScript.ts';
import { dashboardAiCheckScript, dashboardAiCheckVersion, dashboardTrackingScript, dashboardTrackingVersion } from './dashboardTrackingScript.ts';
import { SITE_AI_CHECK_PATH, siteAiCheckRoute } from './siteAiCheckRoutes.ts';
import { trackingRoute } from './trackingRoutes.ts';
import { needsPassword } from './tokenSignIn.ts';
import { SETUP_PATH, tokenSignInRoute } from './tokenSignInRoutes.ts';
import { renderWalletBuyPage, renderWalletRenewPage } from './walletBuyPage.ts';
import { suggestSiteId } from './siteIdSuggestions.ts';
import { walletPayScript, walletPayVersion } from './walletPayScript.ts';
import { sitePrivacyFor } from './sitePrivacy.ts';
import { answerListTokens, answerRotate, rotationFor } from './tokenRoutes.ts';
import type { PublicPageLinks } from './publicPage.ts';
import { clientIp, recordOwnRequest, selfSiteId, selfTrackerTags } from './selfTracking.ts';
import { siteHostsFor } from './siteHosts.ts';
import { oauthGrantsFor } from './oauthGrants.ts';
import { oauthClientsFor } from './oauthClients.ts';
import { oauthRoute } from './oauthRoutes.ts';
import { wordpressPluginRoute } from './wordpressPluginRoute.ts';
import { renderDataDeletionPage } from './dataDeletionPage.ts';
import { renderPrivacyPage } from './privacyPage.ts';
import { renderStoryPage, STORY_PATH } from './storyPage.ts';
import { renderTermsPage } from './termsPage.ts';
import { openapi } from './openapi.ts';
import { paidSiteSignup } from './paidSiteSignup.ts';
import type { PaidContext } from './planOffer.ts';
import { plansFromEnv } from './plans.ts';
import { listSessionJourneys } from './sessionJourneys.ts';
import { planGate, renewSite } from './siteRenewal.ts';
import { selling, x402ConfigFromEnv } from './x402.ts';
import type { AuthContext, GlobalRole, IngestPayload, SiteRole, UpsertSiteInput, UserRecord } from './types.ts';

const LEGAL_PAGES = new Map([['/privacy', renderPrivacyPage], ['/terms', renderTermsPage], ['/data-deletion', renderDataDeletionPage], [CONTACT_PATH, renderContactPage], [AGENCY_PATH, renderAgencyPage]]);

const CORS_ALLOW_HEADERS = 'content-type, x-ingest-key, authorization, payment-signature, x-payment, mcp-session-id, mcp-protocol-version';
const CORS_EXPOSE_HEADERS = 'payment-required, payment-response, extension-responses';

const ingestRateLimit = IngestRateLimit.fromEnv();
const RENEW_PATH = /^\/api\/sites\/([^/]+)\/renew$/;

// When credit couldn't cover a purchase, the x402 offer says why and how to top up
function withCreditNote(result: HttpReply, note: CreditNote | null): HttpReply {
  if (!note || result.status !== 402 || typeof result.body !== 'object' || result.body === null) return result;
  return { ...result, body: { ...(result.body as Record<string, unknown>), credit: note } };
}

function paidContext(store: AnalyticsStore): PaidContext {
  return {
    store,
    config: x402ConfigFromEnv(),
    plans: plansFromEnv(),
    publicUrl: (process.env.AGENTPULSE_PUBLIC_URL || 'https://fetchedby.com').replace(/\/+$/, ''),
    contactEmail: process.env.AGENTPULSE_CONTACT_EMAIL?.trim() || undefined,
    repoUrl: process.env.AGENTPULSE_REPO_URL?.trim() || undefined,
    cardCheckout: Boolean(stripeConfigFromEnv()),
  };
}

const publicLinks = (ctx: PaidContext): PublicPageLinks => ({
  repoUrl: ctx.repoUrl,
  contactEmail: ctx.contactEmail,
  publicUrl: ctx.publicUrl,
  cardCheckout: ctx.cardCheckout,
  trial: selling(ctx.config) || Boolean(ctx.cardCheckout),
});

function paymentHeader(req: IncomingMessage): string | undefined {
  const header = req.headers['payment-signature'] ?? req.headers['x-payment'];
  return Array.isArray(header) ? header[0] : header;
}

function sendText(res: ServerResponse, contentType: string, body: string): void {
  res.writeHead(200, { 'content-type': contentType, 'access-control-allow-origin': '*', 'cache-control': 'no-cache' });
  res.end(body);
}

async function lapsedPlanGate(
  store: AnalyticsStore,
  req: IncomingMessage,
  res: ServerResponse,
  url: URL,
  user: UserRecord,
  siteId: string
): Promise<{ headers: Record<string, string> } | null> {
  const gate = await planGate(paidContext(store), user, siteId, url.searchParams.get('plan') ?? undefined, paymentHeader(req), url.pathname + url.search);
  if (gate.allowed) return { headers: gate.headers };
  sendJson(res, gate.reply.status, gate.reply.body, gate.reply.headers);
  return null;
}

// sendBeacon always sends credentials, and browsers refuse a credentialed preflight answered with origin "*"
function ingestCorsHeaders(req: IncomingMessage): Record<string, string> {
  const origin = req.headers.origin;
  if (typeof origin !== 'string' || !origin) return {};
  return { 'access-control-allow-origin': origin, 'access-control-allow-credentials': 'true', vary: 'Origin' };
}

const faviconContent = readFileSync(fileURLToPath(new URL('./favicon.ico', import.meta.url)));

function sendJson(
  res: ServerResponse,
  status: number,
  data: unknown,
  extraHeaders: Record<string, string> = {}
): void {
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
    'access-control-allow-headers': CORS_ALLOW_HEADERS,
    'access-control-expose-headers': CORS_EXPOSE_HEADERS,
    ...extraHeaders,
  });
  res.end(JSON.stringify(data));
}

function redirect(res: ServerResponse, location: string): void {
  res.writeHead(302, { location });
  res.end();
}

const OPERATOR: UserRecord = { id: 0, email: 'api-token@local', role: 'owner', createdAt: new Date(0).toISOString() };

function authenticateRequest(store: AnalyticsStore, req: IncomingMessage): AuthContext | null {
  const sessionToken = getSessionCookieToken(req);
  if (sessionToken) {
    const user = store.getUserBySessionToken(sessionToken);
    if (user) return { user, via: 'session' };
  }

  const bearer = getBearerToken(req);
  const envApiToken = process.env.AGENTPULSE_API_TOKEN;
  if (bearer && envApiToken && bearer === envApiToken) return { user: OPERATOR, via: 'api_token' };

  if (bearer?.startsWith('fbat_')) {
    const grant = oauthGrantsFor(store.db).grantFor(bearer);
    if (grant?.userId === 0 && envApiToken) return { user: OPERATOR, via: 'oauth', clientId: grant.clientId, tracking: grant.tracking };
    const user = grant?.userId ? store.getUserById(grant.userId) : null;
    if (user) return { user, via: 'oauth', clientId: grant!.clientId, tracking: grant!.tracking };
  }

  if (bearer) {
    const dbUser = store.getUserByApiToken(bearer);
    if (dbUser) return { user: dbUser, via: 'api_token' };
  }

  return null;
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let total = 0;
    req.on('data', (chunk: Buffer) => {
      total += chunk.length;
      if (total > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const higherLimitContact = (email?: string) => (email ? `email ${email}` : 'contact the operator');

function extractClientIp(req: IncomingMessage): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) {
    return fwd.split(',')[0].trim();
  }
  return req.socket.remoteAddress ?? '';
}

function renderLoginHtml(needsSetup: boolean): string {
  const title = needsSetup ? 'Create Owner Account' : 'Sign In';
  const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
  const subtitle = needsSetup
    ? 'First-time setup: create your FetchedBy owner credentials.'
    : 'Sign in to access your web & agent analytics.';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>FetchedBy — ${title}</title>
  <style>
    :root { color-scheme: dark; --bg: #0b0e14; --card: #131823; --border: #232b3b; --text: #e6edf3; --muted: #8b949e; --accent: #58a6ff; --red: #f85149; }
    * { box-sizing: border-box; }
    body { margin: 0; min-height: 100vh; display: grid; place-items: center; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); }
    .box { width: 100%; max-width: 380px; background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 26px; }
    h1 { margin: 0 0 6px 0; font-size: 20px; }
    p { margin: 0 0 18px 0; font-size: 13px; color: var(--muted); }
    label { display: block; font-size: 12px; color: var(--muted); margin-bottom: 6px; }
    input { width: 100%; padding: 9px 11px; margin-bottom: 14px; border-radius: 6px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font-size: 14px; }
    button { width: 100%; padding: 10px; border-radius: 6px; border: 1px solid var(--accent); background: rgba(88,166,255,.15); color: var(--text); font-size: 14px; font-weight: 600; cursor: pointer; }
    button:hover { background: rgba(88,166,255,.25); }
    .err { color: var(--red); font-size: 13px; margin-top: 12px; min-height: 18px; }
    a.home { display: inline-block; margin-bottom: 14px; font-size: 13px; color: var(--muted); text-decoration: none; }
    a.home:hover { color: var(--accent); }
  </style>
</head>
<body>
  <form class="box" onsubmit="submitAuth(event)">
    <a class="home" href="/">← fetchedby.com</a>
    <h1><a href="/" style="color:inherit;text-decoration:none;">FetchedBy</a></h1>
    <p>${subtitle}</p>
    <label for="email">Email</label>
    <input id="email" type="email" required autocomplete="email" placeholder="you@example.com" />
    <label for="password">Password (min 8 chars)</label>
    <input id="password" type="password" required minlength="8" autocomplete="${needsSetup ? 'new-password' : 'current-password'}" />
    <button type="submit">${title}</button>
    <div class="err" id="err"></div>
    ${needsSetup ? '' : `<details style="margin-top:14px;font-size:13px;color:var(--muted)">
      <summary style="cursor:pointer">Bought with a wallet, an agent or a free trial? Sign in with your API token</summary>
      <p style="margin:10px 0">Works once, until you set a password.</p>
      <label for="token">API token</label>
      <input id="token" type="password" autocomplete="off" spellcheck="false" />
      <button type="button" onclick="submitToken()">Sign in with token</button>
      <div class="err" id="token-err"></div>
    </details>`}
    <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);text-align:center;font-size:13px;">
      <a href="/" style="color:var(--accent);text-decoration:none;">Home</a> ·
      <a href="/demo" style="color:var(--accent);text-decoration:none;">Live data</a> ·
      <a href="/check" style="color:var(--accent);text-decoration:none;">Free AI check</a> ·
      <a href="/docs" style="color:var(--accent);text-decoration:none;">Docs</a>
    </div>
  </form>
  <script>
    async function submitToken() {
      const out = document.getElementById('token-err');
      out.textContent = '';
      const res = await fetch('/api/auth/token', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: document.getElementById('token').value }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { out.textContent = data.error || 'Sign-in failed'; return; }
      location.href = data.next || '/';
    }
    async function submitAuth(e) {
      e.preventDefault();
      document.getElementById('err').textContent = '';
      const email = document.getElementById('email').value;
      const password = document.getElementById('password').value;
      const res = await fetch('${endpoint}', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        document.getElementById('err').textContent = data.error || 'Authentication failed';
        return;
      }
      location.href = '/';
    }
  </script>
</body>
</html>`;
}

function renderDashboardHtml(user: UserRecord, agency: AgencySlot | null = null): string {
  const safeEmail = user.email.replace(/[<>&"']/g, '');
  const isOwner = user.role === 'owner';
  const agencyNote = agency ? `<div class="sub">Agency bundle: ${agency.used} of ${agency.siteLimit} client sites, until ${agency.paidUntil.slice(0, 10)}. <a href="/buy/agency">Renew</a></div>` : '';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>FetchedBy — Agent-Native Web Analytics</title>
  <style>
    :root { color-scheme: dark; --bg: #0b0e14; --card: #131823; --border: #232b3b; --text: #e6edf3; --muted: #8b949e; --accent: #58a6ff; --green: #3fb950; --amber: #d29922; --red: #f85149; --title: #f2cc60; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: ui-sans-serif, system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.5; }
    header { display: flex; justify-content: space-between; align-items: center; padding: 18px 28px; border-bottom: 1px solid var(--border); }
    h1 { margin: 0; font-size: 18px; letter-spacing: -0.02em; }
    .sub { color: var(--muted); font-size: 13px; }
    .actions { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    select, button { background: var(--card); color: var(--text); border: 1px solid var(--border); padding: 7px 12px; border-radius: 6px; cursor: pointer; font-size: 13px; }
    select:hover, button:hover { border-color: var(--accent); }
    main { max-width: 1180px; margin: 0 auto; padding: 24px 28px; display: grid; gap: 18px; }
    .grid-3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; }
    .grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(460px, 1fr)); gap: 18px; }
    .card { background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 16px 18px; }
    /* Grid items default to min-width:auto, so one long unbroken path widened a card under its neighbour */
    .grid-2 > *, .grid-3 > * { min-width: 0; }
    .card { overflow-x: auto; }
    td.path { overflow-wrap: anywhere; }
    th.num, td.num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
    td.num .zero { color: var(--muted); opacity: .5; }
    td.num.bad { color: var(--red); }
    #tracking h3 { font-size: 13px; margin: 18px 0 8px; color: var(--title); text-transform: uppercase; letter-spacing: .04em; }
    #tracking code { font-size: 12px; }
    #tracking .kind { font-weight: 600; }
    #tracking .via { display: block; margin-top: 2px; font-size: 11px; color: var(--muted); }
    #tracking .row-actions { text-align: right; white-space: nowrap; }
    #tracking .row-actions button { padding: 3px 8px; font-size: 12px; }
    #tracking .goal { display: grid; gap: 6px; padding: 12px 14px; border: 1px solid var(--border); border-radius: 8px; }
    #tracking .goal-name { font-size: 15px; font-weight: 600; }
    #tracking .goal ul { margin: 0; padding-left: 18px; }
    #tracking .rule-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; align-items: end; }
    #tracking .rule-form label { display: grid; gap: 4px; font-size: 12px; color: var(--muted); }
    #tracking .rule-form input, #tracking .rule-form select { background: var(--bg); color: var(--text); border: 1px solid var(--border); border-radius: 6px; padding: 7px 9px; font-size: 13px; }
    #tracking .form-actions { display: flex; gap: 8px; }
    #tracking button[disabled] { opacity: .45; cursor: not-allowed; }
    #tracking .preview { margin-top: 10px; padding: 10px 12px; border-left: 3px solid var(--accent); background: rgba(88,166,255,.06); }
    #tracking .preview ul { margin: 6px 0 0; padding-left: 18px; }
    #tracking .error { color: var(--red); }
    #tracking [hidden] { display: none !important; }
    #tracking .privacy { display: grid; gap: 4px; margin-bottom: 14px; padding: 10px 14px; border: 1px dashed var(--border); border-radius: 8px; }
    #tracking .privacy-toggle { font-weight: 600; display: flex; gap: 8px; align-items: center; cursor: pointer; }
    #tracking button.primary:not([disabled]) { background: var(--accent); border-color: var(--accent); color: #0b0e14; font-weight: 600; }
    #tracking tr.just-added td { background: rgba(63,185,80,.12); transition: background 2s; }
    table.pages td { vertical-align: top; }
    table.pages .page { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
    table.pages .via { display: block; margin-top: 2px; font-size: 11px; color: var(--muted); }
    .card h2 { margin: 0 0 12px 0; font-size: 14px; color: var(--title); font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
    .card h2 .sub, #tracking h3 .sub { display: block; margin-top: 3px; color: var(--muted); font-size: 13px; font-weight: 400; text-transform: none; letter-spacing: 0; line-height: 1.45; }
    .card h2 .sub + .sub { margin-top: 1px; }
    .stat { font-size: 28px; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { text-align: left; padding: 8px 6px; border-bottom: 1px solid var(--border); }
    th { color: var(--muted); font-weight: 500; }
    .pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 11px; border: 1px solid var(--border); }
    .pill.human { color: var(--green); border-color: rgba(63,185,80,.4); }
    .pill.ai_user_proxy, .pill.mcp_client { color: var(--accent); border-color: rgba(88,166,255,.4); }
    .pill.browser_agent, .pill.ai_search_indexer { color: var(--amber); border-color: rgba(210,153,34,.4); }
    .pill.unconfirmed_browser { color: var(--muted); }
    .pill.spoofed_or_scraper, .pill.ai_trainer { color: var(--red); border-color: rgba(248,81,73,.4); }
    .empty { color: var(--muted); font-size: 13px; }
    .site-id { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .site-id code { font-size: 18px; font-weight: 700; background: var(--bg); border: 1px solid var(--border); border-radius: 6px; padding: 4px 10px; }
    .snippet { background: var(--bg); border: 1px solid var(--border); border-radius: 6px; padding: 10px; font-size: 12px; white-space: pre-wrap; word-break: break-all; margin: 8px 0; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>FetchedBy</h1>
      <div class="sub">MIT-licensed unified telemetry for Humans, Browser Agents, AI Crawlers, and MCP Servers</div>
      ${agencyNote}
    </div>
    <div class="actions">
      <select id="site-select" onchange="onSiteChange()"></select>
      ${isOwner || agency ? '<button onclick="addSite()">+ Add Site</button>' : ''}
      <button onclick="seedDemo()">Simulate Multi-Actor Traffic</button>
      <button onclick="load()">Refresh</button>
      <button onclick="location.href='/docs'">Docs</button>
      <a class="sub" id="credit" href="/credit" hidden></a>
      <span class="sub">${safeEmail} (${user.role})</span>
      <button onclick="newToken()">New API token</button>
      <button onclick="logout()">Logout</button>
    </div>
  </header>
  <main>
    <section class="card" id="site-setup">
      <h2>Your site</h2>
      <div class="site-id"><span class="sub">Site ID</span><code id="site-id"></code><button onclick="copyText(currentSiteId, this)">Copy</button><span class="sub" id="site-domain"></span></div>
      <details>
        <summary class="sub" style="cursor:pointer;margin-top:10px">How to install it</summary>
        <p class="sub"><b>WordPress:</b> install the <a href="/docs/wordpress">FetchedBy plugin</a>, then paste the site ID above into Settings → FetchedBy.</p>
        <p class="sub"><b>Any other site</b> (Shopify, Squarespace, Wix, your own code): add this to the &lt;head&gt; of every page.</p>
        <pre class="snippet" id="site-snippet"></pre>
        <button onclick="copyText(document.getElementById('site-snippet').textContent, this)">Copy snippet</button>
        <p class="sub" id="site-key-note" hidden>This site has an ingest key: add <code>?key=YOUR-INGEST-KEY</code> to the end of data-endpoint.</p>
      </details>
    </section>
    <section class="card">
      <h2>AI readiness &amp; AEO check <span class="sub">Can ChatGPT, Claude and Perplexity read this site, and does it have the basics AI answers use?</span></h2>
      <div id="ai-check"><div class="empty">Loading…</div></div>
    </section>
    <section class="card" id="tokenBox" hidden><h2>New API token</h2><pre style="white-space:pre-wrap;word-break:break-all;margin:0 0 8px"></pre><p class="sub" style="margin:0"></p></section>
    <div class="grid-3" id="summary-cards"></div>
    <div class="grid-2">
      <section class="card">
        <h2>Actor Breakdown</h2>
        <div id="actors"></div>
      </section>
      <section class="card">
        <h2>AI Readiness & Crawl Issues</h2>
        <div id="readiness"></div>
      </section>
    </div>
    <div class="grid-2">
      <section class="card">
        <h2>Top Pages (Human vs AI)</h2>
        <div id="pages"></div>
      </section>
      <section class="card">
        <h2>MCP Tool Telemetry</h2>
        <div id="mcp"></div>
      </section>
    </div>
    <section class="card">
      <h2>What to do <span class="sub">Tailored advice from the last 7 days of this site's data</span></h2>
      <div id="insights"></div>
    </section>
    <section class="card">
      <h2>Traffic Sources (24h) <span class="sub">Where visits arrived from, with top landing pages and utm_campaign</span></h2>
      <div id="sources"></div>
    </section>
    <section class="card">
      <h2>Campaigns (7 days) <span class="sub">Clicks on links tagged with utm_campaign, with email-security scanners separated from people.</span><span class="sub"><a href="/docs/email-campaigns">How to tag links →</a></span></h2>
      <div id="campaigns"></div>
    </section>
    <section class="card">
      <h2>Page Actions (24h) <span class="sub">Clicks, outbound links, downloads, form submits and track() events</span></h2>
      <div id="page-actions"></div>
    </section>
    <section class="card">
      <h2>Tracking rules &amp; ad feedback <span class="sub">What FetchedBy counts on this site, and which ad clicks it reports to Reddit and Meta.</span><span class="sub">Rules apply to past visits too; nothing on your site changes.</span><span class="sub"><a href="/docs/mcp-and-api#tracking-rules">How rules work →</a></span></h2>
      <div id="tracking"><div class="empty">Loading…</div></div>
    </section>
    ${isOwner ? `<section class="card">
      <h2>Connected Apps <span class="sub">Apps that registered with the MCP server, how far they got, and tool calls in the last 7 days.</span><span class="sub">Covers all sites; only the owner account sees it.</span></h2>
      <div id="apps"></div>
    </section>
    <section class="card">
      <h2>AI Checks (7 days) <span class="sub">Sites people ran through the free check at /check, the latest result, and the ad or link that brought them.</span><span class="sub">Covers the whole service; only the owner account sees it.</span></h2>
      <div id="checks"></div>
    </section>` : ''}
    <section class="card">
      <h2>Recent Unified Event Stream</h2>
      <div id="recent"></div>
    </section>
  </main>
  <script src="/tracker.js" data-site="default" data-endpoint="/api/ingest"></script>
  <script src="/dashboard-tracking.js?v=${dashboardTrackingVersion}"></script>
  <script src="/dashboard-ai-check.js?v=${dashboardAiCheckVersion}"></script>
  <script>
    let currentSiteId = new URLSearchParams(location.search).get('siteId') || 'default';
    function esc(v) {
      return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
    }
    function count(n) {
      return n ? Number(n).toLocaleString() : '<span class="zero">–</span>';
    }
    async function loadSites() {
      const data = await fetch('/api/sites').then(r => r.json());
      const select = document.getElementById('site-select');
      const sites = data.sites || [];
      if (!sites.some(s => s.siteId === currentSiteId) && sites.length) {
        currentSiteId = sites[0].siteId;
      }
      select.innerHTML = sites
        .map(s => '<option value="' + esc(s.siteId) + '"' + (s.siteId === currentSiteId ? ' selected' : '') + '>' + esc(s.name) + (s.name === s.siteId ? '' : ' · ' + esc(s.siteId)) + ' (' + esc(s.events24h ?? 0) + ')</option>')
        .join('');
      showSiteSetup(sites.find(s => s.siteId === currentSiteId));
    }
    function showSiteSetup(site) {
      document.getElementById('site-setup').hidden = !site;
      if (!site) return;
      document.getElementById('site-id').textContent = site.siteId;
      document.getElementById('site-domain').textContent = site.domain || '';
      document.getElementById('site-snippet').textContent =
        '<script defer src="' + location.origin + '/tracker.js" data-site="' + site.siteId + '" data-endpoint="' + location.origin + '/api/ingest"></' + 'script>';
      document.getElementById('site-key-note').hidden = !site.hasIngestKey;
    }
    async function copyText(text, button) {
      await navigator.clipboard.writeText(text);
      const label = button.textContent;
      button.textContent = 'Copied';
      setTimeout(() => { button.textContent = label; }, 1500);
    }
    function onSiteChange() {
      currentSiteId = document.getElementById('site-select').value;
      const url = new URL(location.href);
      url.searchParams.set('siteId', currentSiteId);
      history.replaceState(null, '', url.toString());
      load();
    }
    async function addSite() {
      const siteId = prompt('Site ID (letters, numbers, ., _, -):', 'blog');
      if (!siteId) return;
      const name = prompt('Display name:', siteId) || siteId;
      const domain = prompt('Domain (optional, e.g. blog.example.com):', '') || undefined;
      const res = await fetch('/api/sites', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ siteId, name, domain }),
      });
      if (!res.ok) {
        const err = await res.json();
        alert(err.error || 'Failed to add site');
        return;
      }
      currentSiteId = siteId;
      await load();
    }
    async function newToken() {
      const box = document.getElementById('tokenBox');
      const r = await fetch('/api/tokens/rotate', { method: 'POST', credentials: 'same-origin' });
      const b = await r.json();
      box.hidden = false;
      box.querySelector('pre').textContent = r.ok ? b.token : b.error;
      box.querySelector('p').textContent = r.ok ? 'Copy it now: it will not be shown again. ' + b.note : '';
    }

    async function logout() {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
      location.href = '/';
    }
    async function loadCredit() {
      const res = await fetch('/api/credit', { credentials: 'same-origin' }).catch(() => null);
      if (!res || !res.ok) return;
      const c = await res.json();
      if (c.hasCredit === false) return;
      const el = document.getElementById('credit');
      el.textContent = 'Credit $' + Number(c.balanceUsd).toFixed(2) + ' · top up';
      el.hidden = false;
    }
    async function loadApps() {
      const el = document.getElementById('apps');
      if (!el) return;
      const m = await fetch('/api/apps', { credentials: 'same-origin' }).then(r => r.json()).catch(() => ({ apps: [] }));
      const stage = { registered: 'Registered only', opened_approval: 'Opened approval', approved: 'Approved', connected: 'Connected', in_use: 'In use' };
      const when = (t) => esc(String(t).slice(0, 16).replace('T', ' '));
      el.innerHTML = (m.apps || []).length
        ? '<table><tr><th>App</th><th>Returns to</th><th>Stage</th><th>Registered (UTC)</th><th>Last seen</th><th>Tool calls</th><th>Top tools</th><th>Accounts</th></tr>' +
          m.apps.map(a => '<tr><td>' + esc(a.name) + '</td><td>' + esc(a.host) + '</td><td>' + esc(stage[a.stage] || a.stage) + (a.cancelled ? ' (cancelled once)' : '') + '</td><td>' + when(a.registeredAt) + '</td><td>' + when(a.lastSeen) + '</td><td>' + a.toolCalls + '</td><td>' + a.topTools.map(t => esc(t.tool) + ' ' + t.calls).join(', ') + '</td><td>' + esc(a.accounts.join(', ')) + '</td></tr>').join('') + '</table>'
        : '<div class="empty">No apps have registered yet.</div>';
    }
    async function loadChecks() {
      const el = document.getElementById('checks');
      if (!el) return;
      const m = await fetch('/api/checks', { credentials: 'same-origin' }).then(r => r.json()).catch(() => null);
      if (!m || !m.checks) { el.innerHTML = '<div class="empty">No checks in the last 7 days.</div>'; return; }
      const result = { good: 'Yes', warn: 'Partly', bad: 'No' };
      const when = (t) => esc(String(t).slice(0, 16).replace('T', ' '));
      el.innerHTML = '<p style="color:var(--muted);margin:0 0 10px">' + m.checks + ' checks of ' + m.sites + ' sites, ' + m.wordpress + ' on WordPress' + (m.refused ? '; ' + m.refused + ' refused (busy or not an address)' : '') + '. By source: ' +
          m.bySource.map(s => esc(s.source) + ' ' + s.checks + (s.sites !== s.checks ? ' (' + s.sites + ' sites)' : '')).join(', ') + '</p>' +
        '<table><tr><th>Site</th><th>Result</th><th>Built with</th><th>Checks</th><th>Source</th><th>Last checked (UTC)</th></tr>' +
        m.recent.map(c => '<tr><td><a href="https://' + esc(c.host) + '" target="_blank" rel="noopener noreferrer">' + esc(c.host) + '</a>' + (c.paths.length ? ' <span style="color:var(--muted)">' + esc(c.paths.slice(0, 3).join(', ')) + '</span>' : '') + '</td><td>' + esc(result[c.tone] || c.tone) + '</td><td>' + esc(c.builtWith || '') + '</td><td>' + c.checks + '</td><td>' + esc(c.sources.join(', ')) + '</td><td>' + when(c.lastChecked) + '</td></tr>').join('') + '</table>';
    }
    async function load() {
      loadApps();
      loadChecks();
      await loadSites();
      const q = 'siteId=' + encodeURIComponent(currentSiteId);
      const [ov, rec] = await Promise.all([
        fetch('/api/overview?' + q + '&windowHours=24', { credentials: 'same-origin' }).then(r => { if (r.status === 401) location.href = '/login'; return r.json(); }),
        fetch('/api/events?' + q + '&limit=15', { credentials: 'same-origin' }).then(r => r.json()),
      ]);
      fetch('/api/metric/recommendations?' + q + '&windowHours=168', { credentials: 'same-origin' }).then(r => r.json()).then(m => {
        const items = m.data || [];
        const label = { act: 'Do this', watch: 'Worth a look', good: 'Working' };
        document.getElementById('insights').innerHTML = items.length
          ? items.map(i => '<div style="margin-bottom:14px"><div><span class="pill">' + esc(label[i.level] || i.level) + '</span> <b>' + esc(i.title) + '</b></div><div class="sub" style="margin:4px 0">' + esc(i.finding) + '</div><ul style="margin:4px 0 2px 18px;padding:0">' + i.advice.map(a => '<li>' + esc(a).replace(new RegExp('/docs/[a-z-]+', 'g'), m => '<a href="' + m + '">' + m + '</a>') + '</li>').join('') + '</ul><div class="sub">Based on ' + esc(i.basis) + '.</div></div>').join('')
          : '<div class="empty">Nothing to flag yet. Advice appears once there is enough traffic to say something useful.</div>';
      }).catch(() => {});
      fetch('/api/metric/traffic_sources?' + q + '&windowHours=24', { credentials: 'same-origin' }).then(r => r.json()).then(m => {
        const rows = m.data || [];
        const names = (list) => (list || []).map(v => esc(v.name) + ' (' + v.visits + ')').join(', ');
        document.getElementById('sources').innerHTML = rows.length
          ? '<table><tr><th>Source</th><th>People</th><th>Agents</th><th>Unconfirmed</th><th>Conversions</th><th>Landing pages</th><th>Campaigns</th></tr>' +
            rows.map(r => '<tr><td>' + esc(r.source) + '</td><td>' + r.people + '</td><td>' + r.agents + '</td><td>' + r.unconfirmed + '</td><td>' + (r.conversions || 0) + '</td><td>' + names(r.landingPages) + '</td><td>' + names(r.campaigns) + '</td></tr>').join('') + '</table>'
          : '<div class="empty">No visits yet.</div>';
      }).catch(() => {});
      fetch('/api/metric/campaigns?' + q + '&windowHours=168', { credentials: 'same-origin' }).then(r => r.json()).then(m => {
        const rows = m.data || [];
        const variants = (list) => (list || []).map(v => esc(v.content) + ' (' + v.people + (v.conversions ? ', ' + v.conversions + ' conv.' : '') + ')').join(', ');
        document.getElementById('campaigns').innerHTML = rows.length
          ? '<table><tr><th>Campaign</th><th>Source</th><th>Medium</th><th>Clicks</th><th>People</th><th>Unconfirmed</th><th>Link scanners</th><th>Other bots</th><th>Real clicks</th><th>Conversions</th><th>Variants (utm_content)</th></tr>' +
            rows.map(r => '<tr><td>' + esc(r.campaign) + '</td><td>' + esc(r.source || '') + '</td><td>' + esc(r.medium || '') + '</td><td>' + r.arrivals + '</td><td>' + r.people + '</td><td>' + r.unconfirmed + '</td><td>' + r.linkScanners + '</td><td>' + r.otherAutomated + '</td><td>' + (r.peopleShare * 100).toFixed(0) + '%</td><td>' + r.conversions + '</td><td>' + variants(r.variants) + '</td></tr>').join('') + '</table>'
          : '<div class="empty">No campaign clicks yet. Add utm_campaign (and utm_source, utm_medium) to the links in your emails or ads.</div>';
      }).catch(() => {});
      if (window.loadTracking) window.loadTracking(currentSiteId);
      if (window.loadAiCheck) window.loadAiCheck(currentSiteId);
      fetch('/api/metric/page_actions?' + q + '&windowHours=24', { credentials: 'same-origin' }).then(r => r.json()).then(m => {
        const a = (m.data && m.data.actions) || [];
        document.getElementById('page-actions').innerHTML = a.length
          ? '<table><tr><th>Action</th><th>Kind</th><th>Target</th><th>People</th><th>Agents</th><th>Unconfirmed</th><th>Sessions</th><th>% of sessions</th></tr>' +
            a.map(r => '<tr><td>' + esc(r.action) + '</td><td>' + esc(r.kind) + '</td><td>' + esc(r.target || '') + '</td><td>' + r.human + '</td><td>' + r.agent + '</td><td>' + r.unconfirmed + '</td><td>' + r.sessions + '</td><td>' + (r.sessionShare * 100).toFixed(1) + '%</td></tr>').join('') + '</table>'
          : '<div class="empty">No actions yet. Clicks on buttons, outbound links, downloads and form submits appear here once the tracking tag sees them.</div>';
      }).catch(() => {});
      document.getElementById('summary-cards').innerHTML = [
        ['Total Events (24h)', ov.totalEvents],
        ['Unique Actors (24h)', ov.uniqueActors],
        ['AI Readiness Alerts', ov.aiReadinessIssues.length],
        ['MCP Tools Active', ov.mcpTools.length],
      ].map(([label, val]) => '<div class="card"><h2>' + esc(label) + '</h2><div class="stat">' + esc(val) + '</div></div>').join('');

      document.getElementById('actors').innerHTML = ov.byActorType.length
        ? '<table><tr><th>Actor Type</th><th>Events</th><th>Unique</th><th>Bytes</th></tr>' +
          ov.byActorType.map(r => '<tr><td><span class="pill ' + esc(r.actorType) + '">' + esc(r.actorType) + '</span></td><td>' + r.events + '</td><td>' + r.uniqueActors + '</td><td>' + r.bytesOut + '</td></tr>').join('') + '</table>'
        : '<div class="empty">No events recorded yet.</div>';

      document.getElementById('readiness').innerHTML = ov.aiReadinessIssues.length
        ? '<table><tr><th>Path</th><th>Issue</th><th>Actors</th><th>Hits</th></tr>' +
          ov.aiReadinessIssues.map(r => '<tr><td class="path">' + esc(r.path) + '</td><td>' + esc(r.issue) + '</td><td>' + esc(r.actors.join(', ')) + '</td><td>' + r.count + '</td></tr>').join('') + '</table>'
        : '<div class="empty">No AI crawl errors or empty JS shells detected.</div>';

      document.getElementById('pages').innerHTML = ov.topPages.length
        ? '<table class="pages"><tr><th>Page</th><th class="num">People</th><th class="num">AI assistants</th><th class="num">Indexers</th><th class="num">Errors</th></tr>' +
          ov.topPages.map(r => '<tr><td class="path"><span class="page">' + esc(r.path) + '</span>' +
            (r.taggedViews ? '<span class="via">' + r.taggedViews + ' via ' + (r.sources.length === 1 && r.sources[0].views === r.taggedViews ? esc(r.sources[0].source) : 'tagged links: ' + r.sources.map(s => esc(s.source) + ' ' + s.views).join(', ')) + '</span>' : '') +
            '</td><td class="num">' + count(r.humanViews) + '</td><td class="num">' + count(r.aiProxyFetches) + '</td><td class="num">' + count(r.indexerHits) + '</td><td class="num' + (r.errors ? ' bad' : '') + '">' + count(r.errors) + '</td></tr>').join('') + '</table>'
        : '<div class="empty">No page traffic yet.</div>';

      document.getElementById('mcp').innerHTML = ov.mcpTools.length
        ? '<table><tr><th>Tool</th><th>Calls</th><th>Success</th><th>Avg ms</th></tr>' +
          ov.mcpTools.map(r => '<tr><td>' + esc(r.toolName) + '</td><td>' + r.calls + '</td><td>' + Math.round(r.successRate * 100) + '%</td><td>' + r.avgDurationMs + '</td></tr>').join('') + '</table>'
        : '<div class="empty">No MCP tool calls yet.</div>';

      document.getElementById('recent').innerHTML = rec.events.length
        ? '<table><tr><th>Time</th><th>Actor</th><th>Name</th><th>Surface</th><th>Event</th><th>Path</th><th>Merged</th></tr>' +
          rec.events.map(e => '<tr><td>' + esc(e.timestamp.slice(11, 19)) + '</td><td><span class="pill ' + esc(e.actorType) + '">' + esc(e.actorType) + '</span></td><td>' + esc(e.actorName) + '</td><td>' + esc(e.surface) + '</td><td>' + esc(e.eventName) + '</td><td class="path">' + esc(e.path) + '</td><td>' + e.mergedCount + 'x</td></tr>').join('') + '</table>'
        : '<div class="empty">No recent events.</div>';
    }
    async function seedDemo() {
      const sample = [
        { siteId: currentSiteId, surface: 'http_edge', eventName: 'pageview', path: '/pricing', userAgent: 'ChatGPT-User/1.0', ip: '23.98.142.10', statusCode: 200, bytesOut: 14200 },
        { siteId: currentSiteId, surface: 'http_edge', eventName: 'pageview', path: '/docs/api', userAgent: 'PerplexityBot/1.0', statusCode: 200, bytesOut: 8900, behavior: { emptyShell: true } },
        { siteId: currentSiteId, surface: 'web_js', eventName: 'pageview', path: '/pricing', userAgent: 'Mozilla/5.0 Chrome/130.0', behavior: { pointerEntropy: 0.72, scrollEvents: 4 } },
        { siteId: currentSiteId, surface: 'web_js', eventName: 'pageview', path: '/signup', userAgent: 'Mozilla/5.0 HeadlessChrome/130.0', behavior: { webdriver: true, pointerEntropy: 0.01 } },
        { siteId: currentSiteId, surface: 'mcp_tool', eventName: 'mcp_call', mcpClientName: 'Claude Desktop', mcpToolName: 'search_docs', mcpSuccess: true, durationMs: 42 },
      ];
      await fetch('/api/ingest', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(sample) });
      load();
    }
    loadCredit();
    load();
  </script>
</body>
</html>`;
}

export async function handleAnalyticsRequest(
  store: AnalyticsStore,
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const pathname = url.pathname;
  const ingestHeaders = pathname === '/api/ingest' ? ingestCorsHeaders(req) : {};

  const moved = movedTo(req.method ?? 'GET', req.headers.host, pathname, url.search, paidContext(store).publicUrl, legacyHostsFromEnv());
  if (moved) {
    res.writeHead(301, { location: moved, 'cache-control': 'public, max-age=86400' });
    res.end();
    return;
  }

  const botCheck = botCheckRoute(req.method ?? 'GET', req.headers.host, pathname, url.search, paidContext(store).publicUrl, botCheckHostsFromEnv());
  if (botCheck && 'redirect' in botCheck) {
    res.writeHead(301, { location: botCheck.redirect, 'cache-control': 'public, max-age=3600' });
    res.end();
    return;
  }
  if (botCheck) {
    const ctx = paidContext(store);
    if (botCheck.page === 'llms') {
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' });
      res.end(amIBotLlmsTxt(ctx.publicUrl));
      return;
    }
    const traceId = recordOwnRequest(store, req, BOT_CHECK_PAGE_PATH, 200);
    // no-store: each load carries its own trace id
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(renderAmIBotPage(publicLinks(ctx), selfTrackerTags(traceId, ctx.publicUrl, { path: pathWithLinkTags(BOT_CHECK_PAGE_PATH, req.url) }), ctx.publicUrl));
    return;
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, DELETE, OPTIONS',
      'access-control-allow-headers': CORS_ALLOW_HEADERS,
      ...ingestHeaders,
    });
    res.end();
    return;
  }

  if (req.method === 'GET' && pathname === '/dashboard-ai-check.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=300' });
    res.end(dashboardAiCheckScript);
    return;
  }

  if (req.method === 'GET' && pathname === '/dashboard-tracking.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=300' });
    res.end(dashboardTrackingScript);
    return;
  }

  if (req.method === 'GET' && pathname === '/tracker.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=300' });
    res.end(trackerScript);
    return;
  }

  if (req.method === 'GET' && wordpressPluginRoute(res, pathname)) {
    recordOwnRequest(store, req, pathname, 200);
    return;
  }

  const image = req.method === 'GET' ? shareImage(pathname) : undefined;
  if (image) {
    res.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' });
    res.end(image);
    return;
  }

  if (req.method === 'GET' && pathname === '/favicon.ico') {
    res.writeHead(200, { 'content-type': 'image/x-icon', 'cache-control': 'public, max-age=86400' });
    res.end(faviconContent);
    return;
  }

  if (req.method === 'GET' && pathname === '/health') {
    sendJson(res, 200, { ok: true });
    return;
  }

  if (req.method === 'GET') {
    const ctx = paidContext(store);
    const text = pathname === '/llms.txt' || pathname === '/llm.txt' ? llmsTxt(ctx) : pathname === '/robots.txt' ? robotsTxt(ctx) : null;
    if (text !== null) {
      recordOwnRequest(store, req, pathname, 200);
      return sendText(res, pathname === '/robots.txt' ? 'text/plain; charset=utf-8' : 'text/markdown; charset=utf-8', text);
    }
    const discovery = { '/openapi.json': openapi, '/.well-known/x402': wellKnownX402, '/agents.json': agentsJson, '/.well-known/agents.json': agentsJson }[pathname];
    if (discovery) {
      recordOwnRequest(store, req, pathname, 200);
      return sendJson(res, 200, discovery(ctx), { 'cache-control': 'no-cache' });
    }
  }

  if (req.method === 'POST' && pathname === '/api/ingest') {
    try {
      const raw = await readBody(req);
      const parsed = JSON.parse(raw) as IngestPayload | IngestPayload[];
      const privacy = sitePrivacyFor(store.db);
      // In privacy mode clicks and form sends aren't kept, so they don't count against the month either
      const sorted = sortBySiteExistence(store, (Array.isArray(parsed) ? parsed : [parsed]).filter((i) => i && typeof i === 'object'), req);
      if (!sorted.known.length && sorted.unknownIds.length) {
        sendJson(res, 404, { error: `No site '${sorted.unknownIds[0]}' on this server. Check the site ID in your FetchedBy dashboard: a site has to be added before it collects events.` }, ingestHeaders);
        return;
      }
      const items = sorted.known.filter((i) => !(i.surface === 'web_js' && i.eventName === 'action' && privacy.isOn(i.siteId ?? 'default')));
      const gpcHeader = req.headers['sec-gpc'] === '1';
      const reqUa = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : undefined;
      const reqIp = extractClientIp(req);
      const headerKey = typeof req.headers['x-ingest-key'] === 'string' ? req.headers['x-ingest-key'] : undefined;
      const queryKey = url.searchParams.get('key') ?? undefined;
      const providedKey = headerKey ?? queryKey;

      const perSite = new Map<string, number>();
      for (const item of items) {
        const targetSite = item.siteId ?? 'default';
        if (!store.verifyIngestKey(targetSite, providedKey)) {
          sendJson(res, 401, { error: `Invalid or missing ingest key for site '${targetSite}'` }, ingestHeaders);
          return;
        }
        perSite.set(targetSite, (perSite.get(targetSite) ?? 0) + 1);
      }
      for (const item of items) if (item.surface === 'web_js' && typeof item.pageHost === 'string') siteHostsFor(store.db).seen(item.siteId ?? 'default', item.pageHost);
      const quota = eventQuotaFor(store.db);
      for (const [targetSite, count] of perSite) {
        const retryAfter = ingestRateLimit.take(targetSite, count);
        if (retryAfter > 0) {
          sendJson(res, 429, { error: `Fair-use rate limit for site '${targetSite}'; retry in ${retryAfter}s` }, { 'retry-after': String(retryAfter), ...ingestHeaders });
          return;
        }
        // Checked after the rate limit, so a request turned away for speed doesn't use up the month
        const monthly = quota.take(targetSite, count);
        if (!monthly.allowed) {
          sendJson(res, 429, { error: `Site '${targetSite}' has used its ${monthly.limit.toLocaleString('en-US')} events for this month. Events resume on the 1st; for a higher limit, ${higherLimitContact(paidContext(store).contactEmail)}.` }, { 'retry-after': String(monthly.retryAfterSeconds), ...ingestHeaders });
          return;
        }
      }

      const stored = items.map((item) =>
        store.ingest({
          ...item,
          userAgent: item.userAgent ?? reqUa,
          ip: item.ip ?? reqIp,
          gpc: item.gpc === true || gpcHeader,
        })
      );
      sendJson(res, 202, { accepted: stored.length, events: stored }, ingestHeaders);
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid ingest payload' });
    }
    return;
  }

  const auth = authenticateRequest(store, req);

  if (pathname === '/api/auth/token' || pathname === SETUP_PATH || pathname === '/api/account/setup') {
    const ctx = paidContext(store);
    const handled = await tokenSignInRoute({
      store, auth, links: publicLinks(ctx), readBody: () => readBody(req),
      sessionCookie: (userId) => buildSessionCookie(store.createSession(userId).token, req),
    }, req, res, pathname);
    if (handled) return;
  }

  const mailer = reportMailer();
  if (mailer && (pathname.startsWith('/reports/') || (pathname.startsWith('/api/sites/') && pathname.endsWith('/reports')))) {
    const ctx = paidContext(store);
    const handled = await reportRoute({
      signup: { store, mailer, publicUrl: ctx.publicUrl },
      links: publicLinks(ctx),
      signedIn: Boolean(auth),
      canReadSite: (siteId) => Boolean(auth && store.canAccessSite(auth.user, siteId, 'viewer')),
      readBody: () => readBody(req),
    }, req, res, pathname, url);
    if (handled) return;
  }

  if (req.method === 'GET' && (pathname.startsWith('/r/') || pathname.startsWith('/referrals/'))) {
    const ctx = paidContext(store);
    if (referralRoute({ db: store.db, links: publicLinks(ctx), publicUrl: ctx.publicUrl }, res, pathname)) return;
  }

  if (mailer && (pathname.startsWith('/account/') || pathname.startsWith('/api/account/'))) {
    const ctx = paidContext(store);
    const handled = await accountRoute({
      mail: { store, mailer, publicUrl: ctx.publicUrl },
      links: publicLinks(ctx),
      userId: auth && auth.user.id > 0 ? auth.user.id : null,
      readBody: () => readBody(req),
    }, req, res, pathname, url);
    if (handled) return;
  }

  {
    const ctx = paidContext(store);
    const handled = await oauthRoute({
      store, publicUrl: ctx.publicUrl, links: publicLinks(ctx), signedIn: auth?.via === 'session' ? auth.user : null,
      clientIp: clientIp(req), readBody: () => readBody(req),
      trackerTags: () => (auth ? '' : selfTrackerTags(undefined, ctx.publicUrl, { path: '/oauth/authorize' })),
    }, req, res, pathname, url);
    if (handled) return;
  }

  if (pathname === '/mcp') {
    const ctx = paidContext(store);
    const body = req.method === 'POST' && auth ? await readBody(req) : '';
    const reply: McpHttpReply = req.method !== 'POST'
      ? MCP_METHOD_NOT_ALLOWED
      : !auth
        ? mcpUnauthorized(ctx.publicUrl)
        : answerMcpPost(store, auth.via === 'oauth' ? appAccess(store, auth.user, ctx.publicUrl, { name: oauthClientsFor(store.db).get(auth.clientId ?? '')?.name ?? 'A connected app', tracking: Boolean(auth.tracking) }) : userAccess(store, auth.user, ctx.publicUrl, rotationFor(store, auth, req)), body);
    if (auth?.clientId) appActivityFor(store.db).noteMcpCalls(auth.clientId, auth.user.id, body);
    res.writeHead(reply.status, { 'access-control-allow-origin': '*', 'access-control-expose-headers': CORS_EXPOSE_HEADERS, ...reply.headers });
    res.end(reply.body === undefined ? undefined : JSON.stringify(reply.body));
    return;
  }

  if (req.method === 'GET' && (pathname === '/docs' || pathname.startsWith('/docs/'))) {
    const slug = pathname === '/docs' || pathname === '/docs/' ? undefined : decodeURIComponent(pathname.slice('/docs/'.length));
    const rendered = renderDocsPageHtml(slug, Boolean(auth));
    const traceId = recordOwnRequest(store, req, pathname, rendered.status);
    res.writeHead(rendered.status, { 'content-type': 'text/html; charset=utf-8' });
    res.end(auth ? rendered.html : rendered.html.replace('</head>', `${selfTrackerTags(traceId, paidContext(store).publicUrl)}</head>`));
    return;
  }

  if (req.method === 'GET' && pathname === '/login') {
    if (auth) {
      redirect(res, '/');
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(renderLoginHtml(store.countUsers() === 0));
    return;
  }

  if (req.method === 'GET' && pathname === '/api/auth/me') {
    sendJson(res, 200, {
      needsSetup: store.countUsers() === 0,
      authenticated: Boolean(auth),
      user: auth?.user ?? null,
    });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/auth/setup') {
    if (store.countUsers() > 0) {
      sendJson(res, 409, { error: 'Owner account already exists' });
      return;
    }
    try {
      const body = JSON.parse(await readBody(req)) as { email?: string; password?: string };
      const user = store.createUser(String(body.email ?? ''), String(body.password ?? ''), 'owner');
      const session = store.createSession(user.id);
      sendJson(res, 201, { user }, { 'set-cookie': buildSessionCookie(session.token, req) });
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid setup payload' });
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/api/auth/login') {
    try {
      const body = JSON.parse(await readBody(req)) as { email?: string; password?: string };
      const user = store.authenticateUser(String(body.email ?? ''), String(body.password ?? ''));
      if (!user) {
        sendJson(res, 401, { error: 'Invalid email or password' });
        return;
      }
      const session = store.createSession(user.id);
      sendJson(res, 200, { user }, { 'set-cookie': buildSessionCookie(session.token, req) });
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid login payload' });
    }
    return;
  }

  if (req.method === 'POST' && pathname === '/api/auth/logout') {
    const token = getSessionCookieToken(req);
    if (token) store.deleteSession(token);
    sendJson(res, 200, { ok: true }, { 'set-cookie': clearSessionCookie(req) });
    return;
  }

  if (req.method === 'GET' && pathname === '/demo') {
    const ctx = paidContext(store);
    const traceId = recordOwnRequest(store, req, pathname, 200);
    const range = parseRange(url.searchParams.get('range'));
    const data = demoData(store, selfSiteId(), range);
    const tried = agentModeSessions(store.db, selfSiteId(), new Date(Date.now() - DEMO_RANGES[range].hours * 3_600_000).toISOString());
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
    const fromAd = url.searchParams.get('utm_campaign') === REDDIT_AD.campaign;
    const showcase = cachedAdShowcase(store.db, selfSiteId(), REDDIT_AD);
    const checkAd = checkAdSection(cachedAdShowcase(store.db, selfSiteId(), CHECK_AD), CHECK_AD, CHECK_AD_COPY)
      + checkAdSection(cachedAdShowcase(store.db, selfSiteId(), AGENCIES_AD), AGENCIES_AD, AGENCIES_AD_COPY);
    const ad = { html: adShowcaseSection(showcase, REDDIT_AD, fromAd) + checkAd, first: fromAd, intro: fromAd ? adLandingIntro(showcase, REDDIT_AD, publicLinks(ctx)) : '' };
    res.end(renderDemoPage(data, publicLinks(ctx), selfTrackerTags(traceId, ctx.publicUrl), tried, appsSection(store.db, DEMO_RANGES[range].hours, DEMO_RANGES[range].label), ad));
    return;
  }

  if (req.method === 'GET' && pathname === '/buy/usdc') {
    const ctx = paidContext(store);
    if (!selling(ctx.config)) {
      redirect(res, '/buy');
      return;
    }
    const traceId = recordOwnRequest(store, req, pathname, 200);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(renderWalletBuyPage(ctx.plans, publicLinks(ctx), `/wallet-pay.js?v=${walletPayVersion}`, suggestSiteId((id) => Boolean(store.getSite(id))), selfTrackerTags(traceId, ctx.publicUrl)));
    return;
  }

  if (req.method === 'GET' && pathname === '/buy/usdc/renew') {
    const ctx = paidContext(store);
    if (!selling(ctx.config)) {
      redirect(res, '/buy');
      return;
    }
    const traceId = recordOwnRequest(store, req, pathname, 200);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(renderWalletRenewPage(ctx.plans, publicLinks(ctx), `/wallet-pay.js?v=${walletPayVersion}`, (url.searchParams.get('site') ?? '').trim().toLowerCase().slice(0, 64), selfTrackerTags(traceId, ctx.publicUrl)));
    return;
  }

  if (req.method === 'GET' && pathname === '/wallet-pay.js') {
    res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=300' });
    res.end(walletPayScript);
    return;
  }

  const stripe = stripeConfigFromEnv();
  if (stripe && (pathname === AGENCY_BUY_PATH || pathname === `${AGENCY_BUY_PATH}/done`)) {
    const ctx = paidContext(store);
    const person = auth && auth.user.id > 0 ? auth.user : null;
    const handled = await agencyRoute({
      ctx, stripe, links: publicLinks(ctx), user: person,
      headTags: (opts) => selfTrackerTags(recordOwnRequest(store, req, pathname, 200), ctx.publicUrl, opts),
    }, req, res, pathname, url);
    if (handled) return;
  }

  if (stripe && (pathname === '/buy' || pathname.startsWith('/buy/') || pathname === '/api/stripe/webhook')) {
    const ctx = paidContext(store);
    const handled = await cardRoute({
      ctx,
      stripe,
      links: publicLinks(ctx),
      headTags: (opts) => selfTrackerTags(recordOwnRequest(store, req, pathname, 200), ctx.publicUrl, opts),
      readBody: () => readBody(req),
      cookieRef: refFromCookie(req),
      sessionCookie: (userId) => buildSessionCookie(store.createSession(userId).token, req),
    }, req, res, pathname, url);
    if (handled) return;
  }

  if (stripe && (pathname === '/credit' || pathname.startsWith('/credit/') || pathname === '/api/credit' || pathname.startsWith('/api/credit/'))) {
    const ctx = paidContext(store);
    const handled = await creditRoute({
      ctx,
      stripe,
      links: publicLinks(ctx),
      user: auth?.user ?? null,
      headTags: (opts) => selfTrackerTags(recordOwnRequest(store, req, pathname, 200), ctx.publicUrl, opts),
      readBody: () => readBody(req),
      cookieRef: refFromCookie(req),
    }, req, res, pathname, url);
    if (handled) return;
  }

  if (pathname === '/try' || pathname === '/api/trial') {
    const ctx = paidContext(store);
    // Only a server that sells hosted sites hands out trials; a self-hosted install never does
    if (selling(ctx.config) || ctx.cardCheckout) {
      const handled = await trialRoute({
        ctx,
        limit: trialLimit,
        links: publicLinks(ctx),
        address: clientIp(req),
        mailer,
        headTags: (opts) => selfTrackerTags(recordOwnRequest(store, req, pathname, 200), ctx.publicUrl, opts),
        readBody: () => readBody(req),
      cookieRef: refFromCookie(req),
        sessionCookie: (userId) => buildSessionCookie(store.createSession(userId).token, req),
      }, req, res, pathname);
      if (handled) return;
    }
  }

  // OpenAI's app submission checks this token to confirm we control the MCP server's domain
  if (req.method === 'GET' && pathname === '/.well-known/openai-apps-challenge' && process.env.AGENTPULSE_OPENAI_APPS_CHALLENGE) {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end(process.env.AGENTPULSE_OPENAI_APPS_CHALLENGE);
    return;
  }

  // Proves to the MCP Registry that whoever publishes com.fetchedby/* controls this domain
  if (req.method === 'GET' && pathname === SERVER_CARD_PATH) {
    recordOwnRequest(store, req, pathname, 200);
    sendJson(res, 200, mcpServerCard(paidContext(store).publicUrl), { 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' });
    return;
  }

  if (req.method === 'GET' && pathname === '/.well-known/mcp-registry-auth' && process.env.AGENTPULSE_MCP_REGISTRY_AUTH) {
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(process.env.AGENTPULSE_MCP_REGISTRY_AUTH);
    return;
  }

  if (req.method === 'GET' && pathname === STORY_PATH) {
    const ctx = paidContext(store);
    const tags = selfTrackerTags(recordOwnRequest(store, req, pathname, 200), ctx.publicUrl);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(renderStoryPage(publicLinks(ctx), tags));
    return;
  }

  const legalPage = LEGAL_PAGES.get(pathname);
  if (req.method === 'GET' && legalPage) {
    const ctx = paidContext(store);
    const tags = selfTrackerTags(recordOwnRequest(store, req, pathname, 200), ctx.publicUrl);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(legalPage(publicLinks(ctx), tags));
    return;
  }

  if (req.method === 'GET' && pathname === '/agents') {
    const ctx = paidContext(store);
    const traceId = recordOwnRequest(store, req, pathname, 200);
    const tally = confessionsFor(store.db).tally(selfSiteId(), BENCHMARK_DAYS);
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
    res.end(renderAgentsPage(agentBenchmark(store, selfSiteId()), tally, confessionsFor(store.db).selfTests(selfSiteId()), publicLinks(ctx), selfTrackerTags(traceId, ctx.publicUrl)));
    return;
  }

  if (pathname === CHECK_PATH || pathname === '/api/check') {
    const ctx = paidContext(store);
    const traceId = pathname === CHECK_PATH ? recordOwnRequest(store, req, pathname, 200) : undefined;
    if (await aiCheckRoute({ store, links: publicLinks(ctx), headTags: (conversion) => selfTrackerTags(traceId, ctx.publicUrl, { conversion }), ip: clientIp(req), watchable: Boolean(reportMailer()) }, req, res, pathname)) return;
  }

  const watchMailer = pathname.startsWith(WATCH_PATH) ? reportMailer() : null;
  if (watchMailer) {
    const ctx = paidContext(store);
    const io = { store, mailer: watchMailer, publicUrl: ctx.publicUrl, links: publicLinks(ctx), ip: clientIp(req), readBody: () => readBody(req),
      headTags: (conversion?: Conversion) => selfTrackerTags(undefined, ctx.publicUrl, { path: WATCH_PATH, conversion }) };
    if (await checkWatchRoute(io, req, res, pathname, url)) return;
  }

  if (pathname === MCP_ANALYTICS_PATH) {
    const ctx = paidContext(store);
    const traceId = recordOwnRequest(store, req, pathname, 200);
    const io = { store, links: publicLinks(ctx), publicUrl: ctx.publicUrl, ip: clientIp(req), readBody: () => readBody(req),
      headTags: (conversion?: Conversion) => selfTrackerTags(traceId, ctx.publicUrl, { conversion }) };
    if (await mcpAnalyticsRoute(io, req, res, pathname)) return;
  }

  if (req.method === 'GET' && pathname === '/caught') {
    const ctx = paidContext(store);
    const traceId = recordOwnRequest(store, req, pathname, 200);
    const tally = confessionsFor(store.db).tally(selfSiteId(), BENCHMARK_DAYS);
    // no-store: each load carries its own trace id, so a cached copy would hand every visitor the same verdict
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    res.end(renderCaughtPage(traceId, tally, confessionsFor(store.db).selfTests(selfSiteId()), publicLinks(ctx), selfTrackerTags(traceId, ctx.publicUrl)));
    return;
  }

  if (req.method === 'GET' && pathname === WHOAMI_PATH) {
    const answer = answerWhoAmI(store, req);
    sendJson(res, answer.status, answer.body, { 'cache-control': 'no-store', 'access-control-allow-origin': '*' });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/caught/verdict') {
    const answer = answerVerdict(store, selfSiteId(), url.searchParams.get('trace'));
    sendJson(res, answer.status, answer.body, { 'cache-control': 'no-store' });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/caught/confess') {
    const answer = answerConfession(store, confessionsFor(store.db), selfSiteId(), await readBody(req));
    sendJson(res, answer.status, answer.body);
    return;
  }

  if (req.method === 'GET' && pathname === '/') {
    if (!auth) {
      const ctx = paidContext(store);
      const traceId = recordOwnRequest(store, req, pathname, 200);
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
      res.end(renderLandingPage({
        week: demoData(store, selfSiteId(), '7d'),
        plans: ctx.plans,
        publicUrl: ctx.publicUrl,
        links: publicLinks(ctx),
        headTags: selfTrackerTags(traceId, ctx.publicUrl),
        cardCheckout: ctx.cardCheckout,
      }));
      return;
    }
    // Signed in without a password of their own yet: choosing one comes first
    if (auth.via === 'session' && needsPassword(auth.user.email)) {
      redirect(res, SETUP_PATH);
      return;
    }
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(renderDashboardHtml(auth.user, agencySlot(store, auth.user.id)));
    return;
  }

  // All remaining /api/* routes require authentication
  if (!auth) {
    const isPaidRoute = (req.method === 'POST' && pathname === '/api/sites') ||
      ((req.method === 'POST' || req.method === 'GET') && RENEW_PATH.test(pathname));
    if (!isPaidRoute) {
      sendJson(res, 401, { error: 'Authentication required' });
      return;
    }
  }

  if (auth && pathname === SITE_AI_CHECK_PATH) {
    if (await siteAiCheckRoute({ store, auth, publicUrl: paidContext(store).publicUrl, readBody: () => readBody(req) }, req, res, url)) return;
  }

  if (auth && (pathname === '/api/tracking' || pathname.startsWith('/api/tracking/'))) {
    const ctx = paidContext(store);
    await trackingRoute({
      store, auth, publicUrl: ctx.publicUrl, readBody: () => readBody(req),
      appName: oauthClientsFor(store.db).get(auth.clientId ?? '')?.name ?? 'A connected app',
    }, req, res, url);
    return;
  }

  if (auth && req.method === 'POST' && pathname === '/api/tokens/rotate') {
    const answer = answerRotate(store, auth, req, paidContext(store).publicUrl);
    sendJson(res, answer.status, answer.body, { 'cache-control': 'no-store' });
    return;
  }

  if (auth && req.method === 'GET' && pathname === '/api/tokens') {
    const answer = answerListTokens(store, auth);
    sendJson(res, answer.status, answer.body);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/sites') {
    sendJson(res, 200, { sites: store.listSitesForUser(auth.user) });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/sites') {
    if (auth && auth.user.role !== 'owner' && !selling(x402ConfigFromEnv()) && !stripeConfigFromEnv()) {
      sendJson(res, 403, { error: 'Owner role required to create or update sites' });
      return;
    }
    // Anyone but a global owner buys a site; owners create them free
    if (!auth || auth.user.role !== 'owner') {
      let rawBody: string;
      try {
        rawBody = await readBody(req);
      } catch (err) {
        sendJson(res, 413, { error: err instanceof Error ? err.message : 'Invalid body' });
        return;
      }
      const ctx = paidContext(store);
      // An agency bundle with a free slot covers it; otherwise a signed-in account with credit pays from its balance;
      // a request carrying an x402 payment always pays that way
      const bundled: CreditAttempt = auth && !paymentHeader(req) ? agencySiteSignup(ctx, auth.user, rawBody) : { fallback: null };
      const credit: CreditAttempt = 'reply' in bundled ? bundled : auth && !paymentHeader(req) ? creditSiteSignup(ctx, auth.user, rawBody) : { fallback: null };
      const result = 'reply' in credit ? credit.reply : withCreditNote(await paidSiteSignup(ctx, rawBody, paymentHeader(req)), credit.fallback);
      sendJson(res, result.status, result.body, result.headers);
      return;
    }

    try {
      const raw = await readBody(req);
      const input = JSON.parse(raw) as UpsertSiteInput;
      const site = store.upsertSite(input);
      sendJson(res, 201, { site });
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid site payload' });
    }
    return;
  }

  const renewMatch = req.method === 'POST' || req.method === 'GET' ? RENEW_PATH.exec(pathname) : null;
  if (renewMatch) {
    const ctx = paidContext(store);
    const siteId = decodeURIComponent(renewMatch[1]).toLowerCase();
    const plan = url.searchParams.get('plan') ?? undefined;
    const credit: CreditAttempt = auth && req.method === 'POST' && !paymentHeader(req) ? creditRenewal(ctx, auth.user, siteId, plan) : { fallback: null };
    const result = 'reply' in credit ? credit.reply : withCreditNote(await renewSite(ctx, siteId, plan, paymentHeader(req)), credit.fallback);
    sendJson(res, result.status, result.body, result.headers);
    return;
  }

  if (req.method === 'DELETE' && pathname.startsWith('/api/sites/')) {
    if (auth.user.role !== 'owner') {
      sendJson(res, 403, { error: 'Owner role required to delete sites' });
      return;
    }
    const siteId = decodeURIComponent(pathname.slice('/api/sites/'.length));
    try {
      const deleted = store.deleteSite(siteId);
      sendJson(res, deleted ? 200 : 404, deleted ? { deleted: true, siteId } : { error: 'Site not found' });
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Cannot delete site' });
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/api/apps') {
    if (auth.user.role !== 'owner') {
      sendJson(res, 403, { error: 'Owner role required' });
      return;
    }
    sendJson(res, 200, { apps: connectedApps(store.db) });
    return;
  }

  if (req.method === 'GET' && pathname === '/api/checks') {
    if (auth.user.role !== 'owner') {
      sendJson(res, 403, { error: 'Owner role required' });
      return;
    }
    sendJson(res, 200, recentChecks(store.db, new Date(Date.now() - 7 * 86_400_000).toISOString()));
    return;
  }

  if (req.method === 'GET' && pathname === '/api/users') {
    if (auth.user.role !== 'owner') {
      sendJson(res, 403, { error: 'Owner role required' });
      return;
    }
    sendJson(res, 200, { users: store.listUsers() });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/users') {
    if (auth.user.role !== 'owner') {
      sendJson(res, 403, { error: 'Owner role required' });
      return;
    }
    try {
      const body = JSON.parse(await readBody(req)) as {
        email?: string;
        password?: string;
        role?: GlobalRole;
        memberships?: Array<{ siteId: string; role: SiteRole }>;
      };
      const userRole: GlobalRole = body.role === 'owner' ? 'owner' : 'member';
      const user = store.createUser(String(body.email ?? ''), String(body.password ?? ''), userRole);
      for (const m of body.memberships ?? []) {
        store.setSiteMembership(user.id, m.siteId, m.role);
      }
      sendJson(res, 201, { user });
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid user payload' });
    }
    return;
  }

  if (req.method === 'GET' && pathname === '/api/overview') {
    const siteId = url.searchParams.get('siteId') ?? 'default';
    if (!store.canAccessSite(auth.user, siteId, 'viewer')) {
      sendJson(res, 403, { error: `Access denied for site '${siteId}'` });
      return;
    }
    const paid = await lapsedPlanGate(store, req, res, url, auth.user, siteId);
    if (!paid) return;
    const windowHours = Number(url.searchParams.get('windowHours') ?? '24') || 24;
    sendJson(res, 200, buildOverviewReport(store, siteId, windowHours), paid.headers);
    return;
  }

  if (req.method === 'GET' && pathname.startsWith('/api/metric/')) {
    const metricName = pathname.slice('/api/metric/'.length);
    const siteId = url.searchParams.get('siteId') ?? 'default';
    if (!store.canAccessSite(auth.user, siteId, 'viewer')) {
      sendJson(res, 403, { error: `Access denied for site '${siteId}'` });
      return;
    }
    if (!SEMANTIC_METRICS[metricName]) {
      sendJson(res, 404, { error: `Unknown metric: ${metricName}` });
      return;
    }
    const paid = await lapsedPlanGate(store, req, res, url, auth.user, siteId);
    if (!paid) return;
    const windowHours = Number(url.searchParams.get('windowHours') ?? '24') || 24;
    sendJson(res, 200, querySemanticMetric(store, metricName, siteId, windowHours), paid.headers);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/events') {
    const siteId = url.searchParams.get('siteId') ?? 'default';
    if (!store.canAccessSite(auth.user, siteId, 'viewer')) {
      sendJson(res, 403, { error: `Access denied for site '${siteId}'` });
      return;
    }
    const paid = await lapsedPlanGate(store, req, res, url, auth.user, siteId);
    if (!paid) return;
    const limit = Math.min(Number(url.searchParams.get('limit') ?? '50') || 50, 200);
    sendJson(res, 200, { siteId, events: store.listRecent(siteId, limit) }, paid.headers);
    return;
  }

  if (req.method === 'GET' && pathname === '/api/sessions') {
    const siteId = url.searchParams.get('siteId') ?? 'default';
    if (!store.canAccessSite(auth.user, siteId, 'viewer')) {
      sendJson(res, 403, { error: `Access denied for site '${siteId}'` });
      return;
    }
    const paid = await lapsedPlanGate(store, req, res, url, auth.user, siteId);
    if (!paid) return;
    const limit = Math.min(Number(url.searchParams.get('limit') ?? '20') || 20, 100);
    sendJson(res, 200, { siteId, sessions: listSessionJourneys(store, siteId, limit) }, paid.headers);
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
}

export function createAnalyticsServer(store: AnalyticsStore): Server {
  // FetchedBy's own pages, under every name they've had, aren't a traffic source for its own site
  for (const host of [new URL(paidContext(store).publicUrl).host, ...legacyHostsFromEnv()]) siteHostsFor(store.db).seen(selfSiteId(), host);
  return createServer((req, res) => {
    void handleAnalyticsRequest(store, req, res);
  });
}
