import { BUY_FORM_STYLES, planChoices } from './buyPage.ts';
import type { Plan, PlanId } from './plans.ts';
import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';
import { siteIdField } from './siteIdField.ts';

const WALLET_STYLES = `
#wallet-status { margin: 1rem 0; }
#wallet-status.error { color: #b3261e; font-weight: 600; }
#wallet-result pre { white-space: pre-wrap; word-break: break-all; }
.wallet-steps { color: var(--ink-2); font-size: .93rem; }`;

const STEPS = (renewing: boolean) => `<ol class="wallet-steps">
<li>Your wallet asks you to sign a USDC payment for the plan's price to FetchedBy. Check the amount there before approving.</li>
<li>Coinbase's x402 service settles it on Base. You pay no gas.</li>
<li>${renewing ? 'The time is added to whatever is left on the plan.' : 'Your site is created.'} Nothing is charged again: plans don't renew automatically.</li>
</ol>`;

function page(title: string, lede: string, fields: string, plans: string, mode: string, scriptSrc: string, links: PublicPageLinks, headTags: string, other: string): string {
  const body = `
<h1>${title}</h1>
<p class="lede">${lede}</p>
${STEPS(mode === 'renew')}
<noscript><p class="error">This page needs JavaScript and a browser wallet. Or <a href="/buy">pay by card</a>.</p></noscript>
<form class="buy" id="wallet-buy" data-mode="${mode}">
${fields}
<fieldset class="choices"><legend class="small muted">Plan</legend>${plans}</fieldset>
<button type="submit">Connect wallet and pay</button>
</form>
<p id="wallet-status" role="status" aria-live="polite"></p>
<div id="wallet-result"></div>
<p class="small muted">FetchedBy never sees your keys: your wallet signs a one-time USDC authorisation for this amount only, valid for five minutes. ${other}</p>
<script src="${scriptSrc}" defer></script>`;
  return publicPage({
    title: `${title} · FetchedBy`,
    description: lede,
    current: '/buy',
    links,
    head: `<style>${BUY_FORM_STYLES}${WALLET_STYLES}</style>${headTags}`,
    body,
  });
}

export function renderWalletBuyPage(plans: Record<PlanId, Plan>, links: PublicPageLinks, scriptSrc: string, suggestedSiteId: string, headTags = ''): string {
  const fields = `${siteIdField(suggestedSiteId)}
<label>Site name <small>Optional</small><input type="text" name="name"></label>
<label>Domain <small>Optional, e.g. example.com</small><input type="text" name="domain"></label>
<label>Referral code <small>Optional, if someone sent you here</small><input type="text" name="ref" autocomplete="off"></label>`;
  return page('Buy a hosted site with USDC',
    'Pay from MetaMask or another browser wallet, in USDC on Base. Up to 100,000 events a month; you get an API token and the tracking tag straight after paying.',
    fields, planChoices(plans, 'monthly'), 'signup', scriptSrc, links, headTags,
    '<a href="/buy/usdc/renew">Renewing a site you already have?</a> <a href="/buy">Pay by card instead</a>.');
}

export function renderWalletRenewPage(plans: Record<PlanId, Plan>, links: PublicPageLinks, scriptSrc: string, siteId: string, headTags = ''): string {
  const fields = `<label>Site ID <small>The site to add time to</small><input type="text" name="siteId" required maxlength="64" autocapitalize="none" spellcheck="false" value="${escapeHtml(siteId)}"></label>`;
  return page('Renew a site with USDC',
    'Add time to a FetchedBy site from MetaMask or another browser wallet, in USDC on Base. Anyone can pay for a site; it only extends access for the site\'s owners.',
    fields, planChoices(plans, 'monthly'), 'renew', scriptSrc, links, headTags,
    `<a href="/buy/usdc">Buy a new site instead</a>. <a href="/buy/renew${siteId ? `?site=${encodeURIComponent(siteId)}` : ''}">Pay by card instead</a>.`);
}
