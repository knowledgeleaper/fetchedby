import type { DatabaseSync } from 'node:sqlite';
import { runAiCheck } from './aiCheck.ts';
import { accountContactsFor } from './accountContacts.ts';
import { aiCheckAdvice } from './aiCheckAdvice.ts';
import { aiCheckLaunchEmail, type LaunchSite } from './aiCheckLaunchEmail.ts';
import type { AnalyticsStore } from './db.ts';
import { isPlaceholderEmail } from './placeholderEmail.ts';
import { type PageFetcher, publicUrl, safeFetch } from './safeFetch.ts';
import type { Mailer } from './sesMail.ts';
import { siteAiChecksFor } from './siteAiChecks.ts';

export interface LaunchRecipient { email: string; siteIds: string[] }
export interface LaunchOptions { skipSites: string[]; publicUrl: string; replyTo?: string; fetchPage?: PageFetcher }

// Account holders only: login emails that can receive mail and confirmed recovery addresses, never weekly-report readers
export function launchRecipients(db: DatabaseSync, skipSites: string[]): LaunchRecipient[] {
  accountContactsFor(db);
  db.exec('CREATE TABLE IF NOT EXISTS ai_check_launch_sent (email TEXT PRIMARY KEY, sent_at TEXT NOT NULL)');
  const rows = db.prepare(`
    SELECT u.email, m.site_id AS siteId FROM site_memberships m JOIN users u ON u.id = m.user_id
    UNION SELECT c.email, m.site_id FROM site_memberships m JOIN account_contacts c ON c.user_id = m.user_id WHERE c.confirmed_at IS NOT NULL`)
    .all() as Array<{ email: string; siteId: string }>;
  const sent = new Set((db.prepare('SELECT email FROM ai_check_launch_sent').all() as Array<{ email: string }>).map((r) => r.email));
  const skip = new Set(skipSites);
  const byEmail = new Map<string, LaunchRecipient>();
  for (const { email, siteId } of rows) {
    const key = email.toLowerCase();
    if (isPlaceholderEmail(email) || skip.has(siteId) || sent.has(key)) continue;
    const r = byEmail.get(key) ?? byEmail.set(key, { email, siteIds: [] }).get(key)!;
    if (!r.siteIds.includes(siteId)) r.siteIds.push(siteId);
  }
  return [...byEmail.values()];
}

async function scoreSite(store: AnalyticsStore, siteId: string, fetchPage: PageFetcher): Promise<LaunchSite> {
  const site = store.getSite(siteId);
  const saved = siteAiChecksFor(store.db).latest(siteId);
  const name = site?.name ?? siteId;
  if (saved) return { siteId, name, url: saved.url, advice: saved.advice };
  const url = site?.domain ? publicUrl(site.domain) : null;
  if (!url) return { siteId, name, url: null, advice: null };
  const report = await runAiCheck(url, fetchPage);
  const advice = aiCheckAdvice(report);
  siteAiChecksFor(store.db).save({ siteId, url: report.url, checkedAt: report.checkedAt, advice });
  return { siteId, name, url: report.url, advice };
}

export async function scoreSites(store: AnalyticsStore, siteIds: string[], fetchPage: PageFetcher = safeFetch): Promise<Map<string, LaunchSite>> {
  const scored = new Map<string, LaunchSite>();
  for (const siteId of new Set(siteIds)) scored.set(siteId, await scoreSite(store, siteId, fetchPage));
  return scored;
}

export async function sendAiCheckLaunch(store: AnalyticsStore, mailer: Mailer, recipients: LaunchRecipient[], options: LaunchOptions): Promise<number> {
  const scored = await scoreSites(store, recipients.flatMap((r) => r.siteIds), options.fetchPage);
  const mark = store.db.prepare('INSERT OR IGNORE INTO ai_check_launch_sent (email, sent_at) VALUES (?, ?)');
  let sent = 0;
  for (const r of recipients) {
    await mailer.send(aiCheckLaunchEmail(r.email, r.siteIds.map((id) => scored.get(id)!), options.publicUrl, options.replyTo));
    mark.run(r.email.toLowerCase(), new Date().toISOString());
    sent += 1;
  }
  return sent;
}
