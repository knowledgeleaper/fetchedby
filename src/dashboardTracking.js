(function () {
  var state = { siteId: null, data: null, preview: null };
  var box = function () { return document.getElementById('tracking'); };

  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }
  function count(n) { return n ? Number(n).toLocaleString() : '<span class="zero">–</span>'; }
  function pct(share) { return share ? (share < 0.01 ? '<1%' : Math.round(share * 100) + '%') : '<span class="zero">–</span>'; }
  function when(iso) { return iso ? new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''; }

  var KIND_LABEL = { click: 'Click', submit: 'Form sent', page: 'Reached page', scroll: 'Scrolled', time: 'Time on page' };
  function describe(r) {
    var parts = [];
    if (r.kind === 'scroll') parts.push(r.threshold + '% of the page');
    if (r.kind === 'time') parts.push(r.threshold + 's or more');
    if (r.text) parts.push('“' + esc(r.text) + '”');
    if (r.selector) parts.push('<code>' + esc(r.selector) + '</code>');
    if (r.target) parts.push('→ ' + esc(r.target));
    parts.push(r.page === '*' ? 'any page' : 'on <code>' + esc(r.page) + '</code>');
    return '<span class="kind">' + esc(KIND_LABEL[r.kind] || r.kind) + '</span> ' + parts.join(' · ');
  }

  async function api(path, body) {
    var res = await fetch('/api/tracking' + path, body ? {
      method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(Object.assign({ siteId: state.siteId }, body)),
    } : { credentials: 'same-origin' });
    var json = await res.json().catch(function () { return { error: 'Unexpected response' }; });
    if (!res.ok) throw new Error(json.error || 'Request failed');
    return json;
  }

  function goalSection(d) {
    var networks = d.feedback.last6Days.filter(function (n) { return n.countedNow || n.countedByDefault; });
    var counts = networks.length
      ? networks.map(function (n) {
          var net = n.network === 'meta' ? 'Meta' : 'Reddit';
          return '<li><b>' + net + ':</b> ' + n.countedNow + ' ad click' + (n.countedNow === 1 ? '' : 's') + ' in the last 6 days count' +
            (n.countedNow !== n.countedByDefault ? ' <span class="sub">(the default would count ' + n.countedByDefault + ')</span>' : '') + '</li>';
        }).join('')
      : '<li class="sub">No ad clicks from Reddit or Meta in the last 6 days.</li>';
    var recent = d.feedback.recent.length
      ? '<details><summary class="sub">Last ' + d.feedback.recent.length + ' sent to ad networks</summary><table><tr><th>Sent</th><th>Network</th><th>Event</th><th>Ad clicked</th></tr>' +
        d.feedback.recent.map(function (r) { return '<tr><td>' + when(r.sentAt) + '</td><td>' + esc(r.network) + '</td><td>' + esc(r.event) + '</td><td>' + when(r.clickedAt) + '</td></tr>'; }).join('') + '</table></details>'
      : '';
    var who = d.goal.setBy ? ' <span class="sub">set by ' + esc(d.goal.setBy) + ', ' + when(d.goal.setAt) + '</span>' : '';
    var clear = d.canEdit && d.goal.ruleId ? ' <button data-goal-clear>Use the default</button>' : '';
    return '<div class="goal"><div><span class="sub">Engaged visit for ad feedback</span><div class="goal-name">' + esc(d.goal.engagedVisit) + who + clear + '</div></div><ul>' + counts + '</ul>' + recent + '</div>';
  }

  function rulesSection(d) {
    var active = d.rules.filter(function (r) { return !r.removedAt; });
    var removed = d.rules.filter(function (r) { return r.removedAt; });
    var rows = active.length
      ? '<table><tr><th>Rule</th><th>What it counts</th><th class="num">People (7 days)</th><th class="num">Share of visits</th><th></th></tr>' +
        active.map(function (r) {
          var isGoal = d.goal.ruleId === r.id && /^goal/.test(d.goal.engagedVisit);
          var actions = d.canEdit ? (isGoal ? '' : '<button data-goal="' + r.id + '">Make goal</button> ') + '<button data-remove="' + r.id + '">Remove</button>' : '';
          return '<tr><td><b>' + esc(r.name) + '</b>' + (isGoal ? ' <span class="pill human">goal</span>' : '') + '<span class="via">added by ' + esc(r.createdBy) + ', ' + when(r.createdAt) + '</span></td><td>' + describe(r) + '</td><td class="num">' + count(r.counted.peopleSessions) + '</td><td class="num">' + pct(r.counted.sessionShare) + '</td><td class="row-actions">' + actions + '</td></tr>';
        }).join('') + '</table>'
      : '<div class="empty">No rules yet. Pick something people click below, or describe one, then preview it.</div>';
    var history = removed.length
      ? '<details><summary class="sub">' + removed.length + ' removed</summary><table>' + removed.map(function (r) {
          return '<tr><td>' + esc(r.name) + '<span class="via">removed by ' + esc(r.removedBy) + ', ' + when(r.removedAt) + '</span></td><td>' + describe(r) + '</td><td class="row-actions">' + (d.canEdit ? '<button data-restore="' + r.id + '">Restore</button>' : '') + '</td></tr>';
        }).join('') + '</table></details>'
      : '';
    return '<h3>Rules</h3>' + rows + history;
  }

  function formSection(d) {
    if (!d.canEdit) return '<p class="sub">Only an owner of this site can add or change rules.</p>';
    var kinds = Object.keys(KIND_LABEL).map(function (k) { return '<option value="' + k + '">' + KIND_LABEL[k] + '</option>'; }).join('');
    return '<h3>Try a rule</h3><form id="rule-form" class="rule-form">' +
      '<label>Name<input name="name" required maxlength="60" placeholder="Book demo"></label>' +
      '<label>Counts<select name="kind">' + kinds + '</select></label>' +
      '<label>Page<input name="page" value="*" placeholder="/pricing or /blog/*"></label>' +
      '<label data-for="click submit">Element<input name="selector" placeholder="a.btn-primary"></label>' +
      '<label data-for="click submit">Text<input name="text" placeholder="Book a demo"></label>' +
      '<label data-for="click submit">Goes to<input name="target" placeholder="/signup"></label>' +
      '<label data-for="scroll time" hidden><span data-threshold-label>Percent seen</span><input name="threshold" type="number" min="1" max="3600"></label>' +
      '<div class="form-actions"><button type="submit">Preview</button><button type="button" class="primary" data-add disabled>Add rule</button></div>' +
      '</form><div id="rule-preview"></div>';
  }

  function clickablesSection(d) {
    if (!d.clickables.length) return '<h3>What people click <span class="sub">Last 7 days.</span></h3><div class="empty">No clicks recorded in the last 7 days.</div>';
    return '<h3>What people click <span class="sub">Last 7 days. “Track this” previews a rule for it.</span></h3><table class="pages"><tr><th>Text</th><th>Page</th><th>Element</th><th class="num">Down the page</th><th class="num">People</th><th class="num">Agents</th><th></th></tr>' +
      d.clickables.map(function (c, i) {
        return '<tr><td>' + esc(c.text || '(no text)') + (c.target ? '<span class="via">→ ' + esc(c.target) + '</span>' : '') + '</td><td class="path"><span class="page">' + esc(c.page) + '</span></td><td class="path"><span class="page">' + esc(c.selector || '') + '</span></td><td class="num">' + (c.depth == null ? '<span class="zero">–</span>' : c.depth + '%') + '</td><td class="num">' + count(c.peopleSessions) + '</td><td class="num">' + count(c.agents) + '</td><td class="row-actions">' + (d.canEdit ? '<button data-use="' + i + '">Track this</button>' : '') + '</td></tr>';
      }).join('') + '</table>';
  }

  function privacySection(d) {
    var p = d.privacyMode;
    var who = p.on ? ' <span class="sub">turned on by ' + esc(p.setBy) + ', ' + when(p.setAt) + '</span>' : '';
    var toggle = d.canEdit
      ? '<label class="privacy-toggle"><input type="checkbox" data-privacy' + (p.on ? ' checked' : '') + '> Privacy mode</label>'
      : '<b>Privacy mode: ' + (p.on ? 'on' : 'off') + '</b>';
    return '<div class="privacy">' + toggle + who + '<div class="sub">Page views and counts only, like privacy-focused analytics: clicks and form sends aren\'t recorded, so click rules stop counting, and nothing is sent to ad networks. Your own <code>fetchedby.track()</code> events are still kept.</div></div>';
  }

  function render() {
    var d = state.data;
    box().innerHTML = privacySection(d) + goalSection(d) + rulesSection(d) + formSection(d) + clickablesSection(d);
    syncKind();
  }

  function form() { return document.getElementById('rule-form'); }
  function formRule() {
    var f = form();
    var rule = { name: f.name.value, kind: f.kind.value, page: f.page.value };
    ['selector', 'text', 'target'].forEach(function (k) { if (f[k].value.trim() && (rule.kind === 'click' || rule.kind === 'submit')) rule[k] = f[k].value; });
    if (rule.kind === 'scroll' || rule.kind === 'time') rule.threshold = Number(f.threshold.value);
    return rule;
  }
  function syncKind() {
    var f = form();
    if (!f) return;
    var kind = f.kind.value;
    f.querySelectorAll('[data-for]').forEach(function (el) { el.hidden = el.getAttribute('data-for').split(' ').indexOf(kind) < 0; });
    var label = f.querySelector('[data-threshold-label]');
    if (label) label.textContent = kind === 'time' ? 'Seconds on page' : 'Percent seen';
  }

  function showPreview(p, error) {
    var out = document.getElementById('rule-preview');
    var add = form().querySelector('[data-add]');
    if (error) { out.innerHTML = '<p class="error">' + esc(error) + '</p>'; add.disabled = true; return; }
    var c = p.counted;
    var examples = p.recentExamples.length
      ? '<ul class="sub">' + p.recentExamples.map(function (e) { return '<li>' + when(e.at) + ' · <code>' + esc(e.page) + '</code> · ' + esc(e.visitor) + '</li>'; }).join('') + '</ul>'
      : '';
    out.innerHTML = '<div class="preview"><b>“' + esc(p.rule ? p.rule.name : form().name.value) + '” would have counted, in the last 7 days:</b> ' + c.peopleSessions + ' people (' + pct(c.sessionShare) + ' of visits), ' + c.agents + ' agents, ' + c.matches + ' matches in all.' +
      (c.matches ? '' : ' <span class="sub">Nothing matched yet. Check the element and page, or keep it if the page is new.</span>') + examples +
      '<p class="sub">Not saved yet. Change the name or fields above if you like, then <b>Add rule</b>.</p></div>';
    add.disabled = false;
  }

  async function act(fn) {
    try { await fn(); } catch (err) { alertInline(err.message); }
  }
  function alertInline(message) {
    var out = document.getElementById('rule-preview') || box();
    out.insertAdjacentHTML('afterbegin', '<p class="error">' + esc(message) + '</p>');
  }

  async function reload() {
    state.data = await api('?siteId=' + encodeURIComponent(state.siteId));
    render();
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('#tracking button');
    if (!t) return;
    if (t.hasAttribute('data-remove')) act(async function () { await api('/remove', { id: Number(t.getAttribute('data-remove')) }); await reload(); });
    else if (t.hasAttribute('data-restore')) act(async function () { await api('/restore', { id: Number(t.getAttribute('data-restore')) }); await reload(); });
    else if (t.hasAttribute('data-goal')) act(async function () { await api('/goal', { id: Number(t.getAttribute('data-goal')) }); await reload(); });
    else if (t.hasAttribute('data-goal-clear')) act(async function () { await api('/goal', { clear: true }); await reload(); });
    else if (t.hasAttribute('data-add')) act(async function () {
      var added = await api('/add', formRule());
      await reload();
      var row = document.querySelector('[data-remove="' + added.rule.id + '"]');
      if (row) { row = row.closest('tr'); row.classList.add('just-added'); row.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
    });
    else if (t.hasAttribute('data-use')) {
      var c = state.data.clickables[Number(t.getAttribute('data-use'))];
      var f = form();
      f.kind.value = c.kind === 'submit' ? 'submit' : 'click';
      f.page.value = c.page;
      f.selector.value = c.selector || '';
      f.text.value = (c.text || '').slice(0, 80);
      f.target.value = '';
      f.name.value = (c.text || 'Click').replace(/[<>]/g, '').slice(0, 60);
      syncKind();
      runPreview(true);
    }
  });
  document.addEventListener('change', function (e) {
    if (!e.target.hasAttribute || !e.target.hasAttribute('data-privacy')) return;
    var on = e.target.checked;
    act(async function () { await api('/privacy', { on: on }); await reload(); });
  });
  document.addEventListener('submit', function (e) {
    if (e.target.id !== 'rule-form') return;
    e.preventDefault();
    runPreview(false);
  });
  function runPreview(jump) {
    var out = document.getElementById('rule-preview');
    out.innerHTML = '<p class="sub">Checking the last 7 days…</p>';
    if (jump) form().scrollIntoView({ behavior: 'smooth', block: 'start' });
    api('/preview', formRule()).then(function (p) { showPreview(p); }, function (err) { showPreview(null, err.message); });
  }
  // Any edit after a preview needs a fresh preview before the rule can be added
  function onEdit(e) {
    if (!e.target.form || e.target.form.id !== 'rule-form') return;
    if (e.target.name === 'kind') syncKind();
    form().querySelector('[data-add]').disabled = true;
  }
  document.addEventListener('change', onEdit);
  document.addEventListener('input', onEdit);

  window.loadTracking = function (siteId) {
    state.siteId = siteId;
    api('?siteId=' + encodeURIComponent(siteId)).then(function (d) { state.data = d; render(); }, function (err) {
      box().innerHTML = '<div class="empty">' + esc(err.message) + '</div>';
    });
  };
})();
