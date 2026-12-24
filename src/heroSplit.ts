// A page's opening headline, its lede paragraphs, and the check form or action buttons right under them form the dark hero band
const HERO = /^\s*<h1[^>]*>[\s\S]*?<\/h1>(?:\s*<p class="lede"[^>]*>[\s\S]*?<\/p>)*(?:\s*<form class="check-form"[\s\S]*?<\/form>)?(?:\s*<p class="actions">[\s\S]*?<\/p>)?/;

export function splitHero(body: string): { hero: string; rest: string } {
  const match = HERO.exec(body);
  return match ? { hero: match[0].trim(), rest: body.slice(match[0].length) } : { hero: '', rest: body };
}
