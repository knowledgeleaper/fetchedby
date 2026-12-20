import { BUY_FORM_STYLES, planChoices } from './buyPage.ts';
import type { Plan, PlanId } from './plans.ts';
import { publicPage, type PublicPageLinks } from './publicPage.ts';
import { siteIdField } from './siteIdField.ts';

const WALLET_STYLES = `
#wallet-status { margin: 1rem 0; }
#wallet-status.error { color: #b3261e; font-weight: 600; }
#wallet-result pre { white-space: pre-wrap; word-break: break-all; }
.wallet-steps { color: var(--ink-2); font-size: .93rem; }`;

export function renderWalletBuyPage(plans: Record<PlanId, Plan>, links: PublicPageLinks, scriptSrc: string, suggestedSiteId: string, headTags = ''): string {
  const body = `
<h1>Buy a hosted site with USDC</h1>
<p class="lede">Pay from MetaMask or another browser wallet, in USDC on Base. Up to 100,000 events a month; you get an API token and the tracking tag straight after paying.</p>
<ol class="wallet-steps">
<li>Your wallet asks you to sign a USDC payment for the plan's price to FetchedBy. Check the amount there before approving.</li>
<li>Coinbase's x402 service settles it on Base. You pay no gas.</li>
<li>Your site is created. Nothing is charged again: plans don't renew automatically.</li>
</ol>
<noscript><p class="error">This page needs JavaScript and a browser wallet. Or <a href="/buy">pay by card</a>.</p></noscript>
<form class="buy" id="wallet-buy">
${siteIdField(suggestedSiteId)}
<label>Site name <small>Optional</small><input type="text" name="name"></label>
<label>Domain <small>Optional, e.g. example.com</small><input type="text" name="domain"></label>
<label>Referral code <small>Optional, if someone sent you here</small><input type="text" name="ref" autocomplete="off"></label>
<fieldset class="choices"><legend class="small muted">Plan</legend>${planChoices(plans, 'weekly')}</fieldset>
<button type="submit">Connect wallet and pay</button>
</form>
<p id="wallet-status" role="status" aria-live="polite"></p>
<div id="wallet-result"></div>
<p class="small muted">FetchedBy never sees your keys: your wallet signs a one-time USDC authorisation for this amount only, valid for two minutes. <a href="/buy">Pay by card instead</a>.</p>
<script src="${scriptSrc}" defer></script>`;
  return publicPage({
    title: 'Buy with USDC · FetchedBy',
    description: 'Buy a hosted FetchedBy site with USDC from a browser wallet.',
    current: '/buy',
    links,
    head: `<style>${BUY_FORM_STYLES}${WALLET_STYLES}</style>${headTags}`,
    body,
  });
}
