import { count, days, n } from '../insightData.ts';
import type { InsightRule } from '../insights.ts';

const MIN_VIEWS = 20;

export const browserOnlyCounting: InsightRule = {
  id: 'browser_only_counting',
  evaluate: (ctx) => {
    const views = count(ctx, `surface = 'web_js' AND event_name = 'pageview'`);
    if (views < MIN_VIEWS) return null;
    if (count(ctx, `surface = 'http_edge'`)) return null;
    return {
      id: 'browser_only_counting',
      level: 'watch',
      title: 'Only browsers are being counted',
      finding: `All ${n(views)} page views came from the page script. AI assistants such as ChatGPT, Claude and Perplexity, and most crawlers, never run scripts, so they're missing from these numbers. That's also why FetchedBy, Google Analytics and Cloudflare disagree.`,
      advice: [
        'Send a line per request from your server, CDN or a Cloudflare Worker to /api/ingest: see Step 3 of the setup guide at /docs/setup-tracking.',
        'On Webflow, Squarespace or Wix there\'s no server code, but a Cloudflare Worker in front of the site can still forward requests.',
        'Why the tools report different numbers: /docs/numbers-differ.',
      ],
      basis: `${n(views)} page views in the last ${days(ctx)}, none from server logs`,
    };
  },
};
