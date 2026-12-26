import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { AnalyticsStore } from '../src/db.ts';
import { call, facilitatorEnv, stubFacilitator, withEnv } from './httpHarness.ts';

const SCRIPT = readFileSync(new URL('../src/walletPay.js', import.meta.url), 'utf8');
const WALLET = '0x1111111111111111111111111111111111111111';

// Just enough DOM and wallet for walletPay.js: one form, status and result boxes, and an EIP-1193 provider
function fakePage(store: AnalyticsStore, fields: Record<string, string>, wallet: { reject?: boolean; chainId?: string }, mode = 'signup') {
  const listeners: Record<string, (e: unknown) => void> = {};
  const status = { textContent: '', className: '' };
  const result = { innerHTML: '' };
  const button = { disabled: false };
  const form = { hidden: false, getAttribute: (k: string) => (k === 'data-mode' ? mode : null), addEventListener: (t: string, fn: (e: unknown) => void) => { listeners[t] = fn; }, querySelector: () => button };
  const walletCalls: Array<{ method: string; params?: unknown[] }> = [];
  let chainId = wallet.chainId ?? '0x2105';
  const ethereum = {
    request: async ({ method, params }: { method: string; params?: unknown[] }) => {
      walletCalls.push({ method, params });
      if (method === 'eth_requestAccounts') return [WALLET];
      if (method === 'eth_chainId') return chainId;
      if (method === 'wallet_switchEthereumChain') { chainId = (params![0] as { chainId: string }).chainId; return null; }
      if (method === 'eth_signTypedData_v4') {
        if (wallet.reject) throw Object.assign(new Error('User rejected'), { code: 4001 });
        return '0x' + 'ab'.repeat(65);
      }
      throw new Error(`unexpected ${method}`);
    },
  };
  const requests: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
  const pageFetch = async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => {
    requests.push({ url, headers: init.headers, body: init.body ?? '' });
    const r = await call(store, init.method, url, init.body, init.headers);
    return { status: r.status, json: async () => r.json };
  };
  class FakeFormData { get(k: string) { return fields[k] ?? null; } }
  runInNewContext(SCRIPT, {
    document: { getElementById: (id: string) => ({ 'wallet-buy': form, 'wallet-status': status, 'wallet-result': result, 'wallet-dashboard': { addEventListener() {} } } as Record<string, unknown>)[id] ?? null },
    window: { ethereum },
    FormData: FakeFormData, fetch: pageFetch, crypto: globalThis.crypto, TextEncoder, btoa, Promise, Date, Math, Number, String, JSON, Uint8Array, Array, Error, Object,
  });
  const submit = async () => {
    listeners.submit({ preventDefault() {} });
    for (let i = 0; i < 50 && (button.disabled || !status.textContent); i++) await new Promise((r) => setTimeout(r, 5));
  };
  return { submit, status, result, form, walletCalls, requests };
}

test('the wallet page quotes, switches to Base, has the wallet sign a USDC authorisation, pays with x402 v2 and shows the new site', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const restoreEnv = withEnv(facilitatorEnv);
  const facilitator = stubFacilitator();
  try {
    const page = fakePage(store, { siteId: 'wallet-shop', plan: 'monthly', domain: 'shop.test' }, { chainId: '0x1' });
    await page.submit();
    assert.match(page.status.textContent, /^Paid\. \$\d+\.\d\d USDC from 0x1111…1111\.$/);
    assert.match(page.result.innerHTML, /wallet-shop/);
    assert.equal(page.form.hidden, true);
    assert.ok(store.getSite('wallet-shop'));

    assert.equal(JSON.stringify(page.walletCalls.find((c) => c.method === 'wallet_switchEthereumChain')?.params), JSON.stringify([{ chainId: '0x2105' }]));
    const signed = JSON.parse(page.walletCalls.find((c) => c.method === 'eth_signTypedData_v4')!.params![1] as string);
    assert.equal(signed.primaryType, 'TransferWithAuthorization');
    assert.deepEqual(signed.domain, { name: 'USD Coin', version: '2', chainId: 8453, verifyingContract: '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' });

    const paid = page.requests.find((r) => r.headers['PAYMENT-SIGNATURE'])!;
    const payload = JSON.parse(Buffer.from(paid.headers['PAYMENT-SIGNATURE'], 'base64').toString('utf8'));
    assert.equal(payload.x402Version, 2);
    assert.equal(payload.accepted.payTo, facilitatorEnv.X402_PAY_TO);
    assert.deepEqual(payload.payload.authorization, { ...signed.message });
    assert.equal(typeof payload.payload.authorization.validBefore, 'string');
    assert.match(payload.payload.authorization.nonce, /^0x[0-9a-f]{64}$/);
    assert.ok(payload.extensions.bazaar);
    const settled = facilitator.calls.find((c) => c.url.endsWith('/settle'))!;
    assert.equal(settled.body.paymentPayload.payload.signature, '0x' + 'ab'.repeat(65));
  } finally {
    facilitator.restore();
    restoreEnv();
    store.close();
  }
});

test('the wallet page takes nothing when the wallet rejects, and refuses a taken site ID before asking to sign', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const restoreEnv = withEnv(facilitatorEnv);
  const facilitator = stubFacilitator();
  try {
    const rejected = fakePage(store, { siteId: 'nope', plan: 'monthly' }, { reject: true });
    await rejected.submit();
    assert.equal(rejected.status.textContent, 'Cancelled in your wallet. Nothing was paid.');
    assert.equal(facilitator.calls.length, 0);
    assert.ok(!store.getSite('nope'));

    store.upsertSite({ siteId: 'taken' });
    const taken = fakePage(store, { siteId: 'taken', plan: 'monthly' }, {});
    await taken.submit();
    assert.match(taken.status.textContent, /is taken\. Try /);
    assert.equal(taken.walletCalls.length, 0);
  } finally {
    facilitator.restore();
    restoreEnv();
    store.close();
  }
});

test('/buy/usdc is offered only when USDC selling is configured, and /buy links to it', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  try {
    assert.equal((await call(store, 'GET', '/buy/usdc')).status, 302);
    const restoreEnv = withEnv(facilitatorEnv);
    try {
      const page = await call(store, 'GET', '/buy/usdc');
      assert.equal(page.status, 200);
      assert.match(page.text, /Connect wallet and pay/);
      assert.match(page.text, /\/wallet-pay\.js\?v=/);
      assert.equal((await call(store, 'GET', '/wallet-pay.js')).status, 200);
    } finally {
      restoreEnv();
    }
  } finally {
    store.close();
  }
});

test('the wallet page renews an existing site, and refuses a site with no plan before asking the wallet to sign', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const restoreEnv = withEnv(facilitatorEnv);
  const facilitator = stubFacilitator();
  try {
    const owner = store.createAccountUser('owner');
    store.addOwnedSite({ siteId: 'shop' }, owner.id, { plan: 'monthly', paidUntil: '2030-01-08T00:00:00.000Z' });
    const page = fakePage(store, { siteId: 'Shop', plan: 'monthly' }, {}, 'renew');
    await page.submit();
    assert.match(page.status.textContent, /^Paid\./);
    assert.match(page.result.innerHTML, /now paid until <strong>2030-02-07<\/strong> \(it was 2030-01-08\)/);
    assert.equal(store.getSubscription('shop')!.paidUntil.slice(0, 10), '2030-02-07');
    const paid = page.requests.find((r) => r.headers['PAYMENT-SIGNATURE'])!;
    assert.equal(paid.url, '/api/sites/shop/renew?plan=monthly');
    assert.equal(JSON.parse(Buffer.from(paid.headers['PAYMENT-SIGNATURE'], 'base64').toString('utf8')).resource.url, 'https://fetchedby.com/api/sites/shop/renew');

    const settledBefore = facilitator.calls.length;
    const missing = fakePage(store, { siteId: 'no-such-site', plan: 'monthly' }, {}, 'renew');
    await missing.submit();
    assert.match(missing.status.textContent, /has no paid plan to renew/);
    assert.equal(missing.walletCalls.length, 0);
    assert.equal(facilitator.calls.length, settledBefore);
  } finally {
    facilitator.restore();
    restoreEnv();
    store.close();
  }
});

test('/buy/usdc/renew fills in the site, and the card renewal page links to it', async () => {
  const store = new AnalyticsStore(':memory:', 'salt');
  const restoreEnv = withEnv(facilitatorEnv);
  try {
    const page = await call(store, 'GET', '/buy/usdc/renew?site=My-Shop');
    assert.equal(page.status, 200);
    assert.match(page.text, /data-mode="renew"/);
    assert.match(page.text, /name="siteId"[^>]*value="my-shop"/);
    assert.match((await call(store, 'GET', '/buy/usdc')).text, /href="\/buy\/usdc\/renew"/);
    const { renderBuyPage } = await import('../src/buyPage.ts');
    const plans = { weekly: { id: 'weekly', usd: 2, days: 7 }, monthly: { id: 'monthly', usd: 5, days: 30 }, annual: { id: 'annual', usd: 50, days: 365 } } as never;
    assert.match(renderBuyPage({ form: { kind: 'renewal', siteId: 'my-shop' }, plans, links: {}, reports: false }), /href="\/buy\/usdc\/renew\?site=my-shop"/);
  } finally {
    restoreEnv();
    store.close();
  }
});
