import type { AiCheckReport } from './aiCheck.ts';
import type { PublicPageLinks } from './publicPage.ts';

export const NEXT_STEP_STYLES = `
.next-step { border: 1px solid var(--accent); border-radius: 6px; padding: .9rem 1.25rem; margin: -.25rem 0 1.5rem; }
.next-step ol.ladder { list-style: none; padding: 0; margin: 0 0 .75rem; }
.next-step ol.ladder li { padding: .35rem 0 .35rem 1.9rem; position: relative; }
.next-step ol.ladder li::before { position: absolute; left: 0; top: .3rem; width: 1.3rem; height: 1.3rem; border-radius: 50%; text-align: center; line-height: 1.3rem; font-weight: 700; font-size: .85rem; }
.next-step ol.ladder li.done::before { content: "✓"; color: #fff; background: #2e9e5b; }
.next-step ol.ladder li.open::before { content: "?"; color: var(--accent); border: 1px solid var(--accent); line-height: 1.2rem; }
.next-step ol.ladder span { display: block; font-size: .9rem; color: var(--ink-2); }
.next-step a.button { display: inline-block; margin: .25rem .5rem 0 0; padding: .5rem .9rem; border-radius: 6px; border: 1px solid var(--accent); text-decoration: none; font-weight: 600; }
.next-step a.button.primary { background: var(--accent); color: var(--page); }
`;

export function installButton(report: AiCheckReport, links: PublicPageLinks): string {
  if (report.browser.signals.builtWith === 'WordPress') return '<a class="button primary" href="/docs/wordpress">Get the WordPress plugin</a>';
  return links.trial ? '<a class="button primary" href="/try">Start a free 14-day trial</a>' : '';
}

// A passing site has nothing left to fix, so the box raises the next two questions the check can't answer
export function readableNextStep(report: AiCheckReport, links: PublicPageLinks): string {
  return `<div class="next-step"><ol class="ladder">
<li class="done"><strong>AI can read your site</strong><span>This check.</span></li>
<li class="open"><strong>How often does AI answer with your pages?</strong><span>Every time ChatGPT, Claude or Perplexity reads your site to answer someone, even when nobody clicks. Your analytics never see these.</span></li>
<li class="open"><strong>Are AI agents posing as visitors?</strong><span>Agents that browse like people and inflate your numbers.</span></li>
</ol>
<p class="small muted">Already using Cloudflare or Umami? They show bots and clicks. FetchedBy shows the AI answers that never sent a click.</p>
${installButton(report, links)}<a class="button" href="/demo">See it on live data</a></div>`;
}
