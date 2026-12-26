import { type AiCheckReport, runAiCheck } from './aiCheck.ts';
import { aiCheckAdvice } from './aiCheckAdvice.ts';
import type { CheckResult } from './aiCheckPage.ts';
import { aiShieldAdvice } from './aiShieldAdvice.ts';
import type { CheckGoal } from './checkGoal.ts';
import type { PageFetcher } from './safeFetch.ts';

export type CheckVerdict = Exclude<CheckResult, { error: string }>;
export interface CheckSummary { tone: string; score: number; headline: string; findings: { tone: string; text: string }[] }

export function adviceFor(report: AiCheckReport, goal: CheckGoal): CheckVerdict {
  return goal === 'out' ? { report, shield: aiShieldAdvice(report) } : { report, advice: aiCheckAdvice(report) };
}

export const scored = (r: CheckVerdict) => ('shield' in r ? { tone: r.shield.tone, score: r.shield.shield.score } : { tone: r.advice.tone, score: r.advice.readiness.score });

export function summarize(r: CheckVerdict): CheckSummary {
  const advice = 'shield' in r ? r.shield : r.advice;
  return { ...scored(r), headline: advice.headline, findings: advice.findings };
}

export async function checkSummary(url: URL, goal: CheckGoal, fetchPage: PageFetcher): Promise<CheckSummary> {
  return summarize(adviceFor(await runAiCheck(url, fetchPage), goal));
}
