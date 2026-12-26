import { e, emailPage, MUTED, P } from './emailLayout.ts';
import type { QuietTrial } from './installNudgeLog.ts';
import type { MailMessage } from './sesMail.ts';

export const CODE = 'display:block;padding:10px 12px;background:#f6f8fa;border:1px solid #e6e8eb;border-radius:6px;font-family:Consolas,Monaco,monospace;font-size:13px;white-space:pre-wrap;word-break:break-all;';

export const trackerTag = (publicUrl: string, siteId: string) =>
  `<script defer src="${publicUrl}/tracker.js" data-site="${siteId}" data-endpoint="${publicUrl}/api/ingest"></script>`;

export function installEmail(to: string, site: QuietTrial, publicUrl: string, contactEmail?: string): MailMessage {
  const tag = trackerTag(publicUrl, site.siteId);
  const where = site.domain ? `on ${site.domain}` : 'on your site';
  const subject = `${site.name}: FetchedBy hasn't seen a visit yet`;
  const lead = `Your FetchedBy trial started two days ago, but no visits have arrived ${where} yet. That almost always means the tracking tag isn't installed. It takes a couple of minutes:`;
  const steps = [
    ['WordPress', `Install the FetchedBy plugin (${publicUrl}/docs/wordpress), then paste your site ID into Settings → FetchedBy. It also counts AI fetchers that never run JavaScript.`],
    ['Shopify, Squarespace, Wix, Webflow or your own code', 'Add this tag to the <head> of every page:'],
  ];
  const check = `Not sure it worked? Load a page on your site, then open your dashboard (${publicUrl}/): the visit shows up within a minute. Or run the free check at ${publicUrl}/check to see what AI agents get from your site.`;
  const help = contactEmail ? `Stuck, or is it a platform we haven't covered? Reply to this email and we'll help.` : `Setup guide for every platform: ${publicUrl}/docs/setup-tracking`;
  const html = `<p style="${P}">${e(lead)}</p>
<p style="${P}">Your site ID: <strong>${e(site.siteId)}</strong></p>
<p style="${P}"><strong>${e(steps[0][0])}:</strong> install the <a href="${e(`${publicUrl}/docs/wordpress`)}">FetchedBy plugin</a>, then paste your site ID into Settings → FetchedBy. It also counts AI fetchers that never run JavaScript.</p>
<p style="${P}"><strong>${e(steps[1][0])}:</strong> ${e(steps[1][1])}</p>
<code style="${CODE}">${e(tag)}</code>
<p style="${P}margin-top:14px;">${e(check)}</p>
<p style="${P}">${e(help)} <a href="${e(`${publicUrl}/docs/setup-tracking`)}">Setup guide</a>.</p>`;
  const text = [lead, `Your site ID: ${site.siteId}`, ...steps.map(([k, v]) => `${k}: ${v}`), tag, check, help, `Setup guide: ${publicUrl}/docs/setup-tracking`].join('\n\n');
  return {
    to,
    subject,
    html: emailPage(subject, html, `<span style="${MUTED}">You get this once, because this address started the trial for ${e(site.name)}.</span>`),
    text,
    replyTo: contactEmail,
  };
}
