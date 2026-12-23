import type { AgencyOffer, AgencySlot } from './agencyBundle.ts';
import { BUY_FORM_STYLES } from './buyPage.ts';
import type { CheckoutRecord } from './cardCheckouts.ts';
import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

export const AGENCY_BUY_PATH = '/buy/agency';
const NOINDEX = '<meta name="robots" content="noindex">';

export interface AgencyBuyInput { offer: AgencyOffer; signedInAs: string | null; slot: AgencySlot | null; links: PublicPageLinks; headTags?: string; error?: string }

export function renderAgencyBuyPage({ offer, signedInAs, slot, links, headTags = '', error }: AgencyBuyInput): string {
  const perSite = (offer.usd / offer.sites).toFixed(2);
  const status = slot ? `<p>Your bundle covers <strong>${slot.used} of ${slot.siteLimit}</strong> sites until ${escapeHtml(slot.paidUntil.slice(0, 10))}. Buying again adds ${offer.days} days to that.</p>` : '';
  const action = signedInAs
    ? `<form method="post" action="${AGENCY_BUY_PATH}"><p class="small muted">Signed in as ${escapeHtml(signedInAs)}. The bundle goes on this account.</p><button type="submit">${slot ? 'Add' : 'Buy'} ${offer.days} days for $${offer.usd}</button></form>`
    : `<p><strong>Sign in first</strong>, so the bundle goes on the right account: <a href="/login">sign in</a>, or <a href="/try">start a free trial</a> with an email and password, then come back here.</p>`;
  const contact = links.contactEmail
    ? `<!--email_off--><a href="mailto:${escapeHtml(links.contactEmail)}?subject=Agency%20bundle">Email us</a><!--/email_off-->`
    : 'Email us';
  const body = `<h1>Agency bundle</h1>
<p class="lede">Up to <strong>${offer.sites} client sites</strong> on one account for <strong>$${offer.usd} per ${offer.days} days</strong>: $${perSite} a site.</p>
${error ? `<p class="error">${escapeHtml(error)}</p>` : ''}${status}
<ul>
<li>Every site gets the full plan: up to 100,000 events a month and full history.</li>
<li>Your existing sites move onto the bundle, oldest first. Add more from the dashboard's <strong>+ Add Site</strong> button, with no trial limit.</li>
<li>Send each client a weekly email report, or ask Claude or ChatGPT about any of them.</li>
<li><strong>Nothing renews automatically.</strong> If the bundle runs out, its sites keep collecting events and you renew to read them.</li>
</ul>
${action}
<p class="small muted">Paid by card through Stripe. More than ${offer.sites} sites? ${contact}. <a href="/agencies">What agencies use FetchedBy for</a>.</p>`;
  return publicPage({ title: 'Agency bundle · FetchedBy', description: `Up to ${offer.sites} client sites for $${offer.usd} per ${offer.days} days.`, current: '/agencies', links, head: `<style>${BUY_FORM_STYLES}</style>${headTags}`, body });
}

function doneBody(record: CheckoutRecord | 'unpaid' | 'unknown', slot: AgencySlot | null): string {
  if (record === 'unpaid') return "<h1>Payment still processing</h1><p>Stripe hasn't confirmed the payment yet. Refresh this page in a minute.</p>";
  if (record === 'unknown') return "<h1>We don't recognise that payment</h1><p>If you were charged, email us and we'll sort it out.</p>";
  if (record.outcome !== 'bundled' || !slot) return "<h1>Payment refunded</h1><p>We couldn't find the account this was for, so the payment has been refunded.</p>";
  return `<h1>Your agency bundle is active</h1><p class="lede">It covers <strong>${slot.used} of ${slot.siteLimit}</strong> sites until ${escapeHtml(slot.paidUntil.slice(0, 10))}.</p>
<p>Add client sites from the <a href="/">dashboard</a> with <strong>+ Add Site</strong>.</p>`;
}

export function renderAgencyDone(record: CheckoutRecord | 'unpaid' | 'unknown', slot: AgencySlot | null, links: PublicPageLinks, headTags = ''): string {
  return publicPage({ title: 'Agency bundle · FetchedBy', description: 'Agency bundle purchase.', current: '/agencies', links, head: `<style>${BUY_FORM_STYLES}</style>${NOINDEX}${headTags}`, body: doneBody(record, slot) });
}
