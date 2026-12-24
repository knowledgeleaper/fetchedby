(function () {
  var state = { siteId: null, busy: false };
  var style = document.createElement('style');
  style.textContent =
    '#ai-check .aic-top{display:flex;gap:16px;align-items:center;margin-bottom:12px}' +
    '#ai-check .aic-dial{flex:none;width:68px;height:68px;border-radius:50%;border:4px solid;display:grid;place-items:center;grid-auto-flow:column;align-content:center;line-height:1}' +
    '#ai-check .aic-dial b{font-size:24px}#ai-check .aic-dial span{font-size:11px;color:var(--muted);align-self:end;margin-bottom:22px}' +
    '#ai-check .aic-dial.high{border-color:var(--green)}#ai-check .aic-dial.mid{border-color:var(--amber)}#ai-check .aic-dial.low{border-color:var(--red)}' +
    '#ai-check .aic-call{font-weight:600;font-size:15px}' +
    '#ai-check .aic-cols{display:grid;grid-template-columns:minmax(0,1fr) 220px;gap:20px}@media (max-width:700px){#ai-check .aic-cols{grid-template-columns:1fr}}' +
    '#ai-check h3{font-size:13px;margin:14px 0 6px;color:var(--title);text-transform:uppercase;letter-spacing:.04em}' +
    '#ai-check .aic-findings{margin:0;padding-left:18px;font-size:13px}#ai-check .aic-findings li{margin:4px 0}' +
    '#ai-check .aic-findings li.good::marker{color:var(--green)}#ai-check .aic-findings li.warn::marker{color:var(--amber)}#ai-check .aic-findings li.bad::marker{color:var(--red)}#ai-check .aic-findings li.info::marker{color:var(--muted)}' +
    '#ai-check .aic-parts{display:grid;grid-template-columns:1fr auto;gap:4px 12px;margin:0;font-size:13px;align-content:start}#ai-check .aic-parts dt{color:var(--muted)}#ai-check .aic-parts dd{margin:0;text-align:right;font-variant-numeric:tabular-nums}' +
    '#ai-check .aic-form{display:flex;gap:8px;flex-wrap:wrap;margin-top:14px}#ai-check .aic-form input{flex:1 1 220px;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:7px 10px;font-size:13px}' +
    '#ai-check .aic-error{color:var(--red);font-size:13px;margin:10px 0 0}';
  document.head.appendChild(style);
  var box = function () { return document.getElementById('ai-check'); };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function half(n) { return Number.isInteger(n) ? String(n) : (Math.floor(n) || '') + '½'; }
  function band(score) { return score >= 8 ? 'high' : score >= 5 ? 'mid' : 'low'; }
  function when(iso) { return new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function list(items) {
    return items.length ? '<ul class="aic-findings">' + items.map(function (f) { return '<li class="' + esc(f.tone) + '">' + esc(f.text) + '</li>'; }).join('') + '</ul>' : '';
  }

  function form(address, label) {
    return '<form class="aic-form" onsubmit="return window.runAiCheck(event)"><input name="url" type="text" inputmode="url" placeholder="yoursite.com" value="' + esc(address || '') +
      '" aria-label="Address to check"><button type="submit"' + (state.busy ? ' disabled' : '') + '>' + (state.busy ? 'Checking… about 10 seconds' : label) + '</button></form>';
  }

  function render(data, error) {
    var latest = data && data.latest;
    var note = error ? '<p class="aic-error">' + esc(error) + '</p>' : '';
    if (!latest) {
      box().innerHTML = '<p class="sub" style="margin:0 0 10px">Get a score out of 10, with what to fix. It takes about 10 seconds.</p>' +
        note + form(data && data.address, 'Check my site');
      return;
    }
    var a = latest.advice, r = a.readiness;
    box().innerHTML =
      '<div class="aic-top"><div class="aic-dial ' + band(r.score) + '"><b>' + half(r.score) + '</b><span>/10</span></div>' +
      '<div><div class="aic-call">' + esc(a.headline) + '</div><div class="sub">' + esc(latest.url) + ' · checked ' + esc(when(latest.checkedAt)) + '</div></div></div>' +
      '<div class="aic-cols"><div>' + list(a.findings) + (a.aeo.length ? '<h3>AEO basics</h3>' + list(a.aeo) : '') + '</div>' +
      '<dl class="aic-parts">' + r.parts.map(function (p) { return '<dt>' + esc(p.label) + '</dt><dd>' + half(p.got) + '/' + p.max + '</dd>'; }).join('') + '</dl></div>' +
      note + form(latest.url, 'Check again');
  }

  async function api(body) {
    var res = await fetch('/api/ai-check' + (body ? '' : '?siteId=' + encodeURIComponent(state.siteId)), body ? {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    } : { credentials: 'same-origin' });
    var json = await res.json().catch(function () { return { error: 'Unexpected response' }; });
    if (!res.ok) throw new Error(json.error || 'Request failed');
    return json;
  }

  window.runAiCheck = async function (event) {
    event.preventDefault();
    if (state.busy) return false;
    var url = event.target.url.value.trim();
    state.busy = true;
    var current = state.data;
    render(current);
    try {
      state.data = Object.assign({}, current, await api({ siteId: state.siteId, url: url || undefined }));
      state.busy = false;
      render(state.data);
    } catch (err) {
      state.busy = false;
      render(current, err.message);
    }
    return false;
  };

  window.loadAiCheck = async function (siteId) {
    if (!box()) return;
    state.siteId = siteId;
    try {
      state.data = await api();
      if (state.siteId === siteId) render(state.data);
    } catch (err) {
      render(null, err.message);
    }
  };
})();
