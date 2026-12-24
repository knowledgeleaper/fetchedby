import { aiCheckLaunchEmail } from './aiCheckLaunchEmail.ts';
import { launchRecipients, scoreSites, sendAiCheckLaunch } from './aiCheckLaunch.ts';
import type { AnalyticsStore } from './db.ts';
import { reportMailer } from './reportMailer.ts';

export const AI_CHECK_LAUNCH_COMMAND = 'ai-check-launch';

const USAGE = `Usage: ai-check-launch --skip <site,site,...> [--preview-to <email> --site <siteId>] [--send]
  With neither --preview-to nor --send it only lists who would get it and each site's score.`;

// Dry run by default: sending needs --send, and every address gets the launch email at most once
export async function runAiCheckLaunch(store: AnalyticsStore, flag: (name: string) => string | undefined, has: (name: string) => boolean, publicUrl: string): Promise<number> {
  const skipSites = (flag('--skip') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const replyTo = process.env.AGENTPULSE_CONTACT_EMAIL?.trim() || undefined;
  const previewTo = flag('--preview-to');
  if (previewTo) {
    const siteId = flag('--site');
    const mailer = reportMailer();
    if (!siteId || !store.getSite(siteId) || !previewTo.includes('@') || !mailer) {
      console.error(USAGE);
      return 1;
    }
    const site = (await scoreSites(store, [siteId])).get(siteId)!;
    await mailer.send(aiCheckLaunchEmail(previewTo, [site], publicUrl, replyTo));
    console.log(`Sent a preview for ${siteId}`);
    return 0;
  }
  const recipients = launchRecipients(store.db, skipSites);
  if (!has('--send')) {
    const scored = await scoreSites(store, recipients.flatMap((r) => r.siteIds));
    console.log(`${recipients.length} addresses would get it, covering ${scored.size} sites:`);
    for (const s of scored.values()) console.log(`  ${s.siteId}: ${s.advice ? `${s.advice.readiness.score}/10 (${s.url})` : 'no address yet'}`);
    console.log('Nothing sent. Add --send to send it.');
    return 0;
  }
  const mailer = reportMailer();
  if (!mailer) {
    console.error('Needs the SES settings to send.');
    return 1;
  }
  console.log(`Sent ${await sendAiCheckLaunch(store, mailer, recipients, { skipSites, publicUrl, replyTo })} launch emails`);
  return 0;
}
