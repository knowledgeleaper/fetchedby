import type { DatabaseSync } from 'node:sqlite';
import { adConversionLogFor } from './adConversionLog.ts';
import { engagedAdClicks } from './engagedAdClicks.ts';
import { postRedditConversions, redditCapiSettings, type RedditCapiSettings } from './redditCapi.ts';

const NETWORK = 'reddit';
// Reddit refuses events older than seven days; stay inside that with room for a late run
const LOOKBACK_MS = 6 * 86_400_000;
const BATCH = 500;
const EVERY_MS = 10 * 60_000;

export async function sendRedditConversions(db: DatabaseSync, s: RedditCapiSettings, now = new Date(), fetchImpl: typeof fetch = fetch): Promise<number> {
  const log = adConversionLogFor(db);
  const since = new Date(now.getTime() - LOOKBACK_MS).toISOString();
  const pending = engagedAdClicks(db, s.siteId, since, 'rdt_cid').filter((c) => !log.sent(NETWORK, c.clickId));
  // Reddit's event testing takes one event per request, and test events must not use up the real ones
  if (s.testId) {
    if (pending[0]) await postRedditConversions([pending[0]], s, fetchImpl);
    return pending[0] ? 1 : 0;
  }
  let sent = 0;
  for (let i = 0; i < pending.length; i += BATCH) {
    const batch = pending.slice(i, i + BATCH);
    await postRedditConversions(batch, s, fetchImpl);
    const sentAt = new Date().toISOString();
    for (const c of batch) log.record({ network: NETWORK, clickId: c.clickId, siteId: s.siteId, sessionId: c.sessionId, event: s.trackingType, clickedAt: c.clickedAt, sentAt });
    sent += batch.length;
  }
  return sent;
}

export function scheduleRedditConversions(db: DatabaseSync): string {
  const s = redditCapiSettings();
  if (!s) return 'off (no Reddit pixel, token and site)';
  let running = false;
  const tick = () => {
    if (running) return;
    running = true;
    sendRedditConversions(db, s)
      .then((sent) => { if (sent) console.log(JSON.stringify({ reddit_conversions_sent: sent, test: Boolean(s.testId) })); })
      .catch((err) => console.error(JSON.stringify({ reddit_conversions_failed: err instanceof Error ? err.message : String(err) })))
      .finally(() => { running = false; });
  };
  setTimeout(tick, 60_000).unref();
  setInterval(tick, EVERY_MS).unref();
  return `on for ${s.siteId} as ${s.trackingType}${s.testId ? ' (test mode)' : ''}`;
}
