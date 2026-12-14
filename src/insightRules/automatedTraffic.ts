import { count, days, n, NOT_AN_AGENT, pct } from '../insightData.ts';
import type { InsightRule } from '../insights.ts';

const MIN_VIEWS = 100;
const SHARE = 0.8;

export const automatedTraffic: InsightRule = {
  id: 'automated_traffic',
  evaluate: (ctx) => {
    const views = count(ctx, `event_name = 'pageview'`);
    if (views < MIN_VIEWS) return null;
    const automated = count(ctx, `event_name = 'pageview' AND actor_type NOT IN ${NOT_AN_AGENT}`);
    if (automated / views < SHARE) return null;
    const trainers = count(ctx, `event_name = 'pageview' AND actor_type = 'ai_trainer'`);
    return {
      id: 'automated_traffic',
      level: 'watch',
      title: 'Most of your traffic is automated',
      finding: `${pct(automated, views)} of ${n(views)} page views came from AI agents, crawlers and bots${trainers ? `, including ${n(trainers)} from AI training crawlers` : ''}. Visitor numbers in tools that don't separate them will look far bigger than your real audience.`,
      advice: [
        'Judge growth and campaigns by the people count here, not total visits.',
        'If you pay for ads, compare their clicks with people FetchedBy sees from that source: a gap means paid bot traffic.',
        ...(trainers ? ['If you don\'t want your content used for AI training, disallow training crawlers (GPTBot, ClaudeBot, CCBot) in robots.txt while still allowing AI assistants and search.'] : []),
      ],
      basis: `${n(views)} page views in the last ${days(ctx)}`,
    };
  },
};
