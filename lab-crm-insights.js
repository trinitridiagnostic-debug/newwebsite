/* Trinetri Diagnostics lab console: CRM insights (status, source, notes trend, agent-wise analytics). */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, api = L.api, toast = L.toast, can = L.can;
  var PAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'], INK = '#1c2b29', MUTE = '#5d6f6c', GRID = '#e3eceb';
  var RL = { telecaller: 'Telecaller', marketing: 'Digital marketing', teamlead: 'Team leader', manager: 'Manager', admin: 'Super admin' };
  function S(tag, at, kids) { var n = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.keys(at || {}).forEach(function (k) { n.setAttribute(k, at[k]); }); (kids || []).forEach(function (c) { n.appendChild(c); }); return n; }
  function txt(at, s) { var t = S('text', at); t.textContent = s; return t; }
  function btn(text, cls, fn) { return el('button', { type: 'button', class: 'btn sm ' + (cls || ''), text: text, onclick: fn }); }
  function lab(list, k) { for (var i = 0; i < list.length; i++) if (list[i][0] === k) return list[i][1]; return k; }
  function pct(a, b) { return b ? Math.round(a / b * 1000) / 10 : 0; }
  function dl(d) { return d.slice(8) + '/' + d.slice(5, 7); }

  L.views.crminsights = function (page, _a, done) {
    var st = { days: 30, who: '', metric: 'notes', sort: 'assigned', hide: {} }, root = el('div', 'kan'), tipEl = el('div', { class: 'ktip', hidden: true }), D = null, agentTrend = {};
    function tip(node, html) {
      node.addEventListener('mousemove', function (e) { var b = root.getBoundingClientRect(); tipEl.hidden = false; tipEl.innerHTML = html; tipEl.style.left = Math.max(0, Math.min(e.clientX - b.left + 12, b.width - 200)) + 'px'; tipEl.style.top = (e.clientY - b.top + 14) + 'px'; });
      node.addEventListener('mouseleave', function () { tipEl.hidden = true; });
    }
    function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
    function card(title, kids, cls) { return el('div', 'kcard ' + (cls || ''), [el('h3', { text: title })].concat(kids)); }
    function legend(items) { return el('div', 'klg2', items.map(function (x) { return el('span', null, [el('i', { style: 'background:' + x[1] }), x[0]]); })); }

    function donut(items, centre) {   /* items: [{k, v, c}] */
      var W = 170, R = 66, C = 2 * Math.PI * R, tot = items.reduce(function (s, x) { return s + x.v; }, 0), off = 0, svg = S('svg', { viewBox: '0 0 ' + W + ' ' + W, width: W, height: W, role: 'img', 'aria-label': centre });
      svg.appendChild(S('circle', { cx: W / 2, cy: W / 2, r: R, fill: 'none', stroke: GRID, 'stroke-width': 24 }));
      items.forEach(function (x) { if (!x.v) return; var len = x.v / tot * C, ci = S('circle', { cx: W / 2, cy: W / 2, r: R, fill: 'none', stroke: x.c, 'stroke-width': 24, 'stroke-dasharray': Math.max(0, len - 2) + ' ' + (C - Math.max(0, len - 2)), 'stroke-dashoffset': -off, transform: 'rotate(-90 ' + W / 2 + ' ' + W / 2 + ')' }); tip(ci, '<b>' + esc(x.k) + '</b><br>' + x.v + ' (' + Math.round(x.v / tot * 100) + '%)'); svg.appendChild(ci); off += len; });
      svg.appendChild(txt({ x: W / 2, y: W / 2 + 4, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 700, fill: INK }, String(tot))); svg.appendChild(txt({ x: W / 2, y: W / 2 + 21, 'text-anchor': 'middle', 'font-size': 11, fill: MUTE }, centre));
      var lg = el('div', 'klg', items.map(function (x) { return el('div', null, [el('i', { style: 'background:' + x.c }), el('span', { text: x.k }), el('b', { text: x.v + (tot ? ' (' + Math.round(x.v / tot * 100) + '%)' : '') })]); }));
      return el('div', 'kdn', [svg, lg]);
    }
    function hbars(rows, series) {   /* rows: [{k, vals:[..], tip}] series: [[name,color]] */
      var mx = Math.max(1, Math.max.apply(null, rows.map(function (r) { return Math.max.apply(null, r.vals); }))), box = el('div');
      rows.forEach(function (r) { var row = el('div', 'kbr', [el('span', { class: 'kbl', text: r.k, title: r.k }), el('div', 'kbb', r.vals.map(function (v, i) { return el('div', { class: 'kb', style: 'width:' + (v / mx * 100) + '%;background:' + series[i][1] }, [el('em', { text: String(v) })]); }))]); tip(row, r.tip); box.appendChild(row); });
      return box;
    }
    function lineChart(days, series, label) {   /* series: [{name,color,vals}] */
      var W = 600, H = 210, Lm = 32, Rm = 10, T = 10, B = 24, vis = series.filter(function (s) { return !st.hide[s.name]; }), mx = Math.max(4, Math.ceil(Math.max.apply(null, [0].concat(vis.map(function (s) { return Math.max.apply(null, s.vals); }))) / 4) * 4), svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': label });
      var X = function (i) { return Lm + (days.length === 1 ? 0 : i * (W - Lm - Rm) / (days.length - 1)); }, Y = function (v) { return T + (H - T - B) * (1 - v / mx); };
      for (var g = 0; g <= 4; g++) { var yv = mx * g / 4, yy = Y(yv); svg.appendChild(S('line', { x1: Lm, x2: W - Rm, y1: yy, y2: yy, stroke: GRID })); svg.appendChild(txt({ x: Lm - 5, y: yy + 3, 'text-anchor': 'end', 'font-size': 9, fill: MUTE }, String(Math.round(yv)))); }
      var step = Math.ceil(days.length / 8); days.forEach(function (d, i) { if ((i % step === 0 && days.length - 1 - i >= Math.ceil(step / 2)) || i === days.length - 1) svg.appendChild(txt({ x: X(i), y: H - 8, 'text-anchor': 'middle', 'font-size': 9, fill: MUTE }, dl(d))); });
      vis.forEach(function (s) {
        var pts = s.vals.map(function (v, i) { return X(i) + ',' + Y(v); });
        svg.appendChild(S('polygon', { points: X(0) + ',' + Y(0) + ' ' + pts.join(' ') + ' ' + X(days.length - 1) + ',' + Y(0), fill: s.color, opacity: 0.08 }));
        svg.appendChild(S('polyline', { points: pts.join(' '), fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round' }));
        s.vals.forEach(function (v, i) { if (v > 0 && days.length <= 31) svg.appendChild(S('circle', { cx: X(i), cy: Y(v), r: 3, fill: s.color, stroke: '#fff', 'stroke-width': 1.5 })); });
      });
      var w = (W - Lm - Rm) / Math.max(1, days.length - 1);
      days.forEach(function (d, i) { var r = S('rect', { x: X(i) - w / 2, y: T, width: w, height: H - T - B, fill: 'transparent' }); tip(r, '<b>' + d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) + '</b>' + vis.map(function (s) { return '<br><span style="color:' + s.color + '">&#9632;</span> ' + esc(s.name) + ': ' + s.vals[i]; }).join('')); svg.appendChild(r); });
      var lg = el('div', 'klg2', series.map(function (s) { return el('button', { type: 'button', class: 'klgb' + (st.hide[s.name] ? ' off' : ''), onclick: function () { st.hide[s.name] = !st.hide[s.name]; draw(); }, title: 'Click to show or hide' }, [el('i', { style: 'background:' + s.color }), s.name]); }));
      return el('div', null, [lg, svg]);
    }
    function heat(sources, statuses, matrix) {
      var mx = 1; sources.forEach(function (s) { statuses.forEach(function (t) { mx = Math.max(mx, (matrix[s] || {})[t] || 0); }); });
      var tb = el('table', 'tbl khm', [el('thead', null, el('tr', null, [el('th', { text: 'Source' })].concat(statuses.map(function (t) { return el('th', { class: 'num', text: lab(L.crmLab.ST, t) }); })))),
        el('tbody', null, sources.map(function (s) { return el('tr', null, [el('td', { text: lab(L.crmLab.SRC, s) })].concat(statuses.map(function (t) { var v = (matrix[s] || {})[t] || 0, a = v ? 0.12 + 0.78 * v / mx : 0; return el('td', { class: 'num', style: 'background:rgba(37,125,224,' + a + ');color:' + (a > 0.55 ? '#fff' : INK), text: v ? String(v) : '' }); }))); }))]);
      return el('div', 'tbl-wrap', tb);
    }

    function draw() { drawMain(); callsAppend(); }
    function callsAppend() {
      var d = st.callsD && st.callsDays === st.days ? Promise.resolve(st.callsD) : api('GET', '/staff/crm/calls/summary?days=' + st.days).then(function (r) { st.callsD = r; st.callsDays = st.days; return r; });
      d.then(function (C) {
        if (!C || !C.totals.calls || !root.isConnected || root.querySelector('.callsum')) return;
        var T = C.totals, tb = el('table', 'tbl', [el('thead', null, el('tr', null, ['Agent', 'Calls', 'Spoke to customer', 'Talk time', 'Recordings', 'Missing'].map(function (h, i) { return el('th', { class: i ? 'num' : '', text: h }); }))),
          el('tbody', null, C.agents.map(function (a) { return el('tr', null, [el('td', { text: a.name }), el('td', 'num', String(a.calls)), el('td', 'num', String(a.talked)), el('td', 'num', Math.round(a.secs / 60) + ' min'), el('td', 'num', String(a.with_rec)), el('td', { class: 'num', style: a.missing ? 'color:#b3261e;font-weight:600' : '', text: String(a.missing) })]); }))]);
        var ml = C.missing.length ? el('div', null, [el('h3', { text: 'Calls with no recording yet', style: 'margin:14px 0 6px;font-size:13px' }), el('div', 'tbl-wrap', el('table', 'tbl', el('tbody', null, C.missing.map(function (m) { return el('tr', 'clk', [el('td', null, [el('b', { text: m.lead }), el('div', { class: 'note', text: m.mobile })]), el('td', { text: m.outcome }), el('td', { text: m.who }), el('td', { text: L.fdt(m.called) })]); }))))]) : el('p', { class: 'note', text: 'Every call that needed a recording has one.' });
        root.appendChild(el('section', 'card callsum', [el('h2', { text: 'Calls and recordings' }), el('p', { class: 'note', text: T.calls + ' calls · ' + T.talked + ' spoke to the customer · ' + Math.round(T.secs / 60) + ' min talk time · ' + T.with_rec + ' recordings · ' + T.missing + ' missing. Recordings are deleted after ' + C.keep_days + ' days.' }), el('div', 'tbl-wrap', tb), ml]));
      }).catch(function () { });
    }
    function drawMain() {
      if (!D) return; root.textContent = ''; root.appendChild(tipEl);
      var ST = L.crmLab.ST, SRC = L.crmLab.SRC, wide = D.wide, t = D.totals, days = D.daily.map(function (x) { return x.d; });
      /* controls */
      var who = el('select', { 'aria-label': 'Agent' }, [el('option', { value: '', text: 'All agents' }), el('option', { value: 'none', text: 'Not assigned' })].concat((D.people || []).map(function (p) { return el('option', { value: p.id, text: p.name + ' (' + (RL[p.role] || p.role) + ')' }); })));
      who.value = st.who; who.onchange = function () { st.who = who.value; load(); };
      var rng = el('div', 'row', [7, 30, 90].map(function (n) { return btn('Last ' + n + ' days', st.days === n ? '' : 'ghost', function () { st.days = n; load(); }); }));
      root.appendChild(el('div', 'row crmbar', [rng, wide ? who : null, btn('Back to leads', 'ghost', function () { L.go('crm'); }), can('crm_settings') ? btn('Statuses & sources', 'ghost', function () { L.crmManageOpts(function () { load(); }); }) : null, btn('Export agents CSV', 'ghost', exportCsv)].filter(Boolean)));
      /* tiles */
      function tile(v, label, c) { return el('div', { class: 'kt', style: 'border-top:4px solid ' + c }, [el('b', { text: String(v) }), el('span', { text: label })]); }
      root.appendChild(el('div', 'kts', [tile(t.leads, 'New leads', PAL[0]), tile(t.open, 'Open now', PAL[3]), tile(t.booked, 'Booked', PAL[5]), tile(pct(t.booked, t.leads) + '%', 'Conversion', PAL[2]), tile(t.notes, 'Notes added', PAL[1]), tile(t.status_changes, 'Status changes', PAL[6]), tile(t.untouched, 'Never contacted', t.untouched ? PAL[7] : PAL[5]), tile(t.overdue, 'Follow-ups overdue', t.overdue ? PAL[7] : PAL[5]), wide ? tile(t.unassigned, 'Not assigned', t.unassigned ? PAL[7] : PAL[5]) : null].filter(Boolean)));
      var grid = el('div', 'kgrid'); root.appendChild(grid);
      /* trend: notes and the rest */
      var ser = [{ name: 'Notes added', color: PAL[1], vals: D.daily.map(function (x) { return x.notes; }) }, { name: 'New leads', color: PAL[0], vals: D.daily.map(function (x) { return x.leads; }) }, { name: 'Status changes', color: PAL[2], vals: D.daily.map(function (x) { return x.status; }) }, { name: 'Booked', color: PAL[5], vals: D.daily.map(function (x) { return x.booked; }) }];
      grid.appendChild(card('Daily trend: notes, leads, status changes and bookings', [lineChart(days, ser, 'Daily trend')], 'kwide'));
      /* status donut */
      var stItems = ST.filter(function (x) { return D.by_status[x[0]]; }).map(function (x, i) { return { k: x[1], v: D.by_status[x[0]], c: PAL[i % PAL.length] }; });
      grid.appendChild(card('Leads by status', [stItems.length ? donut(stItems, 'leads') : el('p', { class: 'empty', text: 'No leads in this period.' })]));
      /* source bars */
      var srcRows = D.by_source.map(function (x) { return { k: lab(SRC, x.source), vals: [x.leads, x.booked, x.notes], tip: '<b>' + esc(lab(SRC, x.source)) + '</b><br>' + x.leads + ' leads<br>' + x.booked + ' booked (' + pct(x.booked, x.leads) + '%)<br>' + x.open + ' open<br>' + x.notes + ' notes' }; });
      grid.appendChild(card('Leads, bookings and notes by source', [legend([['Leads', PAL[0]], ['Booked', PAL[5]], ['Notes', PAL[1]]]), srcRows.length ? hbars(srcRows, [['', PAL[0]], ['', PAL[5]], ['', PAL[1]]]) : el('p', { class: 'empty', text: 'No leads in this period.' })]));
      /* source donut */
      var sItems = D.by_source.slice(0, 7).map(function (x, i) { return { k: lab(SRC, x.source), v: x.leads, c: PAL[i] }; }); if (D.by_source.length > 7) sItems.push({ k: 'Other sources', v: D.by_source.slice(7).reduce(function (s, x) { return s + x.leads; }, 0), c: '#9aa8a6' });
      grid.appendChild(card('Share of leads by source', [sItems.length ? donut(sItems, 'leads') : el('p', { class: 'empty', text: 'No leads in this period.' })]));
      /* heatmap */
      var usedSt = ST.filter(function (x) { return D.by_status[x[0]]; }).map(function (x) { return x[0]; });
      if (D.by_source.length) grid.appendChild(card('Source by status', [heat(D.by_source.map(function (x) { return x.source; }), usedSt, D.source_status)], 'kwide'));
      /* notes by status: where the notes are written, how it trends, and the notes used most */
      (function () {
        var ns = D.notes_by_status || {}, keys = ST.map(function (x) { return x[0]; }).filter(function (k) { return ns[k]; }); if (ns.unknown) keys.push('unknown');
        var ci = {}; var PX = PAL.concat(['#00a3b8', '#8a6d3b', '#b4539a', '#5b7f2a']); ST.forEach(function (x, i) { ci[x[0]] = PX[i % PX.length]; }); ci.unknown = '#9aa8a6';
        function nm(k) { return k === 'unknown' ? 'Unknown' : lab(ST, k); }
        if (!keys.length) { grid.appendChild(card('Notes by status', [el('p', { class: 'empty', text: 'No notes in this period.' })], 'kwide')); return; }
        grid.appendChild(card('Notes by lead status', [el('p', { class: 'note', text: 'How many notes were written on leads that are now in each status.' }), hbars(keys.slice().sort(function (a, b) { return ns[b] - ns[a]; }).map(function (k) { return { k: nm(k), vals: [ns[k]], tip: '<b>' + esc(nm(k)) + '</b><br>' + ns[k] + ' notes (' + pct(ns[k], t.notes) + '%)' }; }), [['', PAL[1]]])]));
        grid.appendChild(card('Notes share by status', [donut(keys.map(function (k) { return { k: nm(k), v: ns[k], c: ci[k] }; }), 'notes')]));
        var byDay = {}; (D.notes_status_daily || []).forEach(function (x) { (byDay[x.status] = byDay[x.status] || {})[x.d] = x.n; });
        var tk = keys.slice().sort(function (a, b) { return ns[b] - ns[a]; }).slice(0, 6);
        grid.appendChild(card('Notes trend by status', [lineChart(days, tk.map(function (k) { return { name: nm(k), color: ci[k], vals: days.map(function (d) { return (byDay[k] || {})[d] || 0; }) }; }), 'Notes trend by status')], 'kwide'));
        /* most used notes, filterable by status */
        var fs = el('select', { 'aria-label': 'Status' }, [el('option', { value: '', text: 'All statuses' })].concat(keys.map(function (k) { return el('option', { value: k, text: nm(k) }); }))); fs.value = st.noteSt || '';
        fs.onchange = function () { st.noteSt = fs.value; draw(); };
        var rows = (D.top_notes || []).map(function (x) { var n = st.noteSt ? (x.by_status[st.noteSt] || 0) : x.n, top = Object.keys(x.by_status).sort(function (a, b) { return x.by_status[b] - x.by_status[a]; })[0]; return { x: x, n: n, top: top }; }).filter(function (r) { return r.n > 0; }).sort(function (a, b) { return b.n - a.n; }).slice(0, 15), mx = rows.length ? rows[0].n : 1;
        var tb = el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Note' }), el('th', { class: 'num', text: 'Times used' }), el('th', { text: 'Mostly on status' }), el('th', { text: 'Last used' })])),
          el('tbody', null, rows.length ? rows.map(function (r) { return el('tr', null, [el('td', null, [el('div', { text: r.x.text }), el('div', { class: 'kb', style: 'width:' + Math.max(4, r.n / mx * 100) + '%;height:5px;margin-top:4px;background:' + PAL[1] })]), el('td', 'num', String(r.n)), el('td', null, [r.top ? el('span', { class: 'lst', style: 'background:' + ci[r.top] + '22;color:' + ci[r.top], text: nm(r.top) }) : '-']), el('td', { text: r.x.last ? L.fdt(r.x.last) : '-' })]); }) : [el('tr', null, [el('td', { colspan: 4, class: 'empty', text: 'No notes for this status.' })])])]);
        var wd = D.top_words || [], wm = wd.length ? wd[0].n : 1;
        grid.appendChild(card('Most used notes', [el('div', 'row', [fs]), el('p', { class: 'note', text: 'Identical notes are grouped (capital letters and full stops ignored).' }), el('div', 'tbl-wrap', tb),
          wd.length ? el('h3', { text: 'Words used most in notes', style: 'margin:14px 0 6px;font-size:13px' }) : null, wd.length ? el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px 10px;align-items:baseline' }, wd.map(function (x, i) { return el('span', { title: x.n + ' notes', style: 'font-size:' + (12 + Math.round(x.n / wm * 10)) + 'px;font-weight:600;color:' + PAL[i % PAL.length] }, [x.w + ' ', el('small', { style: 'color:#5d6f6c;font-weight:400', text: String(x.n) })]); })) : null], 'kwide'));
      })();
      /* agents */
      var ag = D.assignees.filter(function (a) { return a.id !== '' || a.assigned > 0; }).slice(), key = st.sort;
      ag.sort(function (a, b) { var av = key === 'name' ? a.name : (key === 'conv' ? pct(a.booked, a.assigned) : a[key]), bv = key === 'name' ? b.name : (key === 'conv' ? pct(b.booked, b.assigned) : b[key]); if (key === 'name') return av.localeCompare(bv); return (bv == null ? -1 : bv) - (av == null ? -1 : av); });
      if (ag.length > 1 || (wide && ag.length)) {
        var arows = ag.slice(0, 12).map(function (a) { return { k: a.name, vals: [a.assigned, a.booked, a.notes], tip: '<b>' + esc(a.name) + '</b><br>' + a.assigned + ' leads<br>' + a.booked + ' booked (' + pct(a.booked, a.assigned) + '%)<br>' + a.notes + ' notes<br>' + a.status_changes + ' status changes' }; });
        grid.appendChild(card('Agent comparison: leads, bookings and notes', [legend([['Leads assigned', PAL[0]], ['Booked', PAL[5]], ['Notes added', PAL[1]]]), hbars(arows, [['', PAL[0]], ['', PAL[5]], ['', PAL[1]]])], 'kwide'));
      }
      /* per-agent trend */
      var adMap = {}; (D.agent_daily || []).forEach(function (x) { adMap[x.id] = adMap[x.id] || {}; adMap[x.id][x.d] = x; });
      var metric = st.metric, tops = ag.filter(function (a) { return a.id !== ''; }).map(function (a) { var vals = days.map(function (d) { return ((adMap[a.id] || {})[d] || {})[metric] || 0; }); return { a: a, vals: vals, sum: vals.reduce(function (s, v) { return s + v; }, 0) }; }).filter(function (x) { return x.sum > 0; }).sort(function (x, y) { return y.sum - x.sum; }).slice(0, 8);
      var mSel = el('div', 'row', [['notes', 'Notes added'], ['status', 'Status changes']].map(function (m) { return btn(m[1], st.metric === m[0] ? '' : 'ghost', function () { st.metric = m[0]; draw(); }); }));
      grid.appendChild(card('Agent-wise trend', [mSel, tops.length ? lineChart(days, tops.map(function (x, i) { return { name: x.a.name, color: PAL[i % PAL.length], vals: x.vals }; }), 'Agent-wise trend') : el('p', { class: 'empty', text: 'No ' + (metric === 'notes' ? 'notes' : 'status changes') + ' in this period.' })], 'kwide'));
      /* agent table */
      var cols = [['name', 'Agent'], ['assigned', 'Leads'], ['open', 'Open'], ['booked', 'Booked'], ['conv', 'Conversion'], ['notes', 'Notes'], ['status_changes', 'Status changes'], ['overdue', 'Overdue'], ['avg_first_touch_h', 'First touch (h)']];
      var tbl = el('table', 'tbl', [el('thead', null, el('tr', null, cols.map(function (c) { return el('th', { class: c[0] === 'name' ? '' : 'num', style: 'cursor:pointer', title: 'Sort', text: c[1] + (st.sort === c[0] ? ' ▾' : ''), onclick: function () { st.sort = c[0]; draw(); } }); }))),
        el('tbody', null, ag.map(function (a) { return el('tr', { class: wide && a.id ? 'clk' : '', onclick: function () { if (wide && a.id) { st.who = a.id; load(); } } }, [el('td', null, [el('b', { text: a.name }), a.role ? el('div', { class: 'note', text: RL[a.role] || a.role }) : null]), el('td', 'num', String(a.assigned)), el('td', 'num', String(a.open)), el('td', 'num', String(a.booked)), el('td', 'num', pct(a.booked, a.assigned) + '%'), el('td', 'num', String(a.notes)), el('td', 'num', String(a.status_changes)), el('td', { class: 'num', style: a.overdue ? 'color:#b3261e;font-weight:700' : '', text: String(a.overdue) }), el('td', 'num', a.avg_first_touch_h == null ? '-' : String(a.avg_first_touch_h))]); }))]);
      root.appendChild(el('h3', { text: 'Agent-wise details', style: 'margin:16px 0 6px' })); root.appendChild(el('div', 'tbl-wrap', tbl));
      if (wide) root.appendChild(el('p', { class: 'note', text: 'Click an agent to see only their insights. Notes and status changes are counted for the person who made them. Leads, booked and open are counted for the person the lead is assigned to. Statuses that you mark as closed are not counted as open.' }));
      /* by-status per source table (accessible) */
    }
    function exportCsv() {
      if (!D) return; var rows = [['Agent', 'Role', 'Leads', 'Open', 'Booked', 'Conversion %', 'Notes', 'Status changes', 'Overdue', 'First touch (h)']]; D.assignees.forEach(function (a) { rows.push([a.name, RL[a.role] || '', a.assigned, a.open, a.booked, pct(a.booked, a.assigned), a.notes, a.status_changes, a.overdue, a.avg_first_touch_h == null ? '' : a.avg_first_touch_h]); });
      var csv = rows.map(function (r) { return r.map(function (c) { c = String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n'), a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'crm-agents-' + st.days + 'd.csv'; document.body.appendChild(a); a.click(); a.remove();
    }
    function load() {
      api('GET', '/staff/crm/insights?days=' + st.days + (st.who ? '&assignee=' + encodeURIComponent(st.who) : '')).then(function (r) {
        D = r; if (!D.people) D.people = L.crmPeople || []; st.callsD = null; draw();
      }).catch(function (e) { root.textContent = ''; root.appendChild(el('p', { class: 'empty', text: e.message })); });
    }
    page.appendChild(root);
    Promise.all([L.crmLoadOpts(), api('GET', '/staff/crm/users').catch(function () { return { users: [] }; })]).then(function (x) {
      L.crmPeople = (x[1].users || []).filter(function (u) { return u.role === 'telecaller' || u.role === 'teamlead' || u.role === 'manager'; }).map(function (u) { return { id: u.id, name: u.name, role: u.role }; });
      load(); done();
    });
  };
})();
