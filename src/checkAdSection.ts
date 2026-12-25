import type { AdCampaign, AdShowcase } from './adShowcase.ts';
import { rankedBars, tableView } from './demoCharts.ts';
import { escapeHtml, formatCount } from './publicPage.ts';

const startDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

// How one check-driven ad is introduced on /demo: its anchor, heading, and the sentence saying where it lands
export interface CheckAdCopy { id: string; heading: string; lands: string }

export function checkAdSection(s: AdShowcase, ad: AdCampaign, copy: CheckAdCopy): string {
  if (!s.clicks) return '';
  const network = escapeHtml(ad.network);
  const rows = [
    { label: 'Left within 3 seconds', value: s.leftQuickly, agent: false },
    { label: "Stayed, but didn't run a check", value: s.stayedIdle + s.read - s.ranCheck, agent: false },
    { label: 'Never ran the page script', detail: 'Could be a person blocking scripts, or a bot', value: s.noScript, agent: false, unconfirmed: true },
    { label: 'Ran a check', value: s.ranCheck, agent: false },
  ];
  return `<section id="${copy.id}">
<h2>${copy.heading}</h2>
<p>${copy.lands.replace('{network}', network)} Here is every click since ${startDate(ad.since)}, sorted by the same rules.</p>
<p class="hero">${formatCount(s.ranCheck)} of ${formatCount(s.clicks)}</p>
<p class="muted">ad clicks ran a check on their own site. ${formatCount(s.trialPage)} went on to the free-trial page.</p>
${rankedBars(rows, s.clicks)}
${tableView(`${copy.heading}: clicks`, ['What happened', 'Clicks'], rows.map((r) => [r.label, r.value]))}
${s.byAd.length > 1 ? `<table><thead><tr><th>Ad</th><th class="num">Clicks</th><th class="num">Ran a check</th><th class="num">Went to the trial page</th></tr></thead><tbody>
${s.byAd.map((r) => `<tr><td>${escapeHtml(r.ad)}</td><td class="num">${formatCount(r.clicks)}</td><td class="num">${formatCount(r.ranCheck)}</td><td class="num">${formatCount(r.trialPage)}</td></tr>`).join('')}
</tbody></table>` : ''}
<p class="small muted">Not counted as clicks: ${formatCount(s.automated)} visits from bots and automated browsers, mostly ${network} checking the ad and its link.</p>
</section>`;
}
