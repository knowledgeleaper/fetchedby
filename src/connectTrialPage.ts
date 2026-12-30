import { BUY_FORM_STYLES } from './buyPage.ts';
import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

export interface ConnectTrialPageInput {
  clientName: string;
  connect: string;
  siteId: string;
  links: PublicPageLinks;
  domain?: string;
  email?: string;
  error?: string;
  headTags?: string;
}

// Someone mid-way through connecting an app only needs an account, so the long trial form would lose them
export function renderConnectTrialPage(c: ConnectTrialPageInput): string {
  const app = escapeHtml(c.clientName);
  const body = `<h1>One step to connect ${app}</h1>
<p class="lede">Make a free FetchedBy account, then you go straight back to ${app} to finish. No card, and nothing to install first.</p>
${c.error ? `<p class="error" role="alert">${escapeHtml(c.error)}</p>` : ''}<form class="buy" method="post" action="/try">
<input type="hidden" name="connect" value="${escapeHtml(c.connect)}">
<input type="hidden" name="siteId" value="${escapeHtml(c.siteId)}">
<label>Your website <small>Optional, e.g. example.com</small><input type="text" name="domain" value="${escapeHtml(c.domain ?? '')}"></label>
<label>Email <small>Optional, so you can get back in from another device</small><input type="email" name="email" value="${escapeHtml(c.email ?? '')}" autocomplete="email"></label>
<button type="submit" data-fb-action="connect-account">Create account and continue</button>
</form>
<p class="small muted">Every feature free for 14 days, then it stays on the free plan. Nothing renews or charges. Already have an account? <a href="${escapeHtml(c.connect)}">Go back and sign in</a>.</p>`;
  // Without the header's trial link, the only way off this page keeps the connection
  return publicPage({ title: `Connect ${c.clientName} · FetchedBy`, description: 'Create a FetchedBy account to connect your app.', current: '', links: { ...c.links, trial: false },
    head: `<meta name="robots" content="noindex"><style>${BUY_FORM_STYLES}</style>${c.headTags ?? ''}`, body });
}
