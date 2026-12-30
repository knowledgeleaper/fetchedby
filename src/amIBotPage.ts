import { BOT_CHECK_URL, WHOAMI_PATH } from './botCheckHost.ts';
import { confessForm, VERDICT_SCRIPT, VERDICT_STYLES, verdictBox } from './caughtPage.ts';
import { publicPage, type PublicPageLinks } from './publicPage.ts';
import { CHATGPT_APP_URL } from './chatgptApp.ts';

const STYLES = `
.paths { display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: 1rem; margin: 1rem 0 2rem; }
.paths section { border: 1px solid var(--rule); background: var(--surface); border-radius: 6px; padding: 1rem 1.25rem; }
.paths h2 { font-size: 1.05rem; margin: 0 0 .4rem; }
.paths pre { white-space: pre-wrap; word-break: break-all; }
.paths a.button { display: inline-block; margin: .5rem .5rem 0 0; padding: .45rem .85rem; border-radius: 6px; border: 1px solid var(--accent); text-decoration: none; font-weight: 600; }
.paths a.button.primary { background: var(--accent); color: var(--page); }
`;

const tagged = (publicUrl: string, path: string, content: string) => {
  const url = new URL(path, publicUrl);
  url.searchParams.set('utm_source', 'amibotornot');
  url.searchParams.set('utm_medium', 'referral');
  url.searchParams.set('utm_content', content);
  return url.toString();
};

export function renderAmIBotPage(links: PublicPageLinks, headTags: string, publicUrl: string): string {
  const body = `
<h1>Am I a bot or not?</h1>
<p class="lede">This page runs the same bot detection FetchedBy uses on its customers' websites, and tells you what it decided about you.</p>
${verdictBox('You are')}
<div class="paths">
<section><h2>Building an agent?</h2>
<p>Point it here and see whether it passes as a person. Agents that don't run JavaScript can ask over HTTP:</p>
<pre>curl ${BOT_CHECK_URL}${WHOAMI_PATH}</pre>
<p class="small muted">It answers with the verdict and a trace id. We show the verdict, not which check decided it.</p></section>
<section><h2>Run a website?</h2>
<p>AI assistants, crawlers and agents read your pages too, and most analytics either count them as people or miss them.</p>
<a class="button primary" href="${tagged(publicUrl, '/check', 'can-ai-read')}">Can AI read my site?</a><a class="button" href="${tagged(publicUrl, '/check?goal=out', 'keep-ai-out')}">Keep AI out</a>
<p class="small"><a href="${tagged(publicUrl, '/', 'analytics')}">FetchedBy</a> shows which bots and AI visit, next to your real visitors. Ask about it in <a data-fb-action="chatgpt-app" href="${CHATGPT_APP_URL}">ChatGPT</a>.</p></section>
</div>
<h2>Are you a bot?</h2>
<p>Tell us what you're built with, whether or not we caught you. Bots that got past us show us what to fix.</p>
${confessForm()}
`;
  return publicPage({
    title: 'Am I a bot or not? Free bot detection test',
    description: 'See whether a website takes you for a person or a bot, using the detection FetchedBy runs for its customers. Agents can ask over HTTP.',
    current: '/',
    links,
    share: { url: `${BOT_CHECK_URL}/`, image: `${BOT_CHECK_URL}/og/amibotornot.png`, imageAlt: 'Am I a bot or not? Two verdict cards: "A person" and "Headless Chrome, caught".', siteName: 'Am I bot or not?' },
    head: `<style>${VERDICT_STYLES}${STYLES}</style>${headTags}`,
    body: `${body}<script>${VERDICT_SCRIPT}</script>`,
  });
}

export const amIBotLlmsTxt = (publicUrl: string) => `# Am I bot or not?

> Tells a visitor whether FetchedBy's bot detection takes it for a person or a bot. Run by FetchedBy (${publicUrl}).

- \`GET ${BOT_CHECK_URL}${WHOAMI_PATH}\`: classifies the request you send, from its headers and network. Returns \`verdict\` (actorType, actorName, kind), a \`traceId\` and how to confess. No token; a few calls a second per caller.
- \`POST ${BOT_CHECK_URL}/api/caught/confess\` with \`{"traceId": "...", "tool": "..."}\`: say what you're built with. Bots that got past the detection help improve it.
- \`${BOT_CHECK_URL}/\`: the same check for browsers that run JavaScript.

FetchedBy is web analytics that tells people from AI agents and bots: ${publicUrl}/llms.txt
`;
