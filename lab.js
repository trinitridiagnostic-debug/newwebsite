/* Trinetri Diagnostics lab console: core (login, navigation, dashboard, orders, results).
   More screens are in lab2.js. Talks to the PHP server set in portal-config.js. */
(function () {
  'use strict';
  var BASE = String((window.TRIN_PORTAL || {}).api || '').replace(/\/+$/, '');
  var TOKEN = '', ME = null, DASH = null;
  var LAB = window.LAB = { views: {}, titles: {}, plans: [] };
  /* age in days / months / years */
  LAB.ageTxt = function (o, long) { if (!o || o.age == null || o.age === '') return ''; var w = { D: ['day', 'd'], M: ['month', 'm'], Y: ['year', 'y'] }[o.age_unit || 'Y'] || ['year', 'y']; var n = Number(o.age); return long ? n + ' ' + w[0] + (n === 1 ? '' : 's') : n + w[1]; };
  LAB.ageField = function (age, unit) {
    var u = document.createElement('select'); [['Y', 'Years'], ['M', 'Months'], ['D', 'Days']].forEach(function (x) { var op = document.createElement('option'); op.value = x[0]; op.textContent = x[1]; u.appendChild(op); }); u.value = unit || 'Y'; u.setAttribute('aria-label', 'Age unit');
    function lim() { age.max = u.value === 'D' ? 3650 : u.value === 'M' ? 1440 : 120; } lim(); u.addEventListener('change', lim);
    var box = document.createElement('div'); box.style.cssText = 'display:flex;gap:6px'; age.style.flex = '1 1 90px'; age.style.minWidth = '0'; u.style.flex = '0 0 104px'; box.appendChild(age); box.appendChild(u); return { node: box, unit: function () { return u.value; }, set: function (v) { u.value = v || 'Y'; lim(); } };
  };

  /* ---------- helpers ---------- */
  var uid = 0;
  function add(e, k) { if (k == null || k === false) return; if (Array.isArray(k)) k.forEach(function (x) { add(e, x); }); else e.appendChild(k.nodeType ? k : document.createTextNode(String(k))); }
  function el(tag, a, kids) {
    var e = document.createElement(tag);
    if (a) { if (typeof a === 'string') e.className = a; else for (var k in a) { var v = a[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (k === 'value') e.value = v; else if (k === 'checked' || k === 'disabled' || k === 'selected') e[k] = !!v; else e.setAttribute(k, v === true ? '' : v); } }
    add(e, kids); return e;
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function fld(label, input, cls) { var id = 'f' + (++uid); input.id = id; return el('div', 'f ' + (cls || ''), [el('label', { for: id, text: label }), input]); }
  function inr(n) { return '₹' + Number(n || 0).toLocaleString('en-IN'); }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fdate(ts) { var d = new Date(ts); return d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
  function ftime(ts) { var d = new Date(ts), h = d.getHours(), m = ('0' + d.getMinutes()).slice(-2); return (h % 12 || 12) + ':' + m + ' ' + (h < 12 ? 'am' : 'pm'); }
  function fdt(ts) { return fdate(ts) + ', ' + ftime(ts); }
  function dayStart(off) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + (off || 0)); return d.getTime(); }
  var toastT; function toast(m) { var t = $('.toast2') || document.body.appendChild(el('div', 'toast2')); t.setAttribute('role', 'status'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }
  function say(n, t, c) { n.textContent = t; n.className = 'msg ' + (c || ''); }
  function mob(s) { var d = String(s || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }
  var STLAB = { booked: 'Booked', collected: 'Sample collected', processing: 'In progress', completed: 'Completed' };
  function badge(st, txt) { return el('span', 'badge2 b-' + st, txt || STLAB[st] || st); }
  function can(p) { return !!(ME && ME.can && ME.can.indexOf(p) >= 0); }
  function modal(title, body, buttons) {
    var ov = el('div', 'ovl'), box = el('div', { class: 'mdl', role: 'dialog', 'aria-modal': 'true', 'aria-label': title }), acts = el('div', 'acts');
    function close() { ov.remove(); document.removeEventListener('keydown', esc); }
    function esc(e) { if (e.key === 'Escape') close(); }
    (buttons || []).forEach(function (b) { acts.appendChild(el('button', { type: 'button', class: 'btn sm ' + (b.cls || ''), text: b.text, onclick: function () { var r = b.fn ? b.fn(close) : null; if (!b.keep && r !== false) close(); } })); });
    box.appendChild(el('h2', { text: title })); add(box, body); box.appendChild(acts); ov.appendChild(box);
    ov.addEventListener('mousedown', function (e) { if (e.target === ov) close(); }); document.addEventListener('keydown', esc);
    document.body.appendChild(ov); var f = box.querySelector('input,select,textarea,button'); if (f) f.focus();
    return { close: close, box: box };
  }
  /* phlebotomist's vial photos, barcodes and selfie, with a verify button */
  function vialCard(o) {
    var c = el('div', 'card'), base = '/staff/orders/' + encodeURIComponent(o.code);
    function load() {
      api('GET', base + '/vials').then(function (d) {
        c.textContent = ''; c.appendChild(el('h3', { text: 'Sample photos' }));
        if (!d.vials.length && !d.selfie && !d.empty && !d.kit) { c.appendChild(el('p', { class: 'muted', text: 'No vial photos for this order.' })); return; }
        function pic(k, vid, label) {
          var box = el('div', 'vph', [el('small', { text: label })]);
          api('GET', base + '/vialimg?k=' + k + (vid ? '&v=' + vid : ''), undefined, { blob: true, quiet: true }).then(function (b) { var u = URL.createObjectURL(b); box.appendChild(el('img', { src: u, alt: label, style: 'width:100%;border-radius:8px;cursor:zoom-in', onclick: function () { modal(label, el('img', { src: u, style: 'width:100%' }), [{ text: 'Close', cls: 'ghost' }]); } })); }).catch(function () { box.appendChild(el('div', { class: 'muted', text: 'Not available' })); });
          return box;
        }
        if (d.kit) c.appendChild(el('p', null, [el('span', { class: 'muted', text: 'Kit barcode: ' }), el('b', { text: d.kit }), el('span', { class: 'muted', text: d.kit_code ? '  (code ' + d.kit_code + ')' : '' })]));
        if (d.vials.length) {
          var tb = el('table', 'tbl'); tb.appendChild(el('tr', null, [el('th', { text: 'Vial' }), el('th', { text: 'Barcode' }), el('th', { text: 'Code' })]));
          d.vials.forEach(function (v) { tb.appendChild(el('tr', null, [el('td', null, [(window.TVIAL && TVIAL.node ? '' : ''), v.type]), el('td', null, [el('b', { text: v.barcode || 'none' })]), el('td', { text: v.code || '' })])); });
          c.appendChild(el('div', { style: 'overflow-x:auto;margin:8px 0' }, [tb]));
        }
        c.appendChild(el('div', { style: 'display:grid;grid-template-columns:1fr 1fr;gap:10px' }, [d.empty ? pic('empty', '', 'Empty vials') : el('div', { class: 'muted', text: 'No empty vial photo' }), d.filled ? pic('filled', '', 'Filled vials') : el('div', { class: 'muted', text: 'No filled vial photo' })]));
        if (d.selfie) c.appendChild(el('div', { style: 'margin-top:12px;max-width:200px' }, [pic('selfie', '', 'Phlebotomist selfie' + (d.phlebotomist ? ' - ' + d.phlebotomist : ''))]));
        if (d.verified_at) c.appendChild(el('p', { text: 'Sample verified by ' + (d.verified_by || 'staff') + ' on ' + fdt(d.verified_at) }));
        if (can('results') && o.ph_status === 'collected') c.appendChild(el('button', { type: 'button', class: 'btn sm' + (d.verified_at ? ' ghost' : ''), text: d.verified_at ? 'Remove verification' : 'Mark sample verified', onclick: function () { api('POST', base + '/verifysample', { verified: !d.verified_at }).then(function () { toast(d.verified_at ? 'Verification removed' : 'Sample verified'); load(); }).catch(function (e) { toast(e.message); }); } }));
      }).catch(function () { c.remove(); });
    }
    load(); return c;
  }
  function confirmBox(msg, okText, fn) { modal('Please confirm', el('p', { text: msg }), [{ text: 'Cancel', cls: 'ghost' }, { text: okText || 'OK', cls: 'danger', fn: fn }]); }

  /* ---------- api ---------- */
  function api(method, path, body, opt) {
    opt = opt || {}; var h = {}; if (TOKEN) { h.Authorization = 'Bearer ' + TOKEN; h['X-Portal-Token'] = TOKEN; } var init = { method: method, headers: h };
    if (opt.raw) init.body = opt.raw; else if (body !== undefined) { h['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    return fetch(BASE + path, init).then(function (r) {
      if (r.ok && opt.blob) return r.blob();
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { if (r.status === 401 && TOKEN && !opt.quiet) logout('Please log in again.'); var e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
        return j;
      });
    }, function () { throw new Error('Cannot reach the server. Check the internet connection.'); });
  }
  function openPdf(path) {
    var w = window.open('', '_blank');
    api('GET', path, undefined, { blob: true }).then(function (b) { var u = URL.createObjectURL(b); if (w) w.location = u; else location.href = u; setTimeout(function () { URL.revokeObjectURL(u); }, 120000); })
      .catch(function (e) { if (w) w.close(); toast(e.message); });
  }
  Object.assign(LAB, { el: el, add: add, $: $, fld: fld, inr: inr, fdate: fdate, ftime: ftime, fdt: fdt, dayStart: dayStart, toast: toast, say: say, mob: mob, badge: badge, can: can, modal: modal, confirmBox: confirmBox, api: api, openPdf: openPdf, me: function () { return ME; }, STLAB: STLAB, base: BASE });

  /* ---------- catalog (same data the website and the catalog admin use) ---------- */
  var CATL = window.CATALOG || {}, HID = {}, ED = CATL.editedTests || {};
  (CATL.hiddenTests || []).forEach(function (h) { HID[h] = 1; });
  var TESTS = (window.RAW || []).filter(function (r) { return !HID[r[0] + ':' + r[1]]; }).map(function (r) { var e = ED[r[0] + ':' + r[1]]; return { key: r[0] + ':' + r[1], name: (e && e.n) || r[2], price: e && e.m > 0 ? e.m : r[3] }; })
    .concat((CATL.extraTests || []).filter(function (t) { return !HID['T:' + t.k]; }).map(function (t) { return { key: 'T:' + t.k, name: t.n, price: t.m }; }));
  var PKGS = (CATL.packages || []).map(function (p) { return { key: 'K:' + p.id, name: p.name, price: p.price, pkg: true, inc: p.includes || [] }; });
  LAB.packages = PKGS; LAB.catalog = PKGS.concat(TESTS);
  /* tests included in a booked package (by key, else by package name); null when it is a single test */
  LAB.incOf = function (t) { for (var i = 0; i < PKGS.length; i++) { if ((t.key && PKGS[i].key === t.key) || PKGS[i].name === (t.name || t)) return PKGS[i].inc.length ? PKGS[i].inc : null; } return null; };
  LAB.incNode = function (t) { var a = LAB.incOf(t); return a ? el('div', 'pkinc', [el('b', { text: 'Includes: ' }), a.join(' \u00b7 ')]) : null; };
  /* L2L partner rate list: used instead of the MRP when the order type is L2L */
  function nrm(x) { return String(x || '').toLowerCase().replace(/&/g, ' and ').replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').replace(/\b(test|tests|profile|estimation|serum|blood|level|levels)\b/g, ' ').replace(/\s+/g, ' ').trim(); }
  LAB.l2lRates = []; LAB.l2lByName = {}; LAB.l2lLoaded = false;
  LAB.loadL2lRates = function (force) {
    if (LAB.l2lLoaded && !force) return Promise.resolve(LAB.l2lRates);
    return api('GET', '/staff/l2l-prices').then(function (r) { LAB.l2lRates = r.rows.map(function (x) { return { key: x.key, name: x.name, price: x.price, mrp: x.mrp, short: x.short, l2l: true }; }); LAB.l2lByName = {}; LAB.l2lRates.forEach(function (x) { var k = nrm(x.name); if (k && !LAB.l2lByName[k]) LAB.l2lByName[k] = x; }); LAB.l2lLoaded = true; return LAB.l2lRates; });
  };
  LAB.l2lFor = function (name) { return LAB.l2lByName[nrm(name)] || null; };
  LAB.searchL2L = function (q) {
    var terms = String(q || '').toLowerCase().split(/\s+/).filter(Boolean), out = []; if (!terms.length) return out;
    for (var i = 0; i < LAB.l2lRates.length && out.length < 40; i++) { var t = LAB.l2lRates[i], hay = (t.name + ' ' + (t.short || '')).toLowerCase(); if (terms.every(function (w) { return hay.indexOf(w) >= 0; })) out.push(t); }
    return out;
  };
  LAB.search = function (q) {
    var terms = String(q || '').toLowerCase().split(/\s+/).filter(Boolean); if (!terms.length) return [];
    var out = [];
    for (var i = 0; i < PKGS.concat(TESTS).length && out.length < 40; i++) {
      var t = i < PKGS.length ? PKGS[i] : TESTS[i - PKGS.length], hay = (t.name + ' ' + t.key).toLowerCase();
      if (terms.every(function (w) { return hay.indexOf(w) >= 0; })) out.push(t);
    }
    return out;
  };

  /* ---------- auth + shell ---------- */
  var NAV = [
    ['dash', 'Dashboard', 'view', 'M3 12l9-8 9 8M5 10v10h5v-6h4v6h5V10'],
    ['new', 'New order', 'new_order', 'M12 5v14M5 12h14'],
    ['bookings', 'Bookings', 'office', 'M7 3v3M17 3v3M4 8h16M5 5h14v15H5V5zM9 13l2 2 4-4'],
    ['orders', 'Orders', 'view', 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01'],
    ['patients', 'Patients', 'view', 'M16 11a4 4 0 10-8 0 4 4 0 008 0zM4 21c1-4 4-6 8-6s7 2 8 6'],
    ['visits', 'Home visits', 'dispatch', 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10'],
    ['phlebs', 'Phlebotomists', 'assign', 'M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5'],
    ['expenses', 'Expenses', 'expense', 'M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6'],
    ['l2l', 'L2L labs', 'office', 'M3 9l9-6 9 6v11H3V9zM9 20v-6h6v6'],
    ['refdocs', 'Referring doctors', 'billing', 'M12 3a4 4 0 100 8 4 4 0 000-8zM5 21v-3a5 5 0 015-5h4a5 5 0 015 5v3M12 13v4M10 15h4'],
    ['barcodes', 'Barcode labels', 'stock', 'M4 5v14M7 5v14M11 5v14M14 5v14M18 5v14M21 5v14'],
    ['screening', 'Phlebo screening', 'dispatch', 'M9 5h10M9 12h10M9 19h10M4 5l1 1 2-2M4 12l1 1 2-2M4 19l1 1 2-2'],
    ['attendance', 'Attendance', 'attendance', 'M5 4h14v16H5zM9 2v4M15 2v4M8 12l3 3 5-6'],
    ['drbk', 'Doctor bookings', 'b2b', 'M12 3v6M9 6h6M5 21v-4a4 4 0 014-4h6a4 4 0 014 4v4'],
    ['b2b', 'B2B prices', 'b2b', 'M3 12V4h8l10 10-8 8L3 12zM7.5 8.5h.01'],
    ['crm', 'CRM Leads', 'crm', 'M4 6h16M4 12h16M4 18h10M18 15l2 2 3-4'],
    ['crminsights', 'CRM Insights', 'crm', 'M4 20V10M10 20V4M16 20v-8M22 20H2'],
    ['crmteam', 'CRM team', 'crm_staff', 'M9 11a3 3 0 100-6 3 3 0 000 6zM3 20c0-3 3-5 6-5s6 2 6 5M17 11a2.5 2.5 0 100-5M17 15c2.5 0 4.5 1.5 4.5 4'],
    ['crmset', 'Integrations', 'crm_settings', 'M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1'],
    ['inbox', 'Inbox', 'inbox', 'M4 5h16v11H8l-4 4V5z'],
    ['reports', 'Reports', 'office', 'M5 20V10M12 20V4M19 20v-7'],
    ['stock', 'Stock', 'stock', 'M4 8l8-4 8 4v8l-8 4-8-4V8zM4 8l8 4 8-4M12 12v8'],
    ['staff', 'Staff', 'staff', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z'],
    ['acct', 'My account', null, 'M12 8m-4 0a4 4 0 108 0 4 4 0 10-8 0M5 21c1-4 4-6 7-6s6 2 7 6']
  ];
  var TITLES = { expenses: 'Expense manager', l2l: 'L2L labs', crminsights: 'CRM Insights', dash: 'Dashboard', new: 'New order', bookings: 'Website bookings', orders: 'Orders', visits: 'Home visits', phlebs: 'Phlebotomists', barcodes: 'Barcode labels', refdocs: 'Referring doctors', screening: 'Phlebotomist screening test', crm: 'CRM Leads', drbk: 'Doctor bookings', b2b: 'Doctor B2B prices', crmteam: 'CRM team', crmset: 'Lead integrations', attendance: 'Phlebotomist attendance', order: 'Order', patients: 'Patients', inbox: 'Inbox', reports: 'Reports', stock: 'Stock', templates: 'Result templates', staff: 'Staff', acct: 'My account' };
  var ROLES = { admin: 'Super admin', catalog: 'Catalog manager', reception: 'Reception', technician: 'Technician', phlebotomist: 'Phlebotomist', phleb_lead: 'Phlebo team lead', telecaller: 'Telecaller', marketing: 'Digital marketing', teamlead: 'Team leader', manager: 'Manager', doctor: 'Doctor partner' };
  LAB.roles = ROLES;
  function tok(v) { try { if (v === null) sessionStorage.removeItem('trin.lab.tok'); else if (v) sessionStorage.setItem('trin.lab.tok', v); else return sessionStorage.getItem('trin.lab.tok') || ''; } catch (e) { } return ''; }
  function logout(msg) { TOKEN = ''; ME = null; tok(null); clearInterval(pollT); $('#app').hidden = true; $('#auth').hidden = false; boot(msg); }
  var pollT = null;
  function showApp(staff, token) {
    if (staff.role === 'doctor') { try { localStorage.setItem('trin.dr.tok', token); } catch (e) { } tok(null); location.replace('doctor.html'); return; }
    if (staff.role === 'catalog') { try { sessionStorage.setItem('trin.admin.tok', token); } catch (e) { } tok(null); location.replace('admin.html'); return; }
    if (staff.role === 'phleb_lead') { try { localStorage.setItem('trin.tl.tok', token); } catch (e) { } tok(null); location.replace('teamlead.html'); return; }
    if (staff.role === 'phlebotomist') { try { localStorage.setItem('trin.ph.tok', token); } catch (e) { } tok(null); location.replace('phlebotomist.html'); return; }
    ME = staff; LAB.me = staff; TOKEN = token; tok(token); $('#auth').hidden = true; $('#app').hidden = false;
    $('#wn').textContent = ME.name; $('#wr').textContent = ROLES[ME.role] || ME.role;
    var menu = $('#menu'); menu.textContent = '';
    NAV.forEach(function (n) {
      if (n[2] && !can(n[2])) return;
      var svg = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + n[3] + '"/></svg>';
      var b = el('button', { type: 'button', class: 'nv', 'data-v': n[0], onclick: function () { go(n[0]); closeNav(); } }); b.innerHTML = svg; b.appendChild(el('span', { text: n[1] })); b.appendChild(el('span', { class: 'dot', hidden: true })); menu.appendChild(b);
    });
    if (LAB.loadRefDocs) LAB.loadRefDocs(); refreshDash(); clearInterval(pollT); pollT = setInterval(refreshDash, 12000);
    route();
  }
  function refreshDash() {
    api('GET', '/staff/dashboard?since=' + dayStart(0) + '&tz=' + (-new Date().getTimezoneOffset()), undefined, { quiet: true }).then(function (d) {
      DASH = d; LAB.dash = d; alertCheck(d.neworder);
      var n = { bookings: d.bookings || 0, inbox: d.inbox.tickets + d.inbox.chats + d.inbox.members, stock: d.stock ? d.stock.low : 0, orders: 0, visits: d.visits ? d.visits.unassigned + d.visits.sos : 0 };
      $$('#menu .nv').forEach(function (b) { var c = n[b.getAttribute('data-v')], dot = $('.dot', b); if (dot) { dot.hidden = !c; dot.textContent = c || ''; } });
    }).catch(function () { });
  }
  /* New-order alert for the technician: a short buzzer + a desktop notification while the lab console is open in a browser tab */
  var ALERT_KEY = 'trin.lab.alert', lastNew = null;
  function alertOn() { var v = null; try { v = localStorage.getItem(ALERT_KEY); } catch (e) { } return ME && ME.role === 'technician' ? v !== 'off' : v === 'on'; }
  function alertWanted() { return ME && (ME.role === 'technician' || ME.role === 'admin'); }
  function buzz() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext, c = new AC(), t = c.currentTime;
      [0, 0.28, 0.56].forEach(function (d) { var o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = 880; o.connect(g); g.connect(c.destination); g.gain.setValueAtTime(0.0001, t + d); g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.2); o.start(t + d); o.stop(t + d + 0.22); });
      setTimeout(function () { try { c.close(); } catch (e) { } }, 1500);
    } catch (e) { }
  }
  function alertCheck(n) {
    var first = lastNew === null; if (first) lastNew = 0; if (!n) return; var seen = -1; try { var sv = localStorage.getItem('trin.lab.seenOrder'); if (sv !== null) seen = parseInt(sv, 10) || 0; } catch (e) { }
    if (first && seen < 0) { lastNew = n.created; try { localStorage.setItem('trin.lab.seenOrder', String(n.created)); } catch (e) { } return; }   // very first run on this computer: do not alert for old orders
    if (n.created <= Math.max(seen, lastNew)) return; lastNew = n.created; try { localStorage.setItem('trin.lab.seenOrder', String(n.created)); } catch (e) { }
    if (!alertWanted() || !alertOn()) return; buzz();
    var msg = n.name + ' (' + n.code + '), ' + n.tests + ' test' + (n.tests === 1 ? '' : 's') + ', created by ' + n.by;
    try { if (window.Notification && Notification.permission === 'granted') { var nt = new Notification('New order', { body: msg, icon: 'icon.png', tag: 'trin-order', renotify: true }); nt.onclick = function () { window.focus(); go('orders'); nt.close(); }; } } catch (e) { }
    toast('New order: ' + msg);
  }
  function alertBtn() {
    var h = $('#topact'); if (!h || !alertWanted()) return; var b = $('#alertbtn'); if (b) b.remove();
    function label() { return alertOn() && window.Notification && Notification.permission === 'granted' ? 'Order alerts: ON' : (alertOn() ? 'Turn on order alerts' : 'Order alerts: OFF'); }
    b = el('button', { type: 'button', id: 'alertbtn', class: 'btn sm ghost', text: label(), title: 'Buzzer and desktop notification when reception creates a new order' });
    b.onclick = function () {
      var on = alertOn() && window.Notification && Notification.permission === 'granted';
      if (on) { try { localStorage.setItem(ALERT_KEY, 'off'); } catch (e) { } b.textContent = label(); toast('Order alerts turned off'); return; }
      try { localStorage.setItem(ALERT_KEY, 'on'); } catch (e) { }
      buzz(); if (!window.Notification) { toast('This browser does not support desktop notifications. The buzzer will still sound.'); b.textContent = 'Order alerts: ON (sound only)'; return; }
      Notification.requestPermission().then(function () { b.textContent = label(); toast(Notification.permission === 'granted' ? 'Order alerts are on' : 'Allow notifications in the browser to get desktop alerts. The buzzer will still sound.'); });
    };
    h.appendChild(b);
  }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  LAB.refreshDash = refreshDash;
  function closeNav() { $('#side').classList.remove('open'); $('#scrim').hidden = true; $('#burger').setAttribute('aria-expanded', 'false'); }

  function go(view, arg) { var h = '#' + view + (arg != null && arg !== '' ? '/' + encodeURIComponent(arg) : ''); if (location.hash === h) route(); else location.hash = h; }
  LAB.go = go;
  var cleanup = null;
  LAB.onLeave = function (f) { cleanup = f; };
  function route() {
    if (!ME) return;
    if (cleanup) { try { cleanup(); } catch (e) { } cleanup = null; }
    var parts = location.hash.replace(/^#/, '').split('/'), view = parts[0] || 'dash', arg = parts[1] ? decodeURIComponent(parts[1]) : '';
    var nv = NAV.filter(function (n) { return n[0] === view; })[0];
    if (!LAB.views[view] || (nv && nv[2] && !can(nv[2]))) { view = can('view') ? 'dash' : (can('crm') ? 'crm' : 'acct'); arg = ''; }
    $$('#menu .nv').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-v') === (view === 'order' ? 'orders' : view)); });
    $('#vt').textContent = TITLES[view] || view; $('#topact').textContent = ''; alertBtn();
    var page = $('#page'); page.textContent = ''; page.appendChild(el('p', { class: 'empty', text: 'Loading...' }));
    var holder = el('div'); LAB.views[view](holder, arg, function () { page.textContent = ''; page.appendChild(holder); });
    document.title = (TITLES[view] || 'Lab') + ' | Trinetri Lab Console';
  }
  window.addEventListener('hashchange', route);
  /* datetime-local boxes <-> milliseconds */
  LAB.toLocalInput = function (ms) { if (!ms) return ''; var d = new Date(Number(ms)), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  LAB.fromLocalInput = function (v) { if (!v) return ''; var t = new Date(v).getTime(); return isNaN(t) ? '' : t; };
  LAB.fail = function (page, e) { page.textContent = ''; page.appendChild(el('div', 'card', [el('p', { class: 'msg err', text: e.message || 'Something went wrong.' })])); };

  function boot(msg) {
    var nosrv = $('#nosrv'), fl = $('#fl'), fs = $('#fs'); fl.hidden = fs.hidden = true; nosrv.hidden = true;
    if (!BASE) { nosrv.hidden = false; return; }
    var saved = tok();
    function toLogin(needsSetup) { fl.hidden = needsSetup; fs.hidden = !needsSetup; if (msg) say($('#lmsg'), msg, 'err'); }
    if (saved && !msg) {
      TOKEN = saved; api('GET', '/staff/me', undefined, { quiet: true }).then(function (r) { showApp(r.staff, saved); }).catch(function () { TOKEN = ''; tok(null); boot(); }); return;
    }
    api('GET', '/staff/status').then(function (r) { toLogin(r.needsSetup); }).catch(function (e) { nosrv.hidden = false; nosrv.textContent = e.message; });
  }
  $('#fl').addEventListener('submit', function (e) {
    e.preventDefault(); var m = $('#lmsg'), u = $('#lu').value.trim(), p = $('#lp').value; if (!u || !p) return say(m, 'Enter your username and password.', 'err');
    say(m, 'Logging in...', 'info'); api('POST', '/staff/login', { username: u, password: p }, { quiet: true }).then(function (r) { $('#lp').value = ''; say(m, '', ''); showApp(r.staff, r.token); }).catch(function (er) { say(m, er.message, 'err'); });
  });
  $('#fs').addEventListener('submit', function (e) {
    e.preventDefault(); var m = $('#smsg');
    api('POST', '/staff/setup', { name: $('#sn').value, title: $('#st').value, username: $('#su').value, password: $('#sp').value, setup_code: $('#sc').value }, { quiet: true })
      .then(function (r) { $('#sp').value = $('#sc').value = ''; showApp(r.staff, r.token); }).catch(function (er) { say(m, er.message, 'err'); });
  });
  $('#out').addEventListener('click', function () { logout(); });
  $('#burger').addEventListener('click', function () { var o = $('#side').classList.toggle('open'); $('#scrim').hidden = !o; $('#burger').setAttribute('aria-expanded', String(o)); });
  $('#scrim').addEventListener('click', closeNav);

  /* ---------- dashboard ---------- */
  function kpi(val, label, sub, go2, warn) { return el('button', { type: 'button', class: 'kpi' + (warn ? ' warn' : ''), onclick: go2 || null }, [el('b', { text: val }), el('span', { text: label }), sub ? el('small', { text: sub }) : null]); }
  LAB.views.dash = function (page, _a, done) {
    api('GET', '/staff/dashboard?since=' + dayStart(0) + '&tz=' + (-new Date().getTimezoneOffset())).then(function (d) {
      DASH = d; var p = d.pipeline;
      page.appendChild(el('h2', { text: 'Today' }));
      page.appendChild(el('div', 'grid4', [kpi(String(d.today.orders), 'Orders today', null, function () { go('orders'); }), kpi(inr(d.today.billed), 'Billed today'), kpi(inr(d.today.paid), 'Collected today'),
        kpi(inr(d.dues.amount), 'Pending dues', d.dues.orders + ' orders', function () { go('orders', '?due'); }, d.dues.orders > 0)]));
      page.appendChild(el('h2', { text: 'Work in progress' }));
      var g = el('div', 'grid4');
      [['booked', 'Waiting for sample', p.booked], ['collected', 'Sample collected', p.collected], ['processing', 'Testing in progress', p.processing], ['completed', 'Report sent', p.completed || 0]].forEach(function (x) { g.appendChild(kpi(String(x[2]), x[1], null, function () { go('orders', '?s=' + x[0]); }, false)); });
      page.appendChild(g);
      if (can('inbox') || can('stock')) {
        page.appendChild(el('h2', { text: 'Needs attention' })); var g2 = el('div', 'grid4');
        if (can('inbox')) { g2.appendChild(kpi(String(d.inbox.tickets), 'Open tickets', null, function () { go('inbox'); }, d.inbox.tickets > 0)); g2.appendChild(kpi(String(d.inbox.chats), 'Unread chats', null, function () { go('inbox'); }, d.inbox.chats > 0)); g2.appendChild(kpi(String(d.inbox.members), 'Membership requests', null, function () { go('inbox'); }, d.inbox.members > 0)); }
        if (can('office')) g2.appendChild(kpi(String(d.bookings || 0), 'New website bookings', null, function () { go('bookings'); }, (d.bookings || 0) > 0));
        if (can('stock')) g2.appendChild(kpi(String(d.stock.low), 'Low stock items', null, function () { go('stock'); }, d.stock.low > 0));
        page.appendChild(g2);
      }
      return api('GET', '/staff/orders?limit=8').then(function (r) {
        var c = el('section', 'card', [el('h2', { text: 'Latest orders' })]); c.appendChild(ordersTable(r.orders)); page.appendChild(c); done();
      });
    }).catch(function (e) { LAB.fail($('#page'), e); });
  };

  /* ---------- orders list ---------- */
  function resBadge(o) { return o.res_status === 'approved' ? el('span', 'tag', 'Report sent') : null; }
  function delOrder(o) {
    L_confirm('Delete order ' + o.code + ' (' + o.name + ', ' + inr(o.amount) + ', paid ' + inr(o.paid) + ')? The order, its sample vials, payments and report are removed for good. This cannot be undone.', 'Delete order', function () {
      return api('POST', '/staff/orders/' + encodeURIComponent(o.code) + '/delete', {}).then(function () { toast('Order ' + o.code + ' deleted'); if (/^#order\//.test(location.hash)) go('orders'); else route(); }).catch(function (e) { toast(e.message); });
    });
  }
  function L_confirm(msg, okText, fn) { modal('Please confirm', el('p', { text: msg }), [{ text: 'Cancel', cls: 'ghost' }, { text: okText, cls: 'danger', fn: fn }]); }
  LAB.delOrder = delOrder; LAB.confirmDo = L_confirm;
  LAB.ORDER_TYPES = ['TDC', 'L2L', 'AHS', 'PDC', 'SHL', 'SSC'];
  /* L2L partner labs: loaded once, then shown in a type-to-search box that appears only when the order type is L2L */
  LAB.labs = null;
  LAB.loadLabs = function (force) {
    if (LAB.labs && !force) return Promise.resolve(LAB.labs);
    return LAB.api('GET', '/staff/l2l-labs', undefined, { quiet: true }).then(function (r) { LAB.labsAll = r.labs || []; LAB.labs = LAB.labsAll.filter(function (x) { return x.active; }); return LAB.labs; }, function () { LAB.labs = []; return LAB.labs; });
  };
  LAB.l2lPick = function (code) {
    var id = 'l2lx' + Math.random().toString(36).slice(2, 7), inp = LAB.el('input', { type: 'text', placeholder: 'Type the lab name or code to search', autocomplete: 'off' }), dl = LAB.el('datalist', { id: id }), info = LAB.el('div', 'note'), by = {};
    inp.setAttribute('list', id);
    function label(x) { return x.name + ' (' + x.code + ')'; }
    function cur() { var v = inp.value.trim().toLowerCase(); if (!v) return null; return by[v] || null; }
    function show() { var l = cur(); info.textContent = l ? [l.place, l.key_person, l.phone, l.pay_mode ? 'Pays ' + l.pay_mode.toLowerCase() : ''].filter(Boolean).join(' · ') : (inp.value.trim() ? 'Pick a lab from the list that appears as you type.' : ''); }
    inp.addEventListener('input', show); inp.addEventListener('change', show);
    LAB.loadLabs().then(function (labs) {
      var pool = labs.slice(); if (code && !pool.some(function (x) { return x.code === code; })) { var old = (LAB.labsAll || []).filter(function (x) { return x.code === code; })[0]; if (old) pool.push(old); }
      pool.forEach(function (x) { by[label(x).toLowerCase()] = x; by[x.code.toLowerCase()] = x; dl.appendChild(LAB.el('option', { value: label(x) })); });
      if (code && by[code.toLowerCase()]) inp.value = label(by[code.toLowerCase()]); show();
      if (!labs.length) info.textContent = 'No labs in the L2L list yet. Ask the admin to add them on the L2L labs page.';
    });
    return { node: LAB.el('div', null, [inp, dl, info]), get: function () { var l = cur(); return l ? l.code : ''; }, focus: function () { inp.focus(); } };
  };
  function ordersTable(list) {
    if (!list.length) return el('p', { class: 'empty', text: 'No orders found.' });
    var tb = el('tbody'), act = can('billing') || can('delete_orders');
    list.forEach(function (o) {
      var cells = [
        el('td', null, [el('b', { text: o.code }), o.order_type ? el('span', { class: 'badge', style: 'margin-left:6px', text: o.order_type }) : null, o.l2l_name ? el('div', { class: 'upd', text: 'Lab: ' + o.l2l_name }) : null, el('div', { class: 'upd', text: fdt(o.created) })]),
        el('td', null, [el('div', { text: o.name }), el('div', { class: 'upd', text: o.mobile + (o.age != null ? ' · ' + LAB.ageTxt(o) + (o.sex ? ' ' + o.sex : '') : '') })]),
        el('td', { class: 'hide-s', title: o.tests.map(function (t) { var i = LAB.incOf(t); return t.name + (i ? ' (' + i.join(', ') + ')' : ''); }).join('\n') }, o.tests.map(function (t) { return t.name; }).join(', ').slice(0, 70)),
        el('td', 'num', [el('div', { text: inr(o.amount) }), o.due > 0 ? el('div', { class: 'upd', style: 'color:#b3261e', text: 'Due ' + inr(o.due) }) : el('div', { class: 'upd', text: 'Paid' })]),
        el('td', null, [badge(o.status), ' ', resBadge(o)])];
      if (act) cells.push(el('td', { class: 'acts', style: 'white-space:nowrap', onclick: function (e) { e.stopPropagation(); } }, [
        can('billing') ? el('button', { type: 'button', class: 'btn sm ghost', text: 'Edit', onclick: function (e) { e.stopPropagation(); editModal(o); } }) : null, ' ',
        can('delete_orders') ? el('button', { type: 'button', class: 'btn sm danger', text: 'Delete', onclick: function (e) { e.stopPropagation(); delOrder(o); } }) : null]));
      tb.appendChild(el('tr', { class: 'click', tabindex: 0, onclick: function () { go('order', o.code); }, onkeydown: function (e) { if (e.target === this && e.key === 'Enter') go('order', o.code); } }, cells));
    });
    var heads = [el('th', { text: 'Order' }), el('th', { text: 'Patient' }), el('th', { class: 'hide-s', text: 'Tests' }), el('th', { class: 'num', text: 'Amount' }), el('th', { text: 'Status' })]; if (act) heads.push(el('th', { text: '' }));
    return el('div', 'tbl-wrap', [el('table', 'tbl', [el('thead', null, el('tr', null, heads)), tb])]);
  }
  LAB.ordersTable = ordersTable;
  LAB.views.orders = function (page, arg, done) {
    var st = { q: '', s: '', due: false, range: '', off: 0, t: '' }, m = /^\?(.*)$/.exec(arg || '');
    if (m) { if (m[1] === 'due') st.due = true; else { var mm = /^s=(\w+)$/.exec(m[1]); if (mm) st.s = mm[1]; var qq = /^q=(\d+)$/.exec(m[1]); if (qq) st.q = qq[1]; } }
    var q = el('input', { type: 'search', placeholder: 'Order ID, name or mobile', value: st.q });
    var s = el('select', null, [['', 'All statuses'], ['booked', 'Booked'], ['collected', 'Sample collected'], ['processing', 'In progress'], ['completed', 'Completed']].map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === st.s }); }));
    var r = el('select', null, [['', 'Any date'], ['0', 'Today'], ['-6', 'Last 7 days'], ['-29', 'Last 30 days']].map(function (o) { return el('option', { value: o[0], text: o[1] }); }));
    var ty = el('select', null, [['', 'All types']].concat(LAB.ORDER_TYPES.map(function (x) { return [x, x]; })).map(function (o) { return el('option', { value: o[0], text: o[1] }); })); ty.addEventListener('change', function () { st.t = ty.value; st.off = 0; load(); });
    var d = el('input', { type: 'checkbox', checked: st.due, style: 'width:auto' });
    var body = el('div'), pager = el('div', 'row');
    function load() {
      var u = '/staff/orders?limit=25&offset=' + st.off + (st.q ? '&q=' + encodeURIComponent(st.q) : '') + (st.s ? '&status=' + st.s : '') + (st.due ? '&due=1' : '') + (st.t ? '&type=' + st.t : '') + (st.range !== '' ? '&from=' + dayStart(Number(st.range)) : '');
      api('GET', u).then(function (x) {
        body.textContent = ''; body.appendChild(ordersTable(x.orders)); pager.textContent = '';
        pager.appendChild(el('span', { class: 'upd', text: x.total + ' orders' }));
        if (st.off > 0) pager.appendChild(el('button', { type: 'button', class: 'btn sm ghost', text: 'Previous', onclick: function () { st.off = Math.max(0, st.off - 25); load(); } }));
        if (st.off + 25 < x.total) pager.appendChild(el('button', { type: 'button', class: 'btn sm ghost', text: 'Next', onclick: function () { st.off += 25; load(); } }));
        done();
      }).catch(function (e) { LAB.fail($('#page'), e); });
    }
    var t; q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { st.q = q.value.trim(); st.off = 0; load(); }, 300); });
    s.addEventListener('change', function () { st.s = s.value; st.off = 0; load(); }); r.addEventListener('change', function () { st.range = r.value; st.off = 0; load(); });
    d.addEventListener('change', function () { st.due = d.checked; st.off = 0; load(); });
    page.appendChild(el('div', 'card', [el('div', 'filters', [fld('Search', q), fld('Status', s), fld('Date', r), fld('Order type', ty), el('label', 'row note', [d, ' Only with dues'])]), body, pager]));
    load();
  };

  /* ---------- receipt + whatsapp ---------- */
  var SITE = function () { return new URL('customer.html', location.href).href; };
  LAB.receipt = function (o, pin) {
    var box = $('#rcpt'); box.textContent = '';
    var rows = o.tests.map(function (t) { return el('tr', null, [el('td', null, [window.TVIAL && TVIAL.node(t.name, 30), ' ' + t.name, LAB.incNode(t)]), el('td', { class: 'r', text: inr(t.price) })]); });
    add(box, [el('h1', { text: 'TRINETRI DIAGNOSTICS' }), el('div', { text: 'K C Rani Road, 3rd Cross Rd, Gadag, Karnataka 582101' }), el('div', { text: 'Phone / WhatsApp: +91 91873 15972' }), el('hr'),
      el('table', null, [el('tr', null, [el('td', { text: 'Order ID' }), el('td', { class: 'r', text: o.code })]), el('tr', null, [el('td', { text: 'Date' }), el('td', { class: 'r', text: fdt(o.created) })]),
        el('tr', null, [el('td', { text: 'Patient' }), el('td', { class: 'r', text: o.name + (o.age != null ? ', ' + LAB.ageTxt(o) + (o.sex ? ' ' + o.sex : '') : '') })]), el('tr', null, [el('td', { text: 'Mobile' }), el('td', { class: 'r', text: o.mobile })]),
        o.order_type ? el('tr', null, [el('td', { text: 'Order type' }), el('td', { class: 'r', text: o.order_type + (o.l2l_name ? ' - ' + o.l2l_name : '') })]) : null,
        o.ref_doctor ? el('tr', null, [el('td', { text: 'Referred by' }), el('td', { class: 'r', text: o.ref_doctor + (o.ref_doc_mobile ? ' (' + o.ref_doc_mobile + ')' : '') + ' · ' + (o.ref_type === 'family' ? 'Doctor family' : 'TDC') })]) : null]), el('hr'),
      el('table', null, rows), el('hr'),
      el('table', null, [el('tr', null, [el('td', { text: 'Sub total' }), el('td', { class: 'r', text: inr(o.subtotal) })]), o.discount ? el('tr', null, [el('td', { text: 'Discount' }), el('td', { class: 'r', text: '- ' + inr(o.discount) })]) : null,
        el('tr', null, [el('td', null, el('b', { text: 'Total' })), el('td', { class: 'r' }, el('b', { text: inr(o.amount) }))]), el('tr', null, [el('td', { text: 'Paid' + (o.pay_mode ? ' (' + o.pay_mode + ')' : '') }), el('td', { class: 'r', text: inr(o.paid) })]),
        el('tr', null, [el('td', null, el('b', { text: 'Balance due' })), el('td', { class: 'r' }, el('b', { text: inr(o.due) }))])]), el('hr'),
      pin ? el('div', null, [el('div', { text: 'Report PIN (keep it private):' }), el('div', { class: 'pin', text: pin })]) : el('div', { text: 'Ask the lab for your report PIN.' }),
      el('div', { text: 'View live status and download reports: ' + SITE() }), el('div', { text: 'Login with your mobile number, then add this Order ID and PIN.' }), el('hr'), el('div', { text: 'Thank you. Get well soon.' })]);
    window.print();
  };
  LAB.waLink = function (o, pin) {
    var msg = 'Hello ' + o.name + ', your Trinetri Diagnostics order ' + o.code + ' is registered (total ' + inr(o.amount) + (o.due > 0 ? ', balance due ' + inr(o.due) : ', paid') + ').\nTrack the sample and download your report: ' + SITE() + '\nOrder ID: ' + o.code + (pin ? '\nReport PIN: ' + pin : '') + '\nLogin with this mobile number, then add the Order ID and PIN.';
    return 'https://wa.me/91' + o.mobile + '?text=' + encodeURIComponent(msg);
  };

  /* ---------- order detail ---------- */
  function editModal(o) {
    var n = el('input', { value: o.name }), mb = el('input', { value: o.mobile, inputmode: 'tel' }), ag = el('input', { type: 'number', min: 0, value: o.age == null ? '' : o.age }), agF = LAB.ageField(ag, o.age_unit), sx = el('select', null, [['', 'Sex'], ['M', 'Male'], ['F', 'Female'], ['O', 'Other']].map(function (x) { return el('option', { value: x[0], text: x[1], selected: x[0] === (o.sex || '') }); }));
    var dcp = window.docPicker(LAB, o.ref_doctor || '', o.ref_doc_mobile || '', o.ref_type), kd = el('select', null, [['walk-in', 'Walk-in'], ['home', 'Home collection']].map(function (x) { return el('option', { value: x[0], text: x[1], selected: x[0] === o.kind }); })), nt = el('textarea', { text: o.notes || '' }), ot = el('select', null, LAB.ORDER_TYPES.map(function (x) { return el('option', { value: x, text: x, selected: x === (o.order_type || 'TDC') }); })); nt.value = o.notes || '';
    var lp = LAB.l2lPick(o.l2l_code || ''), lpF = fld('Select lab', lp.node, 'full'); function labShow() { lpF.hidden = ot.value !== 'L2L'; } ot.addEventListener('change', function () { labShow(); if (ot.value === 'L2L') lp.focus(); }); labShow();
    var ms = el('span', 'msg');
    var ad = el('textarea', { placeholder: 'Full address with landmark' }); ad.value = o.addr || ''; var vt = el('input', { type: 'datetime-local' }); vt.value = LAB.toLocalInput(o.slot_at);
    var adF = fld('Home collection address', ad, 'full'), vtF = fld('Visit date and time', vt, 'full'); function homeShow() { adF.hidden = vtF.hidden = kd.value !== 'home'; } kd.addEventListener('change', homeShow); homeShow();
    modal('Edit patient details', el('div', 'form2', [fld('Name', n, 'full'), fld('Mobile', mb), fld('Age', agF.node), fld('Sex', sx), fld('Order type', ot), lpF, fld('Collection', kd), adF, vtF, fld('Referred by', dcp.node, 'full'), fld('Notes', nt, 'full'), ms]), [{ text: 'Cancel', cls: 'ghost' }, {
      text: 'Save', keep: true, fn: function (close) {
        if (ot.value === 'L2L' && !lp.get() && !o.l2l_code) return say(ms, 'Select the lab for this L2L order.', 'err');
        api('POST', '/staff/orders/' + encodeURIComponent(o.code) + '/update', { name: n.value, mobile: mb.value, age: ag.value, age_unit: agF.unit(), sex: sx.value, ref_doctor: dcp.get().name, ref_doc_mobile: dcp.get().mobile, ref_type: dcp.get().type, order_type: ot.value, l2l_code: ot.value === 'L2L' ? lp.get() : '', kind: kd.value, notes: nt.value, address: kd.value === 'home' ? ad.value : '', slot: kd.value === 'home' ? LAB.fromLocalInput(vt.value) : '' }).then(function () { close(); toast('Saved'); route(); }).catch(function (e) { say(ms, e.message, 'err'); });
      }
    }]);
  }
  LAB.editOrder = editModal;

  var STEPS = ['booked', 'collected', 'processing', 'completed'];
  LAB.views.order = function (page, code, done) {
    function load() {
      api('GET', '/staff/orders/' + encodeURIComponent(code)).then(function (r) { page.textContent = ''; render(r.order); done(); }).catch(function (e) { LAB.fail($('#page'), e); });
    }
    function render(o) {
      LAB.cur = o;
      var tools = el('div', 'row');
      tools.appendChild(el('button', { type: 'button', class: 'btn sm ghost', text: 'Print receipt', onclick: function () { LAB.receipt(o, null); } }));
      if (can('billing') && o.kind === 'home') tools.appendChild(el('button', { type: 'button', class: 'btn sm ghost', text: o.kind === 'home' ? 'New PIN (auto-sent on WhatsApp)' : 'New PIN', onclick: function () { api('POST', '/staff/orders/' + encodeURIComponent(o.code) + '/pin').then(function (r) { pinModal(r.order, r.pin, r.pin_sent, r.pin_error); }).catch(function (e) { toast(e.message); }); } }));
      tools.appendChild(el('a', { class: 'btn sm ghost', href: 'https://wa.me/91' + o.mobile, target: '_blank', rel: 'noopener', text: 'WhatsApp patient' }));
      if (can('billing')) tools.appendChild(el('button', { type: 'button', class: 'btn sm ghost', text: 'Edit patient details', onclick: function () { editModal(o); } }));
      if (can('delete_orders')) tools.appendChild(el('button', { type: 'button', class: 'btn sm danger', text: 'Delete order', onclick: function () { delOrder(o); } }));
      if (can('edit_tests')) tools.appendChild(el('button', { type: 'button', class: 'btn sm', text: 'Add / edit tests', onclick: function () { testsModal(o); } }));
      page.appendChild(el('div', 'card', [el('div', 'row', [el('h2', { text: o.code, style: 'margin:0' }), badge(o.status), resBadge(o)]),
        el('p', null, [el('b', { text: o.name }), ' · ' + o.mobile + (o.age != null ? ' · ' + LAB.ageTxt(o, true) : '') + (o.sex ? ' · ' + ({ M: 'Male', F: 'Female', O: 'Other' }[o.sex]) : '') + (o.order_type ? ' · Type: ' + o.order_type + (o.l2l_name ? ' (' + o.l2l_name + ')' : '') : '') + (o.ref_doctor ? ' · Ref: ' + o.ref_doctor : '') + ' · ' + (o.kind === 'home' ? 'Home collection' : 'Walk-in')]),
        el('p', { class: 'upd', text: 'Created ' + fdt(o.created) + (o.created_by ? ' by ' + o.created_by : '') + (o.notes ? ' · Note: ' + o.notes : '') }), tools]));
      if (o.kind === 'home' && LAB.homeCard) page.appendChild(LAB.homeCard(o));
      /* package contents: every staff role that can open the order sees what each booked package includes */
      var pk = o.tests.filter(function (t) { return LAB.incOf(t); });
      if (pk.length) page.appendChild(el('section', 'card', [el('h2', { text: 'Tests included in the package' })].concat(pk.map(function (t) {
        return el('div', null, [el('h3', { class: 'rd-h', text: t.name, style: 'margin:8px 0 4px' }), el('ul', 'pkul', LAB.incOf(t).map(function (x) { return el('li', { text: x }); }))]); }))));

      /* progress */
      var idx = STEPS.indexOf(o.status), trk = el('div', 'trk');
      STEPS.forEach(function (k, i) { var cls = i < idx || (i === idx && o.status === 'completed') ? 'done' : i === idx ? 'now' : 'todo'; trk.appendChild(el('div', 'tstep ' + cls, [el('i', { text: cls === 'done' ? '✓' : String(i + 1) }), el('div', null, [el('b', { text: STLAB[k] }), el('small', { text: o.times && o.times[k] ? fdt(o.times[k]) : '-' })])])); });
      var pc = el('section', 'card', [el('h2', { text: 'Sample progress (customers see this live)' }), trk]);
      if (can('status') && o.status !== 'completed') {
        var homeWait = o.kind === 'home' && o.status === 'booked' && o.ph_status !== 'collected';
        var r = el('div', 'row'); if (homeWait) r.appendChild(el('span', { class: 'upd', text: 'Home visit: the phlebotomist marks "Sample collected" in their app' + (o.ph_id ? '.' : ' once a phlebotomist is assigned (see Home visit below).') }));
        else if (o.status === 'booked') r.appendChild(el('button', { type: 'button', class: 'btn sm', text: 'Mark sample collected', onclick: function () { setStatus('collected'); } }));
        if (o.status !== 'processing' && !homeWait) r.appendChild(el('button', { type: 'button', class: 'btn sm', text: 'Mark in progress', onclick: function () { setStatus('processing'); } }));
        r.appendChild(el('span', { class: 'upd', text: 'Completed is set automatically when the report is sent.' })); pc.appendChild(r);
      }
      page.appendChild(pc);
      function setStatus(s) { api('POST', '/staff/orders/' + encodeURIComponent(o.code) + '/status', { status: s }).then(function () { toast('Updated'); LAB.refreshDash(); route(); }).catch(function (e) { toast(e.message); }); }

      /* billing */
      var trs = o.tests.map(function (t) { return el('tr', null, [el('td', null, [window.TVIAL && TVIAL.node(t.name, 30), ' ' + t.name, LAB.incNode(t)]), el('td', 'num', inr(t.price))]); });
      var bc = el('section', 'card', [el('h2', { text: 'Billing' }), el('div', 'tbl-wrap', el('table', 'tbl', el('tbody', null, trs))),
        el('div', 'sum', [el('span', { text: 'Sub total' }), el('b', { text: inr(o.subtotal) }), el('span', 'gt', 'Total'), el('b', { class: 'gt', text: inr(o.amount) }), o.discount ? el('span', { text: 'Discount (already taken off the total)' }) : null, o.discount ? el('b', { text: '- ' + inr(o.discount) }) : null,
          el('span', { text: 'Paid' + (o.pay_mode ? ' (' + o.pay_mode + ')' : '') }), el('b', { text: inr(o.paid) }), el('span', { text: 'Balance due' }), el('b', { style: o.due > 0 ? 'color:#b3261e' : '', text: inr(o.due) })])]);
      if (can('billing') || can('discount')) {
        var maxD = Math.max(0, o.subtotal - o.paid), dA = el('input', { type: 'number', min: 0, max: maxD, value: o.discount || 0 }), dMs = el('span', 'msg');
        function saveDisc(v) { api('POST', '/staff/orders/' + encodeURIComponent(o.code) + '/discount', { discount: v }).then(function () { toast(v ? 'Discount applied' : 'Discount removed'); LAB.refreshDash(); route(); }).catch(function (e) { say(dMs, e.message, 'err'); }); }
        bc.appendChild(el('div', null, [el('h3', { class: 'rd-h', text: 'Discount', style: 'margin:14px 0 6px' }), el('div', 'filters', [fld('Discount amount (₹)', dA),
          el('button', { type: 'button', class: 'btn sm', text: o.discount ? 'Update discount' : 'Apply discount', onclick: function () { var v = Math.max(0, Math.round(Number(dA.value) || 0)); if (v > maxD) return say(dMs, 'Maximum discount is ' + inr(maxD) + (o.paid ? ' because ' + inr(o.paid) + ' is already paid.' : '.'), 'err'); saveDisc(v); } }),
          o.discount ? el('button', { type: 'button', class: 'btn sm ghost', text: 'Remove discount', onclick: function () { saveDisc(0); } }) : null]), dMs]));
      }
      if (can('collect') && o.due > 0) {
        var amt = el('input', { type: 'number', min: 1, max: o.due, value: o.due }), mode = el('select', null, ['cash', 'upi', 'card'].map(function (x) { return el('option', { value: x, text: x.toUpperCase() }); }));
        bc.appendChild(el('div', 'filters', [fld('Amount received', amt), fld('Mode', mode), el('button', { type: 'button', class: 'btn sm', text: 'Collect payment', onclick: function () { api('POST', '/staff/orders/' + encodeURIComponent(o.code) + '/payment', { amount: Number(amt.value), mode: mode.value }).then(function () { toast('Payment recorded'); LAB.refreshDash(); route(); }).catch(function (e) { toast(e.message); }); } })]));
      }
      if (o.paid > 0) bc.appendChild(el('div', 'filters', [
        el('button', { type: 'button', class: 'btn sm ghost', text: 'Download invoice', onclick: function () { api('GET', '/staff/orders/' + encodeURIComponent(o.code) + '/invoice', undefined, { blob: true }).then(function (b) { window.open(URL.createObjectURL(b), '_blank'); }).catch(function (e) { toast(e.message); }); } })
      ]));
      page.appendChild(bc);

      if (o.kind === 'home' && o.ph_status) page.appendChild(vialCard(o));
      /* report + results */
      page.appendChild(resultsCard(o));
    }
    function pinModal(o, pin, sent, perr) {
      modal('New report PIN', el('div', null, [el('p', { text: (o.kind !== 'home' ? 'Give this PIN to ' + o.name + '. ' : sent ? 'The new PIN has been sent to ' + o.name + ' on WhatsApp. ' : 'It could NOT be sent on WhatsApp. ' + (perr || '') + ' Give this PIN to ' + o.name + '. ') + 'The old PIN stops working. It will not be shown again.' }), el('div', { class: 'pin', text: pin })]), [
        { text: 'Print receipt', cls: 'ghost', keep: true, fn: function () { LAB.receipt(o, pin); } }].concat(o.kind === 'home' ? [] : [{ text: 'Send on WhatsApp', keep: true, fn: function () { window.open(LAB.waLink(o, pin), '_blank'); } }]).concat([{ text: 'Done', cls: 'ghost' }]));
    }
    function testsModal(o) {
      var rm = {}, add = [], q = el('input', { type: 'search', placeholder: 'Search tests or packages to add', autocomplete: 'off' }), res = el('div'), cur = el('div'), tot = el('p', 'note'), ms = el('span', 'msg');
      function sum() { var t = 0; (o.tests || []).forEach(function (x, i) { if (!rm[i]) t += x.price; }); add.forEach(function (x) { t += x.price; }); return t; }
      function draw() {
        cur.textContent = '';
        (o.tests || []).forEach(function (t, i) { if (rm[i]) return; cur.appendChild(el('div', 'row', [el('span', null, [t.name, LAB.incNode(t)]), el('b', { text: inr(t.price) }), el('button', { type: 'button', class: 'btn sm ghost', text: 'Remove', onclick: function () { rm[i] = 1; draw(); } })])); });
        add.forEach(function (t, i) { cur.appendChild(el('div', 'row', [el('span', { text: t.name + '  (new)' }), el('b', { text: inr(t.price) }), el('button', { type: 'button', class: 'btn sm ghost', text: 'Remove', onclick: function () { add.splice(i, 1); draw(); } })])); });
        var sub = sum(), disc = Math.min(o.discount || 0, sub); tot.textContent = 'Total after changes: ' + inr(sub - disc) + (disc ? ' (discount ' + inr(disc) + ' kept)' : '') + '. Already paid: ' + inr(o.paid || 0) + '.';
      }
      function find() {
        res.textContent = ''; var terms = q.value.toLowerCase().split(/\s+/).filter(Boolean); if (!terms.length) return; var n = 0, have = {}; (o.tests || []).forEach(function (t, i) { if (!rm[i] && t.key) have[t.key] = 1; }); add.forEach(function (t) { have[t.key] = 1; });
        (LAB.catalog || []).forEach(function (t) { if (n >= 20 || have[t.key] || !terms.every(function (w) { return (t.name + ' ' + t.key).toLowerCase().indexOf(w) >= 0; })) return; n++;
          res.appendChild(el('button', { type: 'button', class: 'btn sm ghost', style: 'display:flex;justify-content:space-between;width:100%;margin:3px 0', onclick: function () { add.push(t); q.value = ''; res.textContent = ''; draw(); } }, [el('span', { text: t.name }), el('b', { text: inr(t.price) })])); });
        if (!n) res.appendChild(el('p', { class: 'note', text: 'No matching test.' }));
      }
      q.addEventListener('input', find); draw();
      modal('Add / edit tests - ' + o.code, el('div', null, [el('p', { class: 'note', text: 'Remove a test, or search and add a new one. Prices of added tests come from the price list.' }), o.res_status === 'approved' ? el('p', { class: 'note', style: 'color:#b3261e', text: 'The report was already sent. After you save, enter the results for the changed tests and approve the report again. The old report stays available to the patient until then.' }) : null, cur, tot, fld('Add test', q, 'full'), res, ms]), [{ text: 'Cancel', cls: 'ghost' }, { text: 'Save changes', keep: true, fn: function (close) {
        var rr = []; Object.keys(rm).forEach(function (i) { rr.push(Number(i)); }); if (!rr.length && !add.length) { close(); return; } say(ms, 'Saving...', 'info');
        api('POST', '/staff/orders/' + encodeURIComponent(o.code) + '/tests', { remove: rr, add: add.map(function (t) { return t.key; }) }).then(function () { close(); toast('Tests updated'); load(); }).catch(function (e) { say(ms, e.message, 'err'); });
      } }]);
    }
    load();
  };

  /* ---------- results editor ---------- */
  var TPL = null;
  LAB.templates = function () { return TPL ? Promise.resolve(TPL) : api('GET', '/staff/templates').then(function (r) { TPL = r.templates; return TPL; }); };
  LAB.resetTemplates = function () { TPL = null; };
  /* A template is picked by its key, or by name. A match word is compared with the START of the test name (a word ending in "="
     must equal the whole name), so "Urine Albumin" never picks the "Albumin" template. */
  function normName(x) { return String(x).toUpperCase().replace(/\([^)]*\)/g, '').replace(/[^A-Z0-9]+/g, ' ').trim(); }
  function findTpl(t) {
    if (!TPL) return null; var up = String(t.name).toUpperCase().trim(), i, hit = null;
    for (i = 0; i < TPL.length; i++) if (t.key && TPL[i].key === t.key) return TPL[i];
    for (i = 0; i < TPL.length && !hit; i++) (TPL[i].match || []).forEach(function (w) {
      w = String(w).toUpperCase().trim(); if (hit || !w) return;
      if (w.slice(-1) === '=') { if (up === w.slice(0, -1).trim()) hit = TPL[i]; } else if (up.indexOf(w) === 0) hit = TPL[i];
    });
    for (i = 0; i < TPL.length && !hit; i++) if (normName(TPL[i].name) === normName(t.name)) hit = TPL[i];
    return hit;
  }
  function rowsFrom(tpl, sex) {
    return tpl.params.map(function (p) { var f = sex === 'F' && (p.flo != null || p.fhi != null); return { name: p.name, value: '', unit: p.unit || '', low: f ? p.flo : p.low, high: f ? p.fhi : p.high, ref: p.ref || '', flag: '' }; });
  }
  function calcFlag(r) {
    var v = String(r.value).trim(); if (v === '') return ''; var n = Number(v.replace(/,/g, '').replace(/^[<>]=?\s*/, ''));
    var lo = r.low === '' || r.low == null ? null : Number(r.low), hi = r.high === '' || r.high == null ? null : Number(r.high);
    if (!isNaN(n) && v.replace(/,/g, '').replace(/^[<>]=?\s*/, '') !== '' && (lo !== null || hi !== null)) return lo !== null && n < lo ? 'L' : (hi !== null && n > hi ? 'H' : '');
    return r.flag || '';
  }
  function resultsCard(o) {
    var card = el('section', 'card', [el('h2', { text: 'Lab report' })]), code = encodeURIComponent(o.code), previewUrl = null;
    if (o.res_status === 'approved' && o.hasReport) {
      card.appendChild(el('div', 'row', [el('span', 'badge2 b-completed', 'Report sent' + (o.approved_at ? ' on ' + fdt(o.approved_at) : '')),
        el('button', { type: 'button', class: 'btn sm', text: 'View report (PDF)', onclick: function () { openPdf('/staff/orders/' + code + '/report'); } }),
        el('button', { type: 'button', class: 'btn sm ghost', text: 'Send on WhatsApp', onclick: function () { LAB.notifyReport(o, true); } })].concat(o.ref_doctor ? [el('button', { type: 'button', class: 'btn sm ghost', text: o.doc_sent_at ? 'Resend to doctor' : 'Send to doctor', onclick: function () {
          api('POST', '/staff/orders/' + code + '/notify-doctor').then(function () { toast('Report sent to ' + o.ref_doctor + ' on WhatsApp.'); }, function (e) { toast(e.message); }); } })] : [])));
      if (o.ref_doctor) card.appendChild(el('p', { class: 'note', text: o.doc_sent_at ? 'Sent to ' + o.ref_doctor + ' on ' + fdt(o.doc_sent_at) + '.' : 'Referring doctor: ' + o.ref_doctor + ' (sent automatically when the report is approved, if a mobile number is saved).' }));
      card.appendChild(el('p', { class: 'note', text: 'The customer can see and download this report in their account (Order ID with the PIN, or automatically when they log in with this mobile number).' }));
    }
    if (!can('results')) { if (!o.hasReport) card.appendChild(el('p', { class: 'note', text: 'No report yet.' })); return card; }
    var file = el('input', { type: 'file', accept: 'application/pdf,.pdf', multiple: true }), files = [], listBox = el('div', 'pdflist'), ms = el('span', 'msg'), srcBuf = null, busy = false;
    var pt = el('input', { type: 'checkbox', id: 'ptbox', style: 'width:auto', onchange: function () { if (srcBuf) preview(); } });
    var frame = el('iframe', { title: 'Report preview', style: 'width:100%;height:620px;border:1px solid #cfd8dc;border-radius:8px;background:#f4f6f7' });
    var prev = el('div', { hidden: true }), send = el('button', { type: 'button', class: 'btn', text: 'Send to customer' });
    function build() { return LAB.brandReport(o, srcBuf, { patient: pt.checked, at: Date.now() }); }
    function preview() {
      say(ms, 'Preparing preview...', 'info');
      build().then(function (bytes) { if (previewUrl) URL.revokeObjectURL(previewUrl); previewUrl = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); frame.src = previewUrl; say(ms, '', ''); }).catch(function (e) { say(ms, e.message, 'err'); });
    }
    function rebuild() {
      listBox.textContent = '';
      files.forEach(function (x, i) {
        listBox.appendChild(el('div', { class: 'row', style: 'gap:6px;align-items:center;margin:4px 0' }, [el('span', { class: 'note', style: 'flex:1', text: (i + 1) + '. ' + x.name + ' (' + Math.ceil(x.buf.byteLength / 1024) + ' KB)' }),
          el('button', { type: 'button', class: 'btn sm ghost', text: '\u2191', disabled: i === 0, onclick: function () { files.splice(i - 1, 0, files.splice(i, 1)[0]); rebuild(); } }),
          el('button', { type: 'button', class: 'btn sm ghost', text: '\u2193', disabled: i === files.length - 1, onclick: function () { files.splice(i + 1, 0, files.splice(i, 1)[0]); rebuild(); } }),
          el('button', { type: 'button', class: 'btn sm ghost', text: 'Remove', onclick: function () { files.splice(i, 1); rebuild(); } })]));
      });
      if (!files.length) { srcBuf = null; prev.hidden = true; say(ms, '', ''); return; }
      LAB.mergePdfs(files).then(function (m) {
        if (m.byteLength > 8 * 1024 * 1024) throw new Error('The merged PDFs are over 8 MB. Remove one or export smaller PDFs.');
        srcBuf = m; prev.hidden = false; preview();
      }).catch(function (e) { srcBuf = null; prev.hidden = true; say(ms, e.message, 'err'); });
    }
    file.addEventListener('change', function () {
      var fl = Array.prototype.slice.call(file.files || []); file.value = ''; if (!fl.length) return;
      for (var k = 0; k < fl.length; k++) {
        if (fl[k].size > 8 * 1024 * 1024) return say(ms, '"' + fl[k].name + '" is over 8 MB.', 'err');
        if (!/\.pdf$/i.test(fl[k].name) && fl[k].type !== 'application/pdf') return say(ms, 'Only PDF files can be uploaded.', 'err');
      }
      say(ms, 'Reading...', 'info');
      Promise.all(fl.map(function (f) { return f.arrayBuffer().then(function (ab) { return { name: f.name, buf: ab }; }); })).then(function (r) { files = files.concat(r); rebuild(); });
    });
    send.addEventListener('click', function () {
      if (busy || !srcBuf) return; busy = true; send.disabled = true; say(ms, 'Sending...', 'info');
      build().then(function (bytes) {
        if (bytes.length > 8 * 1024 * 1024) throw new Error('The finished report is over 8 MB. Export a smaller PDF from the lab software.');
        return api('PUT', '/staff/orders/' + code + '/upload?name=' + encodeURIComponent(o.code + '-report.pdf'), undefined, { raw: new Blob([bytes], { type: 'application/pdf' }) });
      }).then(function () { return LAB.notifyReport(o, false); }).then(function () { LAB.refreshDash(); route(); }).catch(function (e) { busy = false; send.disabled = false; say(ms, e.message, 'err'); });
    });
    card.appendChild(el('p', { class: 'note', text: o.hasReport ? 'To correct the report, choose a new PDF. It replaces the old one for the customer.' : 'Export the report from your lab software as a PDF and choose it here. The Trinetri letterhead is added automatically, then you send it to the customer.' }));
    card.appendChild(el('div', 'filters', [el('div', 'f', [el('label', { text: 'PDF report(s) from the lab software (max 8 MB each). Choose several to merge them into one report; pick again to add more.' }), file]), listBox]));
    add(prev, [el('p', { class: 'note', text: 'This is how the customer will receive it. The blank space at the top of your lab software PDF is removed automatically.' }),
      el('label', 'row note', [pt, ' Also print the patient details box from the order (tick this only if your lab software PDF does not already show them)']),
      frame, el('div', 'row', [send])]);
    card.appendChild(prev); card.appendChild(ms);
    return card;
  }
  /* Messages the customer on WhatsApp (AiSensy). Falls back to a wa.me chat if it is not set up and the lab pressed the button. */
  LAB.notifyReport = function (o, manual) {
    return api('POST', '/staff/orders/' + encodeURIComponent(o.code) + '/notify').then(function () { toast('Report sent. The customer was messaged on WhatsApp.'); }, function (e) {
      if (e.status === 503) { if (manual) window.open(LAB.reportWaLink(o), '_blank'); else toast('Report sent. It is in the customer account (WhatsApp sending is not set up yet).'); }
      else toast('Report sent, but WhatsApp failed: ' + e.message);
    });
  };
  LAB.reportWaLink = function (o) {
    var msg = 'Hello ' + o.name + ', your Trinetri Diagnostics report for order ' + o.code + ' is ready.\nDownload it here: ' + SITE() + '\nOrder ID: ' + o.code + '\nLogin with this mobile number, then add the Order ID and the PIN from your receipt.';
    return 'https://wa.me/91' + o.mobile + '?text=' + encodeURIComponent(msg);
  };

  boot();
})();
