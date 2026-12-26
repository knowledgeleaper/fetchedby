import { agencyOfferFromEnv } from './agencyBundle.ts';
import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

export const AGENCY_PATH = '/agencies';

const STYLES = `
.proof { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: 1rem; margin: 1.5rem 0 2rem; }
.proof div { border: 1px solid var(--rule); border-radius: 6px; padding: .9rem 1rem; background: var(--surface); }
.proof strong { display: block; margin-bottom: .25rem; }
.proof p { margin: 0; font-size: .93rem; color: var(--ink-2); }
.agency-cta { display: flex; flex-wrap: wrap; gap: .5rem 1rem; align-items: center; margin: 1.5rem 0 2rem; }
.agency-cta a.button { font-weight: 600; padding: .55rem 1.1rem; border-radius: 4px; background: var(--accent); color: var(--page); text-decoration: none; }
.audit-box { margin: 1.25rem 0 1.5rem; padding: 1rem 1.1rem; border: 1px solid var(--accent); border-radius: 8px; background: var(--surface); }
.audit-box h2 { margin: 0 0 .25rem; font-size: 1.15rem; }
.audit-box p { margin: 0; font-size: .93rem; color: var(--ink-2); }
.audit { display: flex; flex-wrap: wrap; gap: .5rem; margin: .75rem 0 0; }
.audit input { flex: 1 1 16rem; font: inherit; padding: .55rem .7rem; border: 1px solid var(--axis); border-radius: 6px; background: var(--surface); color: var(--ink); }
.audit button { font: inherit; font-weight: 600; padding: .55rem 1.1rem; border-radius: 6px; border: 1px solid var(--accent); background: var(--accent); color: var(--page); cursor: pointer; }
ol.steps li { margin: .4rem 0; }
`;

const PROOF: Array<[string, string]> = [
  ['AI answers that never send a click', 'GA4 and Umami only see visitors. FetchedBy logs each time ChatGPT, Claude or Perplexity reads a client page live to answer someone, even when nobody clicks through.'],
  ['Which pages AI relies on', 'The pages assistants and AI search fetch most, so you can show what content is working and what to write next.'],
  ['Visitors AI sends, and what they do', 'People arriving from AI answers, next to the client\'s other traffic, with the goals they reach.'],
  ['Honest human numbers', 'Bots and AI agents that browse like people are counted apart, so the traffic you report is real.'],
];

export function renderAgencyPage(links: PublicPageLinks, headTags = ''): string {
  const agency = agencyOfferFromEnv();
  const contact = links.contactEmail
    ? ` <!--email_off--><a href="mailto:${escapeHtml(links.contactEmail)}?subject=Agency%20bundle">Email us</a><!--/email_off--> for a bigger bundle.`
    : '';
  const trial = links.trial ? '<a class="button" href="/buy/agency">Get the agency bundle</a><a href="/try">or try one site free</a>' : '';
  const body = `<h1>Prove your AEO work to clients.</h1>
<p class="lede">Your clients pay you to get them into ChatGPT, Claude and Perplexity answers. FetchedBy shows whether it's working, with evidence from their own site instead of estimates.</p>
<div class="audit-box"><h2>Score a client's site out of 10</h2>
<p>Free, about ten seconds, no sign-up: whether ChatGPT, Claude and Perplexity can read it, and the AEO basics to fix.</p>
<form class="audit" method="get" action="/check"><input name="url" type="text" inputmode="url" placeholder="clientsite.com" aria-label="Client site's address" required><button type="submit">Score this site</button></form></div>
<div class="agency-cta">${trial}<a href="/demo">See it on live data →</a></div>

<h2>What you can show each client</h2>
<div class="proof">${PROOF.map(([title, text]) => `<div><strong>${title}</strong><p>${text}</p></div>`).join('')}</div>
<p class="small muted">AI answers built from an index collected earlier don't fetch the page again, so the count of live reads is a floor, not a total. AI search crawlers are counted separately.</p>

<h2>Open the conversation with a free audit</h2>
<p>The score above works on a prospect's site too: what robots.txt and the firewall let through, whether the text loads without JavaScript, and the AEO basics (structured data, a readable contact route, freshness, llms.txt). A result you can screenshot and send.</p>

<h2>How it works</h2>
<ol class="steps">
<li><strong>Add FetchedBy to each client site:</strong> one script tag, the <a href="/docs/wordpress">WordPress plugin</a>, or <a href="/docs">server-side</a> for AI fetchers that never run JavaScript.</li>
<li><strong>One account for all your clients:</strong> the <a href="/buy/agency">agency bundle</a> covers up to ${agency.sites} client sites for $${agency.usd} per ${agency.days} days (under $5 a site), and you add sites from the dashboard. Nothing renews automatically.</li>
<li><strong>Send each client a weekly email report</strong> to their own address, or ask Claude or ChatGPT about any client's numbers through the MCP connector.</li>
</ol>
<p>More than 10 client sites?${contact}</p>
<div class="agency-cta">${trial}<a href="/check">Score a site free</a></div>`;
  return publicPage({
    title: 'AEO reporting for agencies: prove AI visibility to clients | FetchedBy',
    description: 'Show clients every time ChatGPT, Claude and Perplexity read their pages to answer someone, even with no click, plus the visitors AI sends. Free AI audit for prospects.',
    current: AGENCY_PATH, body, links, head: `<style>${STYLES}</style>${headTags}`,
  });
}
