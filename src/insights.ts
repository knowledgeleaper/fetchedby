import type { AnalyticsStore } from './db.ts';
import { agentCheckoutTrouble } from './insightRules/agentCheckoutTrouble.ts';
import { aiAssistantReferrals } from './insightRules/aiAssistantReferrals.ts';
import { aiCantRead } from './insightRules/aiCantRead.ts';
import { automatedTraffic } from './insightRules/automatedTraffic.ts';
import { browserOnlyCounting } from './insightRules/browserOnlyCounting.ts';
import { deadEndLandings } from './insightRules/deadEndLandings.ts';
import { intentWithoutConversion } from './insightRules/intentWithoutConversion.ts';
import { noConversionTracking } from './insightRules/noConversionTracking.ts';
import type { SemanticMetricDefinition } from './metrics.ts';

// act: something is costing them; watch: worth a look; good: working, do more of it
export type InsightLevel = 'act' | 'watch' | 'good';

export interface Insight {
  id: string;
  level: InsightLevel;
  title: string;
  finding: string;
  advice: string[];
  // How much data the finding rests on, so a reader can judge it
  basis: string;
}

export interface InsightContext { store: AnalyticsStore; siteId: string; cutoff: string; windowHours: number }

export interface InsightRule { id: string; evaluate: (ctx: InsightContext) => Insight | null }

// Add a rule by adding a file and one line here
export const INSIGHT_RULES: InsightRule[] = [
  agentCheckoutTrouble, aiCantRead, intentWithoutConversion, deadEndLandings, aiAssistantReferrals, noConversionTracking, browserOnlyCounting, automatedTraffic,
];

const RANK: Record<InsightLevel, number> = { act: 0, watch: 1, good: 2 };

export function siteInsights(store: AnalyticsStore, siteId: string, windowHours = 168, rules = INSIGHT_RULES): Insight[] {
  const ctx = { store, siteId, windowHours, cutoff: new Date(Date.now() - windowHours * 3_600_000).toISOString() };
  const found: Insight[] = [];
  for (const rule of rules) {
    try {
      const insight = rule.evaluate(ctx);
      if (insight) found.push(insight);
    } catch (err) {
      console.error(JSON.stringify({ insight_rule_failed: rule.id, siteId, error: err instanceof Error ? err.message : String(err) }));
    }
  }
  return found.sort((a, b) => RANK[a.level] - RANK[b.level]);
}

export const recommendations: SemanticMetricDefinition = {
  name: 'recommendations',
  description:
    'Tailored advice for growing traffic and conversions, from fixed rules over this site\'s own data: agents failing at checkout, pages AI can\'t read, AI assistants that send visitors, landing pages people leave, intent pages that don\'t convert, missing conversion tracking, and how automated the traffic is. Each item has a level (act, watch, good), the finding, concrete advice and the data it rests on. Best over 168 hours.',
  compute: (store, siteId, windowHours) => siteInsights(store, siteId, windowHours),
};
