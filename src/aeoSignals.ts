export interface AeoSignals {
  contact: 'email' | 'page' | 'schema' | 'obfuscated' | 'none';
  schemaTypes: string[];
  // The newest date the page states about itself, if any
  latestDate: string | null;
  changelog: boolean;
}

const MAILTO = /href=["']mailto:/i;
const CF_OBFUSCATED = /\/cdn-cgi\/l\/email-protection|__cf_email__/i;
const CONTACT_LINK = /<a\b[^>]*href=["'][^"']*contact[^"']*["']|<a\b[^>]*>\s*(?:contact|get in touch|support)\b/i;
const CHANGELOG_LINK = /<a\b[^>]*href=["'][^"']*(?:changelog|release-notes|releases|whats-new|what-s-new)[^"']*["']/i;

function schemaTypes(html: string): string[] {
  const types = new Set<string>();
  for (const block of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    for (const m of block[1].matchAll(/"@type"\s*:\s*(?:"([^"]+)"|\[([^\]]*)\])/g)) {
      (m[1] ?? m[2].replace(/"/g, '')).split(',').map((t) => t.trim()).filter(Boolean).forEach((t) => types.add(t));
    }
  }
  for (const m of html.matchAll(/itemtype=["']https?:\/\/schema\.org\/(\w+)/gi)) types.add(m[1]);
  return [...types].slice(0, 8);
}

const DATE_SOURCES = [
  /"dateModified"\s*:\s*"([^"]+)"/gi,
  /"datePublished"\s*:\s*"([^"]+)"/gi,
  /<meta[^>]+(?:property|name)=["'](?:article:modified_time|og:updated_time|last-modified)["'][^>]+content=["']([^"']+)/gi,
  /<time[^>]+datetime=["']([^"']+)/gi,
];

function latestDate(html: string, now: Date): string | null {
  let newest = 0;
  for (const re of DATE_SOURCES) {
    for (const m of html.matchAll(re)) {
      const t = Date.parse(m[1]);
      // A date in the future is a countdown or an event, not when the page changed
      if (Number.isFinite(t) && t <= now.getTime() + 86_400_000 && t > newest) newest = t;
    }
  }
  return newest ? new Date(newest).toISOString() : null;
}

// What answer engines use to describe and trust a site beyond being able to fetch it; read from the HTML only, as AI fetchers see it
export function aeoSignals(html: string, now = new Date()): AeoSignals {
  const types = schemaTypes(html);
  const contact = MAILTO.test(html) ? 'email' : CF_OBFUSCATED.test(html) ? 'obfuscated' : CONTACT_LINK.test(html) ? 'page' : types.includes('ContactPoint') ? 'schema' : 'none';
  return { contact, schemaTypes: types, latestDate: latestDate(html, now), changelog: CHANGELOG_LINK.test(html) };
}
