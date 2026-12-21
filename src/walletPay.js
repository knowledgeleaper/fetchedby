(function () {
  var form = document.getElementById('wallet-buy');
  var status = document.getElementById('wallet-status');
  var result = document.getElementById('wallet-result');
  if (!form) return;

  var CHAINS = {
    8453: { chainId: '0x2105', chainName: 'Base', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://mainnet.base.org'], blockExplorerUrls: ['https://basescan.org'] },
    84532: { chainId: '0x14a34', chainName: 'Base Sepolia', nativeCurrency: { name: 'Ether', symbol: 'ETH', decimals: 18 }, rpcUrls: ['https://sepolia.base.org'], blockExplorerUrls: ['https://sepolia.basescan.org'] },
  };

  function say(text, isError) {
    status.textContent = text;
    status.className = isError ? 'error' : '';
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function b64(obj) {
    var bytes = new TextEncoder().encode(JSON.stringify(obj));
    var bin = '';
    bytes.forEach(function (b) { bin += String.fromCharCode(b); });
    return btoa(bin);
  }
  function randomNonce() {
    var bytes = crypto.getRandomValues(new Uint8Array(32));
    return '0x' + Array.prototype.map.call(bytes, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function usd(amount) {
    return '$' + (Number(amount) / 1e6).toFixed(2);
  }

  function order() {
    var data = new FormData(form);
    var body = { siteId: String(data.get('siteId') || '').trim(), plan: data.get('plan') };
    ['name', 'domain', 'ref'].forEach(function (k) { var v = String(data.get(k) || '').trim(); if (v) body[k] = v; });
    return body;
  }

  var renewing = form.getAttribute('data-mode') === 'renew';

  // A new site is created at /api/sites; a renewal pays the site's own renew address, with the plan in the query
  function post(body, payment) {
    var headers = { 'content-type': 'application/json' };
    if (payment) headers['PAYMENT-SIGNATURE'] = payment;
    var url = renewing ? '/api/sites/' + encodeURIComponent(body.siteId.toLowerCase()) + '/renew?plan=' + encodeURIComponent(body.plan) : '/api/sites';
    return fetch(url, { method: 'POST', headers: headers, body: renewing ? undefined : JSON.stringify(body), credentials: 'omit' }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (json) { return { status: r.status, json: json }; });
    });
  }

  async function useChain(eth, chainNumber) {
    var chain = CHAINS[chainNumber];
    if (!chain) throw new Error('This wallet page only supports Base.');
    var current = parseInt(await eth.request({ method: 'eth_chainId' }), 16);
    if (current === chainNumber) return;
    try {
      await eth.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: chain.chainId }] });
    } catch (err) {
      if (err && err.code === 4902) await eth.request({ method: 'wallet_addEthereumChain', params: [chain] });
      else throw err;
    }
  }

  // EIP-3009 transferWithAuthorization: the wallet signs; Coinbase's facilitator submits it on chain and pays the gas
  function typedData(offer, from, validAfter, validBefore, nonce, chainNumber) {
    return {
      types: {
        EIP712Domain: [
          { name: 'name', type: 'string' }, { name: 'version', type: 'string' },
          { name: 'chainId', type: 'uint256' }, { name: 'verifyingContract', type: 'address' },
        ],
        TransferWithAuthorization: [
          { name: 'from', type: 'address' }, { name: 'to', type: 'address' }, { name: 'value', type: 'uint256' },
          { name: 'validAfter', type: 'uint256' }, { name: 'validBefore', type: 'uint256' }, { name: 'nonce', type: 'bytes32' },
        ],
      },
      primaryType: 'TransferWithAuthorization',
      domain: { name: offer.extra.name, version: offer.extra.version, chainId: chainNumber, verifyingContract: offer.asset },
      message: { from: from, to: offer.payTo, value: offer.amount, validAfter: validAfter, validBefore: validBefore, nonce: nonce },
    };
  }

  function showSite(r) {
    var site = r.site || {};
    result.innerHTML =
      '<h2>Your site is ready</h2><p><code>' + esc(site.siteId) + '</code> is paid until ' + esc(String((r.plan && r.plan.paidUntil) || '').slice(0, 10)) + '.' +
      (r.payment && r.payment.transaction ? ' <a href="https://basescan.org/tx/' + esc(r.payment.transaction) + '" rel="noopener">See the payment on Basescan</a>.' : '') + '</p>' +
      '<h2>Your API token</h2><p><strong>Copy it now: it won\'t be shown again.</strong></p><pre><code>' + esc(r.token) + '</code></pre>' +
      '<h2>Tracking tag</h2><pre><code>' + esc(r.tracker) + '</code></pre>' +
      '<h2>Dashboard</h2><p>Open it now and choose an email and password; after that you sign in with those.</p>' +
      '<button type="button" id="wallet-dashboard">Open the dashboard</button><p id="wallet-dashboard-status" role="status"></p>';
    form.hidden = true;
    document.getElementById('wallet-dashboard').addEventListener('click', function () {
      var out = document.getElementById('wallet-dashboard-status');
      fetch('/api/auth/token', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: r.token }) })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (j) { return { ok: res.ok, j: j }; }); })
        .then(function (x) { if (x.ok) location.href = x.j.next || '/'; else out.textContent = x.j.error || 'Couldn\'t open the dashboard. Sign in with the token at /login.'; },
          function () { out.textContent = 'Couldn\'t reach FetchedBy. Sign in with the token at /login.'; });
    });
  }

  function showRenewal(r, before) {
    result.innerHTML = '<h2>Renewed</h2><p><code>' + esc(r.siteId) + '</code> is now paid until <strong>' + esc(String(r.paidUntil || '').slice(0, 10)) + '</strong>' +
      (before ? ' (it was ' + esc(String(before).slice(0, 10)) + ')' : '') + '.</p><p><a href="/login">Open the dashboard</a></p>';
    form.hidden = true;
  }

  async function pay() {
    var eth = window.ethereum;
    if (!eth) throw new Error('No browser wallet found. Install MetaMask or open this page in your wallet\'s browser.');
    var body = order();
    if (!body.siteId) throw new Error('Choose a site ID first.');

    say('Checking the price…');
    var quote = await post(body);
    // A taken name still gets a 402 (so x402 crawlers always see an offer), flagged so the page never asks the wallet to sign for it
    if (quote.status === 409 || quote.json.siteIdTaken) throw new Error('Site \'' + body.siteId + '\' is taken' + (quote.json.suggestion ? '. Try ' + quote.json.suggestion + '.' : '.'));
    if (quote.status !== 402 || !quote.json.accepts || !quote.json.accepts.length) throw new Error(quote.json.error || 'FetchedBy couldn\'t quote a price just now.');
    // A site with no plan still gets an offer (for scanners), but without paidUntil; never ask the wallet to sign for it
    if (renewing && !quote.json.paidUntil) throw new Error('Site \'' + body.siteId + '\' has no paid plan to renew. Check the ID, or buy it as a new site.');
    var offer = quote.json.accepts[0];
    var chainNumber = Number(String(offer.network).split(':')[1]);

    say('Connect your wallet…');
    var accounts = await eth.request({ method: 'eth_requestAccounts' });
    var from = accounts && accounts[0];
    if (!from) throw new Error('No wallet account was shared.');
    await useChain(eth, chainNumber);

    var now = Math.floor(Date.now() / 1000);
    var validAfter = String(now - 600);
    var validBefore = String(now + Number(offer.maxTimeoutSeconds || 120));
    var nonce = randomNonce();
    say('Approve the ' + usd(offer.amount) + ' USDC payment in your wallet…');
    var signature = await eth.request({
      method: 'eth_signTypedData_v4',
      params: [from, JSON.stringify(typedData(offer, from, validAfter, validBefore, nonce, chainNumber))],
    });

    say(renewing ? 'Paying for the renewal…' : 'Paying and creating your site…');
    var payment = b64({
      x402Version: 2,
      resource: quote.json.resource,
      accepted: offer,
      payload: { signature: signature, authorization: { from: from, to: offer.payTo, value: offer.amount, validAfter: validAfter, validBefore: validBefore, nonce: nonce } },
      extensions: quote.json.extensions || {},
    });
    var paid = await post(body, payment);
    if (paid.status !== (renewing ? 200 : 201)) throw new Error(paid.json.error || 'The payment didn\'t go through (' + paid.status + ').');
    say('Paid. ' + usd(offer.amount) + ' USDC from ' + from.slice(0, 6) + '…' + from.slice(-4) + '.');
    if (renewing) showRenewal(paid.json, quote.json.paidUntil);
    else showSite(paid.json);
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var button = form.querySelector('button[type=submit]');
    button.disabled = true;
    pay().catch(function (err) {
      // 4001: the person rejected the request in their wallet
      say(err && err.code === 4001 ? 'Cancelled in your wallet. Nothing was paid.' : (err && err.message) || 'Something went wrong.', true);
    }).finally(function () { button.disabled = false; });
  });
})();
