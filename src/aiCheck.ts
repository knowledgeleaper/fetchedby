import { BROWSER_UA, CHECKED_AGENTS, type CheckedAgent } from './aiCheckAgents.ts';
import { type AeoSignals, aeoSignals } from './aeoSignals.ts';
import { pageSignals, type PageSignals } from './pageSignals.ts';
import { robotsVerdict } from './robotsTxt.ts';
import type { PageFetcher } from './safeFetch.ts';
import { tdmReserved } from './tdmReservation.ts';

export interface AgentResult {
  agent: CheckedAgent;
  robotsAllowed: boolean;
  robotsNamed: boolean;
  // Absent when the agent is only checked against robots.txt
  fetch?: { status: number; error?: string; challenge: boolean; textChars: number };
}

export interface AiCheckReport {
  url: string;
  checkedAt: string;
  browser: { status: number; error?: string; signals: PageSignals; aeo: AeoSignals };
  robotsFound: boolean;
  llmsTxtFound: boolean;
  tdmReserved: boolean;
  cloudflare: boolean;
  agents: AgentResult[];
}

const CONCURRENCY = 4;

async function inBatches<T, R>(items: T[], run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      results[i] = await run(items[i]);
    }
  }));
  return results;
}

const isText = (contentType: string | undefined) => !contentType || /text\/plain|text\/markdown/i.test(contentType);

export async function runAiCheck(url: URL, fetchPage: PageFetcher, now = new Date()): Promise<AiCheckReport> {
  const fetched = CHECKED_AGENTS.filter((a) => a.userAgent);
  const jobs = [
    { target: url.toString(), ua: BROWSER_UA },
    { target: new URL('/robots.txt', url).toString(), ua: BROWSER_UA },
    { target: new URL('/llms.txt', url).toString(), ua: BROWSER_UA },
    { target: new URL('/.well-known/tdmrep.json', url).toString(), ua: BROWSER_UA },
    ...fetched.map((a) => ({ target: url.toString(), ua: a.userAgent! })),
  ];
  const [browserPage, robotsPage, llmsPage, tdmPage, ...agentPages] = await inBatches(jobs, (job) => fetchPage(job.target, job.ua));

  const robots = robotsPage.status === 200 && isText(robotsPage.headers['content-type']) ? robotsPage.body : '';
  const path = url.pathname + url.search;
  const agents = CHECKED_AGENTS.map((agent): AgentResult => {
    const verdict = robots ? robotsVerdict(robots, agent.token, path) : { allowed: true, namedGroup: false };
    const index = fetched.indexOf(agent);
    const page = index >= 0 ? agentPages[index] : undefined;
    const signals = page && pageSignals(page.body, page.status, page.headers);
    return {
      agent,
      robotsAllowed: verdict.allowed,
      robotsNamed: verdict.namedGroup,
      fetch: page && signals && { status: page.status, error: page.error, challenge: signals.challenge, textChars: signals.textChars },
    };
  });
  const server = [browserPage, ...agentPages].map((p) => `${p.headers.server ?? ''} ${p.headers['cf-mitigated'] ?? ''}`).join(' ');
  return {
    url: browserPage.url || url.toString(),
    checkedAt: now.toISOString(),
    browser: { status: browserPage.status, error: browserPage.error, signals: pageSignals(browserPage.body, browserPage.status, browserPage.headers), aeo: aeoSignals(browserPage.body, now) },
    robotsFound: Boolean(robots),
    llmsTxtFound: llmsPage.status === 200 && isText(llmsPage.headers['content-type']) && llmsPage.body.trim().length > 0 && !/<html/i.test(llmsPage.body.slice(0, 500)),
    tdmReserved: tdmReserved(browserPage.body, browserPage.headers, tdmPage.status === 200 ? tdmPage.body : ''),
    cloudflare: /cloudflare|challenge/i.test(server),
    agents,
  };
}
