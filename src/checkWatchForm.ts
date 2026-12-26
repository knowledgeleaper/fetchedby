import type { CheckGoal } from './checkGoal.ts';
import { escapeHtml } from './publicPage.ts';

export const WATCH_FORM_STYLES = `
.watch { margin: 1.5rem 0 2rem; padding: 1.1rem 1.25rem; background: var(--night); color: #f4f5ee; border-radius: 12px; }
.watch p { margin: 0 0 .65rem; }
.watch strong { color: #fff; }
.watch form { display: flex; flex-wrap: wrap; gap: .5rem; }
.watch input[type="email"]:not(#_) { flex: 1 1 16rem; border-color: #fff; }
.watch button:not(#_) { background: var(--lime); color: #0d0f0c; border: 2px solid var(--lime); border-radius: 8px; font-weight: 750; padding: .6rem 1.15rem; cursor: pointer; }
.watch .small { color: rgba(244,245,238,.65); margin: .6rem 0 0; }
`;

export function watchForm(url: string, goal: CheckGoal): string {
  return `<div class="watch"><p><strong>Email me this report</strong>, and again whenever the score changes.</p>
<form method="post" action="/check/watch">
<input type="hidden" name="url" value="${escapeHtml(url)}"><input type="hidden" name="goal" value="${goal}">
<input type="email" name="email" required autocomplete="email" placeholder="you@yoursite.com" aria-label="Your email">
<button type="submit">Email me</button>
</form>
<p class="small">We check again every week and email only when something changes. One click to stop.</p></div>`;
}
