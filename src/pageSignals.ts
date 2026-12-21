export interface PageSignals {
  textChars: number;
  title: string;
  challenge: boolean;
  noindex: boolean;
  noai: boolean;
  builtWith: string;
}

const CHALLENGE = /just a moment|cf-chl|challenge-platform|attention required|access denied|captcha|ddos-guard|sucuri website firewall|px-captcha|perimeterx/i;

export const visibleText = (html: string) =>
  html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const BUILDERS: Array<[string, RegExp]> = [
  ['WordPress', /wp-content|wp-includes/i],
  ['Shopify', /cdn\.shopify\.com|Shopify\.theme/i],
  ['Webflow', /webflow/i],
  ['Squarespace', /squarespace/i],
  ['Wix', /wix\.com|wixstatic/i],
  ['Ghost', /content="Ghost/i],
];

const robotsMeta = (html: string) =>
  [...html.matchAll(/<meta[^>]+name=["']?(?:robots|googlebot)["']?[^>]*>/gi)].map((m) => /content=["']([^"']*)/i.exec(m[0])?.[1] ?? '').join(',').toLowerCase();

export function pageSignals(html: string, status: number, headers: Record<string, string>): PageSignals {
  const directives = `${robotsMeta(html)},${(headers['x-robots-tag'] ?? '').toLowerCase()}`;
  return {
    textChars: visibleText(html).length,
    title: (/<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? '').trim().slice(0, 120),
    challenge: headers['cf-mitigated'] === 'challenge' || (status >= 400 && CHALLENGE.test(html.slice(0, 20000))),
    noindex: /\bnoindex\b|\bnone\b/.test(directives),
    noai: /\bnoai\b/.test(directives),
    builtWith: BUILDERS.find(([, re]) => re.test(html))?.[0] ?? '',
  };
}
