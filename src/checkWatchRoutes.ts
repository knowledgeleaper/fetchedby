import type { IncomingMessage, ServerResponse } from 'node:http';
import { CHECK_PATH } from './aiCheckPage.ts';
import { checkGoal } from './checkGoal.ts';
import { checkSummary } from './checkVerdict.ts';
import { checkReportEmail, watchConfirmEmail, watchUrls } from './checkWatchEmails.ts';
import { checkWatchesFor } from './checkWatches.ts';
import type { Conversion } from './conversionTag.ts';
import type { AnalyticsStore } from './db.ts';
import { IngestRateLimit } from './ingestRateLimit.ts';
import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';
import { looksLikeEmail } from './reportSignup.ts';
import { type PageFetcher, publicUrl, safeFetch } from './safeFetch.ts';
import type { Mailer } from './sesMail.ts';

export const WATCH_PATH = '/check/watch';

export interface CheckWatchIo {
  store: AnalyticsStore;
  mailer: Mailer;
  publicUrl: string;
  links: PublicPageLinks;
  headTags: (conversion?: Conversion) => string;
  ip: string;
  readBody: () => Promise<string>;
  fetchPage?: PageFetcher;
}

// Each request sends an email to an address nobody has confirmed yet
const perVisitor = new IngestRateLimit(1 / 60, 5);

function page(io: CheckWatchIo, res: ServerResponse, status: number, heading: string, message: string, conversion?: Conversion): true {
  const body = `<h1>${escapeHtml(heading)}</h1>\n<p class="lede">${message}</p>\n<p><a href="${CHECK_PATH}">Check another site</a></p>`;
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(publicPage({ title: `${heading} · FetchedBy`, description: 'Email updates for the FetchedBy AI check.', current: CHECK_PATH, body, head: `<meta name="robots" content="noindex">${io.headTags(conversion)}`, links: io.links }));
  return true;
}

async function requestWatch(io: CheckWatchIo, res: ServerResponse): Promise<true> {
  const form = new URLSearchParams(await io.readBody());
  const email = (form.get('email') ?? '').trim().slice(0, 254);
  const url = publicUrl((form.get('url') ?? '').trim().slice(0, 500));
  const goal = checkGoal(form.get('goal'));
  if (!looksLikeEmail(email)) return page(io, res, 400, 'Check the email address', "That doesn't look like an email address. Go back and try again.");
  if (!url) return page(io, res, 400, 'Check the site address', "That doesn't look like a public web address.");
  if (perVisitor.take(io.ip, 1)) return page(io, res, 429, 'Too many requests', 'Try again in a minute.');
  const asked = checkWatchesFor(io.store.db).request(url.toString(), goal, email);
  const where = escapeHtml(url.hostname);
  if (asked.kind === 'watching') return page(io, res, 200, 'Already on its way', `${escapeHtml(email)} already gets updates for ${where}.`);
  if (asked.kind === 'too_many') return page(io, res, 409, 'That address is watching enough sites', `Stop one of the others from a link in its emails, then try again.`);
  const lead: Conversion = { name: 'lead', props: { via: 'watch', ...(goal === 'out' && { goal }) }, once: `watch:${url.hostname}` };
  if (asked.kind === 'recently_asked') return page(io, res, 202, 'Check your inbox', `A confirmation email for ${where} went to ${escapeHtml(email)} in the last hour.`, lead);
  try {
    await io.mailer.send(watchConfirmEmail(asked.watch, io.publicUrl));
  } catch (err) {
    console.error(JSON.stringify({ check_watch_confirmation_failed: url.hostname, error: err instanceof Error ? err.message : String(err) }));
    return page(io, res, 502, "The email didn't send", 'Try again later.');
  }
  return page(io, res, 202, 'Check your inbox', `Click the link we sent to ${escapeHtml(email)} and the report for ${where} follows straight away.`, lead);
}

async function confirmWatch(io: CheckWatchIo, res: ServerResponse, token: string): Promise<true> {
  const watches = checkWatchesFor(io.store.db);
  const watch = watches.byToken(token);
  if (!watch) return page(io, res, 404, 'Link expired', 'This link no longer works. Run the check again to ask for updates.');
  const where = escapeHtml(new URL(watch.url).hostname);
  if (watch.confirmedAt) return page(io, res, 200, "You're all set", `You already get updates for ${where}.`);
  const summary = await checkSummary(new URL(watch.url), watch.goal, io.fetchPage ?? safeFetch);
  watches.confirm(token, summary.score);
  await io.mailer.send(checkReportEmail(watch, summary, null, io.publicUrl)).catch((err) =>
    console.error(JSON.stringify({ check_watch_report_failed: watch.url, error: err instanceof Error ? err.message : String(err) })));
  return page(io, res, 200, "You're all set", `The report for ${where} is on its way. We'll check again every week and email you only when the score changes. <a href="${escapeHtml(watchUrls(io.publicUrl, watch).report)}">See it now</a>.`);
}

function stopWatch(io: CheckWatchIo, res: ServerResponse, token: string): true {
  checkWatchesFor(io.store.db).remove(token);
  return page(io, res, 200, 'Stopped', "You won't get any more emails about this site.");
}

export async function checkWatchRoute(io: CheckWatchIo, req: IncomingMessage, res: ServerResponse, pathname: string, url: URL): Promise<boolean> {
  if (!pathname.startsWith(WATCH_PATH)) return false;
  const token = url.searchParams.get('t') ?? '';
  if (pathname === WATCH_PATH && req.method === 'POST') return requestWatch(io, res);
  if (pathname === `${WATCH_PATH}/confirm` && req.method === 'GET') return confirmWatch(io, res, token);
  // POST is the one-click unsubscribe mail clients send from the List-Unsubscribe header
  if (pathname === `${WATCH_PATH}/stop` && (req.method === 'GET' || req.method === 'POST')) return stopWatch(io, res, token);
  return false;
}
