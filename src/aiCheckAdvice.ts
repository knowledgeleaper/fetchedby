import type { AgentResult, AiCheckReport } from './aiCheck.ts';
import { aeoFindings } from './aeoFindings.ts';
import { type ReadinessScore, readinessScore } from './readinessScore.ts';

export type Tone = 'good' | 'warn' | 'bad' | 'info';
export interface Finding { tone: Tone; text: string }
export interface AiCheckAdvice { tone: Tone; headline: string; findings: Finding[]; aeo: Finding[]; readiness: ReadinessScore }

const THIN_TEXT = 300;
const ok = (status: number) => status >= 200 && status < 400;

export const fetchBlocked = (r: AgentResult) => Boolean(r.fetch && (!ok(r.fetch.status) || r.fetch.challenge));
export const readable = (r: AgentResult) => r.robotsAllowed && !fetchBlocked(r);

const names = (rs: AgentResult[]) => rs.map((r) => r.agent.token).join(', ');

function headline(report: AiCheckReport, thin: boolean): Pick<AiCheckAdvice, 'tone' | 'headline'> {
  const visible = report.agents.filter((r) => r.agent.purpose !== 'training');
  const through = visible.filter(readable).length;
  if (through === 0) return { tone: 'bad', headline: "No: AI assistants and AI search can't read this page." };
  if (through < visible.length) return { tone: 'warn', headline: `Partly: ${through} of ${visible.length} AI assistants and search agents get through.` };
  if (thin) return { tone: 'warn', headline: 'AI can reach this page, but sees almost no text on it.' };
  return { tone: 'good', headline: 'Yes: ChatGPT, Claude and Perplexity can read this page.' };
}

function firewallFindings(report: AiCheckReport): Finding[] {
  const turnedAway = report.agents.filter(fetchBlocked);
  const visible = turnedAway.filter((r) => r.agent.purpose !== 'training');
  const training = turnedAway.filter((r) => r.agent.purpose === 'training');
  // Turning away training crawlers is a common, deliberate choice that doesn't touch AI answers, so it isn't a warning
  const trainingNote: Finding[] = training.length
    ? [{ tone: 'info', text: `Your firewall ${visible.length ? 'also ' : ''}turns away AI training crawlers (${names(training)}). That only keeps your pages out of future model training; AI answers and search aren't affected by it.` }]
    : [];
  if (!visible.length) return trainingNote;
  const findings: Finding[] = [
    { tone: 'bad', text: `Your server or firewall turned away requests from ${names(visible)}, while a normal browser got the page.` },
    { tone: 'info', text: "This check sends each AI's name from FetchedBy's server. Firewalls that confirm AI agents by their network turn away an impostor like this but may let the real one in. If you haven't blocked AI on purpose, check your firewall's bot settings." },
  ];
  if (report.cloudflare) findings.push({ tone: 'info', text: "Your site is behind Cloudflare. Look at its AI bot settings (Block AI bots and AI Crawl Control): they're often switched on by default." });
  return [...findings, ...trainingNote];
}

function robotsFindings(report: AiCheckReport): Finding[] {
  const robotsBlocked = report.agents.filter((r) => !r.robotsAllowed);
  const visible = robotsBlocked.filter((r) => r.agent.purpose !== 'training');
  const training = robotsBlocked.filter((r) => r.agent.purpose === 'training');
  const findings: Finding[] = [];
  if (visible.length) findings.push({ tone: 'bad', text: `robots.txt tells ${names(visible)} not to read this page, so AI answers and AI search will leave it out.` });
  if (training.length) findings.push({ tone: 'info', text: `robots.txt blocks AI training crawlers (${names(training)}). That keeps your pages out of future models without affecting AI answers or search.` });
  return findings;
}

function accessFindings(report: AiCheckReport): Finding[] {
  const findings = [...firewallFindings(report), ...robotsFindings(report)];
  return findings.length ? findings : [{ tone: 'good', text: 'No AI agent was turned away, and robots.txt lets them all read this page.' }];
}

function contentFindings(report: AiCheckReport, thin: boolean): Finding[] {
  const s = report.browser.signals;
  const findings: Finding[] = [];
  if (thin) findings.push({ tone: 'bad', text: `The page has only ${s.textChars} characters of text before JavaScript runs. Most AI fetchers never run JavaScript, so they see an almost empty page. Server-side rendering or a static version fixes this.` });
  else findings.push({ tone: 'good', text: `The page's text is in the HTML (${s.textChars.toLocaleString('en-US')} characters), so AI can read it without running JavaScript.` });
  if (s.noindex) findings.push({ tone: 'bad', text: 'The page says noindex, so search engines and AI search should leave it out.' });
  if (s.noai) findings.push({ tone: 'info', text: 'The page carries a noai tag. Few AI companies honour it, but it states your wishes.' });
  findings.push(report.llmsTxtFound
    ? { tone: 'good', text: 'The site has an llms.txt file: a plain-text guide some AI tools read.' }
    : { tone: 'info', text: 'No llms.txt file. It\'s optional: a plain-text guide to your site that some AI tools read.' });
  return findings;
}

function scoreOf(report: AiCheckReport, loaded: boolean, thin: boolean): ReadinessScore {
  const visible = report.agents.filter((r) => r.agent.purpose !== 'training');
  const b = report.browser;
  return readinessScore({
    loaded, thin, noindex: b.signals.noindex, llmsTxt: report.llmsTxtFound, aeo: b.aeo, now: new Date(report.checkedAt),
    readableShare: visible.length ? visible.filter(readable).length / visible.length : 0,
  });
}

export function aiCheckAdvice(report: AiCheckReport): AiCheckAdvice {
  const b = report.browser;
  if (!ok(b.status) || b.signals.challenge) {
    const why = b.signals.challenge ? 'it showed a bot challenge even to a normal browser' : b.error ? `the request failed (${b.error})` : `it answered ${b.status}`;
    return { tone: 'bad', headline: "We couldn't load this page.", findings: [{ tone: 'bad', text: `FetchedBy's server couldn't load the page: ${why}. If it loads for you, your site may turn away all automated visitors, AI included.` }, ...robotsFindings(report)], aeo: [], readiness: scoreOf(report, false, true) };
  }
  const thin = b.signals.textChars < THIN_TEXT;
  return { ...headline(report, thin), findings: [...accessFindings(report), ...contentFindings(report, thin)], aeo: aeoFindings(b.aeo, new Date(report.checkedAt)), readiness: scoreOf(report, true, thin) };
}
