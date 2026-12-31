import { noteRecoveryEmail, requestRecoveryEmail, type AccountMailContext } from './accountRecovery.ts';
import { requestWeeklyReport } from './reportSignup.ts';
import type { PageFetcher } from './safeFetch.ts';
import { welcomeCheck } from './trialWelcomeCheck.ts';
import { contactConfirm, reportConfirm, trialWelcomeEmail } from './trialWelcomeEmail.ts';

export interface TrialWelcomeRequest { siteId: string; userId: number; email: string; domain: string; reports: boolean }

// Runs after the new owner already has their page: the AI check on their site can take most of a minute
export async function sendTrialWelcome(mail: AccountMailContext, fetchPage: PageFetcher, t: TrialWelcomeRequest): Promise<void> {
  if (!t.email) return;
  const check = await welcomeCheck(t.domain, fetchPage);
  const u = mail.publicUrl;
  if (t.reports) {
    await requestWeeklyReport(mail, t.siteId, t.email, check ? (token) => trialWelcomeEmail(t.email, t.siteId, check, reportConfirm(u, token), u) : undefined);
    // The report's confirmation link also confirms the recovery email, so the owner gets one email, not two
    noteRecoveryEmail(mail.store, t.userId, t.email);
    return;
  }
  await requestRecoveryEmail(mail, t.userId, t.email, check ? (token) => trialWelcomeEmail(t.email, t.siteId, check, contactConfirm(u, token), u) : undefined);
}

export const pendingEmailNote = (email: string, reports: boolean) => (reports
  ? `Check ${email} for a link to confirm the weekly report.`
  : `Check ${email} for a link to confirm it as this account's recovery email.`);
