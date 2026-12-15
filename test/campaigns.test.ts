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
