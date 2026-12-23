import type { IncomingMessage, ServerResponse } from 'node:http';
import { agencyOfferFromEnv, agencySlot } from './agencyBundle.ts';
import { AGENCY_BUY_PATH, renderAgencyBuyPage, renderAgencyDone } from './agencyBuyPage.ts';
import { agencyDoneView, startAgencyCheckout } from './agencyCheckout.ts';
import type { PaidContext } from './planOffer.ts';
import type { PublicPageLinks } from './publicPage.ts';
import type { SelfTagOptions } from './selfTracking.ts';
import type { StripeConfig } from './stripeClient.ts';
import type { UserRecord } from './types.ts';

export interface AgencyRouteIo {
  ctx: PaidContext;
  stripe: StripeConfig;
  links: PublicPageLinks;
  // Only a signed-in person (not the operator token) can put the bundle on an account
  user: UserRecord | null;
  headTags: (opts?: SelfTagOptions) => string;
}

function html(res: ServerResponse, status: number, body: string, headers: Record<string, string> = {}): void {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers });
  res.end(body);
}

async function done(io: AgencyRouteIo, res: ServerResponse, sessionId: string): Promise<void> {
  const record = await agencyDoneView(io.ctx, io.stripe, sessionId);
  const slot = typeof record === 'string' || record.userId === null ? null : agencySlot(io.ctx.store, record.userId);
  const tags = typeof record === 'string'
    ? io.headTags()
    : io.headTags({ path: `${AGENCY_BUY_PATH}/done`, conversion: { name: 'purchase', props: { via: 'card', kind: 'agency' }, once: sessionId } });
  html(res, record === 'unknown' ? 404 : record === 'unpaid' ? 202 : 200, renderAgencyDone(record, slot, io.links, tags));
}

export async function agencyRoute(io: AgencyRouteIo, req: IncomingMessage, res: ServerResponse, pathname: string, url: URL): Promise<boolean> {
  const offer = agencyOfferFromEnv();
  const page = (error?: string, status = 200) => html(res, status, renderAgencyBuyPage({
    offer, signedInAs: io.user?.email ?? null, slot: io.user ? agencySlot(io.ctx.store, io.user.id) : null, links: io.links, headTags: io.headTags(), error,
  }));
  if (req.method === 'GET' && pathname === AGENCY_BUY_PATH) {
    page();
    return true;
  }
  if (req.method === 'POST' && pathname === AGENCY_BUY_PATH) {
    if (!io.user) {
      page('Sign in first, so the bundle goes on your account.', 401);
      return true;
    }
    const started = await startAgencyCheckout(io.ctx, io.stripe, io.user.id, offer);
    if ('url' in started) html(res, 303, '', { location: started.url });
    else page(started.error, started.status);
    return true;
  }
  if (req.method === 'GET' && pathname === `${AGENCY_BUY_PATH}/done`) {
    await done(io, res, url.searchParams.get('session_id') ?? '');
    return true;
  }
  return false;
}
