import { publicPage, type PublicPageLinks } from './publicPage.ts';

export const STORY_PATH = '/stories/three-tools-three-answers';

export function renderStoryPage(links: PublicPageLinks, headTags = ''): string {
  const body = `<h1>Three tools, three answers: who really visits one small shop's website</h1>
<p class="muted small">14 December 2026</p>
<p class="lede">The owner of an independent art-book shop had three analytics tools on the same website. Cloudflare said there was no traffic from bots or agents. Google Analytics said almost all of it came from two bot farms, in Singapore and China. FetchedBy said something else again. Which one was right?</p>

<h2>What each tool reported</h2>
<table><thead><tr><th>Tool</th><th>What it said</th></tr></thead><tbody>
<tr><td>Cloudflare</td><td>No traffic from bots or agents.</td></tr>
<tr><td>Google Analytics</td><td>Almost all traffic came from Singapore and China, with no engagement.</td></tr>
<tr><td>FetchedBy</td><td>Mostly Meta's crawler, about 60 real people, and about 25 other bots.</td></tr>
</tbody></table>

<h2>What FetchedBy recorded</h2>
<p>In the first day and a half after the shop added FetchedBy's page script:</p>
<table><thead><tr><th>Visitor</th><th class="num">Page views</th></tr></thead><tbody>
<tr><td>Meta's crawler: a headless Chrome on Meta's own network, opening one page per visit across the whole catalogue</td><td class="num">777</td></tr>
<tr><td>People, in 59 sessions, mostly from the US and Turkey</td><td class="num" style="white-space:nowrap">about 145</td></tr>
<tr><td>SEO crawlers on Chinese mobile and telecom networks</td><td class="num">21</td></tr>
<tr><td>AI training crawlers</td><td class="num">4</td></tr>
<tr><td>Visitors from Singapore</td><td class="num">0</td></tr>
</tbody></table>

<h2>Why the three tools disagreed</h2>
<p><strong>Cloudflare didn't say there were no bots. It didn't say anything about them.</strong> On the shop's plan, Cloudflare's analytics doesn't label bots at all. Its bot detection is a paid add-on, and without it automated browsers are simply part of the totals.</p>
<p><strong>Google Analytics counted Meta's crawler as people.</strong> It filters out bots only by a published list of crawler names. A real Chrome browser that runs the page, as Meta's crawler does, passes as a visitor.</p>
<p><strong>The Singapore and China "bot farms" most likely never visited the site.</strong> Many site owners have reported the same pattern in Google Analytics: sudden traffic from Singapore and China with no engagement. Much of it is widely believed to be sent straight to Google's servers with the site's tag ID, without loading the website. FetchedBy's script runs on every page that loads, and it saw no visitors from Singapore at all, and only 21 one-page crawler visits from China.</p>
<p><strong>So the shop's real audience was about 60 people</strong>, behind a crawler that one tool counted as people and the other didn't show.</p>

<h2>What FetchedBy can and can't say</h2>
<ul class="plain">
<li>The shop runs on a hosted site builder, so FetchedBy sees only browsers that run its page script. AI assistants such as ChatGPT, which don't run scripts, aren't counted on this site.</li>
<li>Spotting automated browsers is a heuristic. Meta's crawler is easy because it comes from Meta's own network; a carefully disguised agent can still look like a person.</li>
<li>We can't see what Google Analytics received, so the explanation for the Singapore and China traffic is the most likely one, not a proven one.</li>
</ul>
<p>More on how the tools count differently: <a href="/docs/numbers-differ">Why your numbers differ from Google Analytics and Cloudflare</a>.</p>
<p><a href="/try">Try FetchedBy free for 14 days</a> to see who really visits your site, or <a href="/demo">look at this site's own numbers</a>.</p>`;

  return publicPage({
    title: 'Three tools, three answers · FetchedBy',
    description: 'Cloudflare said no bots. Google Analytics said bot farms in Singapore and China. What really visited one small shop\'s website, and why the tools disagreed.',
    current: STORY_PATH,
    links,
    head: headTags,
    body,
  });
}
