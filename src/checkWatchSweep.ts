import { checkSummary } from './checkVerdict.ts';
import { checkReportEmail } from './checkWatchEmails.ts';
import { checkWatchesFor } from './checkWatches.ts';
import type { AnalyticsStore } from './db.ts';
import { runHourly } from './hourlyJob.ts';
import { type PageFetcher, safeFetch } from './safeFetch.ts';
import type { Mailer } from './sesMail.ts';

export interface CheckWatchSweepContext { store: AnalyticsStore; mailer: Mailer; publicUrl: string; fetchPage?: PageFetcher }

const WEEK_MS = 7 * 86_400_000;

export async function recheckWatchedSites(ctx: CheckWatchSweepContext, now = new Date()): Promise<{ checked: number; emailed: number }> {
  const watches = checkWatchesFor(ctx.store.db);
  let checked = 0;
  let emailed = 0;
  for (const watch of watches.due(new Date(now.getTime() - WEEK_MS).toISOString())) {
    try {
      const summary = await checkSummary(new URL(watch.url), watch.goal, ctx.fetchPage ?? safeFetch);
      checked++;
      if (summary.score !== watch.lastScore) {
        await ctx.mailer.send(checkReportEmail(watch, summary, watch.lastScore, ctx.publicUrl));
        emailed++;
      }
      watches.recordCheck(watch.token, summary.score, now);
    } catch (err) {
      console.error(JSON.stringify({ check_watch_recheck_failed: watch.url, error: err instanceof Error ? err.message : String(err) }));
    }
  }
  if (checked) console.log(JSON.stringify({ check_watches: { checked, emailed } }));
  return { checked, emailed };
}

export const scheduleCheckWatches = (ctx: CheckWatchSweepContext) => runHourly(() => recheckWatchedSites(ctx));
