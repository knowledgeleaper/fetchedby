import { agencyOfferFromEnv } from './agencyBundle.ts';
import { CHATGPT_APP_URL } from './chatgptApp.ts';
import type { DemoData } from './demoData.ts';
import type { Plan, PlanId } from './plans.ts';
import { escapeHtml, formatCount, publicPage, type PublicPageLinks } from './publicPage.ts';

const MIN_VISITS_FOR_CLAIM = 50;

function liveLine(week: DemoData): string {
  if (week.visits < MIN_VISITS_FOR_CLAIM) {
    return `<p class="muted">This site measures itself. <a href="/demo">See its traffic, live</a>.</p>`;
  }
  const share = Math.round(week.agentShare * 100);
  return `<p class="live">Over the last 7 days, <strong>${share}% of the ${formatCount(week.visits)} visits</strong> to this site came from agents and bots. <a href="/demo">See the live data</a>.</p>`;
}

const LANDING_STYLES = `
.vs { margin: 0 0 1rem; }
.live { border-left: 2px solid var(--agents); padding: .1rem 0 .1rem .9rem; margin: 1.5rem 0 2rem; }
.prices td:first-child { white-space: nowrap; }
.cta { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1.25rem; margin: 0 0 2rem; }
.cta a.button { font-weight: 600; padding: .55rem 1.1rem; border-radius: 4px; background: var(--accent); color: #fff; text-decoration: none; }
.cta a.button:hover { opacity: .9; }
ul.plain { padding-left: 1.1rem; margin: 0 0 1rem; }
ul.plain li { margin: .3rem 0; }
ul.benefits { margin: 0 0 1.75rem; }
`;

export function renderLandingPage(opts: {
  week: DemoData;
  plans: Record<PlanId, Plan>;
  publicUrl: string;
  links: PublicPageLinks;
  headTags: string;
  cardCheckout?: boolean;
}): string {
  const { monthly, annual } = opts.plans;
  const agency = agencyOfferFromEnv();
  const u = escapeHtml(opts.publicUrl);
  const repoUrl = opts.links.repoUrl ? escapeHtml(opts.links.repoUrl) : undefined;

  const body = `
<h1>AI agents are visiting your site. See what they do there.</h1>
<p class="lede">Which assistants read your pages, which agents try to buy, where they fail, and which ones send you customers. Shown next to your real human numbers, with advice on what to fix each week.</p>
<p class="actions">${opts.cardCheckout ? '<a class="button primary" href="/try">Try it free for 14 days</a>' : ''}<a class="button" href="/demo">See live data</a><a class="button" href="/check">Can AI read my site?</a><a class="button" data-fb-action="chatgpt-app" href="${CHATGPT_APP_URL}">Use it in ChatGPT</a></p>
<p class="vs"><strong>Already on Cloudflare?</strong> It shows you the bots, and your analytics shows the clicks. FetchedBy shows the AI answers that used your pages without sending a click, and the AI agents your analytics count as people.</p>
${liveLine(opts.week)}
<p class="small"><a href="/stories/three-tools-three-answers">Cloudflare said no bots. Google Analytics said bot farms. Here's what really visited one small shop's site →</a></p>
<ul class="plain benefits">
  <li><strong>Your real audience.</strong> People counted separately from bots and agents, so your numbers stop overstating your reach.</li>
  <li><strong>Agents in action.</strong> What they click and submit, and where your checkout or forms fail them.</li>
  <li><strong>What to do next.</strong> Weekly advice from your own data, and answers in Claude, or in ChatGPT through the <a href="${CHATGPT_APP_URL}">FetchedBy app</a>.</li>
</ul>
${opts.cardCheckout ? `<p class="cta"><a class="button" href="/try">Try it free for 14 days</a><span class="muted small">No card. Then $${monthly.usd} for 30 days or $${annual.usd} a year, or <a href="/buy">buy now</a>. <strong>Nothing renews automatically.</strong></span></p>
` : ''}<p class="muted">Not sure AI can read your site at all? <a href="/check">Run the free check</a>: no sign-up, about ten seconds.</p>

<h2>Who it tells apart</h2>
<p>Most analytics tools never see AI fetchers, because they don't run JavaScript, or file them away as bot noise. FetchedBy counts each kind separately:</p>
<dl class="kinds">
  <dt>People</dt><dd>A real browser that ran the page script, with nothing automated about it.</dd>
  <dt>Unconfirmed browsers</dt><dd>Requests that look like a browser but never run the page script. Mostly bots, so they aren't counted as people.</dd>
  <dt>AI assistants</dt><dd>Pages fetched on someone's behalf: ChatGPT-User, Claude-User, Perplexity-User.</dd>
  <dt>AI search indexers</dt><dd>OAI-SearchBot, PerplexityBot, Claude-SearchBot.</dd>
  <dt>Training crawlers</dt><dd>GPTBot, ClaudeBot, CCBot, Google-Extended.</dd>
  <dt>Browser agents</dt><dd>Headless or automated browsers, such as Playwright scripts or computer-use agents.</dd>
  <dt>MCP clients</dt><dd>Tool calls from agents to your MCP server, if you send them.</dd>
  <dt>Impostors</dt><dd>Requests that claim to be an AI fetcher from the wrong network.</dd>
</dl>
<p>It also flags pages that AI fetchers couldn't read: ones that returned 403 or 429 to them, or an empty shell that only fills in with JavaScript.</p>

<h2>No Google account, no login</h2>
<p>You don't need a Google account, or any account, to use it. A site comes with an API token, and that token is all you need for the API, the MCP server and the numbers. A dashboard password is optional. The tracker sets no cookies. If a token leaks, swap it for a new one: the old one stops working at once.</p>

<h2>Setting it up</h2>
<p>Add one script to your pages:</p>
<pre><code>&lt;script defer src="${u}/tracker.js"
  data-site="my-site"
  data-endpoint="${u}/api/ingest"&gt;&lt;/script&gt;</code></pre>
<p>That counts people and browser agents. AI fetchers don't run scripts, so to count them too, send a line per request from your server or CDN to <code>/api/ingest</code>; <a href="/docs/setup-tracking">the setup guide</a> has examples. When both arrive for the same page view, they're merged, not counted twice.</p>
<p>Nothing is stored on visitors' devices: no cookies and no browser storage. Visits are grouped into sessions on the server and end after 30 idle minutes.</p>

<h2>Asking it questions</h2>
<p>There's a dashboard, a JSON API, and an MCP server, so you can ask Claude or Cursor things like "how much of last week's /docs traffic was AI assistants?" The answers come from fixed, versioned metric definitions rather than SQL written on the fly.</p>
<p>Hosted sites connect to the MCP server by URL:</p>
<pre><code>claude mcp add --transport http fetchedby ${u}/mcp \\
  --header "Authorization: Bearer $TOKEN"</code></pre>
<p>Or use the JSON API directly:</p>
<pre><code>curl "${u}/api/metric/actor_breakdown?siteId=my-site&amp;windowHours=168" \\
  -H "Authorization: Bearer $TOKEN"</code></pre>

<h2>Price</h2>
<table class="prices">
${repoUrl ? `  <tr><td>Self-hosted</td><td>Free. <a href="${repoUrl}">MIT licensed</a>, Node 24 and SQLite, no dependencies to install. One Docker container.</td></tr>
` : ''}  <tr><td>Hosted, free</td><td>Every feature free for 14 days, no card. After that the site stays free with up to 10,000 events a month and the last 30 days kept. <a href="/try">Start free</a>, or agents can <code>POST /api/trial</code></td></tr>
  <tr><td>Hosted, 30 days</td><td>$${monthly.usd} per site</td></tr>
  <tr><td>Hosted, a year</td><td>$${annual.usd} per site</td></tr>
  <tr><td>Agencies</td><td>Up to ${agency.sites} client sites for $${agency.usd} per ${agency.days} days. <a href="/agencies">For agencies</a></td></tr>
</table>
<p><strong>No plan renews automatically.</strong> You pay once for the time you choose, and nothing is charged again unless you renew.</p>
<p>You can also give your email and get a weekly report: how many people and AI agents visited your site, which agents they were and what they read, plus what's new in AI agent traffic across the web.</p>
<p class="small muted">Every paid plan includes up to 100,000 events a month per site and keeps your full history.${opts.links.contactEmail ? ` Need more? <!--email_off--><a href="mailto:${escapeHtml(opts.links.contactEmail)}">Email us</a><!--/email_off-->.` : ''}</p>
${opts.cardCheckout ? `<p><a href="/buy">Buy a hosted site by card</a>, let an agent pay in USDC over x402, below, or buy <a href="/credit">prepaid credit</a> your agent can spend through the API with no wallet.</p>
` : ''}<p>If a paid plan lapses, events keep being collected; you just can't read them until it's renewed.</p>

<h2>Agents can sign up by themselves</h2>
<p>Hosted sites are bought over <a href="https://x402.org">x402</a>: an agent posts to <code>/api/sites</code>, gets an HTTP 402 with the price, pays in USDC on Base, and receives a site and an API token. No account, form or card${opts.cardCheckout ? ' (people can still <a href="/buy">pay by card</a>)' : ''}. What agents need to know is in <a href="/llms.txt">llms.txt</a> and <a href="/openapi.json">the OpenAPI spec</a>.${repoUrl && !opts.cardCheckout ? " If you'd rather not touch crypto, self-host it." : ''}</p>

<h2>Where it falls short</h2>
<ul class="plain">
  <li>AI fetchers are recognised mainly by user agent. Network checks cover only a few providers, so a scraper can still pass as ChatGPT-User elsewhere.</li>
  <li>Spotting browser agents is a heuristic: automation flags, headless giveaways, and how the mouse moves and clicks. An agent driving a real browser carefully can still look human. <a href="/caught">We test this ourselves</a>.</li>
  <li>Everything is one SQLite file. That's plenty for most sites; a very large one would want something else.</li>
</ul>
<p>Read ${repoUrl ? `<a href="${repoUrl}">the source</a>, ` : ''}<a href="/docs">the docs</a>, or <a href="/demo">this site's own numbers</a>.</p>
`;

  return publicPage({
    title: 'FetchedBy: see what AI agents do on your site',
    description: `${repoUrl ? 'Open-source analytics' : 'Analytics'} that shows which AI agents visit your site, what they do, where they fail and which send you customers, next to your real human numbers. ${repoUrl ? 'Self-host free, or hosted' : 'Hosted'} with a free plan.`,
    current: '/',
    links: opts.links,
    // SaaS City directory ownership check
    head: `<meta name="saascity-verify" content="e16fbe81896db6884272fcc0934926af" /><style>${LANDING_STYLES}</style>${opts.headTags}`,
    body,
  });
}
