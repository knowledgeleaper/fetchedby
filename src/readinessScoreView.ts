import type { ReadinessScore } from './readinessScore.ts';

export const SCORE_STYLES = `
.readiness { display: flex; align-items: center; gap: 1rem; margin: 0 0 .9rem; }
.readiness .dial { flex: none; width: 4.6rem; height: 4.6rem; border-radius: 50%; display: grid; place-items: center; border: 4px solid; line-height: 1; text-align: center; }
.readiness .dial strong { font-size: 1.9rem; font-weight: 700; } .readiness .dial span { font-size: .8rem; color: var(--ink-2); }
.readiness.high .dial { border-color: #2e9e5b; } .readiness.mid .dial { border-color: #d9730d; } .readiness.low .dial { border-color: #d1453b; }
.readiness .what { font-size: .8rem; text-transform: uppercase; letter-spacing: .06em; color: var(--ink-2); margin: 0; }
dl.parts { display: grid; grid-template-columns: 1fr max-content; gap: .15rem 1rem; margin: .9rem 0 0; padding-top: .7rem; border-top: 1px solid var(--rule); font-size: .9rem; }
dl.parts dt { color: var(--ink-2); } dl.parts dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
`;

const band = (score: number) => (score >= 8 ? 'high' : score >= 5 ? 'mid' : 'low');
export const points = (n: number) => (Number.isInteger(n) ? String(n) : `${Math.floor(n) || ''}½`);

export function scoreDial(r: ReadinessScore, label = 'AI readiness'): string {
  return `<div class="readiness ${band(r.score)}"><div class="dial" role="img" aria-label="${label} ${r.score} out of 10"><div><strong>${points(r.score)}</strong><span>/10</span></div></div><p class="what">${label}</p></div>`;
}

export function scoreBreakdown(r: ReadinessScore): string {
  return `<dl class="parts">${r.parts.map((p) => `<dt>${p.label}</dt><dd>${points(p.got)}/${p.max}</dd>`).join('')}</dl>`;
}
