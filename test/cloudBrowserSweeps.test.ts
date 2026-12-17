import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { recountCloudSweeps, reflagDataCentres } from '../src/cloudBrowserSweeps.ts';
import { isDataCentre } from '../src/dataCentres.ts';
import { AnalyticsStore } from '../src/db.ts';
import { readDbipFiles } from '../src/dbipFiles.ts';
import { useNetworkTables } from '../src/networkLookup.ts';

const HOSTS = ['HostPapa', 'EGIHosting', 'FDCservers.net', 'Ace Data Centers, Inc.', 'HOSTKEY B.V.', 'HostRoyale LLC', 'Shock Hosting LLC'];

async function withNetworks(run: (store: AnalyticsStore) => void): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'ipdb-'));
  const ranges = HOSTS.map((_, i) => `10.${i}.0.0,10.${i}.255.255`);
  writeFileSync(join(dir, 'c.csv.gz'), gzipSync(['5.0.0.0,5.255.255.255,US', ...ranges.map((r) => `${r},US`)].join('\n')));
  writeFileSync(join(dir, 'a.csv.gz'), gzipSync(['5.0.0.0,5.255.255.255,7922,"Comcast Cable"', ...ranges.map((r, i) => `${r},${64500 + i},"${HOSTS[i]}"`)].join('\n')));
  useNetworkTables(await readDbipFiles(join(dir, 'c.csv.gz'), join(dir, 'a.csv.gz')));
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    run(store);
  } finally {
    useNetworkTables(null);
    store.close();
  }
}

const chrome = 'Mozilla/5.0 Chrome/130.0';
const at = (seconds: number) => new Date(Date.UTC(2026, 11, 17, 19, 20, seconds)).toISOString();
const later = new Date(Date.UTC(2026, 11, 17, 20, 0));
const actors = (store: AnalyticsStore) =>
  (store.db.prepare(`SELECT session_id, actor_type FROM events WHERE event_name = 'pageview' ORDER BY id`).all() as Array<{ session_id: string; actor_type: string }>)
    .map((r) => `${r.session_id}:${r.actor_type}`);

test('hosting networks with run-together names count as data centres; home ISPs and Cloudflare do not', () => {
  for (const name of HOSTS) assert.equal(isDataCentre(null, name), true, name);
  assert.equal(isDataCentre(397423, 'Tier.Net Technologies LLC'), true);
  assert.equal(isDataCentre(null, 'Comcast Cable Communications, LLC'), false);
  assert.equal(isDataCentre(null, 'Cloudflare, Inc.'), false);
  assert.equal(isDataCentre(null, 'Ghost Networks'), false);
});

test('one-page views from six cloud networks within two minutes are recounted as a sweep', () =>
  withNetworks((store) => {
    HOSTS.slice(0, 6).forEach((_, i) =>
      store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, ip: `10.${i}.0.1`, sessionId: `c${i}`, path: '/story', timestamp: at(i * 5) }));
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, ip: '5.1.1.1', sessionId: 'home', path: '/story', timestamp: at(10) });

    assert.equal(recountCloudSweeps(store.db, later), 6);
    assert.deepEqual(actors(store), ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'].map((s) => `${s}:browser_agent`).concat('home:human'));
  }));

test('a cloud visitor who reads on, or too few networks at once, stays a person', () =>
  withNetworks((store) => {
    HOSTS.slice(0, 4).forEach((_, i) =>
      store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, ip: `10.${i}.0.1`, sessionId: `c${i}`, path: '/story', timestamp: at(i) }));
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, ip: '10.5.0.1', sessionId: 'reader', path: '/story', timestamp: at(6) });
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, ip: '10.5.0.1', sessionId: 'reader', path: '/pricing', timestamp: at(40) });

    assert.equal(recountCloudSweeps(store.db, later), 0);
    assert.ok(actors(store).every((a) => a.endsWith(':human')));
  }));

test('views stored before a network was known as hosting get the data-centre flag', () =>
  withNetworks((store) => {
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, ip: '10.0.0.1', sessionId: 'a', path: '/' });
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, ip: '5.1.1.1', sessionId: 'b', path: '/' });
    store.db.exec('UPDATE events SET data_centre = 0');

    assert.equal(reflagDataCentres(store.db), 1);
    const flags = store.db.prepare('SELECT network, data_centre FROM events ORDER BY id').all().map((r) => ({ ...r }));
    assert.deepEqual(flags, [{ network: 'HostPapa', data_centre: 1 }, { network: 'Comcast Cable', data_centre: 0 }]);
  }));
