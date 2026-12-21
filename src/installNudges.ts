import { accountContactsFor } from './accountContacts.ts';
import { runHourly } from './hourlyJob.ts';
import { installEmail } from './installEmail.ts';
import { installNudgeLogFor } from './installNudgeLog.ts';
import type { ReportRunContext } from './reportSender.ts';
import { reportSubscriptionsFor } from './reportSubscriptions.ts';
import { siteMailRecipients } from './siteContacts.ts';

export const NUDGE_AFTER_DAYS = 2;
// Older trials are left alone, so turning this on doesn't mail everyone who ever signed up
const NUDGE_WINDOW_DAYS = 7;
const DAY_MS = 86_400_000;

export interface InstallNudgeContext extends ReportRunContext { contactEmail?: string }

export async function sendInstallNudges(ctx: InstallNudgeContext, now = new Date()): Promise<{ sent: number; failed: number }> {
  const db = ctx.store.db;
  // The recipient query reads these tables, so make sure they exist on a fresh database
  accountContactsFor(db);
  reportSubscriptionsFor(db);
  const log = installNudgeLogFor(db);
  const from = new Date(now.getTime() - NUDGE_WINDOW_DAYS * DAY_MS).toISOString();
  const to = new Date(now.getTime() - NUDGE_AFTER_DAYS * DAY_MS).toISOString();
  let sent = 0;
  let failed = 0;
  for (const site of log.quietTrials(from, to, now.toISOString())) {
    const recipients = siteMailRecipients(db, site.siteId);
    try {
      for (const address of recipients) await ctx.mailer.send(installEmail(address, site, ctx.publicUrl, ctx.contactEmail));
      log.record(site.siteId, recipients.length, now.toISOString());
      sent += recipients.length;
    } catch (err) {
      failed++;
      console.error(JSON.stringify({ install_nudge_failed: site.siteId, error: err instanceof Error ? err.message : String(err) }));
    }
  }
  if (sent || failed) console.log(JSON.stringify({ install_nudges: { sent, failed } }));
  return { sent, failed };
}

export const scheduleInstallNudges = (ctx: InstallNudgeContext) => runHourly(() => sendInstallNudges(ctx));
