import type { DatabaseSync } from 'node:sqlite';
import { type TrackingRule, trackingRulesFor } from './trackingRuleStore.ts';

export interface SiteGoal { ruleId: number; setAt: string; setBy: string }

// The tracking rule that says which ad clicks count as engaged visits for ad click feedback
export class SiteGoals {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec('CREATE TABLE IF NOT EXISTS site_goals (site_id TEXT PRIMARY KEY, rule_id INTEGER NOT NULL, set_at TEXT NOT NULL, set_by TEXT NOT NULL)');
  }

  get(siteId: string): SiteGoal | undefined {
    const row = this.db.prepare('SELECT rule_id, set_at, set_by FROM site_goals WHERE site_id = ?').get(siteId) as { rule_id: number; set_at: string; set_by: string } | undefined;
    return row ? { ruleId: row.rule_id, setAt: row.set_at, setBy: row.set_by } : undefined;
  }

  // A goal whose rule has since been removed no longer applies
  activeRule(siteId: string): TrackingRule | undefined {
    const goal = this.get(siteId);
    const rule = goal ? trackingRulesFor(this.db).get(siteId, goal.ruleId) : undefined;
    return rule && !rule.removedAt ? rule : undefined;
  }

  set(siteId: string, ruleId: number, actor: string, now = new Date()): void {
    this.db.prepare(`INSERT INTO site_goals (site_id, rule_id, set_at, set_by) VALUES (?, ?, ?, ?)
      ON CONFLICT(site_id) DO UPDATE SET rule_id = excluded.rule_id, set_at = excluded.set_at, set_by = excluded.set_by`)
      .run(siteId, ruleId, now.toISOString(), actor.slice(0, 80));
  }

  clear(siteId: string): boolean {
    return this.db.prepare('DELETE FROM site_goals WHERE site_id = ?').run(siteId).changes > 0;
  }
}

const stores = new WeakMap<DatabaseSync, SiteGoals>();

export function siteGoalsFor(db: DatabaseSync): SiteGoals {
  let found = stores.get(db);
  if (!found) {
    found = new SiteGoals(db);
    stores.set(db, found);
  }
  return found;
}
