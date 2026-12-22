import type { AiCheckReport } from './aiCheck.ts';
import type { PublicPageLinks } from './publicPage.ts';

export const NEXT_STEP_STYLES = `
.next-step { border: 1px solid var(--accent); border-radius: 6px; padding: .9rem 1.25rem; margin: -.25rem 0 1.5rem; }
.next-step p { margin: 0 0 .25rem; }
.next-step a.button { display: inline-block; margin: .5rem .5rem 0 0; padding: .5rem .9rem; border-radius: 6px; border: 1px solid var(--accent); text-decoration: none; font-weight: 600; }
.next-step a.button.primary { background: var(--accent); color: var(--page); }
`;

export function installButton(report: AiCheckReport, links: PublicPageLinks): string {
  if (report.browser.signals.builtWith === 'WordPress') return '<a class="button primary" href="/docs/wordpress">Get the WordPress plugin</a>';
  return links.trial ? '<a class="button primary" href="/try">Start a free 14-day trial</a>' : '';
}

// A passing site has nothing to fix, so the next question has to come straight after the answer, before the table
export function readableNextStep(report: AiCheckReport, links: PublicPageLinks): string {
  return `<div class="next-step"><p><strong>AI can read your site. Next question: which assistants actually visit it?</strong></p>
<p class="small">FetchedBy counts ChatGPT, Claude, Perplexity and other AI visits next to your human visitors, including the AI fetchers other analytics miss.</p>
${installButton(report, links)}<a class="button" href="/demo">See it on live data</a></div>`;
}
