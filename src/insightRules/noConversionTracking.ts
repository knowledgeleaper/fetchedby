import { count, days, n } from '../insightData.ts';
import type { InsightRule } from '../insights.ts';

const MIN_VIEWS = 50;

export const noConversionTracking: InsightRule = {
  id: 'no_conversion_tracking',
  evaluate: (ctx) => {
    const views = count(ctx, `event_name = 'pageview' AND actor_type = 'human'`);
    if (views < MIN_VIEWS) return null;
    const custom = count(ctx, `surface = 'web_js' AND event_name NOT IN ('pageview', 'page_exit', 'action', 'mode_toggle')`);
    if (custom) return null;
    return {
      id: 'no_conversion_tracking',
      level: 'watch',
      title: 'FetchedBy can\'t see your conversions yet',
      finding: `${n(views)} page views by people, but no sign-up, purchase or other goal has been recorded, so there's no way to tell which sources and pages actually bring customers, or whether agents complete what they start.`,
      advice: [
        'Add one line where a goal completes, e.g. on the thank-you page: window.fetchedby?.track(\'purchase\', { value: 49 }) or track(\'signup\').',
        'Name goals with words FetchedBy understands (signup, purchase, order, lead) so they count as conversions.',
      ],
      basis: `${n(views)} page views by people in the last ${days(ctx)}`,
    };
  },
};
