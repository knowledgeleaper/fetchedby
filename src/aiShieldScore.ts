import type { AgentResult } from './aiCheck.ts';
import { fetchBlocked } from './aiCheckAdvice.ts';
import type { ReadinessScore, ScorePart } from './readinessScore.ts';

export interface ShieldInputs {
  agents: AgentResult[];
  // False when even a normal browser was turned away: then an agent being turned away says nothing about AI in particular
  firewallTested: boolean;
  noai: boolean;
  tdmReserved: boolean;
}

const share = (rs: AgentResult[], kept: (r: AgentResult) => boolean) => (rs.length ? rs.filter(kept).length / rs.length : 0);
const halves = (fraction: number, max: number) => Math.round(fraction * max * 2) / 2;

// Out of 10: asking and enforcing both count, because robots.txt is only a request; training weighs most since that's what most owners want out
export function shieldScore(i: ShieldInputs): ReadinessScore {
  const training = i.agents.filter((r) => r.agent.purpose === 'training');
  const visible = i.agents.filter((r) => r.agent.purpose !== 'training');
  const tested = (rs: AgentResult[]) => (i.firewallTested ? rs.filter((r) => r.fetch) : []);
  const parts: ScorePart[] = [
    { label: 'Training crawlers told to stay out (robots.txt)', got: halves(share(training, (r) => !r.robotsAllowed), 3), max: 3 },
    { label: 'Training crawlers stopped by your server', got: halves(share(tested(training), fetchBlocked), 2), max: 2 },
    { label: 'AI answers and search told to stay out', got: halves(share(visible, (r) => !r.robotsAllowed), 2), max: 2 },
    { label: 'AI answers and search stopped by your server', got: halves(share(tested(visible), fetchBlocked), 1), max: 1 },
    { label: 'Opt-out tags (noai, TDM reservation)', got: (i.noai ? 1 : 0) + (i.tdmReserved ? 1 : 0), max: 2 },
  ];
  return { score: parts.reduce((sum, p) => sum + p.got, 0), parts };
}
