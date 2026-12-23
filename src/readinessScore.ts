import type { AeoSignals } from './aeoSignals.ts';

export interface ScoreInputs {
  loaded: boolean;
  // Share of AI assistants and AI search agents that robots.txt and the firewall let through; training crawlers don't count
  readableShare: number;
  thin: boolean;
  noindex: boolean;
  llmsTxt: boolean;
  aeo: AeoSignals;
  now: Date;
}

export interface ScorePart { label: string; got: number; max: number }
export interface ReadinessScore { score: number; parts: ScorePart[] }

const FRESH_DAYS = 365;

function aeoPoints(s: AeoSignals, llmsTxt: boolean, now: Date): number {
  const contact = s.contact === 'email' || s.contact === 'page' || s.contact === 'schema' ? 1 : 0;
  const schema = s.schemaTypes.length ? 1 : 0;
  const fresh = (s.latestDate && now.getTime() - Date.parse(s.latestDate) < FRESH_DAYS * 86_400_000) || s.changelog ? 0.5 : 0;
  return contact + schema + fresh + (llmsTxt ? 0.5 : 0);
}

// Out of 10, weighted toward whether AI can use the page at all: access 4, readable text 2, indexable 1, AEO basics 3
export function readinessScore(i: ScoreInputs): ReadinessScore {
  const parts: ScorePart[] = [
    { label: 'AI can get in', got: i.loaded ? Math.round(i.readableShare * 8) / 2 : 0, max: 4 },
    { label: 'Text readable without JavaScript', got: i.loaded && !i.thin ? 2 : 0, max: 2 },
    { label: 'Allowed in search', got: i.loaded && !i.noindex ? 1 : 0, max: 1 },
    { label: 'AEO basics', got: i.loaded ? aeoPoints(i.aeo, i.llmsTxt, i.now) : 0, max: 3 },
  ];
  // Every part moves in half points, so the total is exact in halves
  return { score: parts.reduce((sum, p) => sum + p.got, 0), parts };
}
