import type { DatabaseSync } from 'node:sqlite';
import { connectedApps } from './appReport.ts';
import { escapeHtml, formatCount } from './publicPage.ts';

// Public view: counts for every app, but names only for apps an account holder approved and then used
export function appsSection(db: DatabaseSync, windowHours: number, rangeLabel: string): string {
  const apps = connectedApps(db, windowHours);
  if (!apps.length) return '';
  const connected = apps.filter((a) => a.stage === 'connected' || a.stage === 'in_use').length;
  const used = apps.filter((a) => a.toolCalls > 0).sort((a, b) => b.toolCalls - a.toolCalls);
  const table = used.length
    ? `<table><thead><tr><th>App</th><th>Returns to</th><th class="num">Tool calls</th><th>Most used</th></tr></thead><tbody>
${used.map((a) => `<tr><td>${escapeHtml(a.name)}</td><td><code>${escapeHtml(a.host)}</code></td><td class="num">${formatCount(a.toolCalls)}</td><td>${a.topTools.map((t) => `<code>${escapeHtml(t.tool)}</code>`).join(', ')}</td></tr>`).join('')}
</tbody></table>`
    : `<p class="muted">No app has called a tool in the ${escapeHtml(rangeLabel.toLowerCase())}.</p>`;
  return `<h2>Apps using the MCP server</h2>
<p>${formatCount(apps.length)} ${apps.length === 1 ? 'app has' : 'apps have'} registered with FetchedBy's <a href="/docs/mcp-and-api">MCP server</a>, and ${formatCount(connected)} finished connecting to an account. Most of the rest are directories checking that the server answers.</p>
${table}`;
}
