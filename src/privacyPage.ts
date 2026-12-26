import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

export const LEGAL_UPDATED = '21 December 2026';
const PRIVACY_UPDATED = '23 December 2026';
export const OPERATOR = 'DecaData, a Delaware corporation';

const contactLine = (links: PublicPageLinks) =>
  links.contactEmail ? `<!--email_off--><a href="mailto:${escapeHtml(links.contactEmail)}">${escapeHtml(links.contactEmail)}</a><!--/email_off-->` : 'the contact address on this site';

export function renderPrivacyPage(links: PublicPageLinks, headTags = ''): string {
  const contact = contactLine(links);
  const body = `<h1>Privacy policy</h1>
<p class="muted small">Last updated ${PRIVACY_UPDATED}</p>
<p class="lede">FetchedBy is analytics that tells people apart from AI agents, run by ${OPERATOR} ("we"). This page says what we collect, why, and who else handles it. We don't sell data, show ads, or track anyone across sites.</p>

<h2>Visitors to sites that use FetchedBy</h2>
<p>When a site uses FetchedBy, the site's owner decides to collect this data and is responsible for it; we process it on their behalf. For each page view, request or action we record:</p>
<ul>
<li>the page address, the referring page, the browser's user agent and the site's host name;</li>
<li>timing, and yes/no signals about the browser (for example whether it is automated or headless), counts of clicks and scrolls, and a measure of how the mouse moved. These tell people from agents; they aren't used to identify anyone;</li>
<li>the name of a button, link or form that was used, where on the page it is, and where a link or form leads. <strong>What is typed into forms is never sent;</strong></li>
<li>which session a page view belongs to. Sessions are worked out on our servers from the visitor ID below and end after 30 idle minutes, unless the site turns sessions off. <strong>FetchedBy stores nothing on visitors' devices: no cookies and no browser storage;</strong></li>
<li>a visitor ID made by hashing the IP address, user agent and site with a secret that changes every day, so the same visitor can't be followed from one day, or one site, to the next. <strong>IP addresses are used while a request is handled and are not stored;</strong> we keep only the country and the network they belong to (for example an internet provider or a cloud), which helps tell people from automated traffic.</li>
</ul>
<p>Requests from AI agents, crawlers and MCP clients are recorded the same way, along with the agent's name where it gives one.</p>
<p><strong>Ad click feedback:</strong> if a site's owner turns it on, then when a person arrives from one of the site's Reddit or Meta (Facebook, Instagram) ads and engages with the page, we send that ad network the click ID it put on the link, the time of the click, the page address and, for Meta, the browser's user agent, so it can tell which ads reached people. For visits from Meta ads, the browser's user agent is kept with the visit for this. Nothing is sent for visits that didn't come from the site's own ads, or for visitors whose browser sends <a href="https://globalprivacycontrol.org/">Global Privacy Control</a>, and no IP address, name or email is ever sent.</p>
<p><strong>Privacy mode:</strong> a site's owner can turn on privacy mode, which keeps only page views and counts: clicks and form sends aren't recorded and nothing is sent to ad networks.</p>

<h2>Customers</h2>
<ul>
<li><strong>Account:</strong> your site details, an email address if you give one, and a password if you set one (stored as a salted hash). API tokens, OAuth tokens and sign-in links are stored only as hashes.</li>
<li><strong>Payments:</strong> card payments are handled by Stripe; we receive the amount, your email and a payment reference, never your card number. USDC payments are made on a public blockchain; we keep the transaction reference and the paying address, which are public anyway.</li>
<li><strong>Email:</strong> we send weekly reports only after you confirm you want them, plus messages about your account such as plan reminders and sign-in links. Every report has an unsubscribe link.</li>
<li><strong>AI check emails:</strong> if you ask to be emailed a check result, we keep your email address, the site you checked and its latest score. Nothing is sent until you confirm, we check the site again each week and email only when the score changes, and every email has a one-click link that deletes the request.</li>
<li><strong>Referrals:</strong> if you sign up with a referral code, we record which code, so we can pay the person who referred you.</li>
<li><strong>Connected apps:</strong> if you connect Claude, ChatGPT or another app, we record the app's name and when it was connected.</li>
</ul>

<h2>This website</h2>
<p>fetchedby.com measures its own visitors with FetchedBy, as described above. On fetchedby.com itself, signing in sets a cookie that keeps you signed in, and choosing Agent or Human mode is remembered in your browser's storage. When you use the free AI check, we keep the web address you checked and its result, but not who asked; the site you check is fetched from our server, once as a normal browser and once as each AI agent. If you join the MCP analytics waitlist, we keep your email and what you typed in the form, only to tell you about MCP analytics; ask us and we'll delete it.</p>

<h2>Who else handles data</h2>
<ul>
<li><strong>Cloudflare</strong>, which sits in front of fetchedby.com and delivers its pages;</li>
<li><strong>Stripe</strong>, for card payments;</li>
<li><strong>Amazon Web Services (SES)</strong>, which delivers our email;</li>
<li><strong>Reddit and Meta</strong>, only for sites whose owners turn on ad click feedback, and only the details described above.</li>
</ul>
<p>The analytics data itself is stored on servers we run. Apart from ad click feedback a site's owner turns on, it isn't shared with analytics or advertising companies.</p>

<h2>How long we keep it</h2>
<p>What people did on a site (their page views, clicks and sessions) is kept for 25 months and then deleted, and so is the record of ad clicks reported to ad networks. Visits by AI agents, crawlers and other automated traffic, and accounts, are kept while the site's account exists, so owners can look back over time. On the free plan, everything older than 30 days is deleted. Ask us and we'll delete a site's data, or your account, entirely; <a href="/data-deletion">here's how</a>.</p>

<h2>Your choices</h2>
<p>Site owners can read, export (through the API) and delete their data. Visitors who want data about them removed can ask the site's owner, or us. To ask anything about privacy, email ${contact}.</p>`;
  return publicPage({ title: 'Privacy · FetchedBy', description: 'What FetchedBy collects, why, and who handles it.', current: '', links, head: headTags, body });
}
