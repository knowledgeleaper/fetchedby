import type { AgentResult, AiCheckReport } from './aiCheck.ts';
import { type Finding, fetchBlocked, type Tone } from './aiCheckAdvice.ts';
import { shieldScore } from './aiShieldScore.ts';
import type { ReadinessScore } from './readinessScore.ts';

export interface AiShieldAdvice { tone: Tone; headline: string; findings: Finding[]; signals: Finding[]; shield: ReadinessScore; robotsAddition: string | null }

const ok = (status: number) => status >= 200 && status < 400;
const names = (rs: AgentResult[]) => rs.map((r) => r.agent.token).join(', ');

function headline(report: AiCheckReport, keptOut: (r: AgentResult) => boolean): Pick<AiShieldAdvice, 'tone' | 'headline'> {
  const out = report.agents.filter(keptOut).length;
  const training = report.agents.filter((r) => r.agent.purpose === 'training');
  if (out === report.agents.length) return { tone: 'good', headline: 'Yes: every AI agent we tested is told to stay out or turned away.' };
  if (out === 0) return { tone: 'bad', headline: 'No: every AI agent we tested may read this page.' };
  if (training.every(keptOut)) return { tone: 'warn', headline: 'AI training is kept out, but AI answers and search can still read this page.' };
  return { tone: 'warn', headline: `Partly: ${out} of ${report.agents.length} AI agents are kept out.` };
}

function accessFindings(report: AiCheckReport, loaded: boolean): Finding[] {
  const stoppedBy = (r: AgentResult) => loaded && fetchBlocked(r);
  const keptOut = (r: AgentResult) => !r.robotsAllowed || stoppedBy(r);
  const open = report.agents.filter((r) => !keptOut(r));
  const openTraining = open.filter((r) => r.agent.purpose === 'training');
  const openVisible = open.filter((r) => r.agent.purpose !== 'training');
  // robots.txt says no, yet the page was served: only crawlers that choose to obey are kept out
  const askedOnly = report.agents.filter((r) => !r.robotsAllowed && r.fetch && !fetchBlocked(r));
  const stopped = report.agents.filter(stoppedBy);
  const findings: Finding[] = [];
  if (openTraining.length) findings.push({ tone: 'bad', text: `AI training crawlers may read this page: ${names(openTraining)}. Your robots.txt doesn't tell them to stay out${openTraining.some((r) => r.fetch) ? ', and your server let them in' : ''}.` });
  if (openVisible.length) findings.push({ tone: 'warn', text: `AI assistants and AI search may read this page: ${names(openVisible)}. Blocking these also keeps you out of ChatGPT, Claude and Perplexity answers, so it's your call.` });
  if (askedOnly.length) findings.push({ tone: 'warn', text: `robots.txt asks ${names(askedOnly)} to stay out, but your server still gave them the page. Crawlers that respect robots.txt stay away; anything that ignores it gets in.` });
  if (!loaded) findings.push({ tone: 'info', text: "Your server turned away even a normal browser coming from FetchedBy's server, so these test fetches can't show whether it stops AI agents by name. Only robots.txt is scored." });
  if (stopped.length) findings.push({ tone: 'good', text: `Your server turned away ${names(stopped)}.` });
  if (report.cloudflare && open.length) findings.push({ tone: 'info', text: 'Your site is behind Cloudflare: its Block AI bots setting and AI Crawl Control stop AI crawlers at the firewall, not just in robots.txt.' });
  if (!open.length && !askedOnly.length && loaded) findings.push({ tone: 'good', text: 'robots.txt and your server agree: AI agents are asked to stay out and turned away.' });
  return findings;
}

function signalFindings(report: AiCheckReport, loaded: boolean): Finding[] {
  if (!loaded) return [{ tone: 'info', text: "We couldn't load the page as a normal browser, so its opt-out tags weren't read." }];
  return [
    report.browser.signals.noai
      ? { tone: 'good', text: 'The page carries a noai tag, stating that it may not be used for AI.' }
      : { tone: 'info', text: 'No noai tag. Add <meta name="robots" content="noai, noimageai"> to state that the page may not be used for AI. Few AI companies honour it yet.' },
    report.tdmReserved
      ? { tone: 'good', text: 'The site reserves its text-and-data-mining rights (TDMRep), in a form machines can read.' }
      : { tone: 'info', text: 'No text-and-data-mining reservation. Send the header tdm-reservation: 1, or publish /.well-known/tdmrep.json, to reserve those rights in a form machines can read. EU law expects an opt-out from text and data mining to be machine-readable, and TDMRep is a published format for doing that.' },
  ];
}

const robotsGroup = (comment: string, rs: AgentResult[]) => (rs.length ? `# ${comment}\n${rs.map((r) => `User-agent: ${r.agent.token}`).join('\n')}\nDisallow: /` : '');

// Training and answers are separate groups, so an owner can copy only the first and stay in AI answers
function robotsAddition(report: AiCheckReport): string | null {
  const allowed = report.agents.filter((r) => r.robotsAllowed);
  const groups = [
    robotsGroup('AI training', allowed.filter((r) => r.agent.purpose === 'training')),
    robotsGroup('AI answers and search (this also keeps you out of their answers)', allowed.filter((r) => r.agent.purpose !== 'training')),
  ].filter(Boolean);
  return groups.length ? groups.join('\n\n') : null;
}

export function aiShieldAdvice(report: AiCheckReport): AiShieldAdvice {
  const loaded = ok(report.browser.status) && !report.browser.signals.challenge;
  const shield = shieldScore({ agents: report.agents, firewallTested: loaded, noai: loaded && report.browser.signals.noai, tdmReserved: report.tdmReserved });
  const keptOut = (r: AgentResult) => !r.robotsAllowed || (loaded && fetchBlocked(r));
  return { ...headline(report, keptOut), findings: accessFindings(report, loaded), signals: signalFindings(report, loaded), shield, robotsAddition: robotsAddition(report) };
}
