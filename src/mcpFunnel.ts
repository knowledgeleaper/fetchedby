import type { DatabaseSync } from 'node:sqlite';
import { type AppRow, type AppStage, connectedApps } from './appReport.ts';

export const FUNNEL_STAGES = ['tried', 'approval', 'approved', 'in_use'] as const;
export type FunnelStage = (typeof FUNNEL_STAGES)[number];

export interface FunnelRow { app: string; reached: Record<FunnelStage, number> }

const RANK: Record<AppStage, number> = { registered: 0, opened_approval: 1, approved: 2, connected: 2, in_use: 3 };
// Only the big assistants are named in public; anything else could identify a customer or a company evaluating us
const NAMED = ['Claude', 'ChatGPT'];
// Hosts often register twice for one connection attempt, a few seconds apart
const SAME_ATTEMPT_MS = 120_000;

const appLabel = (name: string) => NAMED.find((n) => name.toLowerCase().includes(n.toLowerCase())) ?? 'Other apps';

function attempts(rows: AppRow[]): { app: string; rank: number }[] {
  const sorted = [...rows].sort((a, b) => a.name.localeCompare(b.name) || a.registeredAt.localeCompare(b.registeredAt));
  const out: { app: string; name: string; at: number; rank: number }[] = [];
  for (const r of sorted) {
    const at = Date.parse(r.registeredAt);
    const last = out.at(-1);
    if (last && last.name === r.name && at - last.at < SAME_ATTEMPT_MS) last.rank = Math.max(last.rank, RANK[r.stage]);
    else out.push({ app: appLabel(r.name), name: r.name, at, rank: RANK[r.stage] });
  }
  return out;
}

// Our own connector's attempts in the window, by app, counted at every stage each one reached
export function mcpFunnel(db: DatabaseSync, days = 30): FunnelRow[] {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const recent = connectedApps(db, days * 24).filter((r) => r.registeredAt >= since);
  const byApp = new Map<string, FunnelRow>();
  for (const a of attempts(recent)) {
    const row = byApp.get(a.app) ?? { app: a.app, reached: { tried: 0, approval: 0, approved: 0, in_use: 0 } };
    FUNNEL_STAGES.forEach((stage, i) => { if (a.rank >= i) row.reached[stage] += 1; });
    byApp.set(a.app, row);
  }
  const order = [...NAMED, 'Other apps'];
  return [...byApp.values()].sort((a, b) => order.indexOf(a.app) - order.indexOf(b.app));
}
