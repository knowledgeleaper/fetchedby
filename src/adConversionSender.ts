import type { DatabaseSync } from 'node:sqlite';
import { adConversionLogFor } from './adConversionLog.ts';
import type { AdConversionTarget } from './adConversionTarget.ts';
import { AD_NETWORKS } from './adNetworks.ts';
import { engagedAdClicks } from './engagedAdClicks.ts';

// Reddit and Meta both refuse events older than seven days; stay inside that with room for a late run
const LOOKBACK_MS = 6 * 86_400_000;
const BATCH = 500;
const EVERY_MS = 10 * 60_000;

export async function sendAdConversions(db: DatabaseSync, t: AdConversionTarget, now = new Date(), fetchImpl: typeof fetch = fetch): Promise<number> {
  const log = adConversionLogFor(db);
  const since = new Date(now.getTime() - LOOKBACK_MS).toISOString();
  const pending = engagedAdClicks(db, t.siteId, since, t.clickIdParam).filter((c) => t.accepts(c) && !log.sent(t.network, c.clickId));
  if (t.test) {
    if (pending[0]) await t.post([pending[0]], fetchImpl);
    return pending[0] ? 1 : 0;
  }
  let sent = 0;
  for (let i = 0; i < pending.length; i += BATCH) {
    const batch = pending.slice(i, i + BATCH);
    await t.post(batch, fetchImpl);
    const sentAt = new Date().toISOString();
    for (const c of batch) log.record({ network: t.network, clickId: c.clickId, siteId: t.siteId, sessionId: c.sessionId, event: t.event, clickedAt: c.clickedAt, sentAt });
    sent += batch.length;
  }
  return sent;
}

function schedule(db: DatabaseSync, t: AdConversionTarget): void {
  let running = false;
  const tick = () => {
    if (running) return;
    running = true;
    sendAdConversions(db, t)
      .then((sent) => { if (sent) console.log(JSON.stringify({ ad_conversions_sent: sent, network: t.network, test: t.test })); })
      .catch((err) => console.error(JSON.stringify({ ad_conversions_failed: err instanceof Error ? err.message : String(err), network: t.network })))
      .finally(() => { running = false; });
  };
  setTimeout(tick, 60_000).unref();
  setInterval(tick, EVERY_MS).unref();
}

export function scheduleAdConversions(db: DatabaseSync, env = process.env): string {
  const targets = AD_NETWORKS.map((target) => target(env)).filter((t): t is AdConversionTarget => Boolean(t));
  for (const t of targets) schedule(db, t);
  if (!targets.length) return 'off (no ad network configured)';
  return targets.map((t) => `${t.network} for ${t.siteId} as ${t.event}${t.test ? ' (test mode)' : ''}`).join('; ');
}
