import type { Clickable } from './clickables.ts';
import { escapeHtml, formatCount } from './publicPage.ts';

export const DEMO_CLICKS_STYLES = `
.clicks{display:grid;gap:.4rem;margin:.75rem 0}
.clicks details{border:1px solid var(--rule);border-radius:8px;background:var(--surface)}
.clicks summary{display:grid;grid-template-columns:minmax(0,1.3fr) minmax(0,1fr) auto auto;gap:.75rem;align-items:center;padding:.55rem .8rem;cursor:pointer;list-style:none}
.clicks summary::-webkit-details-marker{display:none}
.clicks .what b{display:block}
.clicks .what small,.clicks .where{color:var(--ink-2);font-size:.85rem;overflow-wrap:anywhere}
.clicks .n{font-variant-numeric:tabular-nums;white-space:nowrap}
.clicks .track{border:1px solid var(--rule);border-radius:6px;padding:.2rem .6rem;font-size:.85rem;white-space:nowrap}
.clicks details[open] .track{background:var(--ink);color:var(--page)}
.clicks .rule{border-top:1px solid var(--rule);padding:.7rem .9rem;display:grid;gap:.35rem}
.clicks .rule code{font-size:.85rem}
@media (max-width:640px){.clicks summary{grid-template-columns:minmax(0,1fr) auto}.clicks .where,.clicks .n{display:none}}
`;

const pct = (part: number, whole: number) => {
  if (!whole || !part) return '0%';
  const p = (100 * part) / whole;
  return p < 1 ? 'under 1%' : `${Math.round(p)}%`;
};

function ruleBox(c: Clickable, sessions: number, rangeLabel: string): string {
  const parts = [c.text ? `text “${escapeHtml(c.text)}”` : '', c.selector ? `element <code>${escapeHtml(c.selector)}</code>` : '', `on <code>${escapeHtml(c.page)}</code>`].filter(Boolean);
  return `<div class="rule">
<div><b>The rule it would make:</b> count ${c.kind === 'submit' ? 'form sends' : 'clicks'} with ${parts.join(', ')}.</div>
<div><b>What it would have counted</b> in the ${escapeHtml(rangeLabel.toLowerCase())}: ${formatCount(c.peopleSessions)} ${c.peopleSessions === 1 ? 'person' : 'people'}, ${pct(c.peopleSessions, sessions)} of people's visits${c.agents ? `, plus ${formatCount(c.agents)} by agents, counted apart` : ''}.</div>
<div class="muted small">On your own site this is two clicks in the dashboard, or one sentence to Claude or ChatGPT. Rules count past visits too and need no change to your site, and one can become the goal your Reddit or Meta ads are told about.</div>
</div>`;
}

export function demoClicksSection(clicks: Clickable[], sessions: number, rangeLabel: string): string {
  if (!clicks.length) return '';
  const rows = clicks.map((c) => `<details>
<summary><span class="what"><b>${escapeHtml(c.text || '(no text)')}</b>${c.target ? `<small>→ ${escapeHtml(c.target)}</small>` : ''}</span><span class="where">${escapeHtml(c.page)}</span><span class="n">${formatCount(c.peopleSessions)} ${c.peopleSessions === 1 ? 'person' : 'people'}</span><span class="track">Track this</span></summary>
${ruleBox(c, sessions, rangeLabel)}
</details>`).join('');
  return `<h2>What people click</h2>
<p class="muted">Everything clickable is recorded, without the page's code changing. Pick one to see the tracking rule it would make. Typed text is never recorded, and emails and long numbers in button text are masked.</p>
<div class="clicks">${rows}</div>`;
}
