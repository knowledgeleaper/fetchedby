import { escapeHtml, formatCount, publicPage, type PublicPageLinks } from './publicPage.ts';
import type { CommissionTotals, MonthLine } from './referralCommissions.ts';
import type { Referrer } from './referrers.ts';

export interface ReferrerStats { referrer: Referrer; link: string; clicks: number; accounts: number; paying: number; totals: CommissionTotals; months: MonthLine[]; owedBack: number }

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

export function renderReferrerStats(s: ReferrerStats, links: PublicPageLinks): string {
  const rows = s.months.map((m) => `<tr><td>${escapeHtml(m.month)}</td><td class="num">${formatCount(m.payments)}</td><td class="num">${usd(m.grossCents)}</td>
<td class="num">${usd(m.feeCents)}</td><td class="num">${usd(m.earnedCents)}</td><td class="num">${usd(m.owedCents)}</td></tr>`).join('');
  const body = `<h1>Referrals for ${escapeHtml(s.referrer.name)}</h1>
<p class="lede">Your link: <a href="${escapeHtml(s.link)}">${escapeHtml(s.link)}</a></p>
<p>Anyone who signs up within 90 days of clicking it, or types the code <code>${escapeHtml(s.referrer.code)}</code>, is yours. You earn 30% of what they pay, after card fees, for 12 months from their first payment, renewals included.</p>
<div class="stats">
  <div><span>Clicks</span><strong>${formatCount(s.clicks)}</strong></div>
  <div><span>Sign-ups</span><strong>${formatCount(s.accounts)}</strong><small>trials included</small></div>
  <div><span>Paying customers</span><strong>${formatCount(s.paying)}</strong></div>
  <div><span>Earned</span><strong>${usd(s.totals.earnedCents)}</strong></div>
  <div><span>Owed to you</span><strong>${usd(s.totals.owedCents - s.owedBack)}</strong><small>${usd(s.totals.paidCents)} paid so far</small></div>
</div>
<h2>By month</h2>
${rows ? `<table><thead><tr><th>Month</th><th class="num">Payments</th><th class="num">Paid by customers</th><th class="num">Card fees</th><th class="num">Your 30%</th><th class="num">Not yet paid</th></tr></thead><tbody>${rows}</tbody></table>`
    : '<p class="muted">No payments yet. Sign-ups show above as soon as they happen; commission starts with their first payment.</p>'}
${s.owedBack ? `<p class="small muted">${usd(s.owedBack)} of commission already paid was later refunded to a customer, and is taken off what's owed.</p>` : ''}
<p class="small muted">Keep this page's address private: anyone with it can see these numbers. Questions: ${links.contactEmail ? `<!--email_off--><a href="mailto:${escapeHtml(links.contactEmail)}">${escapeHtml(links.contactEmail)}</a><!--/email_off-->` : 'reply to the email this link came in'}.</p>`;
  return publicPage({
    title: 'Your referrals · FetchedBy', description: 'Referral statistics', current: '', links,
    head: '<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><style>.stats{display:flex;flex-wrap:wrap;gap:1.5rem 2.5rem;margin:1.5rem 0}.stats div{display:flex;flex-direction:column}.stats span,.stats small{color:var(--ink-2);font-size:.85rem}.stats strong{font-size:1.4rem}</style>',
    body,
  });
}
