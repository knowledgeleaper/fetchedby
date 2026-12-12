import type { DatabaseSync } from 'node:sqlite';

export interface Commission {
  paymentRef: string; code: string; userId: number; grossCents: number; feeCents: number; feeEstimated: boolean;
  commissionCents: number; earnedAt: string; reversedAt: string | null; paidOutAt: string | null;
}
export interface CommissionTotals { payments: number; grossCents: number; feeCents: number; earnedCents: number; paidCents: number; owedCents: number }
export interface MonthLine extends CommissionTotals { code: string; month: string }

const TOTALS = `COUNT(*) AS payments, COALESCE(SUM(gross_cents), 0) AS grossCents, COALESCE(SUM(fee_cents), 0) AS feeCents,
  COALESCE(SUM(commission_cents), 0) AS earnedCents,
  COALESCE(SUM(CASE WHEN paid_out_at IS NOT NULL THEN commission_cents END), 0) AS paidCents,
  COALESCE(SUM(CASE WHEN paid_out_at IS NULL THEN commission_cents END), 0) AS owedCents`;

// One row per payment, keyed by the payment's own reference, so a payment reported twice earns once
export class ReferralCommissions {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS referral_commissions (
      payment_ref TEXT PRIMARY KEY,
      code TEXT NOT NULL REFERENCES referrers(code),
      user_id INTEGER NOT NULL,
      gross_cents INTEGER NOT NULL,
      fee_cents INTEGER NOT NULL,
      fee_estimated INTEGER NOT NULL DEFAULT 0,
      commission_cents INTEGER NOT NULL,
      earned_at TEXT NOT NULL,
      reversed_at TEXT,
      paid_out_at TEXT)`);
  }

  add(c: Omit<Commission, 'reversedAt' | 'paidOutAt'>): boolean {
    return Number(this.db.prepare(`INSERT OR IGNORE INTO referral_commissions
      (payment_ref, code, user_id, gross_cents, fee_cents, fee_estimated, commission_cents, earned_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(c.paymentRef, c.code, c.userId, c.grossCents, c.feeCents, c.feeEstimated ? 1 : 0, c.commissionCents, c.earnedAt).changes) > 0;
  }

  // A refunded payment earns nothing; if the commission was already paid out, it shows as owed back in the report
  reverse(paymentRef: string, at: string): boolean {
    return Number(this.db.prepare('UPDATE referral_commissions SET reversed_at = ? WHERE payment_ref = ? AND reversed_at IS NULL').run(at, paymentRef).changes) > 0;
  }

  markPaid(code: string, through: string, at: string): number {
    return Number(this.db.prepare(`UPDATE referral_commissions SET paid_out_at = ?
      WHERE code = ? AND paid_out_at IS NULL AND reversed_at IS NULL AND earned_at < ?`).run(at, code, through).changes);
  }

  totals(code: string): CommissionTotals {
    return this.db.prepare(`SELECT ${TOTALS} FROM referral_commissions WHERE code = ? AND reversed_at IS NULL`).get(code) as unknown as CommissionTotals;
  }

  reversedButPaid(code: string): number {
    return Number((this.db.prepare('SELECT COALESCE(SUM(commission_cents), 0) AS n FROM referral_commissions WHERE code = ? AND reversed_at IS NOT NULL AND paid_out_at IS NOT NULL')
      .get(code) as { n: number }).n);
  }

  byMonth(code?: string): MonthLine[] {
    return this.db.prepare(`SELECT code, substr(earned_at, 1, 7) AS month, ${TOTALS} FROM referral_commissions
      WHERE reversed_at IS NULL ${code ? 'AND code = ?' : ''} GROUP BY code, month ORDER BY month DESC, code`).all(...(code ? [code] : [])) as unknown as MonthLine[];
  }
}

const stores = new WeakMap<DatabaseSync, ReferralCommissions>();

export function referralCommissionsFor(db: DatabaseSync): ReferralCommissions {
  let found = stores.get(db);
  if (!found) {
    found = new ReferralCommissions(db);
    stores.set(db, found);
  }
  return found;
}
