/* Trinetri Diagnostics lab console: department-wise report (tests, revenue, turnaround, pending work, trends). Used by the Reports page. */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, api = L.api, modal = L.modal, NS = 'http://www.w3.org/2000/svg';
  var ORDER = ['Clinical Biochemistry', 'Haematology', 'Hormones & Immunoassay', 'Serology & Immunology', 'Clinical Pathology', 'Microbiology', 'Coagulation', 'Molecular & Genetics', 'Histopathology & Cytology', 'Allergy', 'Toxicology & Drug levels', 'Health packages', 'Other'];
  var PAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647', '#3aa6c4', '#a0522d', '#7a8f2a', '#b0408a', '#8e9a9a'];
  function col(n) { var i = ORDER.indexOf(n); return PAL[i < 0 ? PAL.length - 1 : i]; }
  function rs(n) { return '\u20b9' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }
  function pct(a, b) { return b > 0 ? Math.round(a * 100 / b) : 0; }
  function dl(a, b) { if (!b) return el('span', { class: 'note', text: a ? 'new' : '-' }); var d = Math.round((a - b) * 100 / b); return el('span', { class: 'rd-d ' + (d >= 0 ? 'up' : 'dn'), text: (d >= 0 ? '\u25b2 ' : '\u25bc ') + Math.abs(d) + '%' }); }
  function hrs(h) { if (h == null) return '-'; if (h < 1) return Math.round(h * 60) + ' min'; if (h < 48) return (Math.round(h * 10) / 10) + ' h'; return (Math.round(h / 2.4) / 10) + ' days'; }
  function dayLab(d) { var x = new Date(d * 86400000); return x.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][x.getUTCMonth()]; }
  function svg(w, h, cls) { var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 ' + w + ' ' + h); s.setAttribute('class', cls); s.setAttribute('role', 'img'); return s; }
  function mk(s, t, a, txt) { var e = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (txt != null) e.textContent = txt; s.appendChild(e); return e; }
  function tip(e, txt) { var t = document.createElementNS(NS, 'title'); t.textContent = txt; e.appendChild(t); }

  function hbars(items, fmt, colorFn) {
    var mx = Math.max.apply(null, items.map(function (x) { return x.v; }).concat([1])); if (!items.length) return el('div', { class: 'note', style: 'padding:12px 0', text: 'Nothing to show for this period.' });
    return el('div', 'hb', items.map(function (x, i) { return el('div', { class: 'hb-r', title: x.label + ': ' + fmt(x.v) + (x.sub ? ' (' + x.sub + ')' : '') }, [el('span', { class: 'hb-n', text: (i + 1) + '. ' + x.label }), el('span', 'hb-t', [el('i', { style: 'width:' + Math.max(2, x.v * 100 / mx) + '%;background:' + colorFn(x) })]), el('span', { class: 'hb-v', text: fmt(x.v) }), x.sub ? el('span', { class: 'hb-s', text: x.sub }) : null]); }));
  }
  function donut(parts, top, sub, fmt) {
    fmt = fmt || rs;
    var tot = parts.reduce(function (a, p) { return a + p.v; }, 0), R = 52, C = 2 * Math.PI * R, off = 0, s = svg(140, 140, 'dn-svg');
    mk(s, 'circle', { cx: 70, cy: 70, r: R, fill: 'none', stroke: '#edf2f2', 'stroke-width': 18 });
    parts.forEach(function (p) { if (p.v <= 0) return; var len = C * p.v / tot, c = mk(s, 'circle', { cx: 70, cy: 70, r: R, fill: 'none', stroke: p.c, 'stroke-width': 18, 'stroke-dasharray': Math.max(len - 2, 0.5) + ' ' + C, 'stroke-dashoffset': -off, transform: 'rotate(-90 70 70)' }); tip(c, p.label + ': ' + rs(p.v) + ' (' + pct(p.v, tot) + '%)'); off += len; });
    mk(s, 'text', { x: 70, y: 68, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: '#1c2f2f' }, top); mk(s, 'text', { x: 70, y: 84, 'text-anchor': 'middle', 'font-size': 8.5, fill: '#6b7c7c' }, sub);
    return el('div', 'dn', [s, el('div', 'dn-l', parts.map(function (p) { return el('div', 'dn-i', [el('i', { style: 'background:' + p.c }), el('span', null, [el('b', { text: p.label }), el('small', { text: fmt(p.v) + ' \u00b7 ' + pct(p.v, tot) + '%' })])]); }))]);
  }
  /* multi-line trend (daily, or weekly when the range is long) for the leading departments */
  function trend(D, key) {
    var rows = D.departments.slice(0, 5), n = rows.length ? rows[0].series.length : 0, step = n > 45 ? 7 : 1, W = 700, H = 230, pl = 46, pb = 26, pt = 10;
    if (!rows.length || n < 2) return el('div', { class: 'note', text: 'Pick a longer period to see a trend.' });
    var ser = rows.map(function (r) { var v = []; for (var i = 0; i < n; i += step) { var a = 0, t = 0; for (var j = i; j < Math.min(i + step, n); j++) { a += r.series[j][key]; } v.push({ day: r.series[i].day, v: a }); } return { name: r.name, v: v }; });
    var m = ser[0].v.length, mx = Math.max.apply(null, [].concat.apply([], ser.map(function (s) { return s.v.map(function (x) { return x.v; }); })).concat([1])), s = svg(W, H, 'rd-chart');
    function X(i) { return pl + i * (W - pl - 26) / Math.max(m - 1, 1); } function Y(v) { return pt + (H - pb - pt) * (1 - v / mx); }
    for (var g = 0; g <= 4; g++) { var y = pt + (H - pb - pt) * g / 4, val = mx * (4 - g) / 4; mk(s, 'line', { x1: pl, x2: W - 14, y1: y, y2: y, stroke: '#e1e8e8' }); mk(s, 'text', { x: pl - 6, y: y + 4, 'text-anchor': 'end', 'font-size': 10, fill: '#6b7c7c' }, key === 'revenue' && val >= 1000 ? Math.round(val / 100) / 10 + 'k' : String(Math.round(val))); }
    for (var i = 0; i < m; i += Math.max(1, Math.ceil(m / 8))) mk(s, 'text', { x: X(i), y: H - 8, 'text-anchor': 'middle', 'font-size': 10, fill: '#6b7c7c' }, dayLab(ser[0].v[i].day));
    ser.forEach(function (sr) { var c = col(sr.name); mk(s, 'polyline', { points: sr.v.map(function (p, i) { return X(i).toFixed(1) + ',' + Y(p.v).toFixed(1); }).join(' '), fill: 'none', stroke: c, 'stroke-width': 2, 'stroke-linejoin': 'round' });
      sr.v.forEach(function (p, i) { if (m <= 45 || i === m - 1) { var d = mk(s, 'circle', { cx: X(i), cy: Y(p.v), r: m > 20 ? 3 : 4, fill: c, stroke: '#fff', 'stroke-width': 1.5 }); tip(d, sr.name + ', ' + dayLab(p.day) + (step > 1 ? ' (week)' : '') + ': ' + (key === 'revenue' ? rs(p.v) : p.v + ' tests')); } }); });
    return el('div', null, [s, el('div', 'dn-l lg', ser.map(function (sr) { return el('div', 'dn-i', [el('i', { style: 'background:' + col(sr.name) }), el('span', { text: sr.name })]); }))]);
  }
  function spark(series, key, c) {
    var W = 90, H = 26, mx = Math.max.apply(null, series.map(function (x) { return x[key]; }).concat([1])), s = svg(W, H, 'spk'), pts = series.map(function (x, i) { return (i * (W - 4) / Math.max(series.length - 1, 1) + 2).toFixed(1) + ',' + (H - 3 - (H - 6) * x[key] / mx).toFixed(1); });
    mk(s, 'polyline', { points: pts.join(' '), fill: 'none', stroke: c, 'stroke-width': 1.8, 'stroke-linejoin': 'round' }); return s;
  }
  function kpi(cls, label, value, sub, extra) { return el('div', 'rdk ' + cls, [el('div', { class: 'rdk-l', text: label }), el('div', { class: 'rdk-v', text: value }), el('div', { class: 'rdk-s' }, sub), extra || null]); }
  function card(t, sub, node) { return el('div', 'rdc', [el('div', { class: 'rdc-t', text: t }), sub ? el('div', { class: 'note', text: sub }) : null, node]); }

  function csv(D) {
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var rows = [['Department', 'Tests', 'Revenue (list price)', 'Share %', 'Avg price', 'Orders', 'Tests previous period', 'Revenue previous period', 'Outlab tests', 'Median turnaround (h)', 'Average turnaround (h)', 'Reported orders', 'Pending orders', 'Referred %', 'Home visit %']].concat(D.departments.map(function (d) { return [d.name, d.tests, d.revenue, d.share, d.avg_price, d.orders, d.prev_tests, d.prev_revenue, d.out_tests, d.tat_med, d.tat_avg, d.reported, d.pending, d.ref_pct, d.home_pct]; }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv' })); a.download = 'department-report-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  function drill(D, d) {
    var tb = el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Test', 'Count', 'Revenue'].map(function (h, i) { return el('th', { class: i ? 'num' : '', text: h }); }))), el('tbody', null, d.top.map(function (t) { return el('tr', null, [el('td', { text: t.name }), el('td', 'num', String(t.n)), el('td', 'num', rs(t.rev))]); }))]));
    var tiles = el('div', 'rdk-row', [kpi('k-rev', 'Revenue', rs(d.revenue), [dl(d.revenue, d.prev_revenue), ' vs previous period']), kpi('k-ord', 'Tests / orders', d.tests + ' / ' + d.orders, rs(d.avg_price) + ' average price'), kpi('k-share', 'Median turnaround', hrs(d.tat_med), d.reported + ' reported, average ' + hrs(d.tat_avg)), kpi('k-due', 'Pending orders', String(d.pending), 'not yet reported')]);
    var dayS = d.series.map(function (x) { return x; });
    modal(d.name, el('div', null, [tiles, el('p', { class: 'note', text: d.ref_pct + '% of these orders came through a referring doctor, ' + d.home_pct + '% were home visits, ' + d.out_tests + ' test' + (d.out_tests === 1 ? ' was' : 's were') + ' sent to outside labs.' }),
      el('h3', { class: 'rd-h', text: 'Most ordered tests' }), tb, el('h3', { class: 'rd-h', text: 'Revenue by day' }), el('div', 'rdc', [trend({ departments: [{ name: d.name, series: dayS }] }, 'revenue')])]), [{ text: 'Close', cls: 'ghost' }]);
  }

  L.deptReport = function (host) {
    var last = null, sortK = 'revenue', dir = -1;
    function insights(D) {
      var out = [], r = D.departments; if (!r.length) return out;
      out.push({ k: 'good', t: r[0].name + ' leads with ' + rs(r[0].revenue) + ' (' + r[0].share + '% of test revenue) from ' + r[0].tests + ' tests.' });
      var g = r.filter(function (x) { return x.prev_revenue > 0 && x.revenue > 1000; }).map(function (x) { return { n: x.name, p: Math.round((x.revenue - x.prev_revenue) * 100 / x.prev_revenue) }; }).sort(function (a, b) { return b.p - a.p; });
      if (g.length && g[0].p > 0) out.push({ k: 'good', t: g[0].n + ' grew the most: up ' + g[0].p + '% on the previous period.' }); if (g.length > 1 && g[g.length - 1].p < 0) out.push({ k: 'warn', t: g[g.length - 1].n + ' fell the most: down ' + Math.abs(g[g.length - 1].p) + '% on the previous period.' });
      var t = r.filter(function (x) { return x.tat_med != null && x.reported >= 3; }).sort(function (a, b) { return b.tat_med - a.tat_med; }); if (t.length) out.push({ k: t[0].tat_med > 24 ? 'warn' : 'info', t: t[0].name + ' has the slowest median turnaround (' + hrs(t[0].tat_med) + ' from booking to approved report).' });
      var ot = r.reduce(function (a, x) { return a + x.out_rev; }, 0); if (ot > 0) out.push({ k: 'info', t: pct(ot, D.totals.revenue) + '% of test revenue (' + rs(ot) + ') went to outside labs.' });
      var op = Object.keys(D.open).map(function (k) { return [k, D.open[k]]; }).sort(function (a, b) { return b[1] - a[1]; }); if (op.length) out.push({ k: op[0][1] > 20 ? 'warn' : 'info', t: 'Most pending work right now: ' + op[0][0] + ' with ' + op[0][1] + ' test' + (op[0][1] === 1 ? '' : 's') + ' waiting for a report.' });
      return out;
    }
    function draw(D) {
      host.textContent = ''; var T = D.totals, R = D.departments;
      if (!R.length) { host.appendChild(el('p', { class: 'empty', text: 'No orders in this period.' })); return; }
      var openN = Object.keys(D.open).reduce(function (a, k) { return a + D.open[k]; }, 0), active = R.length;
      host.appendChild(el('div', 'rdk-row', [kpi('k-rev', 'Test revenue', rs(T.revenue), [dl(T.revenue, T.prev_revenue), ' vs previous period']), kpi('k-ord', 'Tests done', String(T.tests), [dl(T.tests, T.prev_tests), ' vs previous period']), kpi('k-share', 'Active departments', String(active), 'Top: ' + R[0].name), kpi('k-due', 'Pending tests now', String(openN), 'waiting for a report (last 60 days)')]));
      var top = R.slice(0, 7), rest = R.slice(7).reduce(function (a, x) { return a + x.revenue; }, 0), parts = top.map(function (x) { return { label: x.name, v: x.revenue, c: col(x.name) }; }); if (rest > 0) parts.push({ label: 'Others', v: rest, c: '#8e9a9a' });
      var byTests = R.slice().sort(function (a, b) { return b.tests - a.tests; }).slice(0, 8).map(function (x) { return { label: x.name, v: x.tests, sub: rs(x.revenue), c: col(x.name) }; });
      var tat = R.filter(function (x) { return x.tat_med != null; }).sort(function (a, b) { return b.tat_med - a.tat_med; }).slice(0, 8).map(function (x) { return { label: x.name, v: x.tat_med, sub: x.reported + ' reported', c: col(x.name) }; });
      var open = Object.keys(D.open).map(function (k) { return { label: k, v: D.open[k], c: col(k) }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 8);
      host.appendChild(el('h3', { class: 'rd-h', text: 'Department performance' }));
      host.appendChild(el('div', 'rdg', [card('Revenue by department', 'Share of test revenue', donut(parts, rs(T.revenue), 'list price')), card('Tests by department', 'Number of tests run', hbars(byTests, function (v) { return v + ''; }, function (x) { return x.c; })),
        card('Turnaround time', 'Median hours from booking to approved report', hbars(tat, hrs, function (x) { return x.v > 24 ? '#f47230' : '#1f8a8a'; })), card('Pending work now', 'Tests waiting for a report', hbars(open, function (v) { return v + ''; }, function (x) { return x.c; }))]));
      var tk = el('select', null, [el('option', { value: 'revenue', text: 'Revenue' }), el('option', { value: 'tests', text: 'Tests' })]), tw = el('div'); function dt() { tw.textContent = ''; tw.appendChild(trend(D, tk.value)); } tk.addEventListener('change', dt); dt();
      host.appendChild(el('div', 'rdc', [el('div', 'row', [el('div', { class: 'rdc-t', text: 'Trend: top 5 departments' }), tk]), tw]));
      var ins = insights(D); if (ins.length) { host.appendChild(el('h3', { class: 'rd-h', text: 'Insights' })); host.appendChild(el('div', 'rd-ins', ins.map(function (i) { return el('div', 'rd-in ' + i.k, i.t); }))); }
      host.appendChild(el('h3', { class: 'rd-h', text: 'All departments' }));
      host.appendChild(el('div', 'row', [el('button', { type: 'button', class: 'btn sm ghost', text: 'Download Excel (CSV)', onclick: function () { csv(D); } }), el('span', { class: 'note', text: D.note + ' Tap a row for details.' })]));
      var tb = el('div'); host.appendChild(tb);
      var H = [['name', 'Department'], ['revenue', 'Revenue'], ['share', 'Share'], ['tests', 'Tests'], ['avg_price', 'Avg price'], ['chg', 'Change'], ['out_tests', 'Outlab'], ['tat_med', 'Median TAT'], ['pending', 'Pending'], ['ref_pct', 'Referred'], ['trend', 'Trend']];
      function table() {
        var rows = R.slice().sort(function (a, b) { var x = sortK === 'chg' ? (a.prev_revenue ? (a.revenue - a.prev_revenue) / a.prev_revenue : -9) : a[sortK], y = sortK === 'chg' ? (b.prev_revenue ? (b.revenue - b.prev_revenue) / b.prev_revenue : -9) : b[sortK]; if (x == null) x = -1; if (y == null) y = -1; return (x < y ? -1 : x > y ? 1 : 0) * dir; });
        tb.textContent = ''; tb.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, H.map(function (h) { return el('th', { class: h[0] !== 'trend' ? 'rd-sort' : '', text: h[1] + (sortK === h[0] ? (dir > 0 ? ' \u25b2' : ' \u25bc') : ''), onclick: function () { if (h[0] === 'trend') return; if (sortK === h[0]) dir = -dir; else { sortK = h[0]; dir = h[0] === 'name' ? 1 : -1; } table(); } }); }))),
          el('tbody', null, rows.map(function (d) { return el('tr', { class: 'rd-row', onclick: function () { drill(D, d); } }, [el('td', null, [el('i', { class: 'dpt-dot', style: 'background:' + col(d.name) }), el('b', { text: d.name })]), el('td', null, [el('b', { text: rs(d.revenue) })]), el('td', { text: d.share + '%' }), el('td', { text: String(d.tests) }), el('td', { text: rs(d.avg_price) }), el('td', null, [dl(d.revenue, d.prev_revenue)]), el('td', { text: d.out_tests ? d.out_tests + ' (' + pct(d.out_tests, d.tests) + '%)' : '-' }), el('td', { text: hrs(d.tat_med) }), el('td', { class: d.pending ? 'rd-due' : '', text: String(d.pending) }), el('td', { text: d.ref_pct + '%' }), el('td', null, [spark(d.series, 'revenue', col(d.name))])]); })),
          el('tfoot', null, el('tr', 'rd-tot', [el('td', null, [el('b', { text: 'Total' })]), el('td', null, [el('b', { text: rs(T.revenue) })]), el('td', { text: '100%' }), el('td', null, [el('b', { text: String(T.tests) })]), el('td', { colspan: 7, text: '' })]))])));
      }
      table();
    }
    return { load: function (from, to) {
      host.textContent = ''; host.appendChild(el('p', { class: 'note', text: 'Loading the department report...' }));
      return api('GET', '/staff/reports/departments?from=' + from + '&to=' + to + '&tz=' + (-new Date().getTimezoneOffset())).then(function (r) { last = r; draw(r); }).catch(function (e) { host.textContent = ''; host.appendChild(el('p', { class: 'msg err', text: e.message })); });
    } };
  };

  /* ---- packages sold: how many, and how many were walk-in or home collection ---- */
  var WALK = '#257de0', HOME = '#f47230';
  function pkgDaily(D) {
    var ser = D.series, n = ser.length, step = n > 45 ? 7 : 1, W = 700, H = 200, pl = 34, pb = 24, pt = 8, bars = [];
    for (var i = 0; i < n; i += step) { var w = 0, h = 0; for (var j = i; j < Math.min(i + step, n); j++) { w += ser[j].walkin; h += ser[j].home; } bars.push({ day: ser[i].day, w: w, h: h }); }
    var mx = Math.max.apply(null, bars.map(function (b) { return b.w + b.h; }).concat([1])), s = svg(W, H, 'rd-chart'), bw = Math.max(3, Math.min(34, (W - pl - 10) / bars.length * 0.7));
    function Y(v) { return pt + (H - pb - pt) * (1 - v / mx); } function X(i) { return pl + (i + 0.5) * (W - pl - 10) / bars.length; }
    for (var g = 0; g <= 4; g++) { var y = pt + (H - pb - pt) * g / 4; mk(s, 'line', { x1: pl, x2: W - 6, y1: y, y2: y, stroke: '#e1e8e8' }); mk(s, 'text', { x: pl - 6, y: y + 4, 'text-anchor': 'end', 'font-size': 10, fill: '#6b7c7c' }, String(Math.round(mx * (4 - g) / 4))); }
    bars.forEach(function (b, i) {
      var x = X(i) - bw / 2, hw = (H - pb - pt) * b.w / mx, hh = (H - pb - pt) * b.h / mx, base = H - pb;
      if (b.w) { var r1 = mk(s, 'rect', { x: x, y: base - hw, width: bw, height: hw, fill: WALK, rx: 2 }); tip(r1, dayLab(b.day) + ': ' + b.w + ' walk-in'); }
      if (b.h) { var r2 = mk(s, 'rect', { x: x, y: base - hw - hh - (b.w ? 1.5 : 0), width: bw, height: hh, fill: HOME, rx: 2 }); tip(r2, dayLab(b.day) + ': ' + b.h + ' home collection'); }
    });
    for (var k = 0; k < bars.length; k += Math.max(1, Math.ceil(bars.length / 8))) mk(s, 'text', { x: X(k), y: H - 7, 'text-anchor': 'middle', 'font-size': 10, fill: '#6b7c7c' }, dayLab(bars[k].day));
    return el('div', null, [s, el('div', 'dn-l lg', [el('div', 'dn-i', [el('i', { style: 'background:' + WALK }), el('span', { text: 'Walk-in' })]), el('div', 'dn-i', [el('i', { style: 'background:' + HOME }), el('span', { text: 'Home collection' })])])]);
  }
  function pkgCsv(D) {
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var rows = [['Package', 'Sold', 'Walk-in', 'Home collection', 'Revenue (list price)', 'Walk-in revenue', 'Home revenue', 'Average price', 'Sold previous period']].concat(D.packages.map(function (p) { return [p.name, p.sold, p.walkin, p.home, p.revenue, p.walkin_rev, p.home_rev, p.avg_price, p.prev_sold]; }));
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv' })); a.download = 'packages-sold-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  L.pkgReport = function (host) {
    function draw(D) {
      host.textContent = ''; var T = D.totals, P = D.prev, R = D.packages;
      if (!R.length) { host.appendChild(el('p', { class: 'empty', text: 'No packages were sold in this period.' })); return; }
      host.appendChild(el('div', 'rdk-row', [kpi('k-ord', 'Packages sold', String(T.sold), [dl(T.sold, P.sold), ' vs previous period']), kpi('k-rev', 'Package revenue', rs(T.revenue), [dl(T.revenue, P.revenue), ' vs previous period'], null),
        kpi('k-walk', 'Walk-in', String(T.walkin), [pct(T.walkin, T.sold) + '% of packages \u00b7 ' + rs(T.walkin_rev)]), kpi('k-home', 'Home collection', String(T.home), [pct(T.home, T.sold) + '% of packages \u00b7 ' + rs(T.home_rev)])]));
      var top = R.slice(0, 8).map(function (x) { return { label: x.name, v: x.sold, sub: x.walkin + ' walk-in, ' + x.home + ' home' }; });
      host.appendChild(el('div', 'rdg', [card('Walk-in or home collection', 'Packages sold by how the patient was seen', donut([{ label: 'Walk-in', v: T.walkin, c: WALK }, { label: 'Home collection', v: T.home, c: HOME }], String(T.sold), 'packages', function (v) { return v + ' sold'; })),
        card('Most sold packages', 'Number sold in this period', hbars(top, function (v) { return v + ' sold'; }, function () { return '#6a4ce2'; }))]));
      host.appendChild(el('div', 'rdc', [el('div', { class: 'rdc-t', text: 'Packages sold each ' + (D.series.length > 45 ? 'week' : 'day') }), pkgDaily(D)]));
      host.appendChild(el('h3', { class: 'rd-h', text: 'All packages' }));
      host.appendChild(el('div', 'row', [el('button', { type: 'button', class: 'btn sm ghost', text: 'Download Excel (CSV)', onclick: function () { pkgCsv(D); } }), el('span', { class: 'note', text: 'Revenue is list price before any bill discount. Walk-in and home collection follow how the order was marked.' })]));
      host.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Package', 'Sold', 'Walk-in', 'Home collection', 'Revenue', 'Avg price', 'Change'].map(function (h, i) { return el('th', { class: i ? 'num' : '', text: h }); }))),
        el('tbody', null, R.map(function (p) { return el('tr', null, [el('td', null, [el('b', { text: p.name })]), el('td', 'num', String(p.sold)), el('td', 'num', String(p.walkin)), el('td', 'num', String(p.home)), el('td', 'num', rs(p.revenue)), el('td', 'num', rs(p.avg_price)), el('td', 'num', dl(p.sold, p.prev_sold))]); })),
        el('tfoot', null, el('tr', 'rd-tot', [el('td', null, [el('b', { text: 'Total' })]), el('td', 'num', [el('b', { text: String(T.sold) })]), el('td', 'num', [el('b', { text: String(T.walkin) })]), el('td', 'num', [el('b', { text: String(T.home) })]), el('td', 'num', [el('b', { text: rs(T.revenue) })]), el('td', 'num', T.sold ? rs(T.revenue / T.sold) : '-'), el('td', 'num', dl(T.sold, P.sold))]))])));
    }
    var drawOld = draw; draw = function (D) {
      drawOld(D); if (!D.bookings || !D.bookings.length) return;
      host.appendChild(el('h3', { class: 'rd-h', text: 'Who created the package bookings' }));
      host.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Created by', 'Orders', 'Packages', 'Package revenue'].map(function (h, i) { return el('th', { class: i ? 'num' : '', text: h }); }))),
        el('tbody', null, D.by_creator.map(function (c) { return el('tr', null, [el('td', null, [el('b', { text: c.name })]), el('td', 'num', String(c.orders)), el('td', 'num', String(c.packages)), el('td', 'num', rs(c.revenue))]); }))])));
      host.appendChild(el('h3', { class: 'rd-h', text: 'Package bookings (' + D.bookings.length + ')' }));
      host.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Order', 'Patient', 'Package', 'Type', 'Date', 'Created by', 'Price'].map(function (h, i) { return el('th', { class: i === 6 ? 'num' : '', text: h }); }))),
        el('tbody', null, D.bookings.slice(0, 300).map(function (b) { return el('tr', null, [el('td', null, [el('b', { text: b.code })]), el('td', null, b.patient || ''), el('td', null, b.packages.join(', ')), el('td', null, b.kind === 'home' ? 'Home' : 'Walk-in'), el('td', null, new Date(b.created).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })), el('td', null, b.by), el('td', 'num', rs(b.revenue))]); }))])));
      if (D.bookings.length > 300) host.appendChild(el('p', { class: 'note', text: 'Showing the latest 300 bookings.' }));
    };
    return { load: function (from, to) {
      host.textContent = ''; host.appendChild(el('p', { class: 'note', text: 'Loading packages sold...' }));
      return api('GET', '/staff/reports/packages?from=' + from + '&to=' + to + '&tz=' + (-new Date().getTimezoneOffset())).then(draw).catch(function (e) { host.textContent = ''; host.appendChild(el('p', { class: 'msg err', text: e.message })); });
    } };
  };

  /* Payments by mode: cash, UPI, card, online. Grouped by day, week or month. */
  L.payReport = function (host) {
    var MODES = [['cash', 'Cash', '#00b894'], ['upi', 'UPI', '#6a4ce2'], ['card', 'Card', '#ee7fac'], ['online', 'Online', '#257de0'], ['other', 'Other', '#8e9a9a']];
    var group = el('select', null, [['d', 'Daily'], ['w', 'Weekly'], ['m', 'Monthly']].map(function (x) { return el('option', { value: x[0], text: x[1] }); })), data = null;
    function key(d) { var x = new Date(d * 86400000), g = group.value; if (g === 'd') return [d, dayLab(d)]; if (g === 'm') { var m = x.getUTCFullYear() * 12 + x.getUTCMonth(); return [m, ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][x.getUTCMonth()] + ' ' + x.getUTCFullYear()]; } var wd = (x.getUTCDay() + 6) % 7, st = d - wd; return [st, 'Week of ' + dayLab(st)]; }
    function csv() {
      var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }, rows = [['Order', 'Patient', 'Amount paid', 'Mode', 'Date']].concat(data.orders.map(function (o) { return [o.code, o.name, o.paid, o.mode.toUpperCase(), new Date(o.created).toLocaleString('en-IN')]; }));
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv' })); a.download = 'payments-by-mode-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    }
    function draw() {
      var D = data; host.textContent = ''; if (!D) return;
      var tot = D.collected, M = D.modes;
      host.appendChild(el('div', 'rdk-row', MODES.filter(function (m) { return m[0] !== 'other' || M.other.n; }).map(function (m) { return kpi('k-' + m[0], m[1], rs(M[m[0]].amount), [pct(M[m[0]].amount, tot) + '% \u00b7 ' + M[m[0]].n + ' orders']); }).concat([kpi('k-rev', 'Total collected', rs(tot), ['Billed ' + rs(D.billed) + ' \u00b7 Due ' + rs(D.due)])])));
      host.appendChild(card('Payment mode share', 'Money collected in this period', donut(MODES.map(function (m) { return { label: m[1], v: M[m[0]].amount, c: m[2] }; }).filter(function (x) { return x.v > 0; }), rs(tot), 'collected')));
      var B = {}, order = []; D.days.forEach(function (r) { var k = key(r.day); if (!B[k[0]]) { B[k[0]] = { l: k[1], cash: 0, upi: 0, card: 0, online: 0, other: 0 }; order.push(k[0]); } MODES.forEach(function (m) { B[k[0]][m[0]] += r[m[0]]; }); });
      order.sort(function (a, b) { return a - b; });
      host.appendChild(el('div', 'row', [el('span', { class: 'note', text: 'Show' }), group, el('button', { type: 'button', class: 'btn sm ghost', text: 'Download Excel (CSV)', onclick: csv }), el('span', { class: 'note', text: 'Each order is counted in the mode of its latest payment, on the date the order was created.' })]));
      host.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Period', 'Cash', 'UPI', 'Card', 'Online', 'Other', 'Total'].map(function (h, i) { return el('th', { class: i ? 'num' : '', text: h }); }))),
        el('tbody', null, order.map(function (k) { var b = B[k], t = b.cash + b.upi + b.card + b.online + b.other; return el('tr', null, [el('td', null, [el('b', { text: b.l })])].concat(['cash', 'upi', 'card', 'online', 'other'].map(function (m) { return el('td', 'num', b[m] ? rs(b[m]) : '-'); })).concat([el('td', 'num', [el('b', { text: rs(t) })])])); })),
        el('tfoot', null, el('tr', 'rd-tot', [el('td', null, [el('b', { text: 'Total' })])].concat(['cash', 'upi', 'card', 'online', 'other'].map(function (m) { return el('td', 'num', [el('b', { text: rs(M[m].amount) })]); })).concat([el('td', 'num', [el('b', { text: rs(tot) })])])))])));
      host.appendChild(el('h3', { class: 'rd-h', text: 'Payments received (' + D.orders.length + ')' }));
      host.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Order', 'Patient', 'Date', 'Mode', 'Paid'].map(function (h, i) { return el('th', { class: i === 4 ? 'num' : '', text: h }); }))),
        el('tbody', null, D.orders.slice(0, 300).map(function (o) { return el('tr', null, [el('td', null, [el('b', { text: o.code })]), el('td', null, o.name || ''), el('td', null, new Date(o.created).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })), el('td', null, o.mode.toUpperCase()), el('td', 'num', rs(o.paid))]); }))])));
      if (D.orders.length > 300) host.appendChild(el('p', { class: 'note', text: 'Showing the latest 300. Download the CSV for all.' }));
    }
    group.style.cssText='width:auto;min-width:120px'; group.addEventListener('change', draw);
    return { load: function (from, to) {
      host.textContent = ''; host.appendChild(el('p', { class: 'note', text: 'Loading payments...' }));
      return api('GET', '/staff/reports/payments?from=' + from + '&to=' + to + '&tz=' + (-new Date().getTimezoneOffset())).then(function (D) { data = D; draw(); }).catch(function (e) { host.textContent = ''; host.appendChild(el('p', { class: 'msg err', text: e.message })); });
    } };
  };
  /* L2L labs: billing, dues, growth, top tests, dormant labs; PDF and WhatsApp */
  L.l2lReport = function (host) {
    var last = null, cur = null;
    function q() { return 'from=' + last[0] + '&to=' + last[1] + '&tz=' + (-new Date().getTimezoneOffset()); }
    function dmy(ms) { return ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'never'; }
    function bars(rows, vfn, lfn) { return hbars(rows.map(function (r) { return { label: lfn(r), v: vfn(r) }; }), rs, function () { return '#00b894'; }); }
    function csv(D) {
      var qq = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }, rows = [['Lab', 'Place', 'Payment', 'Orders', 'Tests', 'Billed', 'Collected', 'Due (this period)', 'Due (all time)', 'Previous period billed', 'Rate benefit vs MRP', 'Last order']].concat(D.labs.map(function (r) { return [r.name, r.place, r.pay_mode, r.orders, r.tests, r.billed, r.paid, r.due, r.due_all, r.prev_billed, r.saving, dmy(r.last)]; }));
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(qq).join(','); }).join('\r\n')], { type: 'text/csv' })); a.download = 'l2l-labs-report-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    }
    function pdf() { api('GET', '/staff/reports/l2l/pdf?' + q(), undefined, { blob: true }).then(function (b) { var u = URL.createObjectURL(b), w = window.open(u, '_blank'); if (!w) { var a = document.createElement('a'); a.href = u; a.download = 'Trinetri-L2L-report.pdf'; document.body.appendChild(a); a.click(); a.remove(); } setTimeout(function () { URL.revokeObjectURL(u); }, 120000); }).catch(function (e) { L.toast(e.message); }); }
    function sendWa() {
      var busy = false, camp = el('input', { value: cur.wa_campaign || 'l2l_report_management', maxlength: '60' }), msg = el('div');
      var who = cur.wa_to && cur.wa_to.length ? cur.wa_to.join(', ') : 'nobody yet. Add numbers with the "Daily email" button first.';
      modal('Send L2L report on WhatsApp', el('div', null, [el('p', { text: 'The PDF for ' + cur.label + ' goes to: ' + who }), el('p', { class: 'note', text: 'AiSensy template campaign name (create it in AiSensy first, see the text below):' }), camp, el('p', { class: 'note', text: 'Template body: Hello {{1}}, the L2L labs report for {{2}} is ready. Labs that sent samples: {{3}}. Orders: {{4}}. Billed: Rs {{5}}. Outstanding from labs: Rs {{6}}. The full PDF is attached. Header type: Document.' }), msg]),
        [{ text: 'Cancel', cls: 'ghost' }, { text: 'Send now', fn: function (close) { if (busy) return false; busy = true; msg.textContent = ''; msg.appendChild(el('p', { class: 'note', text: 'Sending...' })); api('POST', '/staff/reports/l2l/send?tz=' + (-new Date().getTimezoneOffset()), { from: last[0], to: last[1], campaign: camp.value }).then(function (r) { busy = false; if (r.ok) { L.toast('Sent to ' + r.sent + ' of ' + r.total + ' numbers.'); close(); } else { msg.textContent = ''; msg.appendChild(el('p', { class: 'msg err', text: (r.error || 'Could not send.') + ' Sent ' + r.sent + ' of ' + r.total + '.' })); } }).catch(function (e) { busy = false; msg.textContent = ''; msg.appendChild(el('p', { class: 'msg err', text: e.message })); }); return false; }, keep: true }]);
    }
    function draw(D) {
      host.textContent = ''; var T = D.cur, P = D.prev;
      host.appendChild(el('div', 'row', [el('button', { type: 'button', class: 'btn sm', text: 'Download PDF', onclick: pdf }), el('button', { type: 'button', class: 'btn sm ghost', text: 'Send on WhatsApp', onclick: sendWa }), el('button', { type: 'button', class: 'btn sm ghost', text: 'Download Excel (CSV)', onclick: function () { csv(D); } })]));
      host.appendChild(el('div', 'rdk-row', [kpi('k-rev', 'L2L billed', rs(T.billed), [dl(T.billed, P.billed), ' vs previous period']), kpi('k-ord', 'Collected', rs(T.paid), [pct(T.paid, T.billed) + '% of billed']), kpi('', 'Outstanding (all time)', rs(T.due_all), ['from all labs']), kpi('', 'Orders', String(T.orders), [dl(T.orders, P.orders)]),
        kpi('', 'Tests', String(T.tests), [T.orders ? (T.tests / T.orders).toFixed(1) + ' per order' : '-']), kpi('', 'Labs active', String(T.labs), ['of ' + T.active_labs + ' active' + (T.new_labs ? ', ' + T.new_labs + ' new' : '')]), kpi('', 'Average order', rs(T.avg), []), kpi('', 'Rate benefit to labs', rs(T.saving), ['MRP minus L2L rate'])]));
      if (!D.labs.length) { host.appendChild(el('p', { class: 'empty', text: 'No L2L orders in this period.' })); }
      else {
        host.appendChild(card('Lab-wise billing', 'Top labs by billed amount', bars(D.labs.slice(0, 10), function (r) { return r.billed; }, function (r) { return r.name; })));
        host.appendChild(el('h3', { class: 'rd-h', text: 'All labs' }));
        host.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Lab', 'Pays', 'Orders', 'Tests', 'Billed', 'vs previous', 'Collected', 'Due (all time)', 'Last order'].map(function (h, i) { return el('th', { class: i > 1 && i < 8 ? 'num' : '', text: h }); }))),
          el('tbody', null, D.labs.map(function (r) { return el('tr', null, [el('td', null, [el('b', { text: r.name }), r.is_new ? el('span', { class: 'l2l-tag', text: 'New' }) : null, el('div', { class: 'note', text: [r.place, r.key_person, r.phone].filter(Boolean).join(' \u00b7 ') })]), el('td', null, r.pay_mode || '-'), el('td', 'num', String(r.orders)), el('td', 'num', String(r.tests)), el('td', 'num', [el('b', { text: rs(r.billed) }), el('div', { class: 'note', text: r.share + '%' })]), el('td', 'num', dl(r.billed, r.prev_billed)), el('td', 'num', rs(r.paid)), el('td', 'num', r.due_all ? el('b', { text: rs(r.due_all), style: 'color:#b42318' }) : '-'), el('td', null, dmy(r.last))]); })),
          el('tfoot', null, el('tr', 'rd-tot', [el('td', null, [el('b', { text: 'Total' })]), el('td'), el('td', 'num', String(T.orders)), el('td', 'num', String(T.tests)), el('td', 'num', rs(T.billed)), el('td', 'num', dl(T.billed, P.billed)), el('td', 'num', rs(T.paid)), el('td', 'num', rs(T.due_all)), el('td')]))])));
      }
      if (D.dues.length) { host.appendChild(el('h3', { class: 'rd-h', text: 'Outstanding payments from labs (all time)' })); host.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Lab' }), el('th', { text: 'Pays' }), el('th', { class: 'num', text: 'Amount due' })])), el('tbody', null, D.dues.map(function (r) { return el('tr', null, [el('td', null, r.name), el('td', null, r.pay_mode || '-'), el('td', 'num', [el('b', { text: rs(r.due) })])]); }))]))); }
      if (D.top_tests.length) { host.appendChild(el('h3', { class: 'rd-h', text: 'Most ordered tests' })); host.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Test' }), el('th', { class: 'num', text: 'Count' }), el('th', { class: 'num', text: 'Billed' })])), el('tbody', null, D.top_tests.map(function (r) { return el('tr', null, [el('td', null, r.name), el('td', 'num', String(r.n)), el('td', 'num', rs(r.rev))]); }))]))); }
      if (D.dormant.length) { host.appendChild(el('h3', { class: 'rd-h', text: 'Active labs with no orders in this period (' + D.dormant.length + ')' })); host.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Lab' }), el('th', { text: 'Phone' }), el('th', { text: 'Last order' })])), el('tbody', null, D.dormant.slice(0, 60).map(function (r) { return el('tr', null, [el('td', null, [el('b', { text: r.name }), el('div', { class: 'note', text: r.place })]), el('td', null, r.phone || '-'), el('td', null, dmy(r.last))]); }))]))); }
      if (D.days.length > 1) { host.appendChild(card('Day-wise L2L billing', null, bars(D.days, function (r) { return r.billed; }, function (r) { return r.day.split('-').reverse().slice(0, 2).join('-') + ' (' + r.orders + ')'; }))); }
    }
    return { load: function (from, to) {
      last = [from, to]; host.textContent = ''; host.appendChild(el('p', { class: 'note', text: 'Loading L2L insights...' }));
      return api('GET', '/staff/reports/l2l?' + q()).then(function (D) { cur = D; draw(D); }).catch(function (e) { host.textContent = ''; host.appendChild(el('p', { class: 'msg err', text: e.message })); });
    } };
  };
})();
