/* Trinetri Diagnostics lab console: colourful animated dashboard (KPI tiles, revenue line, orders bars, donuts, top tests). Pure SVG, no library. */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, api = L.api, inr = L.inr, can = L.can, go = L.go, NS = 'http://www.w3.org/2000/svg';
  var COL = { teal: '#16a394', purple: '#7b61ff', green: '#2fb36a', orange: '#ff8a3d', red: '#e5484d', blue: '#3b82f6', pink: '#ec4899', amber: '#f5b301' };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function sv(tag, attrs, kids) { var n = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); (kids || []).forEach(function (c) { n.appendChild(c); }); return n; }
  function dayStart(off) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + (off || 0)); return d.getTime(); }
  function short(n) { n = Math.round(n); return n >= 100000 ? (n / 100000).toFixed(1).replace(/\.0$/, '') + 'L' : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n); }
  function countUp(node, to, fmt) {
    if (reduce || !to) { node.textContent = fmt(to); return; }
    var t0 = performance.now(), dur = 900; (function f(t) { var p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3); node.textContent = fmt(Math.round(to * e)); if (p < 1) requestAnimationFrame(f); })(t0);
  }
  function appear(node, i) { node.classList.add('dz-in'); node.style.animationDelay = (i * 70) + 'ms'; return node; }
  function card(title, sub, body, cls) { return el('section', 'dz-card ' + (cls || ''), [el('div', 'dz-ch', [el('h3', { text: title }), sub ? el('span', { class: 'dz-sub', text: sub }) : null]), body]); }

  /* ----- charts ----- */
  function spark(vals, color) {
    var w = 120, h = 34, mx = Math.max.apply(null, vals.concat([1])), pts = vals.map(function (v, i) { return [i * (w / (vals.length - 1 || 1)), h - 3 - (v / mx) * (h - 8)]; });
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ');
    var p = sv('path', { d: d, fill: 'none', stroke: color, 'stroke-width': 2.2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1, class: 'dz-draw' });
    return sv('svg', { viewBox: '0 0 ' + w + ' ' + h, class: 'dz-spark', 'aria-hidden': 'true' }, [sv('path', { d: d + ' L' + w + ' ' + h + ' L0 ' + h + ' Z', fill: color, opacity: .16 }), p]);
  }
  function smooth(pts) {
    if (pts.length < 3) return pts.map(function (p, i) { return (i ? 'L' : 'M') + p[0] + ' ' + p[1]; }).join(' ');
    var d = 'M' + pts[0][0] + ' ' + pts[0][1];
    for (var i = 0; i < pts.length - 1; i++) {
      var p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2, lo = Math.min(p1[1], p2[1]), hi = Math.max(p1[1], p2[1]);
      var c1y = Math.min(hi, Math.max(lo, p1[1] + (p2[1] - p0[1]) / 6)), c2y = Math.min(hi, Math.max(lo, p2[1] - (p3[1] - p1[1]) / 6));   /* never overshoot below/above the real values */
      d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + c1y.toFixed(1) + ',' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + c2y.toFixed(1) + ',' + p2[0] + ' ' + p2[1];
    }
    return d;
  }
  function lineChart(days, series) {   /* series: [{key,label,color}] */
    var NARROW = window.innerWidth < 600, W = NARROW ? 340 : 640, H = NARROW ? 220 : 230, pl = NARROW ? 36 : 44, pr = 12, pt = 14, pb = 28, mx = 1;
    series.forEach(function (s) { days.forEach(function (d) { mx = Math.max(mx, d[s.key]); }); });
    var step = Math.pow(10, Math.floor(Math.log10(mx))), top = Math.ceil(mx / step) * step; if (top / step < 2.5) top = Math.ceil(mx / (step / 2)) * (step / 2);
    var X = function (i) { return pl + i * ((W - pl - pr) / (days.length - 1)); }, Y = function (v) { return pt + (H - pt - pb) * (1 - v / top); };
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'dz-line', role: 'img', 'aria-label': 'Daily billed and collected' });
    for (var g = 0; g <= 4; g++) { var yv = top * g / 4, y = Y(yv); svg.appendChild(sv('line', { x1: pl, x2: W - pr, y1: y, y2: y, stroke: '#e3ecea', 'stroke-width': 1 })); var t = sv('text', { x: pl - 8, y: y + 4, 'text-anchor': 'end', class: 'dz-ax' }); t.textContent = short(yv); svg.appendChild(t); }
    days.forEach(function (d, i) { if (days.length > 16 ? i % 5 === 0 : (days.length > 8 || NARROW ? i % (NARROW && days.length > 8 ? 3 : 2) === 0 : true)) { var t = sv('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', class: 'dz-ax' }); t.textContent = d.label; svg.appendChild(t); } });
    var defs = sv('defs'); svg.appendChild(defs);
    series.forEach(function (s, si) {
      var pts = days.map(function (d, i) { return [+X(i).toFixed(1), +Y(d[s.key]).toFixed(1)]; }), dd = smooth(pts);
      var gid = 'dzg' + si + Math.floor(Math.random() * 1e6); defs.appendChild(sv('linearGradient', { id: gid, x1: 0, y1: 0, x2: 0, y2: 1 }, [sv('stop', { offset: '0%', 'stop-color': s.color, 'stop-opacity': .35 }), sv('stop', { offset: '100%', 'stop-color': s.color, 'stop-opacity': 0 })]));
      svg.appendChild(sv('path', { d: dd + ' L' + pts[pts.length - 1][0] + ' ' + (H - pb) + ' L' + pts[0][0] + ' ' + (H - pb) + ' Z', fill: 'url(#' + gid + ')', class: 'dz-area' }));
      svg.appendChild(sv('path', { d: dd, fill: 'none', stroke: s.color, 'stroke-width': 3, 'stroke-linecap': 'round', pathLength: 1, class: 'dz-draw' }));
      pts.forEach(function (p, i) { svg.appendChild(sv('circle', { cx: p[0], cy: p[1], r: 3.6, fill: '#fff', stroke: s.color, 'stroke-width': 2, class: 'dz-dot', style: 'animation-delay:' + (700 + i * 40) + 'ms' })); });
    });
    var tip = el('div', 'dz-tip'), wrap = el('div', 'dz-chartwrap', [svg, tip]);
    days.forEach(function (d, i) {
      var r = sv('rect', { x: X(i) - (W - pl - pr) / days.length / 2, y: pt, width: (W - pl - pr) / days.length, height: H - pt - pb, fill: 'transparent', class: 'dz-hit' });
      function show() { tip.innerHTML = ''; tip.appendChild(el('b', { text: d.full })); series.forEach(function (s) { tip.appendChild(el('div', null, [el('i', { style: 'background:' + s.color }), ' ' + s.label + ': ', el('b', { text: inr(d[s.key]) })])); }); tip.appendChild(el('div', { class: 'dz-sub', text: d.orders + ' orders' })); tip.style.opacity = 1; tip.style.left = (X(i) / W * 100) + '%'; }
      r.addEventListener('mouseenter', show); r.addEventListener('touchstart', show, { passive: true }); r.addEventListener('mouseleave', function () { tip.style.opacity = 0; }); svg.appendChild(r);
    });
    return wrap;
  }
  function barChart(days, key, color, fmt) {
    var NARROW = window.innerWidth < 600, W = NARROW ? 330 : 420, H = 190, pl = 8, pr = 8, pt = 22, pb = 24, mx = Math.max.apply(null, days.map(function (d) { return d[key]; }).concat([1])), bw = (W - pl - pr) / days.length;
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'dz-bars', role: 'img', 'aria-label': 'Orders per day' });
    days.forEach(function (d, i) {
      var h = Math.max(d[key] ? 4 : 0, (H - pt - pb) * d[key] / mx), x = pl + i * bw + bw * .16, w = bw * .68, y = H - pb - h;
      svg.appendChild(sv('rect', { x: x, y: y, width: w, height: h, rx: Math.min(6, w / 2), fill: color, class: 'dz-bar', style: 'animation-delay:' + (i * 45) + 'ms;transform-origin:' + (x + w / 2) + 'px ' + (H - pb) + 'px', 'data-v': d[key] }));
      if (d[key]) { var t = sv('text', { x: x + w / 2, y: y - 5, 'text-anchor': 'middle', class: 'dz-val', style: 'animation-delay:' + (500 + i * 45) + 'ms' }); t.textContent = fmt ? fmt(d[key]) : d[key]; svg.appendChild(t); }
      if (!NARROW || i % 2 === 0) { var a = sv('text', { x: x + w / 2, y: H - 7, 'text-anchor': 'middle', class: 'dz-ax' }); a.textContent = d.label; svg.appendChild(a); }
    });
    return svg;
  }
  function donut(items, centerTop, centerSub) {   /* items: [{label,value,color}] */
    var tot = items.reduce(function (a, i) { return a + i.value; }, 0), off = 0, svg = sv('svg', { viewBox: '0 0 42 42', class: 'dz-donut', role: 'img' });
    svg.appendChild(sv('circle', { cx: 21, cy: 21, r: 15.9155, fill: 'none', stroke: '#eef3f2', 'stroke-width': 5.2 }));
    items.forEach(function (it, i) {
      if (!it.value || !tot) return; var len = it.value / tot * 100, c = sv('circle', { cx: 21, cy: 21, r: 15.9155, fill: 'none', stroke: it.color, 'stroke-width': 5.2, 'stroke-dasharray': reduce ? (len - .6) + ' ' + (100 - len + .6) : '0 100', 'stroke-dashoffset': -off, transform: 'rotate(-90 21 21)', class: 'dz-seg', 'stroke-linecap': 'butt' });
      c.setAttribute('data-len', Math.max(0, len - .6)); c.style.transitionDelay = (i * 160) + 'ms'; svg.appendChild(c); off += len;
    });
    var t = sv('text', { x: 21, y: 22, 'text-anchor': 'middle', class: 'dz-ct' }); t.textContent = centerTop; svg.appendChild(t);
    var u = sv('text', { x: 21, y: 27.5, 'text-anchor': 'middle', class: 'dz-cs' }); u.textContent = centerSub; svg.appendChild(u);
    var leg = el('ul', 'dz-leg'); items.forEach(function (it) { leg.appendChild(el('li', null, [el('i', { style: 'background:' + it.color }), el('span', { text: it.label }), el('b', { text: String(it.fmt ? it.fmt(it.value) : it.value) })])); });
    if (!tot) leg.appendChild(el('li', { class: 'dz-sub', text: 'Nothing to show yet.' }));
    return el('div', 'dz-donutbox', [svg, leg]);
  }
  function topTests(list) {
    var mx = Math.max.apply(null, list.map(function (t) { return t.count; }).concat([1])), box = el('div', 'dz-top'); var cols = [COL.teal, COL.purple, COL.orange, COL.blue, COL.pink, COL.green, COL.amber, COL.red];
    list.forEach(function (t, i) {
      var v = window.TVIAL && TVIAL.node(t.name, 26);
      box.appendChild(el('div', 'dz-trow', [el('span', 'dz-tn', [v || el('i'), el('span', { text: t.name })]), el('div', 'dz-track', [el('u', { style: '--w:' + (t.count / mx * 100) + '%;--c:' + cols[i % cols.length] + ';animation-delay:' + (i * 90) + 'ms' })]), el('b', { text: String(t.count) })]));
    });
    if (!list.length) box.appendChild(el('p', { class: 'dz-sub', text: 'No tests ordered in the last 30 days.' }));
    return box;
  }
  function tile(cls, icon, big, label, sub, fmt, vals, onclick, pulse) {
    var n = el('b', 'dz-big', '0'), t = el('div', 'dz-tile ' + cls + (pulse ? ' dz-pulse' : '') + (onclick ? ' click' : ''), [el('div', 'dz-ico', icon), n, el('span', { class: 'dz-lab', text: label }), sub ? el('small', { text: sub }) : null, vals ? spark(vals, '#fff') : null]);
    if (onclick) { t.tabIndex = 0; t.addEventListener('click', onclick); t.addEventListener('keydown', function (e) { if (e.key === 'Enter') onclick(); }); }
    countUp(n, big, fmt); return t;
  }
  var IC = { orders: '🧪', bill: '🧾', cash: '💰', due: '⏳', wait: '🩸', col: '📦', proc: '🔬', done: '📄' };

  L.views.dash = function (page, _a, done) {
    var since = dayStart(0), tz = -new Date().getTimezoneOffset(), me = (L.me && L.me.name) || '';
    var dashP = api('GET', '/staff/dashboard?since=' + since + '&tz=' + tz), chartP = api('GET', '/staff/dashboard/charts?since=' + since + '&tz=' + tz).catch(function () { return null; });
    Promise.all([dashP, chartP]).then(function (res) {
      var d = res[0], c = res[1], p = d.pipeline, idx = 0, hr = new Date().getHours();
      var days = []; if (c) { var by = {}, pd = c.paid_day || {}; (c.by_day || []).forEach(function (x) { by[x.day] = x; });
        for (var i = 29; i >= 0; i--) { var dt = new Date(since); dt.setDate(dt.getDate() - i); var k = c.day0 - i, b = by[k] || { orders: 0, billed: 0 }; days.push({ orders: b.orders, billed: b.billed, paid: pd[k] || 0, label: dt.getDate() + '/' + (dt.getMonth() + 1), full: dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }) }); } }
      var last7 = days.slice(-7);
      page.appendChild(appear(el('div', 'dz-hello', [el('div', null, [el('h2', { text: (hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening') + (me ? ', ' + me.replace(/^(dr|mr|mrs|ms)\.?\s+/i, '').split(' ')[0] : '') }), el('span', { class: 'dz-sub', text: new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) })]), el('span', 'dz-live', [el('i'), 'Live, updates every 30 seconds'])]), idx++));
      var tiles = el('div', 'dz-tiles');
      tiles.appendChild(appear(tile('t-teal', IC.orders, d.today.orders, 'Orders today', 'Last 7 days: ' + last7.reduce(function (a, x) { return a + x.orders; }, 0), String, last7.map(function (x) { return x.orders; }), function () { go('orders'); }), idx++));
      tiles.appendChild(appear(tile('t-purple', IC.bill, d.today.billed, 'Billed today', null, inr, last7.map(function (x) { return x.billed; })), idx++));
      tiles.appendChild(appear(tile('t-green', IC.cash, d.today.paid, 'Collected today', null, inr, last7.map(function (x) { return x.paid; })), idx++));
      tiles.appendChild(appear(tile('t-orange', IC.due, d.dues.amount, 'Pending dues', d.dues.orders + ' orders', inr, null, function () { go('orders', '?due'); }, d.dues.orders > 0), idx++));
      page.appendChild(tiles);
      var grid = el('div', 'dz-grid');
      if (c && days.length) {
        var range = 14, holder = el('div'), tabs = el('div', 'dz-tabs');
        function drawLine() { holder.textContent = ''; holder.appendChild(lineChart(days.slice(-range), [{ key: 'billed', label: 'Billed', color: COL.purple }, { key: 'paid', label: 'Collected', color: COL.green }])); holder.appendChild(el('div', 'dz-key', [el('span', null, [el('i', { style: 'background:' + COL.purple }), 'Billed']), el('span', null, [el('i', { style: 'background:' + COL.green }), 'Collected'])])); }
        [7, 14, 30].forEach(function (n) { var b = el('button', { type: 'button', class: n === range ? 'on' : '', text: n + ' days', onclick: function () { range = n; Array.prototype.forEach.call(tabs.children, function (x) { x.classList.remove('on'); }); b.classList.add('on'); drawLine(); } }); tabs.appendChild(b); });
        drawLine(); grid.appendChild(appear(card('Revenue', 'Billed vs collected', el('div', null, [tabs, holder]), 'dz-wide'), idx++));
      }
      var wip = [{ label: 'Waiting for sample', value: p.booked, color: COL.amber }, { label: 'Sample collected', value: p.collected, color: COL.blue }, { label: 'Testing in progress', value: p.processing, color: COL.purple }, { label: 'Report sent', value: p.completed || 0, color: COL.green }];
      var wipTot = wip.reduce(function (a, x) { return a + x.value; }, 0);
      grid.appendChild(appear(card('Work in progress', 'All orders', donut(wip, String(wipTot), 'orders')), idx++));
      if (c && days.length) {
        grid.appendChild(appear(card('Orders per day', 'Last 14 days', barChart(days.slice(-14), 'orders', COL.teal)), idx++));
        var modeCol = { cash: COL.green, upi: COL.purple, online: COL.blue, card: COL.pink, unpaid: COL.amber }, modes = []; Object.keys(c.by_mode || {}).forEach(function (m) { modes.push({ label: m.charAt(0).toUpperCase() + m.slice(1), value: c.by_mode[m], color: modeCol[m] || COL.orange, fmt: inr }); });
        grid.appendChild(appear(card('How customers pay', 'Last 30 days', donut(modes, short(modes.reduce(function (a, x) { return a + x.value; }, 0)), 'rupees')), idx++));
        grid.appendChild(appear(card('Walk-in vs home visits', 'Last 30 days', donut([{ label: 'Walk-in', value: c.kinds['walk-in'], color: COL.teal }, { label: 'Home collection', value: c.kinds.home, color: COL.orange }], String(c.orders30), 'orders')), idx++));
        grid.appendChild(appear(card('Most ordered tests', 'Last 30 days', topTests(c.top_tests || []), 'dz-wide'), idx++));
      }
      page.appendChild(grid);
      var att = [];
      if (can('inbox')) { att.push(['💬', 'Open tickets', d.inbox.tickets, 'inbox']); att.push(['✉️', 'Unread chats', d.inbox.chats, 'inbox']); }
      if (can('office')) att.push(['🌐', 'New website bookings', d.bookings || 0, 'bookings']);
      if (can('stock')) att.push(['📉', 'Low stock items', d.stock.low, 'stock']);
      if (att.length) { var ar = el('div', 'dz-att'); att.forEach(function (a) { ar.appendChild(el('button', { type: 'button', class: 'dz-chip' + (a[2] ? ' hot' : ''), onclick: function () { go(a[3]); } }, [el('span', { text: a[0] }), el('b', { text: String(a[2]) }), ' ' + a[1]])); }); page.appendChild(appear(card('Needs attention', null, ar), idx++)); }
      return api('GET', '/staff/orders?limit=8').then(function (r) { page.appendChild(appear(card('Latest orders', null, L.ordersTable(r.orders)), idx++)); requestAnimationFrame(function () { requestAnimationFrame(function () { Array.prototype.forEach.call(page.querySelectorAll('.dz-seg'), function (s) { s.setAttribute('stroke-dasharray', s.getAttribute('data-len') + ' ' + (100 - s.getAttribute('data-len'))); }); }); }); done(); });
    }).catch(function (e) { L.fail(document.getElementById('page'), e); });
  };
})();
