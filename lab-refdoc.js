/* Trinetri Diagnostics lab console: Referring doctors (list + add / edit) and the analytics page (daily, weekly, monthly referrals and share). */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, fld = L.fld, api = L.api, toast = L.toast, say = L.say, can = L.can, modal = L.modal;
  function pay(n) { n = Math.round(Number(n) || 0); return (n < 0 ? '-' : '') + '₹' + Math.abs(n).toLocaleString('en-IN'); }
  function rs(n) { n = Math.round(Number(n) || 0); return '₹' + n.toLocaleString('en-IN'); }
  function pc(a, b) { return b > 0 ? Math.round((a - b) * 100 / b) : null; }
  function delta(a, b) { var d = pc(a, b); if (d === null) return el('span', { class: 'note', text: b === 0 && a > 0 ? 'new' : '' }); return el('span', { class: 'rd-d ' + (d >= 0 ? 'up' : 'dn'), text: (d >= 0 ? '▲ ' : '▼ ') + Math.abs(d) + '%' }); }
  function rate(v, t) { return t === 'fixed' ? rs(v) + ' / order' : v + '%'; }
  function dmy(ms) { if (!ms) return '-'; var d = new Date(ms); return ('0' + d.getDate()).slice(-2) + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getMonth()] + ' ' + d.getFullYear(); }
  function csvOut(name, rows) {
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  }
  /* keep the doctor list that the "Referred by" picker uses */
  L.loadRefDocs = function () { if (!can('billing')) return Promise.resolve(); return api('GET', '/staff/refdoctors', undefined, { quiet: true }).then(function (d) { L.refDocs = d.doctors.filter(function (x) { return x.active; }).map(function (x) { return [x.name, x.mobile]; }); }).catch(function () { }); };

  /* ---- SVG bar chart ---- */
  function chart(items, key, fmtv) {
    var W = 640, H = 220, pl = 46, pb = 28, pt = 12, max = Math.max.apply(null, items.map(function (x) { return x[key]; }).concat([1])), n = items.length, bw = (W - pl - 8) / n, NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 ' + W + ' ' + H); s.setAttribute('class', 'rd-chart'); s.setAttribute('role', 'img');
    function mk(t, a, txt) { var e = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (txt != null) e.textContent = txt; s.appendChild(e); return e; }
    for (var g = 0; g <= 4; g++) { var y = pt + (H - pb - pt) * g / 4; mk('line', { x1: pl, x2: W - 4, y1: y, y2: y, stroke: '#e1e8e8' }); mk('text', { x: pl - 6, y: y + 4, 'text-anchor': 'end', 'font-size': 10, fill: '#6b7c7c' }, fmtv(max * (4 - g) / 4, true)); }
    items.forEach(function (it, i) {
      var h = (H - pb - pt) * it[key] / max, x = pl + i * bw + bw * 0.15, w = bw * 0.7, r = mk('rect', { x: x, y: H - pb - h, width: w, height: Math.max(h, it[key] > 0 ? 2 : 0), rx: 3, fill: '#1f8a8a' });
      var t = document.createElementNS(NS, 'title'); t.textContent = it.label + ': ' + fmtv(it[key]) + ' (' + it.orders + ' orders)'; r.appendChild(t);
      if (n <= 14 || i % Math.ceil(n / 10) === 0 || i === n - 1) mk('text', { x: x + w / 2, y: H - 10, 'text-anchor': 'middle', 'font-size': 10, fill: '#6b7c7c' }, it.label);
    });
    return s;
  }

  /* ---- add / edit a doctor ---- */
  function docForm(d, office, saved) {
    d = d || {};
    var name = el('input', { value: d.name || '', maxlength: '80', placeholder: 'Dr. Full name' }), mob = el('input', { value: d.mobile || '', inputmode: 'tel', maxlength: '10', placeholder: '10-digit mobile' }), sp = el('input', { value: d.speciality || '', maxlength: '60', placeholder: 'e.g. General physician' }),
      cl = el('input', { value: d.clinic || '', maxlength: '100', placeholder: 'Clinic / hospital' }), ci = el('input', { value: d.city || '', maxlength: '60', placeholder: 'Town / city' }), sh = el('input', { value: d.share_pct == null ? '' : d.share_pct, inputmode: 'decimal', placeholder: 'Blank = default share' }), st = el('select', null, [el('option', { value: 'pct', text: '% of billed amount', selected: d.share_type !== 'fixed' }), el('option', { value: 'fixed', text: 'Fixed \u20b9 per order (whatever the bill)', selected: d.share_type === 'fixed' })]),
      act = el('select', null, [el('option', { value: '1', text: 'Active', selected: d.active !== false }), el('option', { value: '0', text: 'Inactive (hidden from Referred by)', selected: d.active === false })]);
    mob.addEventListener('input', function () { mob.value = mob.value.replace(/\D/g, '').slice(0, 10); });
    var ms = el('span', 'msg'), node = el('div', 'form2', [fld('Doctor name', name, 'full'), fld('Mobile', mob), fld('Speciality', sp), fld('Clinic / hospital', cl), fld('Town / city', ci), office ? fld('Share % of the order total (billed amount)', sh) : null, d.id ? fld('Status', act) : null, ms]);
    modal(d.id ? 'Edit doctor' : 'Add referring doctor', node, [{ text: 'Cancel', cls: 'ghost' }, { text: 'Save', keep: true, fn: function (close) {
      var b = { name: name.value, mobile: mob.value, speciality: sp.value, clinic: cl.value, city: ci.value }; if (office) { b.share_pct = sh.value.trim(); b.share_type = 'pct'; } if (d.id) b.active = act.value === '1';
      say(ms, 'Saving...', 'info'); api('POST', d.id ? '/staff/refdoctors/' + encodeURIComponent(d.id) : '/staff/refdoctors', b).then(function () { close(); toast('Saved'); L.loadRefDocs(); saved(); }).catch(function (e) { say(ms, e.message, 'err'); });
    } }]);
  }

  /* ---- Doctors tab ---- */
  function doctorsTab(box, office) {
    var rows = [], q = '', list = el('div'), srch = el('input', { type: 'search', placeholder: 'Search name, mobile, clinic, town' }), def = null;
    function draw() {
      var s = q.toLowerCase(), shown = rows.filter(function (d) { return !s || (d.name + ' ' + d.mobile + ' ' + d.clinic + ' ' + d.city + ' ' + d.speciality).toLowerCase().indexOf(s) >= 0; }); list.textContent = '';
      if (!shown.length) { list.appendChild(el('div', { class: 'empty', text: rows.length ? 'No doctor matches.' : 'No doctors yet. Add the first one.' })); return; }
      var trs = shown.map(function (d) {
        return el('tr', null, [el('td', null, [el('b', { text: d.name }), el('div', { class: 'note', text: d.speciality || '' })]), el('td', { text: d.mobile || '-' }), el('td', { text: [d.clinic, d.city].filter(Boolean).join(', ') || '-' }), el('td', { text: String(d.orders) }), el('td', { text: dmy(d.last) }),
          office ? el('td', { text: d.share_pct == null ? 'default' : rate(d.share_pct, d.share_type) }) : null, el('td', null, [el('span', { class: 'badge2 b-' + (d.active ? 'completed' : 'cancelled'), text: d.active ? 'Active' : 'Inactive' })]),
          el('td', null, [el('button', { type: 'button', class: 'btn sm ghost', text: 'Edit', onclick: function () { docForm(d, office, load); } }), office ? [' ', el('button', { type: 'button', class: 'btn sm ghost', text: 'Delete', onclick: function () { L.confirmBox('Remove ' + d.name + ' from the doctor list? Old orders keep the name.', 'Remove', function () { api('POST', '/staff/refdoctors/' + encodeURIComponent(d.id) + '/delete').then(function () { toast('Removed'); load(); L.loadRefDocs(); }).catch(function (e) { toast(e.message); }); }); } })] : null])]);
      });
      list.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Doctor', 'Mobile', 'Clinic / town', 'Orders', 'Last referral'].concat(office ? ['Share'] : [], ['Status', '']).map(function (h) { return el('th', { text: h }); }))), el('tbody', null, trs)])));
    }
    function load() { return api('GET', '/staff/refdoctors').then(function (d) { rows = d.doctors; def = d.default_share; draw(); }).catch(function (e) { list.textContent = e.message; }); }
    srch.addEventListener('input', function () { q = srch.value; draw(); });
    box.appendChild(el('div', 'row', [el('button', { type: 'button', class: 'btn sm', text: '+ Add doctor', onclick: function () { docForm(null, office, load); } }), ' ', fld('Search', srch)])); box.appendChild(list); load();
  }

  /* ---- Analytics tab ---- */
  function analyticsTab(box) {
    var RANGES = [['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['l30', 'Last 30 days'], ['l90', 'Last 90 days'], ['all', 'All time']], cur = 'month', D = null, per = 'day', met = 'share', sortK = 'billed', sortDir = -1, q = '';
    function rng(k) { var n = new Date(), s = new Date(n.getFullYear(), n.getMonth(), n.getDate()), day = (s.getDay() + 6) % 7, e = s.getTime() + 86400000;
      if (k === 'today') return [s.getTime(), e]; if (k === 'week') return [s.getTime() - day * 86400000, e]; if (k === 'month') return [new Date(n.getFullYear(), n.getMonth(), 1).getTime(), e]; if (k === 'l30') return [s.getTime() - 29 * 86400000, e]; if (k === 'l90') return [s.getTime() - 89 * 86400000, e]; return [0, e]; }
    var chips = el('div', 'rd-chips'), body = el('div');
    RANGES.forEach(function (r) { chips.appendChild(el('button', { type: 'button', class: 'rd-chip' + (r[0] === cur ? ' on' : ''), 'data-k': r[0], text: r[1], onclick: function () { cur = r[0]; Array.prototype.forEach.call(chips.children, function (c) { c.classList.toggle('on', c.getAttribute('data-k') === cur); }); load(); } })); });
    box.appendChild(chips); box.appendChild(body);
    function tile(n, t, cls) { return el('div', 'phk ' + (cls || ''), [el('b', { text: String(n) }), el('span', { text: t })]); }
    function periodCard(title, a, b, lab) { return el('div', 'rd-card', [el('div', { class: 'rd-ct', text: title }), el('div', { class: 'rd-big', text: rs(a.share) }), el('div', { class: 'note', text: 'Doctor share ' }), el('div', 'rd-sub', [delta(a.share, b.share), el('span', { class: 'note', text: ' vs ' + lab })]),
      el('div', { class: 'note', text: a.orders + ' referred order' + (a.orders === 1 ? '' : 's') + ' - ' + rs(a.billed) + ' billed' })]); }
    function fmtv(k) { return function (v, axis) { return k === 'orders' ? String(Math.round(v)) : (axis && v >= 1000 ? Math.round(v / 100) / 10 + 'k' : (axis ? String(Math.round(v)) : rs(v))); }; }

    /* ---------- dashboard blocks ---------- */
    var NS = 'http://www.w3.org/2000/svg', C = { tdc: '#257de0', family: '#f47230', self: '#9aa9a9', teal: '#1f8a8a', orange: '#f47230', violet: '#6a4ce2', blue: '#257de0', green: '#008a17' };
    function pct(a, b) { return b > 0 ? Math.round(a * 100 / b) : 0; }
    function kpi(cls, label, value, sub, bar) {
      return el('div', 'rdk ' + cls, [el('div', { class: 'rdk-l', text: label }), el('div', { class: 'rdk-v', text: value }), el('div', { class: 'rdk-s', text: sub || '' }), bar != null ? el('div', 'rdk-bar', [el('i', { style: 'width:' + Math.max(0, Math.min(100, bar)) + '%' })]) : null]);
    }
    function hero(R, rt) {
      var T = R.referred, earned = D.payable.earned, paidPct = earned > 0 ? pct(D.payable.paid, earned) : 0, fam = D.mix.family;
      return el('div', 'rdk-row', [
        kpi('k-rev', 'Referred revenue', rs(T.billed), pct(T.billed, rt) + '% of all revenue in this period', pct(T.billed, rt)),
        kpi('k-ord', 'Referred orders', String(T.orders), (T.orders ? rs(T.billed / T.orders) + ' average bill' : 'No referrals yet') + ' · ' + R.doctors + ' doctor' + (R.doctors === 1 ? '' : 's')),
        kpi('k-share', 'Doctor share (this period)', pay(T.share), fam.orders ? fam.orders + ' family order' + (fam.orders === 1 ? '' : 's') + ' adjusted: -' + rs(fam.billed / 2) : 'TDC orders only'),
        kpi('k-due', 'Payable to doctors now', pay(D.payable.due), rs(D.payable.paid) + ' paid so far of ' + rs(earned) + ' earned', paidPct)]);
    }
    function card(title, sub, node) { return el('div', 'rdc', [el('div', { class: 'rdc-t', text: title }), sub ? el('div', { class: 'note', text: sub }) : null, node]); }
    function empty(t) { return el('div', { class: 'note', style: 'padding:14px 0', text: t }); }
    function hbars(items, fmt, color, sub) {
      var mx = Math.max.apply(null, items.map(function (x) { return Math.abs(x.v); }).concat([1]));
      if (!items.length) return empty('Nothing to show for this period.');
      return el('div', 'hb', items.map(function (x, i) { return el('div', { class: 'hb-r', title: x.label + ': ' + fmt(x.v) + (x.sub ? ' (' + x.sub + ')' : '') }, [el('span', { class: 'hb-n', text: (i + 1) + '. ' + x.label }), el('span', 'hb-t', [el('i', { style: 'width:' + Math.max(2, Math.abs(x.v) * 100 / mx) + '%;background:' + color })]), el('span', { class: 'hb-v', text: fmt(x.v) }), x.sub ? el('span', { class: 'hb-s', text: x.sub }) : null]); }));
    }
    function donut(parts, centerTop, centerSub) {
      var tot = parts.reduce(function (a, p) { return a + p.v; }, 0), R = 52, Cc = 2 * Math.PI * R, off = 0, s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 140 140'); s.setAttribute('class', 'dn-svg'); s.setAttribute('role', 'img'); s.setAttribute('aria-label', 'Order mix');
      function mk(t, a, txt) { var e = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (txt != null) e.textContent = txt; s.appendChild(e); return e; }
      mk('circle', { cx: 70, cy: 70, r: R, fill: 'none', stroke: '#edf2f2', 'stroke-width': 18 });
      if (tot > 0) parts.forEach(function (p) { if (p.v <= 0) return; var len = Cc * p.v / tot, c = mk('circle', { cx: 70, cy: 70, r: R, fill: 'none', stroke: p.c, 'stroke-width': 18, 'stroke-dasharray': Math.max(len - 2, 0.5) + ' ' + Cc, 'stroke-dashoffset': -off, transform: 'rotate(-90 70 70)' }); var t = document.createElementNS(NS, 'title'); t.textContent = p.label + ': ' + rs(p.v) + ' (' + pct(p.v, tot) + '%) - ' + p.n + ' orders'; c.appendChild(t); off += len; });
      mk('text', { x: 70, y: 68, 'text-anchor': 'middle', 'font-size': 15, 'font-weight': 700, fill: '#1c2f2f' }, centerTop); mk('text', { x: 70, y: 84, 'text-anchor': 'middle', 'font-size': 8.5, fill: '#6b7c7c' }, centerSub);
      return el('div', 'dn', [s, el('div', 'dn-l', parts.map(function (p) { return el('div', 'dn-i', [el('i', { style: 'background:' + p.c }), el('span', null, [el('b', { text: p.label }), el('small', { text: p.n + ' orders · ' + rs(p.v) + ' · ' + pct(p.v, tot) + '%' })])]); }))]);
    }
    function spark(ms, key) {
      var W = 90, H = 26, mx = Math.max.apply(null, ms.map(function (x) { return x[key]; }).concat([1])), s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '0 0 ' + W + ' ' + H); s.setAttribute('class', 'spk'); s.setAttribute('aria-hidden', 'true');
      var pts = ms.map(function (x, i) { return (i * (W - 4) / Math.max(ms.length - 1, 1) + 2).toFixed(1) + ',' + (H - 3 - (H - 6) * Math.max(x[key], 0) / mx).toFixed(1); }), p = document.createElementNS(NS, 'polyline'); p.setAttribute('points', pts.join(' ')); p.setAttribute('fill', 'none'); p.setAttribute('stroke', C.teal); p.setAttribute('stroke-width', 1.8); p.setAttribute('stroke-linejoin', 'round'); s.appendChild(p); return s;
    }
    function visuals(R) {
      var M = D.mix, docs = D.doctors.filter(function (d) { return d.range.billed > 0; }).sort(function (a, b) { return b.range.billed - a.range.billed; }).slice(0, 8), due = D.doctors.filter(function (d) { return d.payable >= 1; }).sort(function (a, b) { return b.payable - a.payable; }).slice(0, 8), totB = M.tdc.billed + M.family.billed + M.self.billed;
      var grid = el('div', 'rdg', [
        card('Order mix', 'Revenue by how the order came', donut([{ label: 'TDC referrals', v: M.tdc.billed, n: M.tdc.orders, c: C.tdc }, { label: 'Doctor family', v: M.family.billed, n: M.family.orders, c: C.family }, { label: 'Self / walk-in', v: M.self.billed, n: M.self.orders, c: C.self }], rs(totB), 'billed')),
        card('Top doctors by revenue', 'Referred revenue in this period', hbars(docs.map(function (d) { return { label: d.name, v: d.range.billed, sub: d.range.orders + ' orders' }; }), rs, C.teal)),
        card('Payable now: who to pay', 'Share earned, less family adjustment and payments made', hbars(due.map(function (d) { return { label: d.name, v: d.payable, sub: rs(d.paid) + ' paid' }; }), rs, C.orange)),
        card('Most referred tests', 'Tests ordered through doctors', hbars(D.top_tests.map(function (t) { return { label: t.name, v: t.n, sub: rs(t.rev) }; }), function (v) { return v + 'x'; }, C.violet)),
        card('By speciality', 'Referred revenue', hbars(D.by_spec.map(function (t) { return { label: t.name, v: t.billed, sub: t.orders + ' orders' }; }), rs, C.blue)),
        card('By town / city', 'Referred revenue', hbars(D.by_city.map(function (t) { return { label: t.name, v: t.billed, sub: t.orders + ' orders' }; }), rs, C.green))]);
      var out = el('div', null, [grid]);
      if (D.dormant.length) out.appendChild(card('Win-back list', 'Doctors who referred before but not in the last 30 days, biggest first. A visit or call could bring them back.', el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Doctor', 'Orders so far', 'Billed so far', 'Last referral', 'Payable now'].map(function (h) { return el('th', { text: h }); }))),
        el('tbody', null, D.dormant.map(function (x) { return el('tr', null, [el('td', { text: x.name }), el('td', { text: String(x.orders) }), el('td', { text: rs(x.billed) }), el('td', { text: dmy(x.last) }), el('td', { text: pay(x.payable) })]); }))]))));
      return out;
    }
    function drawBody() {
      body.textContent = ''; var R = D.range, P = D.periods, share = R.referred.share, rt = R.all_billed;
      body.appendChild(hero(R, rt));
      body.appendChild(el('h3', { class: 'rd-h', text: 'Who, what and where' }));
      body.appendChild(visuals(R));
      body.appendChild(el('h3', { class: 'rd-h', text: 'Share at a glance' }));
      body.appendChild(el('div', 'rd-cards', [periodCard('Today', P.today, P.yday, 'yesterday'), periodCard('This week', P.week, P.lweek, 'last week'), periodCard('This month', P.month, P.lmonth, 'last month')]));
      /* trend chart */
      var pb = el('div', 'rd-chips'), mb = el('div', 'rd-chips'), cw = el('div', 'rd-chartbox');
      [['day', 'Daily (30 days)'], ['week', 'Weekly (12 weeks)'], ['month', 'Monthly (12 months)']].forEach(function (x) { pb.appendChild(el('button', { type: 'button', class: 'rd-chip' + (per === x[0] ? ' on' : ''), text: x[1], onclick: function () { per = x[0]; drawBody(); } })); });
      [['share', 'Doctor share'], ['billed', 'Referred revenue'], ['orders', 'Referred orders']].forEach(function (x) { mb.appendChild(el('button', { type: 'button', class: 'rd-chip' + (met === x[0] ? ' on' : ''), text: x[1], onclick: function () { met = x[0]; drawBody(); } })); });
      var ser = D.series[per], sum = ser.reduce(function (a, x) { return a + x[met]; }, 0);
      body.appendChild(el('h3', { class: 'rd-h', text: 'Trend' })); body.appendChild(pb); body.appendChild(mb);
      cw.appendChild(chart(ser, met, fmtv(met))); body.appendChild(cw); body.appendChild(el('p', { class: 'note', text: 'Total in this chart: ' + fmtv(met)(sum) + (per === 'week' ? '. Weeks start on Monday.' : '') }));
      /* per period table */
      var pdet = el('details', 'rd-det', [el('summary', { text: 'Show the table behind this chart' })]); pdet.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [per === 'day' ? 'Day' : (per === 'week' ? 'Week starting' : 'Month'), 'Orders', 'Billed', 'Doctor share'].map(function (h) { return el('th', { text: h }); }))),
        el('tbody', null, ser.slice().reverse().map(function (x) { return el('tr', null, [el('td', { text: x.label }), el('td', { text: String(x.orders) }), el('td', { text: rs(x.billed) }), el('td', { text: rs(x.share) })]); }))]))); body.appendChild(pdet);
      /* insights */
      body.appendChild(el('h3', { class: 'rd-h', text: 'Insights' }));
      var ins = el('div', 'rd-ins'); D.insights.forEach(function (i) { ins.appendChild(el('div', 'rd-in ' + i.kind, [i.text])); }); if (!D.insights.length) ins.appendChild(el('div', { class: 'empty', text: 'Insights appear once referrals come in.' })); body.appendChild(ins);
      /* leaderboard */
      body.appendChild(el('h3', { class: 'rd-h', text: 'Doctor-wise referrals and share' })); body.appendChild(el('p', { class: 'note', text: 'TDC orders earn the doctor\'s share. For orders marked "Doctor family", 50% of the billed amount is adjusted (deducted) from the doctor\'s share, so the doctor pays nothing for them. Payable now = share earned - family adjustment - amount already paid.' }));
      var srch = el('input', { type: 'search', placeholder: 'Search doctor', value: q }), tb = el('div');
      srch.addEventListener('input', function () { q = srch.value; drawTable(tb); });
      var def = el('input', { value: D.default_share, inputmode: 'decimal', style: 'width:90px' }), dty = el('select', null, [el('option', { value: 'pct', text: '% of billed amount', selected: D.default_type !== 'fixed' }), el('option', { value: 'fixed', text: 'Fixed \u20b9 per order', selected: D.default_type === 'fixed' })]), ms = el('span', 'msg');
      body.appendChild(el('div', 'row', [fld('Search', srch), fld('Default share % of order total (doctors with none set)', def), el('button', { type: 'button', class: 'btn sm', text: 'Save default', onclick: function () { api('POST', '/staff/refdoctors/default', { share_pct: def.value, share_type: 'pct' }).then(function () { toast('Default share saved'); load(); }).catch(function (e) { say(ms, e.message, 'err'); }); } }), ' ',
        el('button', { type: 'button', class: 'btn sm ghost', text: 'Download Excel (CSV)', onclick: function () { csvOut('referring-doctors-' + new Date().toISOString().slice(0, 10) + '.csv', [['Doctor', 'Share rate', 'Orders (period)', 'Billed (period)', 'Share (period)', 'Orders (month)', 'Share (month)', 'Orders (all time)', 'Billed (all time)', 'Share (all time)', 'Paid so far', 'Payable now', 'Last referral']].concat(D.doctors.map(function (d) { return [d.name, rate(d.pct, d.type), d.range.orders, d.range.billed, Math.round(d.range.share), d.month.orders, Math.round(d.month.share), d.all.orders, d.all.billed, Math.round(d.all.share), Math.round(d.paid), Math.round(d.payable), dmy(d.last)]; }))); } }), ms]));
      body.appendChild(tb); drawTable(tb);
    }
    function drawTable(tb) {
      var s = q.toLowerCase(), v = { name: function (d) { return d.name.toLowerCase(); }, orders: function (d) { return d.range.orders; }, billed: function (d) { return d.range.billed; }, share: function (d) { return d.range.share; }, today: function (d) { return d.today.share; }, week: function (d) { return d.week.share; }, month: function (d) { return d.month.share; }, paid: function (d) { return d.paid; }, payable: function (d) { return d.payable; }, last: function (d) { return d.last; } };
      var rows = D.doctors.filter(function (d) { return (!s || d.name.toLowerCase().indexOf(s) >= 0) && (d.range.orders > 0 || Math.abs(d.payable) >= 1 || s); }).sort(function (a, b) { var x = v[sortK](a), y = v[sortK](b); return (x < y ? -1 : x > y ? 1 : 0) * sortDir; }); tb.textContent = '';
      if (!rows.length) { tb.appendChild(el('div', { class: 'empty', text: 'No referrals in this period.' })); return; }
      var H = [['name', 'Doctor'], ['orders', 'Orders'], ['billed', 'Billed'], ['pct', 'Share rate'], ['share', 'Share'], ['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['paid', 'Paid so far'], ['payable', 'Payable now'], ['trend', '12-month trend'], ['last', 'Last referral']];
      var th = H.map(function (h) { return el('th', { class: (h[0] !== 'pct' && h[0] !== 'trend') ? 'rd-sort' : '', text: h[1] + (sortK === h[0] ? (sortDir < 0 ? ' ▼' : ' ▲') : ''), onclick: function () { if (h[0] === 'pct' || h[0] === 'trend') return; if (sortK === h[0]) sortDir = -sortDir; else { sortK = h[0]; sortDir = h[0] === 'name' ? 1 : -1; } drawTable(tb); } }); });
      var tot = { o: 0, b: 0, s: 0 };
      var trs = rows.map(function (d, i) { tot.o += d.range.orders; tot.b += d.range.billed; tot.s += d.range.share;
        return el('tr', { class: 'rd-row', onclick: function () { detail(d); } }, [el('td', null, [el('b', { text: (i + 1) + '. ' + d.name }), d.listed ? null : el('div', { class: 'note', text: 'Not in doctor list' })]), el('td', { text: String(d.range.orders) }), el('td', { text: rs(d.range.billed) }), el('td', { text: rate(d.pct, d.type) }), el('td', null, [el('b', { text: rs(d.range.share) })]), el('td', { text: rs(d.today.share) }), el('td', { text: rs(d.week.share) }), el('td', { text: rs(d.month.share) }), el('td', { text: rs(d.paid) }), el('td', null, [el('b', { class: d.payable >= 1 ? 'rd-due' : '', text: pay(d.payable) })]), el('td', null, [spark(d.month_series, 'share')]), el('td', { text: dmy(d.last) })]); });
      trs.push(el('tr', { class: 'rd-tot' }, [el('td', null, [el('b', { text: 'Total' })]), el('td', { text: String(tot.o) }), el('td', { text: rs(tot.b) }), el('td', { text: '' }), el('td', null, [el('b', { text: rs(tot.s) })]), el('td', { colspan: 3, text: '' }), el('td', null, [el('b', { text: rs(D.doctors.reduce(function (a, d) { return a + d.paid; }, 0)) })]), el('td', null, [el('b', { text: pay(D.payable.due) })]), el('td', { text: '' }), el('td', { text: '' })]));
      tb.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, th)), el('tbody', null, trs)]))); tb.appendChild(el('p', { class: 'note', text: 'Share = billed amount (after discount) x the doctor\'s share %. Click a doctor to see the last 12 months.' }));
    }
    function detail(d) {
      var node = el('div', null, [el('div', 'phtiles', [tile(d.all.orders, 'Orders, all time'), tile(rs(d.all.billed), 'Billed, all time'), tile(rs(d.all.share + d.fam.adj), 'Share earned on TDC orders'), tile(d.fam.orders ? '-' + rs(d.fam.adj) : rs(0), 'Doctor family adjustment (' + d.fam.orders + ')'), tile(rs(d.paid), 'Paid so far'), tile(pay(d.payable), 'Payable now', 'warn')]), el('p', { class: 'note', text: 'Last 12 months: doctor share' }), el('div', 'rd-chartbox', [chart(d.month_series, 'share', fmtv('share'))]),
        el('p', { class: 'note', text: 'First referral ' + dmy(d.first) + ' - last referral ' + dmy(d.last) + ' - this month ' + d.month.orders + ' orders (' + rs(d.month.share) + ')' })]);
      var acts = [{ text: 'Close', cls: 'ghost' }];
      acts.unshift({ text: 'Payments / record a payment', fn: function () { setTimeout(function () { payModal(d); }, 50); } });
      if (L.can('family_edit')) acts.unshift({ text: 'Mark orders as Doctor family', cls: 'ghost', keep: false, fn: function () { setTimeout(function () { famOrders(d); }, 50); } });
      modal(d.name, node, acts);
    }
    function payModal(d) {
      var list = el('div'), ms = el('span', 'msg'), today = new Date(); today = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
      var am = el('input', { type: 'number', min: 1, step: '0.01', placeholder: 'Amount paid', value: d.payable >= 1 ? String(Math.round(d.payable)) : '' }), dt = el('input', { type: 'date', value: today }), nt = el('input', { placeholder: 'Cash / UPI / bank, reference (optional)', maxlength: '200' });
      function loadP() { api('GET', '/staff/refdoctors/payouts?name=' + encodeURIComponent(d.name)).then(function (r) {
        list.textContent = ''; if (!r.payouts.length) { list.appendChild(el('p', { class: 'note', text: 'No payments recorded yet.' })); return; }
        list.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Date', 'Amount', 'Note', 'By', ''].map(function (h, i) { return el('th', { class: i === 1 ? 'num' : '', text: h }); }))),
          el('tbody', null, r.payouts.map(function (p) { return el('tr', null, [el('td', { text: dmy(p.paid_on) }), el('td', { class: 'num', text: rs(p.amount) }), el('td', { text: p.note }), el('td', { text: p.by }),
            el('td', null, can('family_edit') ? [el('button', { type: 'button', class: 'btn sm danger', text: 'Delete', onclick: function () { L.confirmBox('Delete this payment of ' + rs(p.amount) + '?', 'Delete', function () { api('POST', '/staff/refdoctors/payouts/' + p.id + '/delete', {}).then(function () { loadP(); load(); }).catch(function (e) { toast(e.message); }); }); } })] : [])]); }))])));
      }).catch(function (e) { list.textContent = e.message; }); }
      modal('Payments to ' + d.name, el('div', null, [el('div', 'phtiles', [tile(rs(d.all.share + d.fam.adj), 'Share earned on TDC orders'), tile(d.fam.orders ? '-' + rs(d.fam.adj) : rs(0), 'Doctor family adjustment'), tile(rs(d.paid), 'Paid so far'), tile(pay(d.payable), 'Payable now', 'warn')]),
        el('div', 'form2', [fld('Amount paid (Rs)', am), fld('Paid on', dt), fld('Note', nt, 'full')]), el('div', 'row', [el('button', { type: 'button', class: 'btn sm', text: 'Record payment', onclick: function () {
          if (!(+am.value > 0)) return L.say(ms, 'Enter the amount paid.', 'err'); L.say(ms, 'Saving...', 'info');
          api('POST', '/staff/refdoctors/payouts', { name: d.name, amount: +am.value, paid_on: new Date(dt.value + 'T12:00:00').getTime(), note: nt.value }).then(function () { L.say(ms, 'Payment recorded. Refreshing...', 'ok'); load(); setTimeout(function () { document.querySelector('.ovl .acts .btn') && document.querySelector('.ovl .acts .btn').click(); }, 700); }).catch(function (e) { L.say(ms, e.message, 'err'); });
        } }), ms]), el('h3', { class: 'rd-h', text: 'Payment history' }), list]), [{ text: 'Close', cls: 'ghost' }]); loadP();
    }
    function famOrders(d) {
      var list = el('div', 'tbl-wrap'), ms = el('span', 'msg'), sel = {}, rowsO = [], flt = el('select', null, [['all', 'All orders'], ['tdc', 'TDC only'], ['family', 'Doctor family only']].map(function (x) { return el('option', { value: x[0], text: x[1] }); })), srch = el('input', { placeholder: 'Search patient or order no.' });
      function draw() {
        var q = srch.value.trim().toLowerCase(), v = rowsO.filter(function (o) { return (flt.value === 'all' || o.type === flt.value) && (!q || (o.name + ' ' + o.code).toLowerCase().indexOf(q) >= 0); });
        var all = el('input', { type: 'checkbox', 'aria-label': 'Select all shown' }); all.addEventListener('change', function () { v.forEach(function (o) { sel[o.code] = all.checked; }); draw(); });
        list.textContent = ''; list.appendChild(el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', null, [all]), el('th', { text: 'Date' }), el('th', { text: 'Order' }), el('th', { text: 'Patient' }), el('th', { class: 'num', text: 'Billed' }), el('th', { text: 'Type' }), el('th', { class: 'num', text: 'Share earned' }), el('th', { class: 'num', text: 'Taken off share (50%)' }), el('th', { class: 'num', text: 'Doctor pays us (50%)' })])),
          el('tbody', null, v.map(function (o) { var cb = el('input', { type: 'checkbox', checked: !!sel[o.code], 'aria-label': 'Select ' + o.code }); cb.addEventListener('change', function () { sel[o.code] = cb.checked; });
            return el('tr', null, [el('td', null, [cb]), el('td', { text: dmy(o.created) }), el('td', { text: o.code }), el('td', { text: o.name }), el('td', { class: 'num', text: rs(o.amount) }), el('td', null, [el('span', { class: 'badge2 b-' + (o.type === 'family' ? 'pending' : 'completed'), text: o.type === 'family' ? 'Doctor family' : 'TDC' })]), el('td', { class: 'num', text: o.type === 'family' ? '-' : rs(o.share) }), el('td', { class: 'num', text: o.type === 'family' ? '-' + rs(o.adj) : '-' }), el('td', { class: 'num', text: o.type === 'family' ? rs(o.pays) : '-' })]); }))]));
        if (!v.length) list.appendChild(el('p', { class: 'empty', text: 'No orders match.' }));
      }
      function setType(t) {
        var codes = Object.keys(sel).filter(function (k) { return sel[k]; }); if (!codes.length) return L.say(ms, 'Tick the orders first.', 'err'); L.say(ms, 'Saving...', 'info');
        api('POST', '/staff/refdoctors/orders-type', { name: d.name, codes: codes, type: t }).then(function (r) { rowsO.forEach(function (o) { if (sel[o.code]) o.type = t; }); sel = {}; draw(); L.say(ms, r.changed + ' order' + (r.changed === 1 ? '' : 's') + ' changed to ' + (t === 'family' ? 'Doctor family' : 'TDC') + '. The doctor share figures are updated.', 'ok'); load(); }).catch(function (e) { L.say(ms, e.message, 'err'); });
      }
      flt.addEventListener('change', draw); srch.addEventListener('input', draw);
      modal('Orders of ' + d.name, el('div', null, [el('p', { class: 'note', text: 'Tick the orders that were for the doctor\'s family. 50% of their billed amount is adjusted against the doctor\'s share, so the doctor pays nothing for them. Orders default to TDC (the doctor earns the share).' }), el('div', 'row', [flt, srch]), list,
        el('div', 'row', [el('button', { type: 'button', class: 'btn sm', text: 'Mark ticked as Doctor family', onclick: function () { setType('family'); } }), el('button', { type: 'button', class: 'btn sm ghost', text: 'Mark ticked as TDC', onclick: function () { setType('tdc'); } }), ms])]), [{ text: 'Close', cls: 'ghost' }]);
      api('GET', '/staff/refdoctors/orders?name=' + encodeURIComponent(d.name)).then(function (r) { rowsO = r.orders; draw(); }).catch(function (e) { list.textContent = e.message; });
    }
    function load() {
      var r = rng(cur); body.textContent = ''; body.appendChild(el('div', { class: 'empty', text: 'Loading...' }));
      api('GET', '/staff/refdoctors/analytics?from=' + r[0] + '&to=' + r[1] + '&tz=' + (-new Date().getTimezoneOffset())).then(function (d) { D = d; drawBody(); }).catch(function (e) { body.textContent = ''; body.appendChild(el('p', { class: 'msg err', text: e.message })); });
    }
    load();
  }

  L.views.refdocs = function (page, _a, done) {
    var office = can('office'), tabs = el('div', 'rd-chips'), box = el('div'), cur = office ? 'a' : 'd';
    function show() { box.textContent = ''; Array.prototype.forEach.call(tabs.children, function (t) { t.classList.toggle('on', t.getAttribute('data-t') === cur); }); if (cur === 'a') analyticsTab(box); else doctorsTab(box, office); }
    if (office) tabs.appendChild(el('button', { type: 'button', class: 'rd-chip', 'data-t': 'a', text: 'Analytics', onclick: function () { cur = 'a'; show(); } }));
    tabs.appendChild(el('button', { type: 'button', class: 'rd-chip', 'data-t': 'd', text: 'Doctors list', onclick: function () { cur = 'd'; show(); } }));
    page.appendChild(tabs); page.appendChild(box); show(); done();
  };
})();
