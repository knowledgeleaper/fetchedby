import type { AdCampaign, AdShowcase } from './adShowcase.ts';
import { rankedBars, tableView } from './demoCharts.ts';
import { escapeHtml, formatCount } from './publicPage.ts';

const startDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });

export function adShowcaseSection(s: AdShowcase, ad: AdCampaign, fromAd: boolean): string {
  const network = escapeHtml(ad.network);
  if (!s.clicks) return '';
  const rows = [
    { label: 'Left within 3 seconds', value: s.leftQuickly, agent: false },
    { label: 'Stayed, but never scrolled or clicked', value: s.stayedIdle, agent: false },
    { label: 'Never ran the page script', detail: 'Could be a person blocking scripts, or a bot', value: s.noScript, agent: false, unconfirmed: true },
    { label: 'Read the page', detail: 'Scrolled and stayed 10 seconds or more, clicked something, or opened another page', value: s.read, agent: false },
  ];
  return `<section id="ad-live">
<h2>This page's ${network} ad, live</h2>
<p>FetchedBy is running a small ${network} ad test. Here is every click it has brought since ${startDate(ad.since)}, sorted by the same rules FetchedBy uses for its customers' sites.${fromAd ? ' If you came from the ad, your visit is in here: it lands in its row about a minute after you leave.' : ''}</p>
${fromAd
    ? `<p class="muted">${formatCount(s.trialPage)} of the ${formatCount(s.clicks)} went on to the free-trial page.</p>`
    : `<p class="hero">${formatCount(s.read)} of ${formatCount(s.clicks)}</p>
<p class="muted">ad clicks were people who read the page. ${formatCount(s.trialPage)} went on to the free-trial page.</p>`}
${rankedBars(rows, s.clicks)}
${tableView('Ad clicks', ['What happened', 'Clicks'], rows.map((r) => [r.label, r.value]))}
${s.byAd.length > 1 ? `<table><thead><tr><th>Ad</th><th class="num">Clicks</th><th class="num">Read the page</th><th class="num">Went to the trial page</th></tr></thead><tbody>
${s.byAd.map((r) => `<tr><td>${escapeHtml(r.ad)}</td><td class="num">${formatCount(r.clicks)}</td><td class="num">${formatCount(r.read)}</td><td class="num">${formatCount(r.trialPage)}</td></tr>`).join('')}
</tbody></table>` : ''}
<p class="small muted">Not counted as clicks: ${formatCount(s.automated)} visits from bots and automated browsers, mostly ${network} checking the ad and its link.</p>
</section>`;
}
