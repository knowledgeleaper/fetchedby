import { BUY_FORM_STYLES } from './buyPage.ts';
import { authorizePath } from './connectReturn.ts';
import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

export interface ConsentPageInput {
  clientName: string;
  redirectHost: string;
  // The authorize request's own parameters, carried through the form unchanged
  params: Record<string, string>;
  signedInAs?: string;
  error?: string;
  links: PublicPageLinks;
  trackerTags?: string;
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

function newAccount(c: ConsentPageInput): string {
  const href = `/try?connect=${encodeURIComponent(authorizePath(c.params))}`;
  return `<p class="cta"><strong>New to FetchedBy?</strong> <a class="button" data-fb-action="connect-trial" href="${escapeHtml(href)}">Create a free account</a><span class="small muted">Takes a few seconds, no card. You come straight back here to finish connecting ${escapeHtml(c.clientName)}.</span></p>
<p class="small muted">Already have an account? Sign in below.</p>
`;
}

export function renderConsentPage(c: ConsentPageInput): string {
  const body = `<h1>Connect ${escapeHtml(c.clientName)} to FetchedBy</h1>
<p class="lede"><strong>${escapeHtml(c.clientName)}</strong> wants to read the analytics for your FetchedBy sites, and will be sent back to <code>${escapeHtml(c.redirectHost)}</code>.</p>
${c.error ? `<p class="error" role="alert">${escapeHtml(c.error)}</p>` : ''}
${c.signedInAs || !c.links.trial ? '' : newAccount(c)}<form class="buy" method="post" action="/oauth/authorize">
${hidden(c.params)}
${credentials(c.signedInAs)}
<label class="check"><input type="checkbox" name="tracking" value="yes"> Also let ${escapeHtml(c.clientName)} change what FetchedBy tracks on your sites<small>It can add and remove tracking rules, such as counting clicks on a button. Every change is logged and can be undone. It never sees what visitors type.</small></label>
<button type="submit" name="decision" value="allow">Allow</button>
<button type="submit" name="decision" value="deny" class="secondary">Cancel</button>
</form>
<p class="small muted">It can read your sites' traffic, agents and sessions, and change tracking only if you tick the box. Access lasts until you disconnect it, or rotate your token.</p>`;
  return publicPage({
    title: 'Connect · FetchedBy', description: 'Connect an app to FetchedBy', current: '', links: c.links,
    head: `<meta name="robots" content="noindex"><meta name="referrer" content="same-origin"><style>${BUY_FORM_STYLES} form.buy button.secondary{display:inline-block;width:auto;background:none;border:none;color:var(--ink-2);padding-left:0;padding-right:0;text-decoration:underline}form.buy button[value=allow]{display:inline-block;width:auto}.cta{display:flex;flex-wrap:wrap;align-items:center;gap:.5rem .75rem;padding:.9rem 1rem;border-left:3px solid var(--accent);background:var(--bg-2,transparent)}label.check{display:flex;flex-wrap:wrap;gap:.25rem .5rem;align-items:baseline;font-weight:400}label.check input{width:auto;margin:0}label.check small{flex-basis:100%;color:var(--ink-2)}.cta a.button{font-weight:600;padding:.6rem 1.2rem;border-radius:4px;background:var(--accent);color:var(--page);text-decoration:none;white-space:nowrap}</style>${c.trackerTags ?? ''}`,
    body,
  });
}
