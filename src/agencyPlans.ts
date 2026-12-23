import type { DatabaseSync } from 'node:sqlite';

export interface AgencyPlan { userId: number; paidUntil: string; siteLimit: number }

// One row per account that bought the agency bundle; the sites it covers carry plan 'agency' in subscriptions
export class AgencyPlans {
  db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS agency_plans (user_id INTEGER PRIMARY KEY, paid_until TEXT NOT NULL, site_limit INTEGER NOT NULL, updated_at TEXT NOT NULL)`);
  }

  get(userId: number): AgencyPlan | null {
    const r = this.db.prepare('SELECT paid_until, site_limit FROM agency_plans WHERE user_id = ?').get(userId) as { paid_until: string; site_limit: number } | undefined;
    return r ? { userId, paidUntil: r.paid_until, siteLimit: Number(r.site_limit) } : null;
  }

  set(plan: AgencyPlan): void {
    this.db.prepare(`INSERT INTO agency_plans (user_id, paid_until, site_limit, updated_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET paid_until = excluded.paid_until, site_limit = excluded.site_limit, updated_at = excluded.updated_at`)
      .run(plan.userId, plan.paidUntil, plan.siteLimit, new Date().toISOString());
  }
}

const plans = new WeakMap<DatabaseSync, AgencyPlans>();
export function agencyPlansFor(db: DatabaseSync): AgencyPlans {
  let found = plans.get(db);
  if (!found) plans.set(db, (found = new AgencyPlans(db)));
  return found;
}
