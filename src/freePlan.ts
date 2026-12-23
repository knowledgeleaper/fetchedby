import type { DatabaseSync } from 'node:sqlite';

export const FREE_PLAN = 'free';
export const FREE_MONTHLY_EVENTS = 10_000;
export const FREE_HISTORY_DAYS = 30;
const HOUR_MS = 3_600_000;

// A trial that ends doesn't lock the site: it carries on under the free plan's limits.
// paid_until is left as the day the trial ended, so buying a plan later starts from the day of purchase.
export function moveEndedTrialsToFree(db: DatabaseSync, now = new Date()): string[] {
  const ended = db.prepare("SELECT site_id FROM subscriptions WHERE plan = 'trial' AND paid_until <= ?").all(now.toISOString()) as Array<{ site_id: string }>;
  const update = db.prepare("UPDATE subscriptions SET plan = ? WHERE site_id = ? AND plan = 'trial'");
  for (const { site_id } of ended) update.run(FREE_PLAN, site_id);
  return ended.map((r) => r.site_id);
}

export function scheduleTrialEnds(db: DatabaseSync): string {
  const run = () => {
    try {
      const moved = moveEndedTrialsToFree(db);
      if (moved.length) console.log(JSON.stringify({ event: 'trials_moved_to_free', sites: moved }));
    } catch (err) {
      console.error(JSON.stringify({ event: 'trial_end_failed', error: err instanceof Error ? err.message : String(err) }));
    }
  };
  run();
  setInterval(run, HOUR_MS).unref();
  return `ended trials move to the free plan (${FREE_MONTHLY_EVENTS.toLocaleString('en-US')} events a month, ${FREE_HISTORY_DAYS} days kept)`;
}
