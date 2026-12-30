import type { IncomingMessage, ServerResponse } from 'node:http';
import { noteRecoveryEmail, requestRecoveryEmail } from './accountRecovery.ts';
import { notifyAdmin } from './adminNotifier.ts';
import { connectClientId, connectReturnPath } from './connectReturn.ts';
import { renderConnectTrialPage } from './connectTrialPage.ts';
import { oauthClientsFor } from './oauthClients.ts';
import { startTrial, TRIAL_DAYS, type TrialRequest } from './freeTrial.ts';
import type { PaidContext } from './planOffer.ts';
import type { PublicPageLinks } from './publicPage.ts';
import { requestWeeklyReport } from './reportSignup.ts';
import type { Mailer } from './sesMail.ts';
import { normaliseRefCode } from './referralCode.ts';
import { attributeSignup } from './referralEarnings.ts';
import { normaliseSiteId } from './siteIds.ts';
import { suggestSiteId } from './siteIdSuggestions.ts';
import type { TrialLimit } from './trialLimit.ts';
import type { SelfTagOptions } from './selfTracking.ts';
import { renderTrialPage, renderTrialStarted } from './trialPage.ts';
import { welcomeCheck } from './trialWelcomeCheck.ts';
import { contactConfirm, reportConfirm, trialWelcomeEmail } from './trialWelcomeEmail.ts';
import { type PageFetcher, safeFetch } from './safeFetch.ts';
import { trialRefusal } from './trialRefusal.ts';

export interface TrialRouteIo {
  ctx: PaidContext;
  limit: TrialLimit;
  links: PublicPageLinks;
  // The visitor's network address, used only for the one-trial-a-day check
  address: string;
  // Present when mail is configured, so the form can offer the weekly report
  mailer: Mailer | null;
  headTags: (opts?: SelfTagOptions) => string;
  readBody: () => Promise<string>;
  sessionCookie: (userId: number) => string;
  // A referral code from the visitor's cookie, or ''
  cookieRef: string;
  fetchPage?: PageFetcher;
}

const field = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

function trialRequest(source: Record<string, unknown>): TrialRequest {
  return {
    siteId: normaliseSiteId(source.siteId).slice(0, 64),
    name: field(source.name, 120),
    domain: field(source.domain, 253),
    email: field(source.email, 254),
    password: typeof source.password === 'string' ? source.password : '',
    reports: source.reports === '1' || source.reports === true,
    ref: normaliseRefCode(source.ref),
  };
}

const freeSiteId = (io: TrialRouteIo) => suggestSiteId((id) => Boolean(io.ctx.store.getSite(id)));

function connectPage(io: TrialRouteIo, connect: string, form: { domain?: string; email?: string; error?: string; headTags?: string } = {}): string {
  const clientName = oauthClientsFor(io.ctx.store.db).get(connectClientId(connect))?.name ?? 'your app';
  return renderConnectTrialPage({ clientName, connect, siteId: freeSiteId(io), links: io.links, ...form });
}

function send(res: ServerResponse, status: number, type: string, body: string, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store', ...headers });
  res.end(body);
}

async function formTrial(io: TrialRouteIo, res: ServerResponse): Promise<void> {
  const fields = Object.fromEntries(new URLSearchParams(await io.readBody()));
  const request = trialRequest(fields);
  const connect = connectReturnPath(fields.connect);
  if (!io.mailer) request.reports = false;
  const outcome = startTrial(io.ctx.store, io.limit, request, io.address);
  if ('error' in outcome && connect) {
    send(res, outcome.status, 'text/html', connectPage(io, connect, { domain: request.domain, email: request.email, error: outcome.error }));
    return;
  }
  if ('error' in outcome) {
    send(res, outcome.status, 'text/html', renderTrialPage({ days: TRIAL_DAYS, links: io.links, reports: Boolean(io.mailer), form: { ...request, password: '' }, error: outcome.error }));
    return;
  }
  const referrer = attributeSignup(io.ctx.store.db, outcome.userId, request.ref || io.cookieRef);
  void notifyAdmin(io.ctx.publicUrl, { kind: 'trial', via: 'free', siteId: outcome.siteId, plan: 'trial', paidUntil: outcome.paidUntil,
    email: request.email || null, reports: request.reports, referrer, detail: 'Started from the /try form' });
  // Someone mid-way through connecting an app is signed in, so the approval page they return to only needs Allow
  const signedIn = Boolean(request.email && request.password) || Boolean(connect);
  const mail = io.mailer ? { store: io.ctx.store, mailer: io.mailer, publicUrl: io.ctx.publicUrl } : null;
  const check = mail && request.email ? await welcomeCheck(request.domain, io.fetchPage ?? safeFetch) : null;
  const u = io.ctx.publicUrl;
  const reportNote = mail && request.reports
    ? (await requestWeeklyReport(mail, outcome.siteId, request.email,
      check ? (token) => trialWelcomeEmail(request.email, outcome.siteId, check, reportConfirm(u, token), u) : undefined)).message
    : undefined;
  // With the report ticked, its confirmation link also confirms the recovery email, so the owner gets one email, not two
  if (mail && request.email && request.reports) noteRecoveryEmail(io.ctx.store, outcome.userId, request.email);
  else if (mail && request.email) await requestRecoveryEmail(mail, outcome.userId, request.email,
    check ? (token) => trialWelcomeEmail(request.email, outcome.siteId, check, contactConfirm(u, token), u) : undefined);
  const headers: Record<string, string> = signedIn ? { 'set-cookie': io.sessionCookie(outcome.userId) } : {};
  send(res, 201, 'text/html', renderTrialStarted({ ...outcome, signedIn, reportNote, publicUrl: io.ctx.publicUrl, links: io.links, continueTo: connect,
    headTags: io.headTags({ path: '/try/started', conversion: { name: 'signup', props: { via: 'trial' }, once: outcome.siteId } }) }), headers);
}

async function apiTrial(io: TrialRouteIo, res: ServerResponse): Promise<void> {
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse((await io.readBody()) || '{}') as Record<string, unknown>;
  } catch {
    send(res, 400, 'application/json', JSON.stringify({ error: 'Body must be JSON: {"siteId":"my-site"}' }));
    return;
  }
  const request = { ...trialRequest(parsed), email: '', password: '', reports: false };
  // An agent that doesn't care what its site is called gets a generated name
  if (!request.siteId) request.siteId = freeSiteId(io);
  const outcome = startTrial(io.ctx.store, io.limit, request, io.address);
  if ('error' in outcome && outcome.retryAfter) {
    const refusal = trialRefusal(io.ctx, outcome.error, outcome.retryAfter);
    send(res, refusal.status, 'application/json', JSON.stringify(refusal.body), refusal.headers);
    return;
  }
  if ('error' in outcome) {
    send(res, outcome.status, 'application/json', JSON.stringify({ error: outcome.error }));
    return;
  }
  const referrer = attributeSignup(io.ctx.store.db, outcome.userId, request.ref || io.cookieRef);
  void notifyAdmin(io.ctx.publicUrl, { kind: 'trial', via: 'free', siteId: outcome.siteId, plan: 'trial', paidUntil: outcome.paidUntil,
    referrer, detail: 'Started by an agent through POST /api/trial' });
  const u = io.ctx.publicUrl;
  send(res, 201, 'application/json', JSON.stringify({
    site: { siteId: outcome.siteId },
    token: outcome.token,
    plan: { id: 'trial', paidUntil: outcome.paidUntil, renew: `${u}/api/sites/${outcome.siteId}/renew` },
    mcp: { url: `${u}/mcp`, transport: 'streamable-http', header: `Authorization: Bearer ${outcome.token}` },
    tracker: `<script src="${u}/tracker.js" data-site="${outcome.siteId}" data-endpoint="${u}/api/ingest" defer></script>`,
  }));
}

// Answers the trial routes and returns true, or returns false for any other path
export async function trialRoute(io: TrialRouteIo, req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> {
  if (req.method === 'GET' && pathname === '/try') {
    const connect = connectReturnPath(new URL(req.url ?? '/', 'https://fetchedby.invalid').searchParams.get('connect'));
    if (connect) {
      send(res, 200, 'text/html', connectPage(io, connect, { headTags: io.headTags() }));
      return true;
    }
    send(res, 200, 'text/html', renderTrialPage({ days: TRIAL_DAYS, links: io.links, reports: Boolean(io.mailer), form: { siteId: freeSiteId(io) }, headTags: io.headTags() }));
    return true;
  }
  if (req.method === 'POST' && pathname === '/try') {
    await formTrial(io, res);
    return true;
  }
  if (req.method === 'POST' && pathname === '/api/trial') {
    await apiTrial(io, res);
    return true;
  }
  return false;
}
