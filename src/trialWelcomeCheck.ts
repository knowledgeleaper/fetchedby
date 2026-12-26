import { runAiCheck } from './aiCheck.ts';
import { adviceFor, summarize } from './checkVerdict.ts';
import { type PageFetcher, publicUrl } from './safeFetch.ts';
import type { WelcomeCheck } from './trialWelcomeEmail.ts';

// A failed or unreachable check must never block the sign-up; the plain confirmation email goes instead
export async function welcomeCheck(domain: string, fetchPage: PageFetcher): Promise<WelcomeCheck | null> {
  const url = domain ? publicUrl(domain) : null;
  if (!url) return null;
  try {
    const report = await runAiCheck(url, fetchPage);
    if (report.browser.error || report.browser.status >= 400) return null;
    return { host: url.hostname, url: url.toString(), summary: summarize(adviceFor(report, 'in')) };
  } catch (err) {
    console.error(JSON.stringify({ trial_welcome_check_failed: url.hostname, error: err instanceof Error ? err.message : String(err) }));
    return null;
  }
}
