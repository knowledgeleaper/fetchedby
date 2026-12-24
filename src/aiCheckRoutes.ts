import type { IncomingMessage, ServerResponse } from 'node:http';
import { type AiCheckReport, runAiCheck } from './aiCheck.ts';
import { aiCheckAdvice } from './aiCheckAdvice.ts';
import { aiShieldAdvice } from './aiShieldAdvice.ts';
import { type CheckGoal, checkGoal } from './checkGoal.ts';
import { aiCheckLogFor, type CheckLogEntry } from './aiCheckLog.ts';
import { checkSource } from './aiCheckSource.ts';
import { CHECK_PATH, type CheckResult, renderAiCheckPage } from './aiCheckPage.ts';
import { pitchFor } from './aiCheckPitch.ts';
import type { Conversion } from './conversionTag.ts';
import type { AnalyticsStore } from './db.ts';
import { IngestRateLimit } from './ingestRateLimit.ts';
import type { PublicPageLinks } from './publicPage.ts';
import { type PageFetcher, publicUrl, safeFetch } from './safeFetch.ts';

export interface AiCheckIo {
  store: AnalyticsStore;
  links: PublicPageLinks;
  headTags: (conversion?: Conversion) => string;
  ip: string;
  fetchPage?: PageFetcher;
}

const CACHE_MS = 10 * 60_000;
const CACHE_MAX = 500;
const cache = new Map<string, { at: number; report: AiCheckReport }>();
// Each check makes about ten requests to someone else's site, so both the asker and the whole service are limited
const perVisitor = new IngestRateLimit(1 / 60, 8);
const overall = new IngestRateLimit(0.5, 30);

export const clearAiCheckCache = () => cache.clear();

type LogContext = Pick<CheckLogEntry, 'via' | 'campaign' | 'goal'>;

function adviceFor(report: AiCheckReport, goal: CheckGoal): Exclude<CheckResult, { error: string }> {
  return goal === 'out' ? { report, shield: aiShieldAdvice(report) } : { report, advice: aiCheckAdvice(report) };
}

const scored = (r: Exclude<CheckResult, { error: string }>) => ('shield' in r ? { tone: r.shield.tone, score: r.shield.shield.score } : { tone: r.advice.tone, score: r.advice.readiness.score });

async function check(url: URL, io: AiCheckIo, context: LogContext): Promise<CheckResult> {
  const log = (outcome: CheckLogEntry['outcome'], found?: Exclude<CheckResult, { error: string }>) => aiCheckLogFor(io.store.db).record({
    ...context, host: url.hostname, path: url.pathname, outcome, ...(found && scored(found)), builtWith: found?.report.browser.signals.builtWith,
  });
  const key = url.toString();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) {
    const found = adviceFor(hit.report, context.goal);
    log('cached', found);
    return found;
  }
  if (perVisitor.take(io.ip, 1) || overall.take('all', 1)) {
    log('busy');
    return { error: 'Too many checks right now. Try again in a minute.' };
  }
  const report = await runAiCheck(url, io.fetchPage ?? safeFetch);
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
  cache.set(key, { at: Date.now(), report });
  const found = adviceFor(report, context.goal);
  log('checked', found);
  return found;
}

const params = (req: IncomingMessage) => new URL(req.url ?? '/', 'http://x').searchParams;

export async function aiCheckRoute(io: AiCheckIo, req: IncomingMessage, res: ServerResponse, pathname: string): Promise<boolean> {
  if (req.method !== 'GET' || (pathname !== CHECK_PATH && pathname !== '/api/check')) return false;
  const input = (params(req).get('url') ?? '').trim().slice(0, 500);
  const goal = checkGoal(params(req).get('goal'));
  const url = input ? publicUrl(input) : null;
  const context: LogContext = { via: pathname === CHECK_PATH ? 'page' : 'api', campaign: checkSource(req), goal };
  if (input && !url) aiCheckLogFor(io.store.db).record({ ...context, host: '(invalid)', path: input.slice(0, 100), outcome: 'invalid' });
  const result = !input ? undefined : url ? await check(url, io, context) : { error: "That doesn't look like a public web address. Try something like example.com." };
  if (pathname === '/api/check') {
    const status = !result ? 400 : 'error' in result ? (url ? 429 : 400) : 200;
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
    res.end(JSON.stringify(result ?? { error: 'Add ?url=yoursite.com' }));
    return true;
  }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  // A finished check counts as a lead, once per site per visit, so campaigns show how many visitors ran one
  const lead: Conversion | undefined = url && result && !('error' in result) ? { name: 'lead', props: { via: 'check', ...(goal === 'out' && { goal }), result: scored(result).tone }, once: `check:${url.hostname}` } : undefined;
  const pitch = pitchFor(params(req).get('utm_content'), goal);
  res.end(renderAiCheckPage(io.links, io.headTags(lead), input, result, pitch, goal));
  return true;
}
