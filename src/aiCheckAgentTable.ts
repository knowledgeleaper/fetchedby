import type { AgentResult, AiCheckReport } from './aiCheck.ts';
import { fetchBlocked } from './aiCheckAdvice.ts';
import { type AgentPurpose, PURPOSE_LABELS } from './aiCheckAgents.ts';
import { escapeHtml } from './publicPage.ts';

// Which outcome counts as the good one depends on whether the owner wants AI in or out
export type Verdict = (gotThrough: boolean) => 'ok' | 'no';
export const wantIn: Verdict = (through) => (through ? 'ok' : 'no');
export const wantOut: Verdict = (through) => (through ? 'no' : 'ok');

function fetchCell(r: AgentResult, verdict: Verdict): string {
  if (!r.fetch) return '<td class="muted">Not tested</td>';
  if (!fetchBlocked(r)) return `<td class="${verdict(true)}">Got the page (${r.fetch.status})</td>`;
  const why = r.fetch.challenge ? 'bot challenge' : r.fetch.error ?? String(r.fetch.status);
  return `<td class="${verdict(false)}">Turned away (${escapeHtml(why)})</td>`;
}

export function agentTable(report: AiCheckReport, verdict: Verdict = wantIn): string {
  const purposes: AgentPurpose[] = ['answers', 'search', 'training'];
  const rows = purposes.map((p) => {
    const group = report.agents.filter((r) => r.agent.purpose === p);
    return `<tr><th class="group" colspan="4">${PURPOSE_LABELS[p].title}<span class="muted small">${PURPOSE_LABELS[p].detail}</span></th></tr>` +
      group.map((r) => `<tr><td>${escapeHtml(r.agent.token)}</td><td class="muted">${escapeHtml(r.agent.operator)}</td>` +
        `<td class="${verdict(r.robotsAllowed)}">${r.robotsAllowed ? 'Allowed' : 'Blocked'}${r.robotsNamed ? ' <span class="muted small">(named)</span>' : ''}</td>${fetchCell(r, verdict)}</tr>`).join('');
  }).join('');
  return `<details class="agents"><summary>Show all ${report.agents.length} AI agents we tested</summary><table><thead><tr><th>Agent</th><th>Company</th><th>robots.txt</th><th>Test fetch</th></tr></thead><tbody>${rows}</tbody></table>
<p class="small muted">${report.robotsFound ? 'robots.txt rules are read exactly as the agents read them.' : 'No robots.txt was found, so every agent is allowed.'} “Named” means robots.txt has rules for that agent by name. Google-Extended, Applebot-Extended and CCBot are checked against robots.txt only. Checked ${escapeHtml(report.checkedAt.slice(0, 16).replace('T', ' '))} UTC.</p></details>`;
}
