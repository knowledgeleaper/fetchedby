import type { DatabaseSync } from 'node:sqlite';
import { aiCheckLogFor } from './aiCheckLog.ts';

export interface CheckedSite {
  host: string;
  paths: string[];
  checks: number;
  tone: string;
  builtWith: string | null;
  sources: string[];
  lastChecked: string;
}

export interface CheckSummary {
  checks: number;
  sites: number;
  wordpress: number;
  refused: number;
  bySource: { source: string; checks: number; sites: number }[];
  recent: CheckedSite[];
}

const DIRECT = '(direct)';

export function recentChecks(db: DatabaseSync, since: string, limit = 50): CheckSummary {
  aiCheckLogFor(db);
  const rows = db.prepare(`SELECT host, path, tone, built_with, outcome, COALESCE(campaign, ?) AS source, checked_at FROM ai_checks
    WHERE checked_at >= ? ORDER BY checked_at DESC`).all(DIRECT, since) as {
    host: string; path: string | null; tone: string; built_with: string | null; outcome: string | null; source: string; checked_at: string;
  }[];
  const answered = rows.filter((r) => r.outcome !== 'busy' && r.outcome !== 'invalid');
  const bySite = new Map<string, CheckedSite>();
  const bySource = new Map<string, { checks: number; hosts: Set<string> }>();
  for (const r of answered) {
    const site = bySite.get(r.host) ?? { host: r.host, paths: [], checks: 0, tone: r.tone, builtWith: r.built_with, sources: [], lastChecked: r.checked_at };
    site.checks++;
    if (r.path && r.path !== '/' && !site.paths.includes(r.path)) site.paths.push(r.path);
    if (!site.sources.includes(r.source)) site.sources.push(r.source);
    bySite.set(r.host, site);
    const source = bySource.get(r.source) ?? { checks: 0, hosts: new Set<string>() };
    source.checks++;
    source.hosts.add(r.host);
    bySource.set(r.source, source);
  }
  const sites = [...bySite.values()];
  return {
    checks: answered.length,
    sites: sites.length,
    wordpress: sites.filter((s) => s.builtWith === 'WordPress').length,
    refused: rows.length - answered.length,
    bySource: [...bySource].map(([source, s]) => ({ source, checks: s.checks, sites: s.hosts.size })).sort((a, b) => b.checks - a.checks),
    recent: sites.slice(0, limit),
  };
}
