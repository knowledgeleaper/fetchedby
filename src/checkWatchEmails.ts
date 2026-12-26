import type { CheckSummary } from './checkVerdict.ts';
import type { CheckWatch } from './checkWatches.ts';
import { e, emailPage, MUTED, P } from './emailLayout.ts';
import type { MailMessage } from './sesMail.ts';

export const BUTTON = 'display:inline-block;padding:10px 18px;background:#0d0f0c;color:#d4ff3a;text-decoration:none;border-radius:6px;font-weight:700;';
export const ICON: Record<string, string> = { good: '✓', warn: '!', bad: '✕', info: 'i' };

export const watchUrls = (publicUrl: string, watch: Pick<CheckWatch, 'token' | 'url' | 'goal'>) => ({
  confirm: `${publicUrl}/check/watch/confirm?t=${encodeURIComponent(watch.token)}`,
  stop: `${publicUrl}/check/watch/stop?t=${encodeURIComponent(watch.token)}`,
  report: `${publicUrl}/check?url=${encodeURIComponent(watch.url)}${watch.goal === 'out' ? '&goal=out' : ''}&utm_source=check-watch&utm_medium=email`,
});

const host = (url: string) => new URL(url).hostname;
const checkName = (goal: string) => (goal === 'out' ? 'keep-AI-out check' : 'AI check');
export const outOf10 = (score: number) => `${Number.isInteger(score) ? score : score.toFixed(1)}/10`;

export function watchConfirmEmail(watch: CheckWatch, publicUrl: string): MailMessage {
  const { confirm } = watchUrls(publicUrl, watch);
  const subject = `Confirm: email me the ${checkName(watch.goal)} for ${host(watch.url)}`;
  const html = emailPage(subject, `
<p style="${P}">Someone, hopefully you, asked FetchedBy to email the ${checkName(watch.goal)} for <b>${e(host(watch.url))}</b> to this address, and to check again each week.</p>
<p style="${P}"><a href="${e(confirm)}" style="${BUTTON}">Send me the report</a></p>`,
    "If you didn't ask for this, ignore this email and nothing more will be sent.");
  const text = `Someone, hopefully you, asked FetchedBy to email the ${checkName(watch.goal)} for ${host(watch.url)} to this address, and to check again each week.

Confirm here: ${confirm}

If you didn't ask for this, ignore this email and nothing more will be sent.`;
  return { to: watch.email, subject, html, text };
}

export function checkReportEmail(watch: CheckWatch, summary: CheckSummary, previous: number | null, publicUrl: string): MailMessage {
  const urls = watchUrls(publicUrl, watch);
  const site = host(watch.url);
  const moved = previous === null ? '' : ` (was ${outOf10(previous)})`;
  const subject = previous === null ? `${site}: ${outOf10(summary.score)} on the ${checkName(watch.goal)}` : `${site} changed: ${outOf10(summary.score)}${moved}`;
  const findings = summary.findings.slice(0, 6);
  const html = emailPage(subject, `
<p style="margin:0 0 6px;font-size:30px;font-weight:800;color:#0d0f0c;">${outOf10(summary.score)}<span style="${MUTED}font-weight:400;">${e(moved)}</span></p>
<p style="${P}"><b>${e(summary.headline)}</b></p>
<ul style="margin:0 0 18px;padding-left:18px;">${findings.map((f) => `<li style="${P}margin-bottom:8px;">${ICON[f.tone] ?? ''} ${e(f.text)}</li>`).join('')}</ul>
<p style="${P}"><a href="${e(urls.report)}" style="${BUTTON}">See the full report and fixes</a></p>
<p style="${P}">FetchedBy checks ${e(site)} again every week and emails you only when the score changes. To see which AI assistants and crawlers actually visit, next to your real visitors, <a href="${e(publicUrl)}/try?utm_source=check-watch&utm_medium=email">try FetchedBy free</a>.</p>`,
    `You asked for this check on ${e(site)}. <a href="${e(urls.stop)}" style="color:#59636e;">Stop these emails</a> with one click.`);
  const text = [`${site}: ${outOf10(summary.score)}${moved}`, '', summary.headline, '', ...findings.map((f) => `${ICON[f.tone] ?? '-'} ${f.text}`), '',
    `Full report and fixes: ${urls.report}`, '', `We check again every week and email only when the score changes.`, `Stop these emails: ${urls.stop}`].join('\n');
  return { to: watch.email, subject, html, text, headers: { 'List-Unsubscribe': `<${urls.stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}
