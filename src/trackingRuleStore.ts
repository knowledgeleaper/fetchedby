import type { DatabaseSync } from 'node:sqlite';
import type { ParsedRule, RuleKind } from './trackingRule.ts';

export interface TrackingRule extends ParsedRule {
  id: number;
  siteId: string;
  createdAt: string;
  createdBy: string;
  removedAt?: string;
  removedBy?: string;
}

interface RuleRow {
  id: number; site_id: string; name: string; kind: string; page: string; selector: string | null; text: string | null; target: string | null;
  threshold: number | null; created_at: string; created_by: string; removed_at: string | null; removed_by: string | null;
}

const toRule = (r: RuleRow): TrackingRule => ({
  id: r.id, siteId: r.site_id, name: r.name, kind: r.kind as RuleKind, page: r.page,
  selector: r.selector ?? undefined, text: r.text ?? undefined, target: r.target ?? undefined, threshold: r.threshold ?? undefined,
  createdAt: r.created_at, createdBy: r.created_by, removedAt: r.removed_at ?? undefined, removedBy: r.removed_by ?? undefined,
});

const MAX_ACTIVE_RULES = 50;

// Removing a rule only stamps it, so every change stays in the history and can be undone
export class TrackingRuleStore {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS tracking_rules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      site_id TEXT NOT NULL,
      name TEXT NOT NULL,
      kind TEXT NOT NULL,
      page TEXT NOT NULL,
      selector TEXT,
      text TEXT,
      target TEXT,
      threshold INTEGER,
      created_at TEXT NOT NULL,
      created_by TEXT NOT NULL,
      removed_at TEXT,
      removed_by TEXT);
    CREATE INDEX IF NOT EXISTS idx_tracking_rules_site ON tracking_rules(site_id, removed_at);`);
  }

  list(siteId: string, opts: { includeRemoved?: boolean } = {}): TrackingRule[] {
    const sql = `SELECT * FROM tracking_rules WHERE site_id = ?${opts.includeRemoved ? '' : ' AND removed_at IS NULL'} ORDER BY id`;
    return (this.db.prepare(sql).all(siteId) as unknown as RuleRow[]).map(toRule);
  }

  get(siteId: string, id: number): TrackingRule | undefined {
    const row = this.db.prepare('SELECT * FROM tracking_rules WHERE site_id = ? AND id = ?').get(siteId, id) as RuleRow | undefined;
    return row ? toRule(row) : undefined;
  }

  add(siteId: string, rule: ParsedRule, actor: string, now = new Date()): TrackingRule | { error: string } {
    const active = this.list(siteId);
    if (active.length >= MAX_ACTIVE_RULES) return { error: `a site can have up to ${MAX_ACTIVE_RULES} rules; remove one first` };
    if (active.some((r) => r.name.toLowerCase() === rule.name.toLowerCase())) return { error: `there is already a rule called "${rule.name}"` };
    const res = this.db.prepare(`INSERT INTO tracking_rules (site_id, name, kind, page, selector, text, target, threshold, created_at, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(siteId, rule.name, rule.kind, rule.page, rule.selector ?? null, rule.text ?? null, rule.target ?? null, rule.threshold ?? null, now.toISOString(), actor.slice(0, 80));
    return this.get(siteId, Number(res.lastInsertRowid))!;
  }

  remove(siteId: string, id: number, actor: string, now = new Date()): boolean {
    return this.db.prepare('UPDATE tracking_rules SET removed_at = ?, removed_by = ? WHERE site_id = ? AND id = ? AND removed_at IS NULL')
      .run(now.toISOString(), actor.slice(0, 80), siteId, id).changes > 0;
  }

  restore(siteId: string, id: number): TrackingRule | { error: string } {
    const rule = this.get(siteId, id);
    if (!rule?.removedAt) return { error: 'no removed rule with that id' };
    if (this.list(siteId).some((r) => r.name.toLowerCase() === rule.name.toLowerCase())) return { error: `there is already a rule called "${rule.name}"` };
    this.db.prepare('UPDATE tracking_rules SET removed_at = NULL, removed_by = NULL WHERE site_id = ? AND id = ?').run(siteId, id);
    return this.get(siteId, id)!;
  }
}

const stores = new WeakMap<DatabaseSync, TrackingRuleStore>();

export function trackingRulesFor(db: DatabaseSync): TrackingRuleStore {
  let found = stores.get(db);
  if (!found) {
    found = new TrackingRuleStore(db);
    stores.set(db, found);
  }
  return found;
}
