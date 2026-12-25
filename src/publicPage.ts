import { BUILD, updatedLabel } from './buildInfo.ts';
import { structuredData } from './structuredData.ts';
import { MOBILE_NAV_BUTTON, MOBILE_NAV_SCRIPT, MOBILE_NAV_STYLES } from './mobileNav.ts';
import { splitHero } from './heroSplit.ts';
import { HERO_STYLES, SKIN_STYLES, THEME_TOKENS } from './siteTheme.ts';
import { BODY_STYLES } from './siteBodyStyles.ts';
import { AGENT_MODE_BANNER, AGENT_MODE_BOOT, AGENT_MODE_SCRIPT, AGENT_MODE_STYLES, AGENT_MODE_TOGGLE } from './agentMode.ts';

export interface PublicPageLinks { repoUrl?: string; contactEmail?: string; cardCheckout?: boolean; trial?: boolean; publicUrl?: string }

// What WhatsApp, Slack, X and others show when the page's link is shared
export interface ShareCard { url: string; image: string; imageAlt: string; siteName: string }

const shareTags = (title: string, description: string, card: ShareCard) => [
  ['og:type', 'website'], ['og:site_name', card.siteName], ['og:url', card.url], ['og:title', title], ['og:description', description],
  ['og:image', card.image], ['og:image:width', '1200'], ['og:image:height', '630'], ['og:image:alt', card.imageAlt],
].map(([p, c]) => `<meta property="${p}" content="${escapeHtml(c)}">`).join('\n') +
  `\n<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${escapeHtml(card.image)}">`;

export const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const formatCount = (n: number) => n.toLocaleString('en-US');

const STYLES = `${THEME_TOKENS}
* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body { margin: 0; background: var(--page); color: var(--ink); font: 16.5px/1.6 "Inter", "SF Pro Text", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
a { color: var(--accent); text-underline-offset: 2px; text-decoration-thickness: 1px; }
a:hover { text-decoration-thickness: 2px; }
.wrap { max-width: 46rem; margin: 0 auto; padding: 0 1.25rem; }
.wrap.wide { max-width: 64rem; }
header.site { display: flex; align-items: center; gap: 1.5rem; padding: 1.25rem 0; border-bottom: 1px solid var(--rule); margin-bottom: 2.5rem; }
main { padding-top: 2.75rem; }
header.site .mark { display: flex; align-items: center; gap: .5rem; color: var(--ink); text-decoration: none; font-weight: 850; font-size: 1.1rem; letter-spacing: -.03em; }
header.site .mark img { width: 20px; height: 20px; }
header.site nav { display: flex; align-items: center; gap: 1.1rem 1.75rem; margin-left: auto; font-size: .93rem; flex-wrap: wrap; justify-content: flex-end; }
header.site nav .pages, header.site nav .account { display: flex; align-items: center; gap: 1.1rem; flex-wrap: wrap; }
header.site nav .account { padding-left: 1.75rem; border-left: 1px solid var(--rule); }
header.site nav a.try { color: var(--page); background: var(--accent); padding: .3rem .75rem; border-radius: 4px; font-weight: 600; }
header.site nav a.try:hover, header.site nav a.try[aria-current] { color: var(--page); filter: brightness(1.08); }
header.site nav a { color: var(--ink-2); text-decoration: none; }
header.site nav a:hover, header.site nav a[aria-current] { color: var(--ink); }
h1 { font-size: 2rem; line-height: 1.2; letter-spacing: -.015em; font-weight: 650; margin: 0 0 1rem; }
h2 { font-size: 1.2rem; letter-spacing: -.005em; font-weight: 650; margin: 3rem 0 .75rem; }
h3 { font-size: 1rem; font-weight: 650; margin: 1.75rem 0 .5rem; }
p { margin: 0 0 1rem; }
.lede { font-size: 1.15rem; color: var(--ink); max-width: 38rem; }
.muted { color: var(--ink-2); }
.small { font-size: .9rem; }
code, pre { font: .88em/1.55 ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
:not(pre) > code { background: var(--code); padding: .1em .35em; border-radius: 3px; }
pre { background: var(--code); border: 1px solid var(--rule); border-radius: 4px; padding: .9rem 1rem; overflow-x: auto; margin: 0 0 1.25rem; }
table { width: 100%; border-collapse: collapse; margin: 0 0 1.25rem; font-size: .95rem; }
th, td { text-align: left; padding: .45rem .75rem .45rem 0; border-bottom: 1px solid var(--rule); vertical-align: top; }
th { font-weight: 600; color: var(--ink-2); font-size: .85rem; }
td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; padding-right: 0; }
dl.kinds { display: grid; grid-template-columns: minmax(9rem, max-content) 1fr; gap: .4rem 1.25rem; margin: 0 0 1.25rem; }
dl.kinds dt { font-weight: 600; }
dl.kinds dd { margin: 0; color: var(--ink-2); }
footer.site { margin: 4rem 0 2rem; padding-top: 1.25rem; border-top: 1px solid var(--rule); font-size: .88rem; color: var(--ink-2); display: flex; gap: 1.25rem; flex-wrap: wrap; }
footer.site a { color: var(--ink-2); }
footer.site .build { margin-left: auto; }
@media (max-width: 720px) { header.site { flex-wrap: wrap; } header.site nav { margin-left: 0; justify-content: flex-start; } header.site nav .account { padding-left: 0; border-left: 0; } }
@media (max-width: 560px) { h1 { font-size: 1.6rem; } dl.kinds { grid-template-columns: 1fr; } dl.kinds dd { margin-bottom: .5rem; } }
`;

const navLink = (href: string, label: string, current: string, cls = '') =>
  `<a href="${escapeHtml(href)}"${cls ? ` class="${cls}"` : ''}${href === current ? ' aria-current="page"' : ''}>${label}</a>`;

// Pages about the product on the left; account actions on the right. llms.txt and the source live in the footer
function nav(current: string, links: PublicPageLinks): string {
  const pages: Array<[string, string]> = [['/demo', 'Live data'], ['/check', 'AI check'], ['/agents', 'Agents'], ['/caught', 'Bot test'], ['/docs', 'Docs']];
  if (links.cardCheckout) pages.push(['/buy', 'Pricing']);
  const account = AGENT_MODE_TOGGLE + navLink('/login', 'Sign in', current) + (links.trial ? navLink('/try', 'Try free', current, 'try') : '');
  return `<span class="pages">${pages.map(([href, label]) => navLink(href, label, current)).join('')}</span><span class="account">${account}</span>`;
}

export function publicPage(opts: {
  title: string;
  description: string;
  current: string;
  body: string;
  head?: string;
  wide?: boolean;
  links: PublicPageLinks;
  share?: ShareCard;
}): string {
  const contact = opts.links.contactEmail ? `<!--email_off--><a href="mailto:${escapeHtml(opts.links.contactEmail)}">${escapeHtml(opts.links.contactEmail)}</a><!--/email_off-->` : '';
  const { hero, rest } = splitHero(opts.body);
  const source = opts.links.repoUrl ? `<a href="${escapeHtml(opts.links.repoUrl)}">Source (MIT)</a>` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(opts.title)}</title>
<meta name="description" content="${escapeHtml(opts.description)}">
<link rel="icon" href="/favicon.ico">
${opts.share ? `${shareTags(opts.title, opts.description, opts.share)}\n<link rel="canonical" href="${escapeHtml(opts.share.url)}">` : ''}
<link rel="alternate" type="text/markdown" href="/llms.txt" title="For agents">
${opts.links.publicUrl ? structuredData(opts.links.publicUrl, opts.links) : ''}
<style>${STYLES}${HERO_STYLES}${AGENT_MODE_STYLES}${MOBILE_NAV_STYLES}</style>
${AGENT_MODE_BOOT}
${opts.head ?? ''}
<style>${SKIN_STYLES}${BODY_STYLES}</style>
</head>
<body>
<div class="band"><div class="wrap${opts.wide ? ' wide' : ''}">
<header class="site"><a class="mark" href="/"><img src="/favicon.ico" alt="">FetchedBy</a><nav>${nav(opts.current, opts.links)}${MOBILE_NAV_BUTTON}</nav></header>
${hero ? `<div class="site-hero">${hero}</div>` : ''}
</div></div>
<div class="wrap${opts.wide ? ' wide' : ''}">
${AGENT_MODE_BANNER}
<main>
${rest}
</main>

</div>
<div class="foot-band"><div class="wrap${opts.wide ? ' wide' : ''}">
<p class="sign-off">People or agents? <span>Know which.</span></p>
<footer class="site">${source}<a href="/agencies">For agencies</a><a href="/stories/three-tools-three-answers">Case study</a><a href="/docs/email-campaigns">Email campaigns</a><a href="/docs/wordpress">WordPress</a><a href="/mcp-analytics">MCP analytics</a><a href="/llms.txt">llms.txt</a><a href="/openapi.json">OpenAPI</a><a href="/.well-known/x402">x402</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/contact">Contact</a>${contact}<span class="build">Version ${escapeHtml(BUILD.version)}${BUILD.updatedAt ? ` · Updated <time datetime="${escapeHtml(BUILD.updatedAt)}">${updatedLabel(BUILD.updatedAt)}</time>` : ''}</span></footer>
</div></div>
${AGENT_MODE_SCRIPT}
${MOBILE_NAV_SCRIPT}
</body>
</html>`;
}
