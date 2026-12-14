import { BUY_FORM_STYLES } from './buyPage.ts';
import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

export interface ConsentPageInput {
  clientName: string;
  redirectHost: string;
  // The authorize request's own parameters, carried through the form unchanged
  params: Record<string, string>;
  signedInAs?: string;
  error?: string;
  links: PublicPageLinks;
}

const hidden = (params: Record<string, string>) =>
  Object.entries(params).map(([k, v]) => `<input type="hidden" name="${escapeHtml(k)}" value="${escapeHtml(v)}">`).join('');

function credentials(signedInAs: string | undefined): string {
  if (signedInAs) return `<p>Signed in as <strong>${escapeHtml(signedInAs)}</strong>.</p>`;
  return `<label>API token <small>The token you got when you created your site</small><input type="password" name="token" autocomplete="off"></label>
<p class="small muted">Or, if you set a password for the dashboard:</p>
<label>Email<input type="email" name="email" autocomplete="username"></label>
<label>Password<input type="password" name="password" autocomplete="current-password"></label>
<p class="small muted">Lost your token? <a href="/account/recover">Get a new one by email</a>, then come back to this page.</p>`;
}

export function renderConsentPage(c: ConsentPageInput): string {
  const body = `<h1>Connect ${escapeHtml(c.clientName)} to FetchedBy</h1>
<p class="lede"><strong>${escapeHtml(c.clientName)}</strong> wants to read the analytics for your FetchedBy sites, and will be sent back to <code>${escapeHtml(c.redirectHost)}</code>.</p>
${c.error ? `<p class="error" role="alert">${escapeHtml(c.error)}</p>` : ''}
<form class="buy" method="post" action="/oauth/authorize">
${hidden(c.params)}
${credentials(c.signedInAs)}
<button type="submit" name="decision" value="allow">Allow</button>
<button type="submit" name="decision" value="deny" class="secondary">Cancel</button>
</form>
<p class="small muted">It gets the same access as your API token: your sites' traffic, agents, sessions and credit. Access lasts until you disconnect it there, or rotate your token.</p>`;
  return publicPage({
    title: 'Connect · FetchedBy', description: 'Connect an app to FetchedBy', current: '', links: c.links,
    head: `<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><style>${BUY_FORM_STYLES} button.secondary{background:none;color:var(--ink-2);margin-left:.5rem}</style>`,
    body,
  });
}
