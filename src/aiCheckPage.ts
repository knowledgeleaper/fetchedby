import type { AiCheckReport } from './aiCheck.ts';
import type { AiCheckAdvice } from './aiCheckAdvice.ts';
import type { AiShieldAdvice } from './aiShieldAdvice.ts';
import { SHIELD_EXAMPLE, SHIELD_STYLES, shieldResult } from './aiShieldView.ts';
import type { CheckGoal } from './checkGoal.ts';
import { agentTable } from './aiCheckAgentTable.ts';
import { installButton, NEXT_STEP_STYLES, readableNextStep } from './aiCheckNextStep.ts';
import { SCORE_STYLES, scoreBreakdown, scoreDial } from './readinessScoreView.ts';
import { WATCH_FORM_STYLES, watchForm } from './checkWatchForm.ts';
import { type CheckPitch, EXAMPLE_RESULT, EXAMPLE_STYLES, pitchCopy } from './aiCheckPitch.ts';
import { escapeHtml, publicPage, type PublicPageLinks } from './publicPage.ts';

export const CHECK_PATH = '/check';

const STYLES = `
.check-form { display: flex; flex-wrap: wrap; gap: .5rem; margin: 1.25rem 0 .5rem; }
.check-form input { flex: 1 1 18rem; font: inherit; padding: .6rem .75rem; border: 1px solid var(--axis); border-radius: 6px; background: var(--surface); color: var(--ink); }
.check-form button { font: inherit; font-weight: 600; padding: .6rem 1.1rem; border-radius: 6px; border: 1px solid var(--accent); background: var(--accent); color: var(--page); cursor: pointer; }
.check-form button:disabled { opacity: .6; cursor: default; }
.check-form fieldset.goal { flex-basis: 100%; border: 0; padding: 0; margin: 0 0 .35rem; display: flex; flex-wrap: wrap; gap: .25rem 1.25rem; align-items: center; }
.check-form fieldset.goal legend { float: left; padding: 0; margin-right: .25rem; }
.check-form fieldset.goal label { cursor: pointer; }
.answer { border: 1px solid var(--rule); border-left-width: 5px; background: var(--surface); border-radius: 6px; padding: 1rem 1.25rem; margin: 1.5rem 0 1rem; }
.answer .call { font-size: 1.35rem; font-weight: 650; margin: 0 0 .25rem; }
.answer.good { border-left-color: #2e9e5b; } .answer.warn { border-left-color: #d9730d; } .answer.bad { border-left-color: #d1453b; }
ul.findings { list-style: none; padding: 0; margin: .75rem 0 0; }
ul.findings li { padding: .3rem 0 .3rem 1.6rem; position: relative; }
ul.findings li::before { position: absolute; left: 0; font-weight: 700; }
ul.findings li.good::before { content: "✓"; color: #2e9e5b; } ul.findings li.warn::before { content: "!"; color: #d9730d; }
ul.findings li.bad::before { content: "✕"; color: #d1453b; } ul.findings li.info::before { content: "i"; color: var(--ink-2); font-style: italic; }
th.group span { font-weight: 400; margin-left: .35rem; }
td.ok { color: #2e9e5b; } td.no { color: #d1453b; }
h2.aeo { font-size: 1rem; margin: 0 0 .25rem; } ul.findings.aeo { margin: 0 0 1.5rem; }
details.agents { margin: 0 0 1.5rem; } details.agents summary { cursor: pointer; color: var(--accent); margin-bottom: .75rem; }
.cta { border: 1px solid var(--rule); background: var(--surface); border-radius: 6px; padding: 1rem 1.25rem; margin: 2rem 0; }
.cta a.button { display: inline-block; margin: .5rem .5rem 0 0; padding: .5rem .9rem; border-radius: 6px; border: 1px solid var(--accent); text-decoration: none; font-weight: 600; }
.cta a.button.primary { background: var(--accent); color: var(--page); }
`;

const FORM_SCRIPT = `<script>document.querySelector('.check-form').addEventListener('submit',function(e){var b=e.target.querySelector('button');b.disabled=true;b.textContent='Checking… about 10 seconds';});</script>`;

const goalOption = (goal: CheckGoal, value: CheckGoal, label: string) =>
  `<label><input type="radio" name="goal" value="${value}"${goal === value ? ' checked' : ''}> ${label}</label>`;

const form = (value: string, goal: CheckGoal) => `<form class="check-form" method="get" action="${CHECK_PATH}">
<fieldset class="goal"><legend class="small muted">I want to</legend>${goalOption(goal, 'in', 'help AI find my site')}${goalOption(goal, 'out', 'keep AI out')}</fieldset>
<input name="url" type="text" inputmode="url" autocomplete="url" placeholder="yoursite.com" value="${escapeHtml(value)}" required aria-label="Your site's address">
<button type="submit">Check my site</button>
</form>`;

const aeoSection = (aeo: AiCheckAdvice['aeo']) => aeo.length ? `<h2 class="aeo">AEO basics</h2><ul class="findings aeo">${aeo.map((f) => `<li class="${f.tone}">${escapeHtml(f.text)}</li>`).join('')}</ul>` : '';

function cta(report: AiCheckReport, links: PublicPageLinks): string {
  const install = installButton(report, links);
  return `<div class="cta"><strong>This shows whether AI <em>can</em> read your site. FetchedBy shows which AI actually does.</strong>
<p>It counts ChatGPT, Claude, Perplexity and other AI visits next to your human visitors, including the AI fetchers that never run JavaScript and that other analytics miss. Open source, or hosted with a free plan.</p>
${install}<a class="button" href="/demo">See it on live data</a></div>`;
}

export type CheckResult = { report: AiCheckReport; advice: AiCheckAdvice } | { report: AiCheckReport; shield: AiShieldAdvice } | { error: string };

function readinessResult(report: AiCheckReport, advice: AiCheckAdvice, links: PublicPageLinks, afterAnswer: string): string {
  return `<div class="answer ${advice.tone === 'info' ? 'warn' : advice.tone}">${scoreDial(advice.readiness)}<p class="call">${escapeHtml(advice.headline)}</p><p class="muted small">${escapeHtml(report.url)}</p>
<ul class="findings">${advice.findings.map((f) => `<li class="${f.tone}">${escapeHtml(f.text)}</li>`).join('')}</ul>${scoreBreakdown(advice.readiness)}</div>
${afterAnswer}${advice.tone === 'good' ? readableNextStep(report, links) : ''}${aeoSection(advice.aeo)}${advice.tone === 'good' ? agentTable(report) : agentTable(report) + cta(report, links)}`;
}

function resultHtml(result: CheckResult, links: PublicPageLinks, goal: CheckGoal, watchable: boolean): string {
  if ('error' in result) return `<div class="answer bad"><p class="call">${escapeHtml(result.error)}</p></div>`;
  const watch = watchable ? watchForm(result.report.url, goal) : '';
  return 'shield' in result ? shieldResult(result.report, result.shield, links, watch) : readinessResult(result.report, result.advice, links, watch);
}

const META = {
  in: { title: 'Can ChatGPT read your site? Free AI access check | FetchedBy', description: 'Free check: see whether ChatGPT, Claude, Perplexity and AI search can read your site, and what robots.txt and your firewall let through.' },
  out: { title: 'Block AI crawlers: free check of robots.txt, firewall and opt-out tags | FetchedBy', description: 'Free check: see which AI crawlers and agents can still read your site, whether your firewall stops them, and the robots.txt lines to add.' },
};

export function renderAiCheckPage(links: PublicPageLinks, headTags: string, input = '', result?: CheckResult, pitch: CheckPitch = 'question', goal: CheckGoal = 'in', watchable = false): string {
  const copy = pitchCopy(pitch);
  const example = goal === 'out' ? SHIELD_EXAMPLE : EXAMPLE_RESULT;
  const body = `<h1>${copy.headline}</h1>
<p class="lede">${copy.lede}</p>
${form(input, goal)}${result ? resultHtml(result, links, goal, watchable) : example}`;
  const head = (input ? '<meta name="robots" content="noindex">' : '') + `<style>${STYLES}${EXAMPLE_STYLES}${NEXT_STEP_STYLES}${SCORE_STYLES}${SHIELD_STYLES}${WATCH_FORM_STYLES}</style>` + headTags;
  return publicPage({ ...META[goal], current: CHECK_PATH, body: body + FORM_SCRIPT, head, links });
}
