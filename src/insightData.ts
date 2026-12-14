import type { InsightContext } from './insights.ts';

// Custom track() names that mean someone converted
export const CONVERSION_EVENTS = ['signup', 'purchase', 'conversion', 'order', 'lead', 'subscribe', 'checkout_complete'];
export const CONVERSION_SQL = CONVERSION_EVENTS.map((e) => `'${e}'`).join(', ');
export const NOT_AN_AGENT = `('human', 'unconfirmed_browser')`;

export const n = (v: number) => v.toLocaleString('en-US');
export const plural = (v: number, one: string, many = `${one}s`) => `${n(v)} ${v === 1 ? one : many}`;
export const bare = (path: string) => path.split('?')[0];
export const pct = (part: number, whole: number) => `${whole ? Math.round((part / whole) * 100) : 0}%`;
export const days = (ctx: InsightContext) => (ctx.windowHours % 24 === 0 ? `${ctx.windowHours / 24} days` : `${ctx.windowHours} hours`);

export function count(ctx: InsightContext, where: string, ...args: unknown[]): number {
  const row = ctx.store.db.prepare(`SELECT COUNT(*) AS c FROM events WHERE site_id = ? AND timestamp >= ? AND ${where}`)
    .get(ctx.siteId, ctx.cutoff, ...(args as never[])) as { c: number };
  return Number(row.c);
}
