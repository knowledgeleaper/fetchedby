import type { EngagedAdClick } from './engagedAdClicks.ts';

export interface AdConversionTarget {
  network: string;
  clickIdParam: string;
  siteId: string;
  event: string;
  // Test mode sends one event to the network's test view and records nothing, so the real send still happens later
  test: boolean;
  accepts: (click: EngagedAdClick) => boolean;
  post: (clicks: EngagedAdClick[], fetchImpl: typeof fetch) => Promise<void>;
}
