import { days, n, plural } from '../insightData.ts';
import type { InsightRule } from '../insights.ts';
import { arrivalsBySource } from '../trafficSources.ts';

const ASSISTANTS = new Set(['ChatGPT', 'Perplexity', 'Claude', 'Gemini', 'Copilot']);

export const aiAssistantReferrals: InsightRule = {
  id: 'ai_assistant_referrals',
  evaluate: (ctx) => {
    const rows = arrivalsBySource(ctx.store, ctx.siteId, ctx.cutoff, false).filter((r) => ASSISTANTS.has(r.source) && r.people + r.unconfirmed > 0);
    const visitors = rows.reduce((s, r) => s + r.people + r.unconfirmed, 0);
    if (visitors < 2) return null;
    const pages = [...new Set(rows.flatMap((r) => (r.landingPages ?? []).map((p) => p.name)))].slice(0, 3);
    return {
      id: 'ai_assistant_referrals',
      level: 'good',
      title: `${rows.map((r) => r.source).join(' and ')} ${rows.length === 1 ? 'is' : 'are'} sending you visitors`,
      finding: `${plural(visitors, 'visitor')} came from AI assistants (${rows.map((r) => `${r.source} ${n(r.people + r.unconfirmed)}`).join(', ')})${pages.length ? `, landing on ${pages.join(', ')}` : ''}. People who arrive this way usually asked a specific question and were told you answer it.`,
      advice: [
        'Make sure those landing pages answer the question directly near the top, and have one clear next step.',
        'Keep facts AI assistants quote (prices, features, locations, opening hours) current and in plain HTML text.',
        'Ask yourself what question led there, and write pages for the neighbouring questions too.',
      ],
      basis: `${plural(visitors, 'visit')} in the last ${days(ctx)}`,
    };
  },
};
