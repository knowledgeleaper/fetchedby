import type { ServerResponse } from 'node:http';
import type { DatabaseSync } from 'node:sqlite';
import type { PublicPageLinks } from './publicPage.ts';
import { referralAttributionsFor } from './referralAttributions.ts';
import { normaliseRefCode, refCookie } from './referralCode.ts';
import { referralCommissionsFor } from './referralCommissions.ts';
import { renderReferrerStats } from './referralPages.ts';
import { referrersFor } from './referrers.ts';

export interface ReferralRouteIo { db: DatabaseSync; links: PublicPageLinks; publicUrl: string }

export const referralLink = (publicUrl: string, code: string) => `${publicUrl}/r/${code}`;
export const statsLink = (publicUrl: string, token: string) => `${publicUrl}/referrals/${token}`;

function redirect(res: ServerResponse, headers: Record<string, string> = {}): void {
  res.writeHead(302, { location: '/', 'cache-control': 'no-store', ...headers });
  res.end();
}

// Answers /r/<code> and /referrals/<token> and returns true, or returns false for any other path
export function referralRoute(io: ReferralRouteIo, res: ServerResponse, pathname: string): boolean {
  const referrers = referrersFor(io.db);
  const link = /^\/r\/([^/]+)\/?$/.exec(pathname);
  if (link) {
    const code = normaliseRefCode(decodeURIComponent(link[1]));
    const referrer = code ? referrers.active(code) : undefined;
    if (referrer) referrers.click(code);
    redirect(res, referrer ? { 'set-cookie': refCookie(code, io.publicUrl.startsWith('https:')) } : {});
    return true;
  }
  const stats = /^\/referrals\/([\w-]+)$/.exec(pathname);
  if (!stats) return false;
  const referrer = referrers.byStatsToken(stats[1]);
  if (!referrer) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return true;
  }
  const commissions = referralCommissionsFor(io.db);
  const counts = referralAttributionsFor(io.db).countFor(referrer.code);
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(renderReferrerStats({
    referrer, link: referralLink(io.publicUrl, referrer.code), clicks: referrers.clicks(referrer.code), ...counts,
    totals: commissions.totals(referrer.code), months: commissions.byMonth(referrer.code), owedBack: commissions.reversedButPaid(referrer.code),
  }, io.links));
  return true;
}
