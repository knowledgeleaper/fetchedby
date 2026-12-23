import { FUNNEL_STAGES, type FunnelRow, type FunnelStage } from './mcpFunnel.ts';
import { escapeHtml, formatCount, publicPage, type PublicPageLinks } from './publicPage.ts';

export const MCP_ANALYTICS_PATH = '/mcp-analytics';

export type WaitlistState = 'open' | 'joined' | 'invalid' | 'busy';

const STAGE_HEADINGS: Record<FunnelStage, string> = {
  tried: 'Tried to connect',
  approval: 'Reached the approval screen',
  approved: 'Approved',
  in_use: 'Used a tool',
};

const STYLES = `
.waitlist { border: 1px solid var(--accent); border-radius: 6px; padding: 1rem 1.25rem; margin: 2rem 0; background: var(--surface); }
.waitlist label { display: block; font-weight: 600; margin: .75rem 0 .25rem; }
.waitlist input, .waitlist textarea { width: 100%; box-sizing: border-box; font: inherit; padding: .55rem .7rem; border: 1px solid var(--axis); border-radius: 6px; background: var(--page); color: var(--ink); }
.waitlist button { margin-top: 1rem; font: inherit; font-weight: 600; padding: .6rem 1.1rem; border-radius: 6px; border: 1px solid var(--accent); background: var(--accent); color: var(--page); cursor: pointer; }
.waitlist .trap { position: absolute; left: -9999px; }
.notice { border-left: 5px solid #2e9e5b; background: var(--surface); padding: .75rem 1rem; border-radius: 6px; }
.notice.bad { border-left-color: #d1453b; }
td.num, th.num { text-align: right; }
`;

function funnelTable(rows: FunnelRow[]): string {
  if (!rows.length) return '<p class="muted">No connection attempts in the last 30 days.</p>';
  const head = `<tr><th>App</th>${FUNNEL_STAGES.map((s) => `<th class="num">${STAGE_HEADINGS[s]}</th>`).join('')}</tr>`;
  const body = rows.map((r) => `<tr><td>${escapeHtml(r.app)}</td>${FUNNEL_STAGES.map((s) => `<td class="num">${formatCount(r.reached[s])}</td>`).join('')}</tr>`).join('');
  return `<table><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

function dropOff(rows: FunnelRow[]): string {
  const total = (s: FunnelStage) => rows.reduce((sum, r) => sum + r.reached[s], 0);
  const tried = total('tried');
  if (!tried) return '';
  const stalled = total('approval') - total('approved');
  return `<p><strong>${formatCount(tried)} connection attempts, ${formatCount(total('in_use'))} that went on to use a tool.</strong> ${stalled ? `${formatCount(stalled)} reached the approval screen and stopped there. ` : ''}Without this table we'd have known none of it: MCP hosts don't tell the server's owner when a connection fails.</p>`;
}

const NOTICES: Record<Exclude<WaitlistState, 'open'>, string> = {
  joined: '<p class="notice"><strong>You\'re on the list.</strong> We\'ll email you when early access opens. Reply to that email any time to tell us more about your server.</p>',
  invalid: '<p class="notice bad">That email address doesn\'t look right. Please try again.</p>',
  busy: '<p class="notice bad">Too many sign-ups from your network just now. Try again in a minute.</p>',
};

const form = `<form class="waitlist" method="post" action="${MCP_ANALYTICS_PATH}">
<strong>Join the waitlist for early access</strong>
<label for="wl-email">Work email</label><input id="wl-email" name="email" type="email" autocomplete="email" required>
<label for="wl-server">Your MCP server's address <span class="muted small">(optional)</span></label><input id="wl-server" name="server" type="text" inputmode="url" placeholder="https://example.com/mcp">
<label for="wl-note">What do you most want to know about it? <span class="muted small">(optional)</span></label><textarea id="wl-note" name="note" rows="3" maxlength="1000"></textarea>
<input class="trap" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<button type="submit">Join the waitlist</button>
<p class="small muted">We use your email only to tell you about MCP analytics. <a href="/privacy">Privacy</a></p>
</form>`;

export function renderMcpAnalyticsPage(rows: FunnelRow[], state: WaitlistState, links: PublicPageLinks, headTags: string): string {
  const body = `<h1>Which AI apps use your MCP server?</h1>
<p class="lede">You shipped an MCP connector. Claude, ChatGPT, Glean, Cursor and home-made agents register with it, and most never get past the approval screen. You can't see where they stop. FetchedBy for MCP shows every app that connects, how far it gets, and which tools it calls.</p>
${state === 'open' ? '' : NOTICES[state]}
<h2>Our own connector, live</h2>
<p class="muted small">FetchedBy's MCP server at fetchedby.com/mcp over the last 30 days. Each row counts connection attempts; an app that registers twice in a row counts once.</p>
${funnelTable(rows)}
${dropOff(rows)}
<h2>What you'd see for yours</h2>
<ul>
<li><strong>Every app that registers:</strong> its name, and the network it came from (a person's laptop, Google Cloud, AWS).</li>
<li><strong>Where each one stops:</strong> registered, reached sign-in, approved, connected, used a tool. The approval screen is where most are lost.</li>
<li><strong>Which tools get called,</strong> how often, by which app and for which of your customers.</li>
<li><strong>A weekly email,</strong> and the same numbers through FetchedBy's own MCP server, so you can ask Claude about your connector.</li>
</ul>
<p>It will work either as a few lines of middleware in your server (nothing passes through us) or as a hosted proxy in front of it. Tell us which suits you.</p>
${state === 'joined' ? '' : form}
<p class="muted small">FetchedBy already does this for websites: <a href="/demo">see which AI visits fetchedby.com</a>.</p>`;
  return publicPage({
    title: 'MCP server analytics: which AI apps connect and where they drop off | FetchedBy',
    description: 'See every AI app that connects to your MCP server, how far it gets through sign-in and approval, and which tools it calls. Join the waitlist.',
    current: MCP_ANALYTICS_PATH, body, links, head: `<style>${STYLES}</style>${headTags}`,
  });
}
