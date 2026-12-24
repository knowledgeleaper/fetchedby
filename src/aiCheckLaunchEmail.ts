import type { AiCheckAdvice, Finding } from './aiCheckAdvice.ts';
import { e, emailPage, MUTED, P } from './emailLayout.ts';
import { points } from './readinessScoreView.ts';
import type { MailMessage } from './sesMail.ts';

export interface LaunchSite { siteId: string; name: string; url: string | null; advice: AiCheckAdvice | null }

const SUBJECT = "New in FetchedBy: your site's AI readiness score";

const topFix = (a: AiCheckAdvice): Finding | undefined =>
  [...a.findings, ...a.aeo].find((f) => f.tone === 'bad') ?? [...a.findings, ...a.aeo].find((f) => f.tone === 'warn');

const dashboardLink = (publicUrl: string, siteId: string) => `${publicUrl}/?siteId=${encodeURIComponent(siteId)}`;

function siteLines(site: LaunchSite): { html: string; text: string } {
  if (!site.advice) {
    return {
      html: `<p style="${P}"><strong>${e(site.name)}</strong>: add the site's address in the dashboard to get its score.</p>`,
      text: `${site.name}: add the site's address in the dashboard to get its score.`,
    };
  }
  const score = `${points(site.advice.readiness.score)}/10`;
  const fix = topFix(site.advice);
  const next = fix ? `First thing to fix: ${fix.text}` : 'Nothing to fix right now.';
  return {
    html: `<p style="${P}"><strong>${e(site.name)}: ${e(score)}</strong><br>${e(site.advice.headline)}<br><span style="${MUTED}">${e(next)}</span></p>`,
    text: `${site.name}: ${score}. ${site.advice.headline} ${next}`,
  };
}

export function aiCheckLaunchEmail(to: string, sites: LaunchSite[], publicUrl: string, replyTo?: string): MailMessage {
  const lead = 'FetchedBy now scores your site out of 10 for AI readiness, right in your dashboard. We ran it for you:';
  const what = 'The score covers whether ChatGPT, Claude and Perplexity get past your robots.txt and firewall, whether your text loads without JavaScript, whether search can index the page, and the AEO basics AI answers lean on: structured data, a readable contact route, a "last updated" date and llms.txt.';
  const again = 'Fix something, then press "Check again" on the dashboard to see the new score.';
  const link = dashboardLink(publicUrl, sites[0].siteId);
  const lines = sites.map(siteLines);
  const footer = "You're getting this because you have a FetchedBy account. Reply to this email if you'd rather not hear about new features.";
  return {
    to,
    subject: SUBJECT,
    replyTo,
    html: emailPage(SUBJECT, `<p style="${P}">${e(lead)}</p>${lines.map((l) => l.html).join('')}
<p style="${P}"><a href="${e(link)}" style="display:inline-block;padding:10px 16px;background:#1f6feb;color:#ffffff;border-radius:6px;text-decoration:none;font-weight:600;">See the full check</a></p>
<p style="${P}">${e(what)}</p><p style="${P}">${e(again)}</p>`, footer),
    text: `${lead}\n\n${lines.map((l) => l.text).join('\n\n')}\n\nSee the full check: ${link}\n\n${what}\n\n${again}\n\n${footer}`,
  };
}
