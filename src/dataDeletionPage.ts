import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

const contactLine = (links: PublicPageLinks) =>
  links.contactEmail ? `<!--email_off--><a href="mailto:${escapeHtml(links.contactEmail)}?subject=Delete%20my%20data">${escapeHtml(links.contactEmail)}</a><!--/email_off-->` : 'the contact address on this site';

export function renderDataDeletionPage(links: PublicPageLinks, headTags = ''): string {
  const contact = contactLine(links);
  const body = `<h1>Deleting your data</h1>
<p class="lede">How to have FetchedBy delete what it holds about you. We confirm each request by email and finish it within 30 days.</p>

<h2>If you have a FetchedBy account</h2>
<p>Email ${contact} from the address on your account, or include your site ID, and say what to delete: one site's analytics, or your whole account. Deleting your account removes your sites, all their analytics, your API and app tokens, connected apps, and any ad network connections. We keep only the payment records the law requires.</p>

<h2>If you connected Facebook, Instagram or another ad network</h2>
<p>When you disconnect an ad network, or remove FetchedBy from your Facebook business integrations, we stop sending it events and delete the access token we held for it. To also delete the ad click records kept with your site's analytics, email ${contact}. Events already sent to an ad network are held by that network under its own policy; you can delete them there.</p>

<h2>If you visited a site that uses FetchedBy</h2>
<p>We don't record visitors' names or email addresses, and IP addresses are not stored, so we usually can't tell which records are yours. Ask the site's owner, who controls their site's data, or email ${contact} with the site's address and roughly when you visited, and we'll help.</p>

<p class="small muted">See the <a href="/privacy">privacy policy</a> for what we collect and why.</p>`;
  return publicPage({ title: 'Data deletion · FetchedBy', description: 'How to have FetchedBy delete your data.', current: '', links, head: headTags, body });
}
