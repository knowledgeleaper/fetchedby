import { AD_INTRO_STYLES } from './adLandingIntro.ts';
import { DEMO_CLICKS_STYLES, demoClicksSection } from './demoClicksSection.ts';
import { networksSection } from './networksSection.ts';
import { STACKED_STYLES } from './stackedBars.ts';
import { CHART_SCRIPT, CHART_STYLES, rankedBars, tableView, timelineChart } from './demoCharts.ts';
import { DEMO_RANGES, type DemoData, type DemoRange } from './demoData.ts';
import { escapeHtml, formatCount, publicPage, type PublicPageLinks } from './publicPage.ts';

export const ACTOR_LABELS: Record<string, { label: string; detail: string }> = {
  human: { label: 'People', detail: 'A real browser that ran the page script, with nothing automated about it' },
  unconfirmed_browser: { label: 'Unconfirmed browsers', detail: 'Looked like a browser but never ran the page script: mostly bots, some people blocking scripts' },
  ai_user_proxy: { label: 'AI assistants', detail: 'Fetching a page for someone, e.g. ChatGPT-User' },
  ai_search_indexer: { label: 'AI search indexers', detail: 'e.g. OAI-SearchBot, PerplexityBot' },
  ai_trainer: { label: 'AI training crawlers', detail: 'e.g. GPTBot, ClaudeBot, CCBot' },
  browser_agent: { label: 'Browser agents', detail: 'Headless or automated browsers' },
  mcp_client: { label: 'MCP clients', detail: 'Tool calls from agents' },
  generic_bot: { label: 'Other bots', detail: 'Crawlers, scripts, link previews, programs posing as browsers' },
  spoofed_or_scraper: { label: 'Impostors', detail: 'Claims to be an AI fetcher, wrong network' },
};

const actorLabel = (type: string) => ACTOR_LABELS[type]?.label ?? type;

function issueLabel(code: string): string {
  if (code === 'empty_js_shell') return 'Empty until JavaScript runs';
  const status = /^http_(\d{3})$/.exec(code)?.[1];
  const names: Record<string, string> = { '401': 'Login required', '403': 'Blocked', '404': 'Not found', '429': 'Rate limited' };
  return status ? `${names[status] ?? (status.startsWith('5') ? 'Server error' : 'Error')} (${status})` : code;
}

const PAGE_STYLES = `
.range { display: flex; gap: .25rem; margin: 0 0 2rem; font-size: .9rem; }
.range a { padding: .3rem .7rem; border: 1px solid var(--rule); border-radius: 4px; color: var(--ink-2); text-decoration: none; }
.range a[aria-current] { color: var(--ink); border-color: var(--axis); background: var(--surface); font-weight: 600; }
.hero { font-size: 3.5rem; font-weight: 650; letter-spacing: -.02em; line-height: 1; margin: 0 0 .5rem; }
.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: 1rem 2rem; margin: 2rem 0 0; padding: 1.25rem 0; border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule); }
.stats div span { display: block; color: var(--ink-2); font-size: .85rem; }
.stats div strong { font-size: 1.5rem; font-weight: 600; }
.stats div small { display: block; color: var(--ink-2); font-size: .8rem; }
.cta { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1.25rem; margin: 1.75rem 0 1.25rem; padding: 1rem 1.25rem; background: var(--surface); border: 1px solid var(--rule); border-left: 3px solid var(--accent); border-radius: 4px; }
.cta a.button { font-weight: 600; padding: .6rem 1.2rem; border-radius: 4px; background: var(--accent); color: var(--page); text-decoration: none; white-space: nowrap; }
.cta a.button:hover { filter: brightness(1.08); }
.cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 3rem; }
@media (max-width: 820px) { .cols { grid-template-columns: 1fr; } }
`;

function duration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

function rangePicker(current: DemoRange): string {
  return `<nav class="range" aria-label="Time range">${(Object.keys(DEMO_RANGES) as DemoRange[])
    .map((r) => `<a href="/demo?range=${r}"${r === current ? ' aria-current="true"' : ''}>${DEMO_RANGES[r].label}</a>`)
    .join('')}</nav>`;
}

function trialCta(links: PublicPageLinks): string {
  if (!links.trial) return '';
  return `<p class="cta"><a class="button" href="/try">See this for your own site</a><span class="muted">Free for 14 days, no card needed. Add one script tag or the WordPress plugin.</span></p>`;
}

function emptyState(): string {
  return `<p>No visits recorded in this range yet. This page shows live traffic to fetchedby.com, so it fills in as people and agents arrive.</p>`;
}

// How many of the people's sessions tried agent mode; just for fun, so it's a line, not a chart
function agentModeLine(tried: number, sessions: number): string {
  if (!tried) return '<p class="small muted">🤖 Nobody has switched this site to agent mode in this range yet. The toggle at the top shows a page the way an AI agent reads it.</p>';
  const pct = sessions ? ` (${Math.round((tried / sessions) * 100)}% of people's sessions)` : '';
  return `<p class="small muted">🤖 ${formatCount(tried)} ${tried === 1 ? 'person' : 'people'} switched this site to agent mode${pct}, to see it the way an AI agent reads it. The toggle is at the top.</p>`;
}

const SELF_LEDE = '<p class="lede">This is FetchedBy measuring its own site, live. Every request to the pages, docs, <code>llms.txt</code> and the OpenAPI spec is recorded at the server, so the AI fetchers that never run JavaScript are counted too.</p>';

export interface AdSection { html: string; first: boolean; intro?: string }

export function renderDemoPage(data: DemoData, links: PublicPageLinks, headTags: string, agentModeTried = 0, appsHtml = '', ad: AdSection = { html: '', first: false }): string {
  const range = DEMO_RANGES[data.range];
  const share = Math.round(data.agentShare * 100);
  const byHour = range.bucket === 'hour';

  const breakdown = data.byActorType.map((r) => ({
    label: actorLabel(r.actorType), detail: ACTOR_LABELS[r.actorType]?.detail, value: r.visits, agent: r.actorType !== 'human', unconfirmed: r.actorType === 'unconfirmed_browser',
  }));
  const agents = data.namedAgents.map((a) => ({ label: a.actorName, detail: actorLabel(a.actorType), value: a.visits, agent: true }));

  const body = data.visits === 0
    ? `<h1>Who reads fetchedby.com</h1>${rangePicker(data.range)}${emptyState()}`
    : `
${ad.first && ad.intro
    ? `${ad.intro}${ad.html}${trialCta(links)}<h2>All visits to fetchedby.com</h2>${SELF_LEDE}`
    : `<h1>Who reads fetchedby.com</h1>${SELF_LEDE}${ad.first ? `${ad.html}${trialCta(links)}<h2>All visits to fetchedby.com</h2>` : ''}`}
${rangePicker(data.range)}
<p class="hero">${share}%</p>
<p class="muted">of ${formatCount(data.visits)} visits in the ${range.label.toLowerCase()} came from agents and bots. Another ${Math.round((data.unconfirmed / data.visits) * 100)}% looked like browsers but never ran the page script, so they aren't counted as people: most are bots, some are people who block scripts.</p>
<div class="stats">
  <div><span>People</span><strong>${formatCount(data.people)}</strong><small>ran the page script</small></div>
  <div><span>Agents and bots</span><strong>${formatCount(data.agents)}</strong></div>
  <div><span>Unconfirmed browsers</span><strong>${formatCount(data.unconfirmed)}</strong><small>never ran it</small></div>
  <div><span>People's sessions</span><strong>${formatCount(data.humanSessions.sessions)}</strong></div>
  <div><span>Average session</span><strong>${duration(data.humanSessions.avgDurationSec)}</strong></div>
</div>
${trialCta(links)}
${agentModeLine(agentModeTried, data.humanSessions.sessions)}

<h2>Visits per ${byHour ? 'hour (UTC)' : 'day'}</h2>
${timelineChart(data.timeline, byHour)}
${tableView('Visits over time', [byHour ? 'Hour (UTC)' : 'Day', 'Agents and bots', 'People', 'Unconfirmed browsers'], data.timeline.map((p) => [p.bucket.replace('T', ' ') + (byHour ? ':00' : ''), p.agents, p.people, p.unconfirmed]))}

<div class="cols">
<section>
<h2>What kind of visitor</h2>
<div class="legend"><span><i class="key-box is-agent"></i>Agents and bots</span><span><i class="key-box is-people"></i>People</span><span><i class="key-box is-unconfirmed"></i>Unconfirmed browsers</span></div>
${rankedBars(breakdown, data.visits)}
${tableView('Visitor kinds', ['Kind', 'Visits'], data.byActorType.map((r) => [actorLabel(r.actorType), r.visits]))}
</section>
<section>
<h2>Which agents</h2>
${agents.length ? rankedBars(agents, data.visits) : '<p class="muted">No agents in this range.</p>'}
${agents.length ? tableView('Agents', ['Agent', 'Visits'], data.namedAgents.map((a) => [`${a.actorName} (${actorLabel(a.actorType)})`, a.visits])) : ''}
<p class="small"><a href="/agents">Compare how each agent behaves</a></p>
</section>
</div>
${ad.first ? '' : ad.html}

<h2>Where visits came from</h2>
<table><thead><tr><th>Source</th><th class="num">Agents and bots</th><th class="num">People</th><th class="num">Unconfirmed</th></tr></thead><tbody>
${data.sources.map((s) => `<tr><td>${escapeHtml(s.source)}</td><td class="num">${formatCount(s.agents)}</td><td class="num">${formatCount(s.people)}</td><td class="num">${formatCount(s.unconfirmed)}</td></tr>`).join('')}
</tbody></table>
<p class="small muted">From the referring site, or a <code>?ref=</code> or <code>utm_source</code> tag on the link. Lesser-known sites are grouped, since referrers are easy to fake.</p>

${networksSection(data.networks, data.visits)}

<h2>Most-read pages</h2>
<table><thead><tr><th>Page</th><th class="num">Agents and bots</th><th class="num">People</th><th class="num">Unconfirmed</th></tr></thead><tbody>
${data.topPages.map((p) => `<tr><td><code>${escapeHtml(p.path)}</code></td><td class="num">${formatCount(p.agents)}</td><td class="num">${formatCount(p.people)}</td><td class="num">${formatCount(p.unconfirmed)}</td></tr>`).join('')}
</tbody></table>

${demoClicksSection(data.clicks, data.humanSessions.sessions, range.label)}

<h2>Pages AI couldn't read</h2>
${data.readinessIssues.length
    ? `<table><thead><tr><th>Page</th><th>Problem</th><th class="num">Times</th></tr></thead><tbody>${data.readinessIssues
      .map((r) => `<tr><td><code>${escapeHtml(r.path)}</code></td><td>${escapeHtml(issueLabel(r.issue))}</td><td class="num">${formatCount(r.count)}</td></tr>`).join('')}</tbody></table>`
    : '<p class="muted">None in this range: every page an AI fetcher asked for came back readable.</p>'}
${appsHtml}
${trialCta(links)}
`;

  return publicPage({
    title: 'Live data · FetchedBy',
    description: 'Live analytics for fetchedby.com: how much of its traffic is people, and how much is AI agents and bots.',
    current: '/demo',
    wide: true,
    links,
    head: `<style>${CHART_STYLES}${STACKED_STYLES}${PAGE_STYLES}${AD_INTRO_STYLES}${DEMO_CLICKS_STYLES}</style>${headTags}`,
    body: `${body}
<p class="small muted" style="margin-top:2.5rem">Updated every minute; last at ${data.generatedAt.slice(11, 16)} UTC. Visits by the site's operator aren't counted. Read how visitors are classified, and where that goes wrong, in <a href="/docs/how-it-works">the docs</a>.</p>
<script>${CHART_SCRIPT}</script>`,
  });
}
