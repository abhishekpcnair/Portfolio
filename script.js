/* Drawing-sheet behaviour. No dependencies. */
(function () {
  'use strict';

  var root = document.documentElement;
  var reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  var $ = function (s, c) { return (c || document).querySelector(s); };
  var $$ = function (s, c) { return Array.prototype.slice.call((c || document).querySelectorAll(s)); };
  var SVGNS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs, text) {
    var el = document.createElementNS(SVGNS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (text != null) el.textContent = text;
    return el;
  }
  function pad4(n) { n = Math.max(0, Math.round(n)); return ('0000' + n).slice(-4); }

  /* ---------------- theme ---------------- */
  var themeBtns = $$('[data-theme-toggle]');
  function paintThemeBtns() {
    var dark = root.getAttribute('data-theme') === 'dark';
    themeBtns.forEach(function (b) { b.textContent = dark ? 'Day' : 'Night'; b.setAttribute('aria-label', dark ? 'Switch to day theme' : 'Switch to night theme'); });
  }
  function toggleTheme() {
    var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    localStorage.setItem('theme', next);
    paintThemeBtns();
  }
  themeBtns.forEach(function (b) { b.addEventListener('click', toggleTheme); });
  paintThemeBtns();

  /* ---------------- drafting crosshair ---------------- */
  var xhH = $('.xh-h'), xhV = $('.xh-v'), cx = $('[data-x]'), cy = $('[data-y]');
  var xhOn = fine && !reduced && localStorage.getItem('xh') !== 'off';
  function setXh(on) { xhOn = on; root.classList.toggle('xh-on', on); localStorage.setItem('xh', on ? 'on' : 'off'); }
  if (fine && xhH) {
    root.classList.toggle('xh-on', xhOn);
    var raf = 0, mx = 0, my = 0;
    document.addEventListener('mousemove', function (e) {
      mx = e.clientX; my = e.clientY;
      if (raf) return;
      raf = requestAnimationFrame(function () {
        raf = 0;
        xhH.style.transform = 'translateY(' + my + 'px)';
        xhV.style.transform = 'translateX(' + mx + 'px)';
        if (cx) { cx.textContent = 'X ' + pad4(mx + scrollX); cy.textContent = 'Y ' + pad4(my + scrollY); }
      });
    }, { passive: true });
    xhH.style.top = '0'; xhV.style.left = '0';
  }

  /* ---------------- stations: current + progress hull ---------------- */
  var stations = $$('.station');
  var navLinks = $$('.stations a');
  var pdFill = $('.pd-fill'), pdArrow = $('.pd-arrow'), pdText = $('.pd-text');
  function onScroll() {
    var max = document.documentElement.scrollHeight - innerHeight;
    var p = max > 0 ? Math.min(1, scrollY / max) : 0;
    if (pdFill) {
      var x = 4 + p * 152;
      pdFill.setAttribute('x2', x.toFixed(1));
      pdArrow.setAttribute('d', 'M' + x.toFixed(1) + ',18 l-6,-3 v6 z');
      pdText.textContent = Math.round(p * 100) + '%';
    }
    var current = 0;
    stations.forEach(function (s, i) { if (s.getBoundingClientRect().top < innerHeight * 0.4) current = i; });
    navLinks.forEach(function (a, i) { if (i === current) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
  }
  if (stations.length) {
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    onScroll();
  }

  /* ---------------- STA 1: Keelson render ---------------- */
  // From charts/keelson/modules/*.yaml (name, wave, defaultEnabled, dependsOn, namespace).
  var MODULES = [
    { n: 'cert-manager', w: -100, ns: 'cert-manager', d: [], core: true },
    { n: 'cert-manager-kubeflow', w: -90, ns: 'cert-manager', d: ['cert-manager'], core: true },
    { n: 'istio-crds', w: -80, ns: 'istio-system', d: [], core: true },
    { n: 'istio-namespace', w: -80, ns: 'istio-system', d: [], core: true },
    { n: 'kubeflow-namespace', w: -80, ns: 'kubeflow', d: [], core: true },
    { n: 'istio', w: -70, ns: 'istio-system', d: ['istio-crds', 'istio-namespace', 'kubeflow-namespace'], core: true },
    { n: 'dex', w: -60, ns: 'auth', d: ['istio'], core: true },
    { n: 'oauth2-proxy', w: -60, ns: 'oauth2-proxy', d: ['istio'], core: true },
    { n: 'kubeflow-istio-resources', w: -50, ns: 'kubeflow', d: ['istio', 'kubeflow-namespace'], core: true },
    { n: 'kubeflow-roles', w: -50, ns: 'kubeflow', d: [], core: true },
    { n: 'dashboard', w: 0, ns: 'kubeflow', d: ['cert-manager-kubeflow', 'istio', 'kubeflow-namespace', 'kubeflow-roles', 'kubeflow-istio-resources', 'oauth2-proxy'], core: true },
    { n: 'pipelines', w: 20, ns: 'kubeflow', d: ['dashboard', 'cert-manager-kubeflow', 'istio', 'kubeflow-istio-resources', 'kubeflow-namespace', 'kubeflow-roles'], on: true },
    { n: 'workspaces', w: 20, ns: 'kubeflow-workspaces', d: ['cert-manager-kubeflow', 'istio', 'kubeflow-istio-resources', 'kubeflow-roles', 'dashboard'], on: true },
    { n: 'workspace-kinds', w: 25, ns: 'kubeflow-workspaces', d: ['workspaces'], on: true },
    { n: 'cluster-local-gateway', w: 29, ns: 'istio-system', d: ['istio'], on: false },
    { n: 'knative-serving', w: 30, ns: 'knative-serving', d: ['istio', 'cert-manager-kubeflow', 'kubeflow-istio-resources', 'cluster-local-gateway'], on: false },
    { n: 'katib', w: 40, ns: 'kubeflow', d: ['dashboard', 'cert-manager-kubeflow'], on: false },
    { n: 'kserve', w: 40, ns: 'kserve', d: ['knative-serving', 'cluster-local-gateway', 'cert-manager-kubeflow'], on: false },
    { n: 'model-catalog', w: 40, ns: 'kubeflow', d: ['kubeflow-namespace', 'istio'], on: false },
    { n: 'model-registry', w: 40, ns: 'kubeflow-user-example-com', d: ['dashboard', 'istio', 'kubeflow-istio-resources', 'oauth2-proxy'], on: false },
    { n: 'trainer', w: 40, ns: 'kubeflow-system', d: ['kubeflow-namespace', 'istio'], on: false },
    { n: 'kserve-ui', w: 45, ns: 'kserve', d: ['kserve', 'dashboard'], on: false }
  ];
  var byName = {};
  MODULES.forEach(function (m) { byName[m.n] = m; m.enabled = m.core ? true : m.on; });

  var yamlBox = $('[data-yaml]'), appsBox = $('[data-apps]'), errBox = $('[data-error]');
  var countBox = $('[data-app-count]'), syncBtn = $('[data-sync]');
  var lastRendered = {};
  var syncTimer = null;

  function band(w) {
    if (w < 0) return 'Platform · waves −100 to −50';
    if (w === 0) return 'Dashboard · wave 0';
    if (w < 30) return 'Apps · waves 20 to 29';
    return 'Opt-in add-ons · waves 30+';
  }

  function buildYaml() {
    if (!yamlBox) return;
    var html = '';
    html += '<span class="k">upstream:</span>\n';
    html += '  <span class="k">manifestsRef:</span> <span class="s">"26.10.0"</span>   <span class="c"># pinned</span>\n';
    html += '<span class="k">platform:</span> <span class="s">kind</span>\n';
    html += '<span class="c"># core, always on: cert-manager, istio, dex,</span>\n';
    html += '<span class="c"># oauth2-proxy, dashboard and their roles</span>\n';
    html += '<span class="k">modules:</span>';
    var pre = document.createElement('div');
    pre.innerHTML = html;
    yamlBox.appendChild(pre);
    var fs = document.createElement('fieldset');
    var lg = document.createElement('legend');
    lg.className = 'sr-only'; lg.textContent = 'Modules';
    fs.appendChild(lg);
    MODULES.filter(function (m) { return !m.core; }).forEach(function (m) {
      var label = document.createElement('label');
      var pad = new Array(Math.max(1, 23 - m.n.length)).join(' ');
      label.innerHTML = '  <span class="k">' + m.n + ':</span>' + pad + '{ <span class="k">enabled:</span> ';
      var input = document.createElement('input');
      input.type = 'checkbox'; input.checked = m.enabled; input.value = m.n;
      input.setAttribute('aria-label', m.n + ' enabled');
      var flag = document.createElement('span');
      flag.className = 'flag';
      flag.textContent = m.enabled ? 'true' : 'false';
      label.appendChild(input); label.appendChild(flag);
      label.appendChild(document.createTextNode(' }'));
      input.addEventListener('change', function () {
        m.enabled = input.checked;
        flag.textContent = input.checked ? 'true' : 'false';
        render(true);
      });
      fs.appendChild(label);
    });
    yamlBox.appendChild(fs);
  }

  function render(animateNew) {
    if (!appsBox) return;
    stopSync();
    // engine rule: an enabled module whose dependency is disabled fails the render
    var error = null;
    MODULES.slice().sort(function (a, b) { return a.n < b.n ? -1 : 1; }).some(function (m) {
      if (!m.enabled) return false;
      return m.d.some(function (dep) {
        if (byName[dep] && !byName[dep].enabled) {
          error = 'Error: execution error at (keelson/templates/applications.yaml): module ' + m.n + ' depends on ' + dep + ', which is disabled';
          return true;
        }
        return false;
      });
    });
    appsBox.innerHTML = '';
    if (error) {
      errBox.textContent = error;
      errBox.hidden = false;
      countBox.textContent = '0';
      syncBtn.disabled = true;
      appsBox.innerHTML = '<li><span class="w"></span><span class="n">helm template failed, nothing rendered</span></li>';
      return;
    }
    errBox.hidden = true;
    syncBtn.disabled = false;
    var on = MODULES.filter(function (m) { return m.enabled; }).sort(function (a, b) { return a.w - b.w || (a.n < b.n ? -1 : 1); });
    var lastBand = '';
    var seen = {};
    on.forEach(function (m) {
      var b = band(m.w);
      if (b !== lastBand) {
        var h = document.createElement('li');
        h.innerHTML = '<span class="band" data-band="' + b + '">' + b + '</span>';
        h.style.display = 'block'; h.style.padding = '0';
        appsBox.appendChild(h);
        lastBand = b;
      }
      var li = document.createElement('li');
      li.dataset.wave = m.w;
      if (!m.core && !m.on) li.classList.add('optin');
      if (animateNew && !lastRendered[m.n]) li.classList.add('new');
      li.innerHTML = '<span class="w">' + m.w + '</span><span class="n">' + m.n + '</span><span class="ns">' + m.ns + '</span><span class="st" aria-hidden="true"></span>';
      appsBox.appendChild(li);
      seen[m.n] = true;
    });
    lastRendered = seen;
    countBox.textContent = on.length;
  }

  function stopSync() {
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
    if (syncBtn) syncBtn.textContent = '▶ Replay sync waves';
  }

  function replaySync() {
    if (!appsBox || syncBtn.disabled) return;
    stopSync();
    var rows = $$('li[data-wave]', appsBox);
    var waves = [];
    rows.forEach(function (r) { r.dataset.s = 'wait'; var w = +r.dataset.wave; if (waves.indexOf(w) < 0) waves.push(w); });
    waves.sort(function (a, b) { return a - b; });
    if (reduced) { rows.forEach(function (r) { r.dataset.s = 'ok'; }); return; }
    syncBtn.textContent = '■ Syncing…';
    var i = 0;
    (function step() {
      if (i > 0) rows.filter(function (r) { return +r.dataset.wave === waves[i - 1]; }).forEach(function (r) { r.dataset.s = 'ok'; });
      if (i >= waves.length) { syncBtn.textContent = '▶ Replay sync waves'; syncTimer = null; return; }
      var cur = rows.filter(function (r) { return +r.dataset.wave === waves[i]; });
      cur.forEach(function (r) { r.dataset.s = 'sync'; });
      if (cur[0]) { var top = cur[0].offsetTop - appsBox.offsetTop; if (top < appsBox.scrollTop || top > appsBox.scrollTop + appsBox.clientHeight - 30) appsBox.scrollTop = top - 40; }
      i++;
      syncTimer = setTimeout(step, 520);
    })();
  }

  if (yamlBox) {
    buildYaml();
    render(false);
    syncBtn.addEventListener('click', function () { if (syncTimer) stopSync(); else replaySync(); });
  }

  /* ---------------- STA 1: release strip ---------------- */
  var relSvg = $('[data-releases]');
  if (relSvg) {
    var start = Date.UTC(2026, 10, 21), end = Date.UTC(2026, 11, 10), day = 864e5;
    var X0 = 20, X1 = 980, AY = 78;
    var x = function (d) { return X0 + (d - start) / (end - start) * (X1 - X0); };
    var D = function (m, dd) { return Date.UTC(2026, m - 1, dd); };
    var events = [
      { t: D(11, 22), l: ['design doc'], kind: 'start', a: 'start', row: 0 },
      { t: D(11, 27), l: ['v0.1.0-alpha.1'], a: 'start', row: 0 },
      { t: D(12, 1), l: ['v0.1.0', 'v0.2.0', 'v0.3.0', 'v0.4.0'], a: 'end', row: 0 },
      { t: D(12, 2), l: ['v0.4.1'], a: 'start', row: 0 },
      { t: D(12, 7), l: ['v0.4.2 · launch'], a: 'end', row: 1 },
      { t: D(12, 8), l: ['v0.5.0 pending'], kind: 'pending', a: 'start', row: 0 }
    ];
    relSvg.appendChild(svg('line', { class: 'axis', x1: X0, y1: AY, x2: X1, y2: AY }));
    for (var t = start; t <= end; t += day) {
      var dte = new Date(t), dd = dte.getUTCDate();
      var major = dd === 1 || dd % 5 === 0;
      relSvg.appendChild(svg('line', { class: 'tick', x1: x(t), y1: AY, x2: x(t), y2: AY + (major ? 7 : 3) }));
      if (major) relSvg.appendChild(svg('text', { class: 'd', x: x(t), y: AY + 20, 'text-anchor': 'middle' }, (dd === 1 || t === start ? ['NOV', 'DEC'][dte.getUTCMonth() - 10] + ' ' : '') + dd));
    }
    events.forEach(function (e, i) {
      var ex = x(e.t);
      var r = svg('circle', { cx: ex, cy: AY, r: 4.5, class: 'rel' + (e.kind === 'pending' ? ' pending' : '') + (e.kind === 'start' ? ' start' : '') });
      relSvg.appendChild(r);
      var right = e.a === 'end';
      if (e.row) relSvg.appendChild(svg('line', { class: 'tick', x1: ex, y1: AY - 5, x2: ex, y2: AY - 8 - e.row * 13 }));
      e.l.forEach(function (lbl, j) {
        relSvg.appendChild(svg('text', {
          x: ex + (right ? -8 : 8), y: AY - 10 - (j + (e.row || 0)) * 13,
          'text-anchor': right ? 'end' : 'start',
          class: e.kind === 'pending' ? 'p' : ''
        }, lbl));
      });
    });
  }

  /* ---------------- STA 2: before / after plan ---------------- */
  var PLAN = {
    clusters: { k: 'Source', t: 'Hundreds of clusters', b: 'Virtual clusters on bare metal and on hyperscalers such as AWS and GCP. Telemetry from all of them had to land in one place where analysts could use it.', v: 'kept' },
    prometheus: { k: 'Collect', t: 'Prometheus', b: 'Collects metrics on each cluster. It stayed in both designs. Prometheus rules also drop series nobody needs for analysis.', v: 'kept' },
    querier: { k: 'Thanos', t: 'Querier', b: 'Thanos keeps its data in MinIO in TSDB format, and the querier was the only way to read it. Analysts could not reach the data with anything else.', v: 'cut' },
    gateway: { k: 'Thanos', t: 'Store gateway', b: 'Indexes the blocks in MinIO and holds that index in memory. When data in MinIO was deleted, the gateway crashed and had to reindex.', v: 'cut' },
    compactor: { k: 'Thanos', t: 'Compactor', b: 'Supposed to own retention. It failed often, MinIO filled up, and we had to add lifecycle rules on the bucket, which took retention away from the compactor.', v: 'cut' },
    remote: { k: 'Thanos', t: 'Remote read', b: 'Thanos had to keep the address of every remote cluster it collected from. With hundreds of clusters, keeping that list current was a job of its own.', v: 'cut' },
    cratedb: { k: 'Store', t: 'CrateDB', b: 'A time-series database you query with SQL. Two highly available services replaced five. Because the data sits in a database, pipelines can manage it with SQL.', v: 'added' },
    minio: {
      k: 'Store', t: 'MinIO',
      b: { before: 'Object storage for the Thanos TSDB blocks. When the compactor failed, this is what filled up.', after: 'Now the data lake and cold storage. Scheduled Kubeflow pipelines zip old telemetry and move it here.' },
      v: 'changed role'
    },
    grafana: { k: 'Use', t: 'Grafana', b: 'Dashboards for live monitoring of production workloads, with Keycloak for single sign-on.', v: 'kept' },
    kubeflow: { k: 'Use', t: 'Kubeflow, via DeployKF', b: 'Vanilla Kubeflow was unstable, and Charmed Kubeflow’s Juju did not fit our CI/CD, so we used DeployKF. After the change, scheduled pipelines archive data, watch storage and build views for the data science teams. DeployKF stopped at Kubeflow 1.8, which is part of why Keelson exists.', v: 'kept' },
    trino: { k: 'Use', t: 'Trino', b: 'SQL over the MinIO data lake. The weak part was the Hive metastore: its last chart release was in 2021, it has no RBAC, and it carries JVM overhead.', v: 'kept' }
  };
  var plan = $('[data-plan]');
  if (plan) {
    var pk = $('[data-panel-kicker]'), pt = $('[data-panel-title]'), pb = $('[data-panel-body]'), pv = $('[data-panel-verdict]');
    var selected = null;
    var state = function () { return plan.getAttribute('data-state'); };
    function paintPlan() {
      var s = state();
      $$('[data-only="before"]', plan).forEach(function (n) { n.classList.toggle('removed', s === 'after'); });
      $$('[data-only="after"]', plan).forEach(function (n) { n.classList.toggle('added', s === 'after'); });
      var crate = $('[data-group="crate"]', plan);
      crate.hidden = s !== 'after';
      $('[data-group="thanos"]', plan).classList.toggle('gone', s === 'after');
      $('[data-minio-sub]', plan).textContent = s === 'after' ? 'data lake · cold storage' : 'TSDB blocks';
      if (selected) show(selected);
    }
    function show(id) {
      var d = PLAN[id]; if (!d) return;
      selected = id;
      $$('.node', plan).forEach(function (n) { n.setAttribute('aria-pressed', n.dataset.node === id ? 'true' : 'false'); });
      var s = state();
      pk.textContent = d.k;
      pt.textContent = d.t;
      pb.textContent = typeof d.b === 'string' ? d.b : d.b[s];
      var v = d.v;
      if (s === 'before' && v === 'cut') v = 'removed in the redesign';
      if (s === 'before' && v === 'added') v = 'not there yet';
      if (v === 'cut') v = 'removed';
      pv.textContent = '→ ' + v;
      pv.className = 'verdict ' + (/removed|cut/.test(v) ? 'cut' : 'kept');
    }
    $$('.node', plan).forEach(function (n) {
      n.setAttribute('aria-pressed', 'false');
      n.addEventListener('click', function () { show(n.dataset.node); });
    });
    $$('input[name="arch"]').forEach(function (r) {
      r.addEventListener('change', function () { plan.setAttribute('data-state', r.value); paintPlan(); });
    });
    paintPlan();
  }

  /* ---------------- STA 3: ledger, filters and stack thread ---------------- */
  var ledger = $('[data-ledger]');
  if (ledger) {
    var rows = $$('tbody tr', ledger);
    var counts = {};
    rows.forEach(function (r) {
      r._stack = r.dataset.stack.split('|');
      r._stack.forEach(function (s) { counts[s] = (counts[s] || 0) + 1; });
    });
    var terms = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || a.localeCompare(b); });
    var filterBox = $('[data-filters]');
    var countLabel = $('[data-ledger-count]');
    var active = null;

    var clearLi = document.createElement('li');
    var clearBtn = document.createElement('button');
    clearBtn.type = 'button'; clearBtn.className = 'chip clear'; clearBtn.textContent = 'Clear'; clearBtn.hidden = true;
    clearBtn.addEventListener('click', function () { setFilter(null, true); });

    var chips = terms.map(function (t) {
      var li = document.createElement('li');
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'chip';
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = t + '<sup>' + counts[t] + '</sup>';
      b.dataset.term = t;
      b.addEventListener('click', function () { setFilter(active === t ? null : t, true); });
      li.appendChild(b); filterBox.appendChild(li);
      return b;
    });
    clearLi.appendChild(clearBtn); filterBox.appendChild(clearLi);

    // thread drawing: eras left to right, oldest first
    var ERAS = [
      { id: 'bangalore', name: 'Bangalore', yr: '2017–20' },
      { id: 'trento', name: 'Trento', yr: '2018–21' },
      { id: 'rome', name: 'Rome', yr: '2020–21' },
      { id: 'torino', name: 'Torino', yr: '2022–' },
      { id: 'oss', name: 'Open source', yr: '2025–' },
      { id: 'xtel', name: 'XTEL', yr: 'now' }
    ];
    var thread = $('[data-thread]');
    var chron = rows.slice().reverse();
    var dots = [];
    if (thread) {
      var total = chron.length, X0t = 20, X1t = 980, DY = 86;
      var slot = (X1t - X0t) / (total + ERAS.length - 1);
      var xi = X0t + slot / 2;
      ERAS.forEach(function (era) {
        var members = chron.filter(function (r) { return r.dataset.era === era.id; });
        var ex0 = xi - slot / 2;
        members.forEach(function (r) {
          var c = svg('circle', { class: 'dot', cx: xi.toFixed(1), cy: DY, r: 5.5 });
          c.style.cursor = 'pointer';
          c.addEventListener('click', function () { flashRow(r); });
          var title = svg('title', {}, r.querySelector('.sector').textContent + ': ' + r.cells[2].textContent);
          c.appendChild(title);
          thread.appendChild(c);
          dots.push({ el: c, row: r, x: xi });
          xi += slot;
        });
        var ex1 = xi - slot / 2;
        thread.appendChild(svg('line', { class: 'era-line', x1: ex0 + 4, y1: 118, x2: ex1 - 4, y2: 118 }));
        thread.appendChild(svg('text', { class: 'era-name', x: ex0 + 4, y: 134 }, era.name));
        thread.appendChild(svg('text', { class: 'era-yr', x: ex0 + 4, y: 147 }, era.yr));
        xi += slot;
      });
      var rope = svg('path', { class: 'rope', pathLength: 1, d: '' });
      var ropeLabel = svg('text', { class: 'rope-label', x: 0, y: 0 }, '');
      thread.appendChild(rope); thread.appendChild(ropeLabel);
      thread._rope = rope; thread._label = ropeLabel;
    }

    function flashRow(r) {
      r.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
      r.classList.add('flash');
      setTimeout(function () { r.classList.remove('flash'); }, 1400);
    }

    function paintStackCells() {
      rows.forEach(function (r) {
        r.querySelector('.stack').innerHTML = r._stack.map(function (s) {
          return s === active ? '<mark>' + s + '</mark>' : s;
        }).join(', ');
      });
    }

    function setFilter(term, push) {
      active = term;
      chips.forEach(function (c) { c.setAttribute('aria-pressed', c.dataset.term === term ? 'true' : 'false'); });
      clearBtn.hidden = !term;
      var n = 0;
      rows.forEach(function (r) {
        var hit = !term || r._stack.indexOf(term) >= 0;
        r.classList.toggle('dim', !hit);
        if (hit) n++;
      });
      countLabel.textContent = term ? n + ' of ' + rows.length + ' use ' + term : rows.length + ' entries';
      paintStackCells();
      if (thread) {
        var pts = [];
        dots.forEach(function (d) {
          var hit = term && d.row._stack.indexOf(term) >= 0;
          d.el.classList.toggle('hit', !!hit);
          d.el.classList.toggle('miss', !!term && !hit);
          if (hit) pts.push(d.x);
        });
        var rope = thread._rope, lab = thread._label;
        rope.classList.remove('go');
        if (pts.length > 1) {
          var dpath = 'M' + pts[0].toFixed(1) + ',86';
          for (var i = 1; i < pts.length; i++) {
            var a = pts[i - 1], b = pts[i], h = Math.min(70, 14 + (b - a) * 0.22);
            dpath += ' Q' + ((a + b) / 2).toFixed(1) + ',' + (86 - h * 2).toFixed(1) + ' ' + b.toFixed(1) + ',86';
          }
          rope.setAttribute('d', dpath);
          void rope.getBoundingClientRect();
          rope.classList.add('go');
        } else {
          rope.setAttribute('d', '');
        }
        lab.textContent = term ? term + (pts.length > 1 ? ' · ' + pts.length + ' places' : pts.length === 1 ? ' · 1 place' : '') : 'Pick a technology below';
        lab.setAttribute('x', term && pts.length ? Math.min(pts[0], 820) : 20);
        lab.setAttribute('y', 14);
      }
      if (push) {
        var url = new URL(location.href);
        if (term) url.searchParams.set('stack', term); else url.searchParams.delete('stack');
        history.replaceState(null, '', url);
      }
    }

    var initial = new URL(location.href).searchParams.get('stack');
    setFilter(initial && counts[initial] ? initial : null, false);
  }

  /* ---------------- XTEL: delivery flow ---------------- */
  var flowBox = $('[data-flow]');
  if (flowBox) {
    var STEPS = [
      { k: 'Build', t: 'A change merged to the main branch builds the service image once. Every later step works with that exact image, so what was tested is what ships.' },
      { k: 'Promote', t: 'The same image is copied to the container registry in each region where customers run, so every installation pulls it from close by.' },
      { k: 'Pin', t: 'The new version is written into one release manifest: the single place that says which version of each component belongs to a release.' },
      { k: 'Deploy', t: 'Helm deploys the release to each customer installation. Environment profiles hold only what really differs, such as hostnames and sizes, so most of every deployment is the same.' }
    ];
    var stepBtns = $$('[data-step]', flowBox), fk = $('[data-flow-k]', flowBox), ft = $('[data-flow-t]', flowBox), playBtn = $('[data-flow-play]', flowBox);
    var flowTimer = null;
    function showStep(i, mark) {
      stepBtns.forEach(function (b, j) {
        b.setAttribute('aria-pressed', j === i ? 'true' : 'false');
        if (mark) b.classList.toggle('done', j < i);
      });
      fk.textContent = (i + 1) + ' of 4 · ' + STEPS[i].k;
      ft.textContent = STEPS[i].t;
    }
    stepBtns.forEach(function (b, i) {
      b.setAttribute('aria-pressed', 'false');
      b.addEventListener('click', function () { stopFlow(); stepBtns.forEach(function (x) { x.classList.remove('done'); }); showStep(i, false); });
    });
    function stopFlow() { if (flowTimer) { clearTimeout(flowTimer); flowTimer = null; } playBtn.textContent = '▶ Play'; }
    playBtn.addEventListener('click', function () {
      if (flowTimer) { stopFlow(); return; }
      var i = 0;
      playBtn.textContent = '■ Stop';
      (function next() {
        showStep(i, true);
        i++;
        if (i < STEPS.length) flowTimer = setTimeout(next, reduced ? 1200 : 2400);
        else { flowTimer = setTimeout(function () { stepBtns[3].classList.add('done'); stopFlow(); }, 1800); }
      })();
    });
  }

  /* ---------------- keyboard ---------------- */
  var keys = $('[data-keys]');
  var helpBtn = $('[data-help]');
  function openKeys() { if (keys && keys.showModal && !keys.open) keys.showModal(); }
  if (helpBtn) helpBtn.addEventListener('click', openKeys);
  document.addEventListener('keydown', function (e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    var tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;
    if (keys && keys.open) return;
    if (/^[0-6]$/.test(e.key) && $('#sta-' + e.key)) {
      location.hash = '#sta-' + e.key;
    } else if (e.key === 't') {
      toggleTheme();
    } else if (e.key === 'x' && fine) {
      setXh(!xhOn);
    } else if (e.key === 's' && syncBtn) {
      $('#sta-2').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
      replaySync();
    } else if (e.key === '?') {
      openKeys();
    }
  });
})();
