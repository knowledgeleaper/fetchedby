import { BUY_FORM_STYLES, siteSetup } from './buyPage.ts';
import type { TrialRequest } from './freeTrial.ts';
import { siteIdField } from './siteIdField.ts';
import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

const NOINDEX = '<meta name="robots" content="noindex">';
const v = (s: string | undefined) => escapeHtml(s ?? '');

export interface TrialPageInput { days: number; links: PublicPageLinks; reports: boolean; form?: Partial<TrialRequest>; error?: string; headTags?: string; connect?: string }

export function renderTrialPage({ days, links, reports, form = {}, error, headTags = '', connect }: TrialPageInput): string {
  const body = `
<h1>Try FetchedBy free for ${days} days</h1>
<p class="lede">No card and no payment details. You get a hosted site, an API token and the tracking tag straight away. Up to 100,000 events a month.</p>
${connect ? '<p><strong>Then you go straight back to finish connecting your app.</strong></p>\n' : ''}${error ? `<p class="error" role="alert">${escapeHtml(error)}</p>` : ''}
<form class="buy" method="post" action="/try">
${connect ? `<input type="hidden" name="connect" value="${escapeHtml(connect)}">\n` : ''}${siteIdField(form.siteId ?? '')}
<label>Site name <small>Optional</small><input type="text" name="name" value="${v(form.name)}"></label>
<label>Domain <small>Optional, e.g. example.com</small><input type="text" name="domain" value="${v(form.domain)}"></label>
<label>Referral code <small>Optional, if someone sent you here</small><input type="text" name="ref" value="${v(form.ref)}" autocomplete="off"></label>
<fieldset><legend class="small muted">Your email (optional: the API token works without it)</legend>
<label>Email<input type="email" name="email" value="${v(form.email)}"></label>
${reports ? `<label class="check"><input type="checkbox" name="reports" value="1"${form.reports ? ' checked' : ''}> Email me a weekly report on this site, with what's new in AI agent traffic across the web</label>
` : ''}<label>Password <small>Optional, for the dashboard. At least 10 characters</small><input type="password" name="password" minlength="10"></label>
</fieldset>
<button type="submit">Start the free trial</button>
</form>
<p class="small muted"><strong>Nothing renews or charges automatically.</strong> When the trial ends, the site stays on the free plan: up to 10,000 events a month and the last 30 days kept. <a href="/buy">Buy a plan</a> for more.</p>`;
  return publicPage({ title: 'Free trial · FetchedBy', description: `Try hosted FetchedBy free for ${days} days.`, current: '/try', links, head: `<style>${BUY_FORM_STYLES}</style>${headTags}`, body });
}

export interface TrialStartedView { siteId: string; token: string; paidUntil: string; signedIn: boolean; reportNote?: string; publicUrl: string; links: PublicPageLinks; continueTo?: string }

export function renderTrialStarted({ siteId, token, paidUntil, signedIn, reportNote, publicUrl, links, headTags = '', continueTo }: TrialStartedView & { headTags?: string }): string {
  const body = `
<h1>Your trial has started</h1>
<p class="lede">Site <code>${escapeHtml(siteId)}</code> has every feature free until ${escapeHtml(paidUntil.slice(0, 10))}, then stays free with lower limits.${signedIn ? ' You are signed in to the <a href="/">dashboard</a>.' : ''}</p>
${continueTo ? `<p><a class="button" href="${escapeHtml(continueTo)}">Continue connecting your app</a></p>\n<p class="small muted">Keep the API token below somewhere safe: it is the way back into this site.</p>\n` : ''}${reportNote ? `<p>${escapeHtml(reportNote)}</p>` : ''}
${siteSetup(siteId, token, publicUrl)}
<p>After the trial the site moves to the free plan (10,000 events a month, the last 30 days kept). To keep full history and 100,000 events a month, <a href="/buy/renew?site=${encodeURIComponent(siteId)}">buy a plan for this site</a>. Paying early adds the time after the trial ends.</p>`;
  return publicPage({ title: 'Trial started · FetchedBy', description: 'Your FetchedBy trial.', current: '/try', links, head: `<style>${BUY_FORM_STYLES}</style>${NOINDEX}${headTags}`, body });
}
