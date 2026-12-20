(function () {
  var script = document.currentScript;
  if (!script) return;
  var endpoint = script.getAttribute('data-endpoint') || '/api/ingest';
  var siteId = script.getAttribute('data-site') || 'default';
  var sessionsOff = script.getAttribute('data-sessions') === 'off';
  var traceMeta = document.querySelector('meta[name="agentpulse-trace"]');
  var traceId = traceMeta ? traceMeta.getAttribute('content') : undefined;

  var SESSION_KEY = 'agentpulse_session:' + siteId;
  var SESSION_IDLE_MS = 30 * 60 * 1000;
  var memorySession = null;

  var points = [];
  var lastMove = null;
  var clicks = 0;
  var teleportClicks = 0;
  var scrollCount = 0;
  var startTime = Date.now();
  // A page can name itself, e.g. to keep a payment reference in its address out of analytics
  var currentPath = script.getAttribute('data-path') || location.pathname + location.search;
  var sentInitial = false;
  var onFirstPage = true;
  var exitSent = false;

  function randomId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
  }

  // A session ends after 30 idle minutes; localStorage shares it across tabs, memory is the fallback when storage is blocked
  function sessionId() {
    if (sessionsOff) return undefined;
    var now = Date.now();
    var session = memorySession;
    try {
      session = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null') || memorySession;
    } catch (e) { /* storage blocked */ }
    if (!session || !session.id || now - session.last > SESSION_IDLE_MS) session = { id: randomId(), started: now };
    session.last = now;
    memorySession = session;
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } catch (e) { /* storage blocked */ }
    return session.id;
  }

  // Mouse only: touch and pen move differently, and a phone has no cursor to move
  function onPointer(e) {
    if (e.pointerType !== 'mouse') return;
    var point = [e.clientX, e.clientY, Date.now()];
    if (points.length < 120) points.push(point);
    lastMove = { at: point, prev: lastMove ? lastMove.at : null };
  }
  // A person's cursor travels to what they click; automation often clicks where the cursor has just jumped to
  function onPress(e) {
    if (e.pointerType !== 'mouse') return;
    clicks += 1;
    var arrived = lastMove && Math.abs(lastMove.at[0] - e.clientX) < 8 && Math.abs(lastMove.at[1] - e.clientY) < 8;
    var jumped = !lastMove || !lastMove.prev || Math.hypot(lastMove.at[0] - lastMove.prev[0], lastMove.at[1] - lastMove.prev[1]) > 250;
    if (!arrived || jumped) teleportClicks += 1;
  }
  window.addEventListener('pointerdown', onPress, { passive: true });
  // The furthest down the page the bottom of the window has reached, in percent; a short page seen whole is 100
  var maxSeen = 0;
  function seenDepth() {
    var root = document.documentElement;
    if (!root || !root.scrollHeight) return undefined;
    var seen = Math.min(100, Math.round((100 * ((window.scrollY || 0) + (window.innerHeight || 0))) / root.scrollHeight));
    if (seen > maxSeen) maxSeen = seen;
    return maxSeen;
  }
  function onScroll() {
    scrollCount += 1;
    seenDepth();
  }
  window.addEventListener('pointermove', onPointer, { passive: true });
  window.addEventListener('scroll', onScroll, { passive: true });

  function pointerEntropy() {
    if (points.length < 3) return undefined;
    var angleChanges = 0;
    for (var i = 2; i < points.length; i++) {
      var dx1 = points[i - 1][0] - points[i - 2][0];
      var dy1 = points[i - 1][1] - points[i - 2][1];
      var dx2 = points[i][0] - points[i - 1][0];
      var dy2 = points[i][1] - points[i - 1][1];
      var cross = Math.abs(dx1 * dy2 - dy1 * dx2);
      if (cross > 2) angleChanges += 1;
    }
    return Number((angleChanges / (points.length - 2)).toFixed(2));
  }

  // Yes/no answers only, so nothing here works as a fingerprint
  var environment = null;
  function browserEnvironment() {
    if (environment) return environment;
    try {
      environment = readEnvironment();
    } catch (e) {
      environment = {};
    }
    return environment;
  }
  function readEnvironment() {
    var ua = navigator.userAgent || '';
    var w = window;
    var brands = (navigator.userAgentData && navigator.userAgentData.brands) || [];
    var chromium = brands.filter(function (b) { return b.brand === 'Chromium'; })[0];
    var claimed = /Chrome\/(\d+)/.exec(ua);
    var renderer = '';
    try {
      var gl = document.createElement('canvas').getContext('webgl');
      var info = gl && gl.getExtension('WEBGL_debug_renderer_info');
      renderer = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
    } catch (e) { /* no WebGL */ }
    return {
      headless: /HeadlessChrome/.test(ua) || brands.some(function (b) { return /Headless/i.test(b.brand); }),
      softwareGl: /SwiftShader|llvmpipe|Software Rasterizer/i.test(renderer),
      // The User-Agent was rewritten but the browser's own version report wasn't
      uaMismatch: Boolean(chromium && claimed && chromium.version !== claimed[1]),
      impossibleWindow: w.outerWidth === 0 || w.outerHeight === 0 || w.outerWidth > w.screen.width + 16 || w.outerHeight > w.screen.height + 16,
      noPlugins: /Chrome\//.test(ua) && !/Mobile|Android/.test(ua) && navigator.plugins.length === 0,
    };
  }

  function bare(host) {
    return host.toLowerCase().replace(/^www\./, '');
  }
  // Moving between pages of the same site, with or without www, isn't where a visit came from
  function externalReferrer() {
    try {
      return document.referrer && bare(new URL(document.referrer).host) !== bare(location.host) ? document.referrer : undefined;
    } catch (e) {
      return undefined;
    }
  }

  function send(eventName, extraProps) {
    var payload = {
      siteId: siteId,
      sessionId: sessionId(),
      // The first page's exit carries the trace too, so what the visitor did can still change how its view was counted
      traceId: (eventName === 'pageview' && !sentInitial) || (eventName === 'page_exit' && onFirstPage) ? traceId : undefined,
      surface: 'web_js',
      eventName: eventName,
      path: currentPath,
      pageHost: location.host,
      referrer: externalReferrer(),
      durationMs: Date.now() - startTime,
      behavior: Object.assign({
        webdriver: Boolean(navigator.webdriver),
        viewportMissing: !window.innerWidth || !window.innerHeight,
        scrollEvents: scrollCount,
        scrollDepth: seenDepth(),
        pointerEntropy: pointerEntropy(),
        pointerSamples: points.length,
        clicks: clicks,
        teleportClicks: teleportClicks,
      }, browserEnvironment()),
      props: extraProps || {},
    };
    var body = JSON.stringify(payload);
    // text/plain is CORS-safelisted, so cross-origin sites send without a preflight
    if (navigator.sendBeacon && navigator.sendBeacon(endpoint, new Blob([body], { type: 'text/plain' }))) return;
    fetch(endpoint, { method: 'POST', body: body, headers: { 'content-type': 'text/plain' }, keepalive: true, mode: 'no-cors' });
  }

  // agentpulse is the name from before the rename; pages already calling it keep working
  window.fetchedby = window.agentpulse = {
    track: function (name, props) {
      send(name, props);
    },
  };

  // Records what was clicked or submitted, by name only: form contents never leave the page
  var DOWNLOAD = /\.(pdf|zip|dmg|exe|msi|pkg|csv|xlsx?|docx?|pptx?|mp[34]|gz|tgz)$/i;
  var CLICKABLE = '[data-fb-action],a[href],button,[role=button],[role=link],[role=tab],[role=menuitem],summary,input[type=submit],input[type=button],input[type=checkbox],input[type=radio]';
  var MAX_ACTIONS_PER_PAGE = 50;
  var actionsOnPage = 0;
  // Page text only; anything that looks like an email address or a long number is masked in case the page shows one
  function cleanText(text) {
    return String(text || '').replace(/\s+/g, ' ').trim().replace(/[^\s@]+@[^\s@]+/g, '[email]').replace(/\d{4,}/g, '#').slice(0, 40);
  }
  function actionName(el) {
    return cleanText(el.getAttribute('data-fb-action') || el.getAttribute('aria-label') || el.textContent || el.getAttribute('title') || '');
  }
  // A short CSS path a tracking rule can point at: the nearest usable id, else tags with up to two stable-looking classes
  var STABLE_NAME = /^[A-Za-z][\w-]{0,40}$/;
  // Build tools generate names like css-1x9f2k3 that change on every release, so skip anything hash-like
  function hashLike(part) { return part.length >= 5 && /\d/.test(part) && /[a-z]/i.test(part); }
  function stable(name) { return STABLE_NAME.test(name) && !/\d{3}/.test(name) && !name.split(/[-_]/).some(hashLike); }
  function selectorOf(el) {
    var parts = [];
    for (var n = el, depth = 0; n && n.tagName && depth < 4; n = n.parentElement, depth++) {
      var tag = String(n.tagName).toLowerCase();
      var id = n.getAttribute ? n.getAttribute('id') : null;
      if (id && stable(id)) { parts.unshift(tag + '#' + id); break; }
      var classes = String((n.getAttribute && n.getAttribute('class')) || '').split(/\s+/).filter(stable).slice(0, 2);
      parts.unshift(tag + (classes.length ? '.' + classes.join('.') : ''));
    }
    return parts.join(' > ').slice(0, 160);
  }
  // How far down the page, in percent, so "the button in the hero" and "the one in the footer" stay apart
  function pageDepth(el) {
    var root = document.documentElement;
    if (!el.getBoundingClientRect || !root || !root.scrollHeight) return undefined;
    var top = el.getBoundingClientRect().top + (window.scrollY || 0);
    return Math.min(100, Math.max(0, Math.round((100 * top) / root.scrollHeight)));
  }
  function sendAction(props, el) {
    if (actionsOnPage >= MAX_ACTIONS_PER_PAGE) return;
    actionsOnPage += 1;
    props.selector = selectorOf(el);
    var depth = pageDepth(el);
    if (depth !== undefined) props.depth = depth;
    send('action', props);
  }
  function onAction(e) {
    var el = e.target && e.target.closest ? e.target.closest(CLICKABLE) : null;
    if (!el) return;
    var named = el.getAttribute('data-fb-action');
    if (el.tagName === 'A') {
      var url;
      try { url = new URL(el.href, location.href); } catch (err) { return; }
      if (/^https?:$/.test(url.protocol)) {
        var download = el.hasAttribute('download') || DOWNLOAD.test(url.pathname);
        var outbound = url.host !== location.host;
        var kind = download ? 'download' : outbound ? 'outbound' : named ? 'click' : 'link';
        var action = named || (download ? 'download' : outbound ? 'outbound' : actionName(el) || 'link');
        sendAction({ action: action, kind: kind, target: outbound ? url.host + url.pathname : url.pathname }, el);
        return;
      }
    }
    // A submit button's click is reported by the form's own submit event
    if (!named && el.type === 'submit' && el.form) return;
    var name = named || actionName(el);
    if (name) sendAction({ action: name, kind: 'click' }, el);
  }
  function onSubmit(e) {
    var form = e.target;
    if (!form || form.tagName !== 'FORM') return;
    var path = '';
    try { path = new URL(form.getAttribute('action') || location.href, location.href).pathname; } catch (err) { /* keep empty */ }
    sendAction({ action: form.getAttribute('data-fb-action') || form.getAttribute('name') || form.id || 'form', kind: 'submit', target: path }, form);
  }
  if (script.getAttribute('data-actions') !== 'off') {
    document.addEventListener('click', onAction, true);
    document.addEventListener('submit', onSubmit, true);
  }

  function flushInitial() {
    if (sentInitial) return;
    send('pageview');
    sentInitial = true;
  }

  // durationMs on page_exit is the time spent on that page
  function sendExit() {
    if (exitSent || !sentInitial) return;
    exitSent = true;
    send('page_exit');
  }

  // Single-page apps change pages without reloading: close the old page, open the new one
  function onRouteChange() {
    var path = location.pathname + location.search;
    if (path === currentPath) return;
    flushInitial();
    sendExit();
    currentPath = path;
    onFirstPage = false;
    actionsOnPage = 0;
    startTime = Date.now();
    scrollCount = 0;
    maxSeen = 0;
    points = [];
    lastMove = null;
    clicks = 0;
    teleportClicks = 0;
    exitSent = false;
    send('pageview');
  }
  var pushState = history.pushState;
  history.pushState = function () {
    var result = pushState.apply(this, arguments);
    onRouteChange();
    return result;
  };
  window.addEventListener('popstate', onRouteChange);

  setTimeout(flushInitial, 250);
  window.addEventListener('pagehide', function () {
    flushInitial();
    sendExit();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState !== 'hidden') return;
    flushInitial();
    sendExit();
  });
})();
