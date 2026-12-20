import type { AdCampaign, AdShowcase } from './adShowcase.ts';
import { escapeHtml, formatCount, type PublicPageLinks } from './publicPage.ts';

export const AD_INTRO_STYLES = `
.ad-intro { margin: 0 0 2.5rem; }
.ad-intro .eyebrow { margin: 0 0 .5rem; font-size: .9rem; color: var(--ink-2); }
.ad-intro h1 { margin-top: 0; }
.ad-intro .actions { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1rem; margin-top: 1.25rem; }
.ad-intro a.button { font-weight:600; padding:.6rem 1.2rem; border-radius:4px; background:var(--accent); color:var(--page); text-decoration:none; white-space:nowrap; }
`;

// What someone arriving from the ad sees before anything else: the one number, and the way to get it for their own site
export function adLandingIntro(s: AdShowcase, ad: AdCampaign, links: PublicPageLinks): string {
  if (!s.clicks) return '';
  const network = escapeHtml(ad.network);
  return `<section class="ad-intro">
<p class="eyebrow">You came from FetchedBy's ${network} ad. Here is what happened to everyone who clicked one.</p>
<h1>${formatCount(s.clicks)} clicks on our ${network} ads. ${formatCount(s.read)} ${s.read === 1 ? 'was a person' : 'were people'} who read the page.</h1>
<p class="lede">Ad dashboards and analytics count every click as a visitor. FetchedBy shows which clicks were people who read, which left within seconds, and which weren't people at all. On your own site it takes one script tag.</p>
<p class="actions">${links.trial ? '<a class="button" href="/try">See this for your own site</a><span class="small muted">Free for 14 days, no card.</span>' : ''}<a href="#ad-live">How we counted ↓</a></p>
</section>`;
}
