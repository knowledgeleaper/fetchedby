import type { AiCheckReport } from './aiCheck.ts';
import type { Finding } from './aiCheckAdvice.ts';
import { agentTable, wantOut } from './aiCheckAgentTable.ts';
import { installButton } from './aiCheckNextStep.ts';
import type { AiShieldAdvice } from './aiShieldAdvice.ts';
import { escapeHtml, type PublicPageLinks } from './publicPage.ts';
import { scoreBreakdown, scoreDial } from './readinessScoreView.ts';

export const SHIELD_LABEL = 'AI kept out';

export const SHIELD_STYLES = `
pre.robots-add { background: var(--surface); border: 1px solid var(--rule); border-radius: 6px; padding: .75rem 1rem; overflow-x: auto; font-size: .9rem; margin: .25rem 0 1.5rem; }
h2.shield { font-size: 1rem; margin: 0 0 .25rem; }
`;

const list = (fs: Finding[], extra = '') => `<ul class="findings${extra}">${fs.map((f) => `<li class="${f.tone}">${escapeHtml(f.text)}</li>`).join('')}</ul>`;

function robotsSection(addition: string | null): string {
  if (!addition) return '';
  const both = addition.includes('# AI training') && addition.includes('# AI answers');
  const how = both ? 'Copy the first group to keep your pages out of AI training; add the second only if you also want out of AI answers and search.' : 'These are the AI agents your robots.txt still lets in.';
  return `<h2 class="shield">Add this to robots.txt</h2><p class="small muted">${how} Crawlers that respect robots.txt will stay away; for the rest you need your firewall.</p><pre class="robots-add">${escapeHtml(addition)}</pre>`;
}

function cta(report: AiCheckReport, links: PublicPageLinks): string {
  return `<div class="cta"><strong>robots.txt and opt-out tags are requests. FetchedBy shows who came in anyway.</strong>
<p>It records every AI crawler and agent that reads your pages, including the ones that ignore robots.txt or pose as people, next to your real visitors. Open source, or hosted with a free plan.</p>
${installButton(report, links)}<a class="button" href="/demo">See it on live data</a></div>`;
}

export function shieldResult(report: AiCheckReport, advice: AiShieldAdvice, links: PublicPageLinks, afterAnswer = ''): string {
  return `<div class="answer ${advice.tone === 'info' ? 'warn' : advice.tone}">${scoreDial(advice.shield, SHIELD_LABEL)}<p class="call">${escapeHtml(advice.headline)}</p><p class="muted small">${escapeHtml(report.url)}</p>
${list(advice.findings)}${scoreBreakdown(advice.shield)}</div>
${afterAnswer}<h2 class="shield">Opt-out tags</h2>${list(advice.signals, ' aeo')}${robotsSection(advice.robotsAddition)}${agentTable(report, wantOut)}${cta(report, links)}`;
}

// A made-up result, shown before the first check so visitors know what they'll get
export const SHIELD_EXAMPLE = `<div class="example" aria-label="Example result"><p class="label">Example result</p>
<div class="answer warn"><div class="readiness mid"><div class="dial" role="img" aria-label="${SHIELD_LABEL} 5 out of 10"><div><strong>5</strong><span>/10</span></div></div><p class="what">${SHIELD_LABEL}</p></div><p class="call">Partly: robots.txt says no, but GPTBot still got the page.</p><p class="muted small">https://yourblog.com/</p>
<div class="rows"><span>GPTBot</span><span class="no">✕ Told to stay out, got the page anyway</span><span>ClaudeBot</span><span class="ok">✓ Turned away</span>
<span>CCBot</span><span class="no">✕ Not named in robots.txt</span><span>noai tag</span><span class="no">✕ Missing</span></div>
<p class="small muted" style="margin:.6rem 0 0">Plus AI answers and search, the text-and-data-mining reservation, and the lines to add to robots.txt.</p></div></div>`;
