import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { gzipSync } from 'node:zlib';
import { AnalyticsStore } from '../src/db.ts';
import { readDbipFiles } from '../src/dbipFiles.ts';
import { linkTagProps } from '../src/linkTags.ts';
import { querySemanticMetric } from '../src/metrics.ts';
import { useNetworkTables } from '../src/networkLookup.ts';
import type { CampaignRow } from '../src/campaignReport.ts';

test('link tags read campaign, source, medium and content', () => {
  assert.deepEqual(linkTagProps('/p?utm_source=HubSpot&utm_medium=Email&utm_campaign=Dec-Renewal&utm_content=button-a'), {
    source_tag: 'hubspot', campaign: 'Dec-Renewal', medium: 'email', content: 'button-a',
  });
  assert.deepEqual(linkTagProps('/p'), {});
});

test('campaign clicks separate email-security scanners from people, with variants and conversions', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ipdb-'));
  writeFileSync(join(dir, 'c.csv.gz'), gzipSync(['5.0.0.0,5.255.255.255,US', '67.231.0.0,67.231.255.255,US'].join('\n')));
  writeFileSync(join(dir, 'a.csv.gz'), gzipSync(['5.0.0.0,5.255.255.255,7922,"Comcast Cable"', '67.231.0.0,67.231.255.255,22843,"Proofpoint, Inc."'].join('\n')));
  useNetworkTables(await readDbipFiles(join(dir, 'c.csv.gz'), join(dir, 'a.csv.gz')));
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const link = (content: string) => `/pricing?utm_source=hubspot&utm_medium=email&utm_campaign=dec&utm_content=${content}`;
    const chrome = 'Mozilla/5.0 Chrome/130.0';
    store.ingest({ siteId: 's', surface: 'http_edge', eventName: 'pageview', userAgent: chrome, ip: '67.231.1.1', path: link('a') });
    store.ingest({ siteId: 's', surface: 'http_edge', eventName: 'pageview', userAgent: chrome, ip: '67.231.1.2', path: link('b') });
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, ip: '5.1.1.1', sessionId: 'p1', path: link('a'), behavior: { pointerEntropy: 0.6 } });
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'signup', userAgent: chrome, ip: '5.1.1.1', sessionId: 'p1', path: '/thanks', behavior: { pointerEntropy: 0.6 } });
    store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: chrome, ip: '5.1.1.3', sessionId: 'p2', path: link('b'), behavior: { pointerEntropy: 0.6 } });

    const scanner = store.db.prepare("SELECT actor_type, actor_name FROM events WHERE asn = 22843 LIMIT 1").get();
    assert.deepEqual({ ...scanner }, { actor_type: 'generic_bot', actor_name: 'Proofpoint link scanner' });

    const [row] = querySemanticMetric(store, 'campaigns', 's', 24).data as CampaignRow[];
    assert.equal(row.campaign, 'dec');
    assert.equal(row.medium, 'email');
    assert.equal(row.arrivals, 4);
    assert.equal(row.people, 2);
    assert.equal(row.linkScanners, 2);
    assert.equal(row.peopleShare, 0.5);
    assert.equal(row.conversions, 1);
    assert.deepEqual(row.variants, [{ content: 'a', people: 1, conversions: 1 }, { content: 'b', people: 1, conversions: 0 }]);
  } finally {
    useNetworkTables(null);
    store.close();
  }
});

test('cloud link scanners opening several tagged links at once are not people, and wrapped tags rejoin their campaign', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ipdb-'));
  writeFileSync(join(dir, 'c.csv.gz'), gzipSync(['5.0.0.0,5.255.255.255,US', '40.0.0.0,40.255.255.255,US'].join('\n')));
  writeFileSync(join(dir, 'a.csv.gz'), gzipSync(['5.0.0.0,5.255.255.255,7922,"Comcast Cable"', '40.0.0.0,40.255.255.255,8075,"Microsoft Corporation"'].join('\n')));
  useNetworkTables(await readDbipFiles(join(dir, 'c.csv.gz'), join(dir, 'a.csv.gz')));
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const tag = 'utm_source=agency&utm_medium=email&utm_campaign=dec-2026-12&utm_content=uk';
    const view = (ip: string, sessionId: string, path: string, timestamp: string) =>
      store.ingest({ siteId: 's', surface: 'web_js', eventName: 'pageview', userAgent: 'Mozilla/5.0 Chrome/130.0', ip, sessionId, path, timestamp, behavior: { pointerEntropy: 0.6 } });
    view('40.1.1.1', 'safe1', `/demo?${tag}`, '2026-12-16T13:22:06.100Z');
    view('40.1.1.2', 'safe2', `/story?${tag}`, '2026-12-16T13:22:07.300Z');
    view('40.1.1.3', 'safe3', '/demo?utm_source=agency&utm_medium=email&utm_campaign=dec-2026-', '2026-12-16T13:22:07.900Z');
    view('40.2.2.2', 'office', `/demo?${tag}`, '2026-12-16T15:00:00.000Z');
    view('5.1.1.1', 'home', `/story?${tag}`, '2026-12-16T15:00:01.000Z');

    const rows = (querySemanticMetric(store, 'campaigns', 's', 24 * 365 * 10).data as CampaignRow[]).filter((r) => r.campaign.startsWith('dec'));
    assert.deepEqual(rows.map((r) => r.campaign), ['dec-2026-12']);
    assert.equal(rows[0].arrivals, 5);
    assert.equal(rows[0].linkScanners, 3);
    assert.equal(rows[0].people, 2);
  } finally {
    useNetworkTables(null);
    store.close();
  }
});
