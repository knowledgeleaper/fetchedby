import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

const IDLE_MS = 30 * 60_000;
const ready = new WeakSet<DatabaseSync>();

// Sessions are grouped here rather than in the visitor's browser, so the page script stores nothing on the device.
// The visitor ID changes daily, so a session also ends at midnight UTC.
export function serverSessionId(db: DatabaseSync, siteId: string, visitorId: string, timestamp: string): string {
  if (!ready.has(db)) {
    db.exec('CREATE INDEX IF NOT EXISTS idx_events_visitor ON events(site_id, actor_id, timestamp)');
    ready.add(db);
  }
  const earliest = new Date(Date.parse(timestamp) - IDLE_MS).toISOString();
  const last = db.prepare(`SELECT session_id FROM events WHERE site_id = ? AND actor_id = ? AND surface = 'web_js'
    AND timestamp >= ? AND timestamp <= ? AND session_id IS NOT NULL ORDER BY timestamp DESC LIMIT 1`)
    .get(siteId, visitorId, earliest, timestamp) as { session_id: string } | undefined;
  return last?.session_id ?? randomUUID();
}
