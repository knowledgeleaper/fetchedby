import type { DatabaseSync } from 'node:sqlite';

export interface Attribution { userId: number; code: string; createdAt: string; firstPaidAt: string | null }

const COLUMNS = 'user_id AS userId, code, created_at AS createdAt, first_paid_at AS firstPaidAt';

// One referrer per account, fixed when the account is made; the commission window starts at its first payment
export class ReferralAttributions {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS referral_attributions (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      code TEXT NOT NULL REFERENCES referrers(code),
      created_at TEXT NOT NULL,
      first_paid_at TEXT)`);
  }

  attribute(userId: number, code: string, now = new Date()): void {
    this.db.prepare('INSERT OR IGNORE INTO referral_attributions (user_id, code, created_at) VALUES (?, ?, ?)').run(userId, code, now.toISOString());
  }

  forUser(userId: number): Attribution | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM referral_attributions WHERE user_id = ?`).get(userId) as Attribution | undefined;
  }

  // Renewals arrive with only a site; any attributed member of it counts
  forSite(siteId: string): Attribution | undefined {
    return this.db.prepare(`SELECT a.user_id AS userId, a.code, a.created_at AS createdAt, a.first_paid_at AS firstPaidAt FROM referral_attributions a
      JOIN site_memberships m ON m.user_id = a.user_id WHERE m.site_id = ? ORDER BY a.created_at LIMIT 1`).get(siteId) as Attribution | undefined;
  }

  markFirstPaid(userId: number, at: string): void {
    this.db.prepare('UPDATE referral_attributions SET first_paid_at = ? WHERE user_id = ? AND first_paid_at IS NULL').run(at, userId);
  }

  countFor(code: string): { accounts: number; paying: number } {
    return this.db.prepare('SELECT COUNT(*) AS accounts, COUNT(first_paid_at) AS paying FROM referral_attributions WHERE code = ?').get(code) as { accounts: number; paying: number };
  }
}

const stores = new WeakMap<DatabaseSync, ReferralAttributions>();

export function referralAttributionsFor(db: DatabaseSync): ReferralAttributions {
  let found = stores.get(db);
  if (!found) {
    found = new ReferralAttributions(db);
    stores.set(db, found);
  }
  return found;
}
