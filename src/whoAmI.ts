import type { IncomingMessage } from 'node:http';
import { WHOAMI_PATH } from './botCheckHost.ts';
import type { ApiAnswer } from './caughtApi.ts';
import { verdictFor } from './caughtVerdict.ts';
import type { AnalyticsStore } from './db.ts';
import { IngestRateLimit } from './ingestRateLimit.ts';
import { clientIp, recordOwnRequest, selfSiteId } from './selfTracking.ts';

// Every call is stored as a visit, so one caller can't flood the events table
const perCaller = new IngestRateLimit(1, 20);

const NOTE = 'Classified from this one request: its headers and the network it came from. A browser that runs JavaScript gets a fuller verdict at https://amibotornot.com/.';

export function answerWhoAmI(store: AnalyticsStore, req: IncomingMessage): ApiAnswer {
  if (perCaller.take(clientIp(req), 1)) return { status: 429, body: { error: 'Too many requests; try again in a few seconds' } };
  const traceId = recordOwnRequest(store, req, WHOAMI_PATH, 200);
  if (!traceId) return { status: 200, body: { verdict: null, note: "Requests carrying a FetchedBy sign-in or token are the operator's own and aren't classified. Call without one." } };
  const verdict = verdictFor(store, selfSiteId(), traceId);
  return {
    status: 200,
    body: {
      verdict, traceId, note: NOTE,
      confess: { method: 'POST', path: '/api/caught/confess', body: { traceId, tool: 'one of the tool names listed at https://fetchedby.com/caught' } },
    },
  };
}
