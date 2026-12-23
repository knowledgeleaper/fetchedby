import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

export const CONTACT_PATH = '/contact';

export function renderContactPage(links: PublicPageLinks, headTags = ''): string {
  const email = links.contactEmail
    ? `<p><strong>Email:</strong> <!--email_off--><a href="mailto:${escapeHtml(links.contactEmail)}">${escapeHtml(links.contactEmail)}</a><!--/email_off-->. A person reads every message, usually within a day.</p>`
    : '';
  const issues = links.repoUrl ? `<p><strong>Bugs and feature requests:</strong> <a href="${escapeHtml(links.repoUrl)}/issues">open an issue on GitHub</a>.</p>` : '';
  const body = `<h1>Contact FetchedBy</h1>
<p class="lede">Questions about your account, a plan, an integration or what an AI agent is doing on your site: get in touch.</p>
${email}${issues}
<p><strong>Setting up:</strong> the <a href="/docs">docs</a> cover installing the tracker, WordPress, the API and connecting Claude or ChatGPT.</p>
<p><strong>Privacy and data deletion:</strong> see the <a href="/privacy">privacy policy</a> and <a href="/data-deletion">how to delete your data</a>.</p>
<p class="muted small">FetchedBy is made by DecaData.</p>`;
  return publicPage({ title: 'Contact · FetchedBy', description: 'How to reach the people behind FetchedBy: email, GitHub issues and docs.', current: CONTACT_PATH, body, links, head: headTags });
}
