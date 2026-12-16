import assert from 'node:assert/strict';
import test from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { AnalyticsStore } from '../src/db.ts';
import { WORDPRESS_PLUGIN_PATH, wordpressPluginZip } from '../src/wordpressPluginRoute.ts';
import { call } from './httpHarness.ts';

function unzip(zip: Buffer): Map<string, string> {
  const files = new Map<string, string>();
  const end = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let at = zip.readUInt32LE(end + 16);
  for (let i = 0; i < zip.readUInt16LE(end + 10); i++) {
    const nameLength = zip.readUInt16LE(at + 28);
    const offset = zip.readUInt32LE(at + 42);
    const size = zip.readUInt32LE(at + 20);
    const name = zip.subarray(at + 46, at + 46 + nameLength).toString('utf8');
    const dataStart = offset + 30 + zip.readUInt16LE(offset + 26);
    files.set(name, inflateRawSync(zip.subarray(dataStart, dataStart + size)).toString('utf8'));
    at += 46 + nameLength;
  }
  return files;
}

test('the WordPress plugin downloads as an installable zip', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const res = await call(store, 'GET', WORDPRESS_PLUGIN_PATH);
    assert.equal(res.status, 200);
    assert.equal(res.headers['content-type'], 'application/zip');
    assert.match(res.headers['content-disposition'], /fetchedby-wordpress\.zip/);
    const download = store.db.prepare('SELECT path FROM events WHERE site_id = ?').get('useagentpulse') as { path: string } | undefined;
    assert.equal(download?.path, WORDPRESS_PLUGIN_PATH);
  } finally {
    store.close();
  }
  const files = unzip(wordpressPluginZip());
  assert.match(files.get('fetchedby/fetchedby.php') ?? '', /Plugin Name:\s+FetchedBy/);
  assert.ok(files.has('fetchedby/readme.txt'));
  assert.ok([...files.keys()].every((name) => name.startsWith('fetchedby/') && !name.includes('/.')));
  assert.match(files.get('fetchedby/includes/server-event.php') ?? '', /'surface'\s+=> 'http_edge'/);
});
