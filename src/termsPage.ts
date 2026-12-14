import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';
import { LEGAL_UPDATED, OPERATOR } from './privacyPage.ts';

export function renderTermsPage(links: PublicPageLinks, headTags = ''): string {
  const contact = links.contactEmail ? `<a href="mailto:${escapeHtml(links.contactEmail)}">${escapeHtml(links.contactEmail)}</a>` : 'the contact address on this site';
  const body = `<h1>Terms of service</h1>
<p class="muted small">Last updated ${LEGAL_UPDATED}</p>
<p class="lede">FetchedBy is run by ${OPERATOR} ("we"). These terms cover using FetchedBy's hosted service at fetchedby.com, including its website, API and MCP server. By creating a site or using the API you agree to them.</p>

<h2>The service</h2>
<p>FetchedBy records traffic to your sites and reports which visitors were people and which were AI agents, crawlers or other automation. Classification is a best estimate from the signals available and will sometimes be wrong; don't rely on it as the only basis for decisions with serious consequences.</p>

<h2>Your account</h2>
<ul>
<li>Your API token is the key to your account. Keep it secret; anyone who has it can read your sites' data. If it leaks, rotate it, or replace it by email if you set one.</li>
<li>Apps you connect (such as Claude or ChatGPT) act with your account's access until you rotate your tokens.</li>
<li>You're responsible for what's done with your account, including by agents acting for you.</li>
</ul>

<h2>Your sites and your visitors</h2>
<ul>
<li>Only add the tracking tag to sites you control or have permission to measure.</li>
<li>You're responsible for telling your visitors about analytics and for any consent your laws require. FetchedBy sets no cookies; its session ID uses local storage and can be turned off with <code>data-sessions="off"</code>.</li>
<li>Don't send personal information such as names, emails or payment details in page addresses or custom events.</li>
</ul>
<p>Your data is yours. We use it only to run the service for you and to keep it working, never to sell or advertise.</p>

<h2>Plans and payment</h2>
<ul>
<li>Plans are prepaid for a set period, by card or in USDC. <strong>Nothing renews or charges automatically</strong>; if you gave us an email, we remind you before a plan ends.</li>
<li>Prepaid credit is spent only on FetchedBy plans, within the daily cap you set.</li>
<li>Each plan has a fair-use event limit; above it, events may be refused until the next month.</li>
<li>If a payment went wrong, email us and we'll put it right.</li>
</ul>

<h2>Acceptable use</h2>
<p>Don't use FetchedBy to break the law, to attack or overload the service or anyone else, to get into accounts or data that aren't yours, or to send events for sites that aren't yours. We may suspend sites or accounts that do.</p>

<h2>Availability and liability</h2>
<p>We work to keep FetchedBy running and your data safe, but the service is provided as is, without warranties. To the extent the law allows, our total liability for any claim is limited to what you paid us in the 12 months before it, and we aren't liable for indirect or consequential losses.</p>

<h2>Changes and ending</h2>
<p>We may change these terms; we'll update the date above, and email account holders about significant changes. You can stop using FetchedBy at any time and ask us to delete your data. We may end the service with reasonable notice, and refund unused prepaid time if we do.</p>

<h2>Governing law</h2>
<p>These terms are governed by the laws of the State of Delaware, without regard to its conflict-of-laws rules. Any dispute will be resolved in the state or federal courts located in Delaware, and both sides agree to those courts' jurisdiction. Nothing here removes rights you have under the consumer laws of where you live.</p>

<h2>Contact</h2>
<p>Questions about these terms: ${contact}. See also the <a href="/privacy">privacy policy</a>.</p>`;
  return publicPage({ title: 'Terms · FetchedBy', description: 'The terms for using FetchedBy.', current: '', links, head: headTags, body });
}
