import type { AeoSignals } from './aeoSignals.ts';
import type { Finding } from './aiCheckAdvice.ts';

const STALE_DAYS = 365;

const monthYear = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

function contactFinding(s: AeoSignals): Finding {
  if (s.contact === 'email') return { tone: 'good', text: 'An email link AI can read, so it can tell people how to reach you.' };
  if (s.contact === 'page') return { tone: 'good', text: 'A linked contact page AI can point people to.' };
  if (s.contact === 'schema') return { tone: 'good', text: 'A contact route in your structured data. A visible contact link would help people too.' };
  if (s.contact === 'obfuscated') return { tone: 'warn', text: "Cloudflare hides your email from AI as \"[email protected]\". Turn off Scrape Shield → Email Address Obfuscation." };
  return { tone: 'warn', text: "No email or contact link AI can read, so it can't tell people how to reach you." };
}

function schemaFinding(s: AeoSignals): Finding {
  if (s.schemaTypes.length) return { tone: 'good', text: `Structured data tells AI who you are (${s.schemaTypes.slice(0, 3).join(', ')}${s.schemaTypes.length > 3 ? ', …' : ''}).` };
  return { tone: 'warn', text: 'No structured data telling AI who you are. Add a schema.org Organization block, plus Product or LocalBusiness.' };
}

function freshnessFinding(s: AeoSignals, now: Date): Finding {
  if (s.latestDate && now.getTime() - Date.parse(s.latestDate) < STALE_DAYS * 86_400_000) return { tone: 'good', text: `Shows it was updated recently (${monthYear(s.latestDate)}).` };
  if (s.latestDate) return { tone: 'info', text: `Newest date on the page is ${monthYear(s.latestDate)}. AI search favours content that looks current.` };
  if (s.changelog) return { tone: 'good', text: 'Links a changelog, which shows it is kept up to date.' };
  return { tone: 'info', text: 'No "last updated" date. A visible date, or dateModified in structured data, shows AI it is current.' };
}

export function aeoFindings(s: AeoSignals, now = new Date()): Finding[] {
  return [contactFinding(s), schemaFinding(s), freshnessFinding(s, now)];
}
