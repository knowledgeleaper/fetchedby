import type { CheckSummary } from './checkVerdict.ts';
import { BUTTON, ICON, outOf10 } from './checkWatchEmails.ts';
import { e, emailPage, H2, P } from './emailLayout.ts';
import { CODE, trackerTag } from './installEmail.ts';
import type { MailMessage } from './sesMail.ts';

export interface WelcomeCheck { host: string; url: string; summary: CheckSummary }
export interface WelcomeConfirm { href: string; label: string; why: string }

const reportUrl = (publicUrl: string, url: string) =>
  `${publicUrl}/check?url=${encodeURIComponent(url)}&utm_source=trial-welcome&utm_medium=email`;

export function trialWelcomeEmail(to: string, siteId: string, check: WelcomeCheck, confirm: WelcomeConfirm, publicUrl: string): MailMessage {
  const { host, summary } = check;
  const subject = `${host} scores ${outOf10(summary.score)} for AI agents: your FetchedBy trial`;
  const findings = summary.findings.slice(0, 3);
  const report = reportUrl(publicUrl, check.url);
  const tag = trackerTag(publicUrl, siteId);
  const html = emailPage(subject, `
<p style="${P}">Your FetchedBy trial for <b>${e(host)}</b> has started. We ran the free AI check on it:</p>
<p style="margin:0 0 6px;font-size:30px;font-weight:800;color:#0d0f0c;">${outOf10(summary.score)}</p>
<p style="${P}"><b>${e(summary.headline)}</b></p>
<ul style="margin:0 0 18px;padding-left:18px;">${findings.map((f) => `<li style="${P}margin-bottom:8px;">${ICON[f.tone] ?? ''} ${e(f.text)}</li>`).join('')}</ul>
<p style="${P}"><a href="${e(report)}">See the full report and fixes</a></p>
<h2 style="${H2}">Next: see which agents actually visit</h2>
<p style="${P}">Add this tag to the &lt;head&gt; of every page, or on WordPress install the <a href="${e(`${publicUrl}/docs/wordpress`)}">FetchedBy plugin</a> and paste your site ID, <b>${e(siteId)}</b>.</p>
<code style="${CODE}">${e(tag)}</code>
<h2 style="${H2}">Confirm your email</h2>
<p style="${P}">${e(confirm.why)}</p>
<p style="${P}"><a href="${e(confirm.href)}" style="${BUTTON}">${e(confirm.label)}</a></p>`,
    "Someone, hopefully you, started a FetchedBy trial with this address. If that wasn't you, ignore this email and nothing more will be sent.");
  const text = [
    `Your FetchedBy trial for ${host} has started. We ran the free AI check on it: ${outOf10(summary.score)}`, '',
    summary.headline, '', ...findings.map((f) => `${ICON[f.tone] ?? '-'} ${f.text}`), '',
    `Full report and fixes: ${report}`, '',
    `Next, add this tag to the <head> of every page (or install the WordPress plugin, ${publicUrl}/docs/wordpress, with site ID ${siteId}):`, tag, '',
    `${confirm.why} ${confirm.label}: ${confirm.href}`, '',
    "If you didn't start this trial, ignore this email and nothing more will be sent.",
  ].join('\n');
  return { to, subject, html, text };
}

export const reportConfirm = (publicUrl: string, token: string): WelcomeConfirm => ({
  href: `${publicUrl}/reports/confirm?t=${encodeURIComponent(token)}`,
  label: 'Send me the weekly report',
  why: 'Confirm to get the weekly report every Monday: who visited, which AI agents came, and what they read.',
});

export const contactConfirm = (publicUrl: string, token: string): WelcomeConfirm => ({
  href: `${publicUrl}/account/confirm-email?t=${encodeURIComponent(token)}`,
  label: 'Confirm this address',
  why: 'Confirm it so this address can recover your account and get a reminder before the trial ends.',
});
