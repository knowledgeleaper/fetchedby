import assert from 'node:assert/strict';
import test from 'node:test';
import { AnalyticsStore } from '../src/db.ts';
import { call } from './httpHarness.ts';

test('the server card lists the read-only tools without a token, while /mcp still asks for sign-in', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    const card = await call(store, 'GET', '/.well-known/mcp/server-card.json', undefined, { 'user-agent': 'GlamaBot/1.0' });
    assert.equal(card.status, 200);
    assert.equal(card.json.serverInfo.name, 'fetchedby');
    assert.equal(card.json.authentication.required, true);
    const names = card.json.tools.map((t: { name: string }) => t.name);
    assert.ok(names.includes('query_metric'));
    assert.ok(!names.includes('rotate_token') && !names.includes('get_credit'));
    assert.ok(card.json.tools.every((t: { inputSchema?: unknown }) => t.inputSchema));
    const fetches = store.db.prepare("SELECT path FROM events WHERE site_id = 'useagentpulse'").all() as { path: string }[];
    assert.deepEqual(fetches.map((r) => r.path), ['/.well-known/mcp/server-card.json']);
    const mcp = await call(store, 'POST', '/mcp', { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
    assert.equal(mcp.status, 401);
    assert.match(mcp.headers['www-authenticate'], /resource_metadata=/);
  } finally {
    store.close();
  }
});
