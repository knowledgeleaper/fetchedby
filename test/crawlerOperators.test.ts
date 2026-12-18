import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { AnalyticsStore } from '../src/db.ts';
import { readDbipFiles } from '../src/dbipFiles.ts';
import { recountOperatorCrawls } from '../src/operatorCrawlRecount.ts';
import { useNetworkTables } from '../src/networkLookup.ts';

test('an automated browser from Meta\'s own network is named Meta crawler; one from a rented cloud is not', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ipdb-'));
  writeFileSync(join(dir, 'c.csv.gz'), gzipSync(['3.0.0.0,3.255.255.255,US', '31.13.0.0,31.13.255.255,US'].join('\n')));
  writeFileSync(join(dir, 'a.csv.gz'), gzipSync(['3.0.0.0,3.255.255.255,16509,"Amazon.com, Inc."', '31.13.0.0,31.13.255.255,32934,"Facebook, Inc."'].join('\n')));
  useNetworkTables(await readDbipFiles(join(dir, 'c.csv.gz'), join(dir, 'a.csv.gz')));
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const headless = { siteId: 's', surface: 'web_js' as const, eventName: 'pageview', userAgent: 'Mozilla/5.0 HeadlessChrome/130.0', behavior: { webdriver: true } };
    store.ingest({ ...headless, sessionId: 'm', path: '/meta', ip: '31.13.1.2' });
    store.ingest({ ...headless, sessionId: 'a', path: '/aws', ip: '3.4.5.6' });
    const names = store.db.prepare('SELECT path, actor_type, actor_name FROM events ORDER BY id').all().map((r) => ({ ...r }));
    assert.deepEqual(names, [
      { path: '/meta', actor_type: 'browser_agent', actor_name: 'Meta crawler (Chrome)' },
      { path: '/aws', actor_type: 'browser_agent', actor_name: 'BrowserAgent(Chrome)' },
    ]);
  } finally {
    useNetworkTables(null);
    store.close();
  }
});

test('a browser on Meta\'s network with no automation flags is still the Meta crawler, and stored views are recounted', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ipdb-'));
  writeFileSync(join(dir, 'c.csv.gz'), gzipSync(['5.0.0.0,5.255.255.255,US', '31.13.0.0,31.13.255.255,US'].join('\n')));
  writeFileSync(join(dir, 'a.csv.gz'), gzipSync(['5.0.0.0,5.255.255.255,7922,"Comcast Cable"', '31.13.0.0,31.13.255.255,32934,"Facebook, Inc."'].join('\n')));
  useNetworkTables(await readDbipFiles(join(dir, 'c.csv.gz'), join(dir, 'a.csv.gz')));
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const plain = { siteId: 's', surface: 'web_js' as const, eventName: 'pageview', userAgent: 'Mozilla/5.0 Chrome/130.0', behavior: { webdriver: false } };
    store.ingest({ ...plain, sessionId: 'm', path: '/meta', ip: '31.13.1.2' });
    store.ingest({ ...plain, sessionId: 'p', path: '/person', ip: '5.1.1.1' });
    store.db.exec(`UPDATE events SET actor_type = 'human', actor_name = 'Chrome' WHERE path = '/meta'`);
    store.ingest({ ...plain, sessionId: 'n', path: '/new', ip: '31.13.1.3' });

    assert.equal(recountOperatorCrawls(store.db), 1);
    const names = store.db.prepare('SELECT path, actor_type, actor_name FROM events ORDER BY id').all().map((r) => ({ ...r }));
    assert.deepEqual(names, [
      { path: '/meta', actor_type: 'browser_agent', actor_name: 'Meta crawler (Chrome)' },
      { path: '/person', actor_type: 'human', actor_name: 'Chrome' },
      { path: '/new', actor_type: 'browser_agent', actor_name: 'Meta crawler (Chrome)' },
    ]);
  } finally {
    useNetworkTables(null);
    store.close();
  }
});
