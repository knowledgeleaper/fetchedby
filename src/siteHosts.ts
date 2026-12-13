import type { DatabaseSync } from 'node:sqlite';

export const bareHost = (host: string) => host.split(':')[0].toLowerCase().replace(/^www\./, '');

// The hosts a site's pages are served from, learned from its tracking tag, so links between its own pages aren't counted as arrivals
export class SiteHosts {
  db: DatabaseSync;
  known = new Set<string>();

  constructor(db: DatabaseSync) {
    this.db = db;
    db.exec(`CREATE TABLE IF NOT EXISTS site_hosts (site_id TEXT NOT NULL, host TEXT NOT NULL, first_seen TEXT NOT NULL, PRIMARY KEY (site_id, host))`);
  }

  seen(siteId: string, host: string): void {
    const bare = bareHost(host);
    if (!/^[a-z0-9.-]{1,253}$/.test(bare) || this.known.has(`${siteId} ${bare}`)) return;
    // Caps the table against a script that sends made-up hosts
    if (this.known.size > 50_000) return;
    this.known.add(`${siteId} ${bare}`);
    this.db.prepare('INSERT OR IGNORE INTO site_hosts (site_id, host, first_seen) VALUES (?, ?, ?)').run(siteId, bare, new Date().toISOString());
  }

  forSite(siteId: string): string[] {
    return (this.db.prepare('SELECT host FROM site_hosts WHERE site_id = ? ORDER BY first_seen LIMIT 20').all(siteId) as { host: string }[]).map((r) => r.host);
  }
}

const stores = new WeakMap<DatabaseSync, SiteHosts>();
export function siteHostsFor(db: DatabaseSync): SiteHosts {
  let hosts = stores.get(db);
  if (!hosts) stores.set(db, (hosts = new SiteHosts(db)));
  return hosts;
}
