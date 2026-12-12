/* Trinetri Diagnostics: Phlebo Team Lead app. A team lead manages all phlebotomists: team, visits (assign / reassign), attendance, leave, SOS. */
(function () {
  'use strict';
  var BASE = String((window.TRIN_PORTAL || {}).api || '').replace(/\/+$/, ''), TOKEN = '', ME = null, timer = null;
  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, a, kids) {
    var e = document.createElement(tag);
    if (typeof a === 'string') e.className = a; else if (a) Object.keys(a).forEach(function (k) {
      if (k === 'text') e.textContent = a[k]; else if (k === 'html') e.innerHTML = a[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), a[k]); else if (a[k] !== false && a[k] != null) e.setAttribute(k, a[k] === true ? '' : a[k]);
    });
    (kids || []).forEach(function (c) { if (c != null && c !== false) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }
  var ICON = {
    team: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-4 3.4-6 6.5-6s5.9 2 6.5 6M16 5a3.5 3.5 0 010 6.5M18 14c2 .6 3.3 2.5 3.5 6"/>',
    visits: '<path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
    att: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 9h18M9 15l2 2 4-4"/>',
    leave: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18M8 15h8"/>',
    quiz: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16l1.5 1.5L14 14"/>',
    sos: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17h.01"/>', add: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-4 3.4-6 6.5-6s5.9 2 6.5 6M19 8v6M16 11h6"/>',
    pw: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h.01M12 12h.01M17 12h.01"/>', out: '<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', home: '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>', call: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/>'
  };
  function svg(k, w) { return el('span', { html: '<svg viewBox="0 0 24 24" width="' + (w || 24) + '" height="' + (w || 24) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + '</svg>' }); }
  var toastT; function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }
  function say(n, t, c) { n.textContent = t; n.className = 'msg ' + (c || ''); }
  function api(method, path, body, opt) {
    opt = opt || {}; var h = {}; if (TOKEN) { h.Authorization = 'Bearer ' + TOKEN; h['X-Portal-Token'] = TOKEN; } var init = { method: method, headers: h };
    if (body !== undefined) { h['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    return fetch(BASE + path, init).then(function (r) {
      if (r.ok && opt.blob) return r.blob();
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { if (r.status === 401 && TOKEN && !opt.quiet) logout('Please log in again.'); var e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
        return j;
      });
    }, function () { throw new Error('No internet connection. Please try again.'); });
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function tm(d) { var h = d.getHours(), ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return p2(h) + ':' + p2(d.getMinutes()) + ' ' + ap; }
  function dt(ms) { var d = new Date(ms); return p2(d.getDate()) + ' ' + MON[d.getMonth()] + ', ' + tm(d); }
  function when(o) { return o.slot_at ? dt(o.slot_at) : 'Time not fixed'; }
  var STLAB = { assigned: 'ASSIGNED', accepted: 'ACCEPTED', started: 'STARTED', collected: 'COLLECTED' };
  function tok(v) { try { if (v === null) localStorage.removeItem('trin.tl.tok'); else if (v) localStorage.setItem('trin.tl.tok', v); else return localStorage.getItem('trin.tl.tok') || ''; } catch (e) { } return ''; }
  function logout(msg) { TOKEN = ''; ME = null; tok(null); clearInterval(timer); $('#app').hidden = true; $('#login').hidden = false; if (msg) say($('#lmsg'), msg, 'err'); }
  function header(title, back) {
    var h = $('#top'); h.textContent = '';
    if (!title) { h.appendChild(el('div', 'av', [(ME.name || '?').charAt(0).toUpperCase()])); h.appendChild(el('div', 'who', ['Team Lead,', el('br'), el('b', { text: ME.name })])); }
    else { h.appendChild(el('button', { type: 'button', 'aria-label': 'Back', onclick: function () { location.hash = back || '#home'; } }, [svg('back', 26)])); h.appendChild(el('h2', { text: title })); h.appendChild(el('button', { type: 'button', 'aria-label': 'Home', onclick: function () { location.hash = '#home'; } }, [svg('home', 26)])); }
  }
  function initials(n) { return String(n || '?').split(/\s+/).map(function (w) { return w.charAt(0); }).slice(0, 2).join('').toUpperCase(); }
  function loading(page) { page.appendChild(el('div', 'empty', ['Loading...'])); }
  function fail(page, e) { page.textContent = ''; page.appendChild(el('div', 'empty', [e.message])); }
  function dayStart(off) { var d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() + (off || 0) * 86400000; }

  /* data shared by the screens */
  function loadTeam() { return Promise.all([api('GET', '/staff/phlebotomists'), api('GET', '/staff/attendance')]).then(function (r) {
    var att = {}; r[1].rows.forEach(function (a) { att[a.staff_id] = a; });
    return r[0].phlebotomists.map(function (p) { p.att = att[p.id] || null; return p; });
  }); }
  function stateOf(p) { if (!p.active) return ['Inactive', 'off']; if (p.on_leave) return ['On leave', 'leave']; if (p.att && p.att.present) return ['Present', 'on']; return ['Not marked', 'warn']; }
  var V = {};

  /* ---------- home ---------- */
  V.home = function (page) {
    header(null);
    var hr = new Date().getHours(), gr = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    var cP = el('b', { text: '0' }), cU = el('b', { text: '0' }), cA = el('b', { text: '0' });
    page.appendChild(el('div', 'hero', [el('div', 'hg', [gr + ',']), el('div', 'hn', [ME.name.split(' ')[0] + ' 👋']), el('div', 'hd', [new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })]),
      el('div', 'hchips', [el('a', { class: 'hchip', href: '#attendance' }, [cP, el('span', { text: 'present' })]), el('a', { class: 'hchip', href: '#visits' }, [cU, el('span', { text: 'unassigned' })]), el('a', { class: 'hchip', href: '#visits/active' }, [cA, el('span', { text: 'active' })])])]));
    page.appendChild(el('div', 'hello', ['Manage your team']));
    var grid = el('div', 'grid'), badge = {};
    function tile(key, label, icon, hash, fn) { var b = el('button', { type: 'button', onclick: fn || function () { location.hash = hash; } }, [svg(icon, 30), el('span', { text: label })]); b.appendChild(el('span', { class: 'n', hidden: true })); badge[key] = $('.n', b); grid.appendChild(b); }
    tile('team', 'Team', 'team', '#team'); tile('visits', 'Visits', 'visits', '#visits'); tile('att', 'Attendance', 'att', '#attendance'); tile('leave', 'Leave', 'leave', '#leaves'); tile('sos', 'SOS', 'sos', '#sos'); tile('add', 'Add phlebo', 'add', '#edit'); tile('scr', 'Screening', 'quiz', '#screening');
    tile('pw', 'Password', 'pw', '#password'); tile('out', 'Logout', 'out', null, function () { logout(); });
    page.appendChild(grid);
    function count(node, n) { var from = parseInt(node.textContent, 10) || 0; if (from === n) return; var t0 = performance.now(); (function f(t) { var p = Math.min(1, (t - t0) / 700); node.textContent = Math.round(from + (n - from) * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0); }
    function load() {
      Promise.all([loadTeam(), api('GET', '/staff/visits?state=open'), api('GET', '/staff/sos')]).then(function (r) {
        var team = r[0].filter(function (p) { return p.active; }), vs = r[1].visits, open = vs.filter(function (v) { return !v.ph_id; }).length, act = vs.length - open, sos = r[2].sos.filter(function (x) { return !x.ack_at; }).length;
        count(cP, team.filter(function (p) { return p.att && p.att.present; }).length); count(cU, open); count(cA, act);
        [['visits', open], ['sos', sos], ['att', team.filter(function (p) { return !p.on_leave && !(p.att && p.att.present); }).length]].forEach(function (x) { badge[x[0]].textContent = x[1]; badge[x[0]].hidden = !x[1]; });
      }).catch(function () { });
    }
    load(); timer = setInterval(load, 30000);
  };

  /* ---------- team ---------- */
  V.team = function (page) {
    header('My Team', '#home'); loading(page);
    loadTeam().then(function (team) {
      page.textContent = '';
      var sum = { on: 0, leave: 0, warn: 0 }; team.forEach(function (p) { var s = stateOf(p)[1]; if (sum[s] != null) sum[s]++; });
      page.appendChild(el('div', 'tsum', [el('span', 'ts on', [el('b', { text: sum.on }), ' present']), el('span', 'ts warn', [el('b', { text: sum.warn }), ' not marked']), el('span', 'ts leave', [el('b', { text: sum.leave }), ' on leave'])]));
      if (!team.length) page.appendChild(el('div', 'empty', ['No phlebotomists yet. Tap Add phlebo on the home screen.']));
      team.forEach(function (p) {
        var s = stateOf(p), area = [p.taluka, p.district].filter(Boolean).join(', ');
        page.appendChild(el('button', { type: 'button', class: 'card prow2', onclick: function () { location.hash = '#member/' + encodeURIComponent(p.id); } }, [
          el('span', 'pav', [initials(p.name)]), el('span', 'pmain', [el('b', { text: p.name }), el('small', { text: area || 'Area not set' }), el('small', { text: p.open + ' open - ' + p.served + ' served' })]), el('span', 'ps ' + s[1], [s[0]])]));
      });
    }).catch(function (e) { fail(page, e); });
  };
  V.member = function (page, id) {
    header('Phlebotomist', '#team'); loading(page);
    Promise.all([loadTeam(), api('GET', '/staff/visits?state=open'), api('GET', '/staff/phlebotomists/' + encodeURIComponent(id) + '/schedule').catch(function () { return null; })]).then(function (r) {
      var p = r[0].filter(function (x) { return x.id === id; })[0]; if (!p) throw new Error('Phlebotomist not found.');
      page.textContent = ''; var s = stateOf(p), mine = r[1].visits.filter(function (v) { return v.ph_id === id; });
      var c = el('div', 'card'); c.appendChild(el('div', 'row', [el('span', 'pav big', [initials(p.name)]), el('div', 'grow', [el('div', 'nm', [p.name]), el('div', 'id', ['@' + p.username]), el('span', 'ps ' + s[1], [s[0]])]),
        p.mobile ? el('a', { class: 'call', href: 'tel:+91' + p.mobile, 'aria-label': 'Call' }, [svg('call', 22)]) : null]));
      c.appendChild(el('div', 'meta', ['Mobile: ' + (p.mobile || '-')])); c.appendChild(el('div', 'meta', ['Area: ' + ([p.taluka, p.district].filter(Boolean).join(', ') || '-')]));
      c.appendChild(el('div', 'meta', ['PIN codes: ' + ((p.pincodes || []).join(', ') || '-')])); c.appendChild(el('div', 'meta', ['Joined: ' + (p.joined || '-') + ' - ' + p.served + ' served, ' + p.open + ' open']));
      if (p.att && p.att.present) c.appendChild(el('div', 'meta', ['Attendance marked at ' + tm(new Date(p.att.at))]));
      var b = el('div', 'btns');
      if (p.mobile) b.appendChild(el('a', { class: 'btn', style: 'text-align:center;text-decoration:none', href: 'https://wa.me/91' + p.mobile, target: '_blank', rel: 'noopener', text: 'WhatsApp' }));
      b.appendChild(el('button', { type: 'button', class: 'btn pri', text: 'Edit', onclick: function () { location.hash = '#edit/' + encodeURIComponent(p.id); } })); c.appendChild(b);
      var b2 = el('div', 'btns');
      b2.appendChild(el('button', { type: 'button', class: 'btn', text: 'Offer letter', onclick: function () { api('GET', '/staff/phlebotomists/' + encodeURIComponent(p.id) + '/offer', undefined, { blob: true }).then(function (bl) { var u = URL.createObjectURL(bl), a = document.createElement('a'); a.href = u; a.download = 'Offer-letter-' + p.name.replace(/[^A-Za-z0-9]+/g, '-') + '.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 20000); }).catch(function (e) { toast(e.message); }); } }));
      b2.appendChild(el('button', { type: 'button', class: 'btn', text: 'Send offer on WhatsApp', onclick: function () { var self = this; self.disabled = true; api('POST', '/staff/phlebotomists/' + encodeURIComponent(p.id) + '/offer/send').then(function (x) { self.disabled = false; toast(x.sent ? 'Offer letter sent on WhatsApp' : 'Not sent: ' + x.error); }).catch(function (e) { self.disabled = false; toast(e.message); }); } }));
      c.appendChild(b2); page.appendChild(c);
      page.appendChild(el('div', 'sec', ['Open visits (' + mine.length + ')']));
      if (!mine.length) page.appendChild(el('div', 'empty', ['No open visits.']));
      mine.forEach(function (v) { page.appendChild(visitCard(v, route)); });
      var sc = r[2]; if (sc && sc.days) { page.appendChild(el('div', 'sec', ['Availability (next days)'])); var row = el('div', 'days'); sc.days.slice(0, 8).forEach(function (d) { row.appendChild(el('span', 'dchip ' + (d.on_leave ? 'off' : d.state === 'yes' ? 'on' : d.state === 'no' ? 'off' : ''), [String(d.day).slice(5), el('small', { text: d.on_leave ? 'Leave' : d.state === 'yes' ? 'Yes' : d.state === 'no' ? 'No' : '-' })])); }); page.appendChild(row); }
    }).catch(function (e) { fail(page, e); });
  };

  /* ---------- visits ---------- */
  function assignSheet(v, done) {
    var bg = el('div', 'modalbg'), m = el('div', 'modal bmodal'), list = el('div'); m.appendChild(el('h3', { text: 'Assign ' + v.name })); m.appendChild(el('p', { class: 'meta', text: when(v) + (v.addr ? ' - ' + v.addr : '') })); m.appendChild(list);
    function close() { bg.remove(); }
    function pick(id) { api('POST', '/staff/orders/' + encodeURIComponent(v.code) + '/assign', { phleb: id }).then(function () { close(); toast(id ? 'Assigned' : 'Unassigned'); done(); }).catch(function (e) { toast(e.message); }); }
    list.appendChild(el('div', 'empty', ['Loading...']));
    loadTeam().then(function (team) {
      list.textContent = '';
      team.filter(function (p) { return p.active; }).sort(function (a, b) { return (a.on_leave - b.on_leave) || (a.open - b.open); }).forEach(function (p) {
        var s = stateOf(p), pc = v.addr && (p.pincodes || []).some(function (c) { return v.addr.indexOf(c) >= 0; });
        list.appendChild(el('button', { type: 'button', class: 'brow' + (p.id === v.ph_id ? ' cur' : ''), onclick: function () { pick(p.id); } }, [el('span', 'bav', [initials(p.name)]), el('span', 'bnm', [el('b', { text: p.name }), el('small', { text: p.open + ' open - ' + s[0] + (pc ? ' - covers this PIN code' : '') })]), el('span', 'bst' + (pc ? ' ok' : ''), [p.id === v.ph_id ? 'Current' : 'Assign ›'])]));
      });
      if (v.ph_id) list.appendChild(el('button', { type: 'button', class: 'link', style: 'margin-top:10px', text: 'Remove the assignment', onclick: function () { pick(''); } }));
    }).catch(function (e) { list.textContent = e.message; });
    m.appendChild(el('div', 'btns', [el('button', { type: 'button', class: 'btn', text: 'Close', onclick: close })])); bg.appendChild(m); bg.addEventListener('click', function (e) { if (e.target === bg) close(); }); document.body.appendChild(bg);
  }
  function visitCard(v, reload) {
    var c = el('div', 'card'); c.appendChild(el('div', 'nm', [v.name])); c.appendChild(el('div', 'id', [v.code])); c.appendChild(el('div', 'meta', [when(v) + ' - ' + v.tests.length + ' test' + (v.tests.length === 1 ? '' : 's')]));
    if (v.addr) c.appendChild(el('div', 'meta', [v.addr]));
    c.appendChild(el('span', 'st ' + (v.ph_status || ''), [v.ph_id ? (v.ph_name || '?') + ' - ' + (STLAB[v.ph_status] || 'OPEN') : 'UNASSIGNED']));
    if (v.ph_status !== 'collected' && v.ph_status !== 'started') c.appendChild(el('div', 'btns', [el('button', { type: 'button', class: 'btn pri', text: v.ph_id ? 'Reassign' : 'Assign', onclick: function () { assignSheet(v, reload); } })]));
    return c;
  }
  V.visits = function (page, tab) {
    header('Visits', '#home'); tab = tab === 'active' || tab === 'done' ? tab : 'unassigned';
    var tabs = el('div', 'vtabs'); [['unassigned', 'Unassigned'], ['active', 'Active'], ['done', 'Done today']].forEach(function (t) { tabs.appendChild(el('button', { type: 'button', class: t[0] === tab ? 'on' : '', text: t[1], onclick: function () { location.hash = '#visits/' + t[0]; } })); });
    page.appendChild(tabs); var box = el('div'); page.appendChild(box); box.appendChild(el('div', 'empty', ['Loading...']));
    function load() {
      api('GET', '/staff/visits?state=' + (tab === 'done' ? 'done&from=' + dayStart(0) + '&to=' + dayStart(1) : 'open')).then(function (d) {
        var vs = d.visits.filter(function (v) { return !v.parent && (tab === 'unassigned' ? !v.ph_id : tab === 'active' ? !!v.ph_id : true); });
        box.textContent = ''; if (!vs.length) box.appendChild(el('div', 'empty', [tab === 'unassigned' ? 'Every visit is assigned.' : 'Nothing here.']));
        vs.forEach(function (v) { box.appendChild(visitCard(v, load)); });
      }).catch(function (e) { fail(box, e); });
    }
    load(); timer = setInterval(load, 30000);
  };

  /* ---------- attendance, leaves, SOS ---------- */
  function showPhoto(src) { var ov = el('div', { class: 'imgov', onclick: function () { ov.remove(); } }, [el('img', { src: src, alt: 'Selfie' }), el('div', { class: 'imgx', text: 'Tap to close' })]); document.body.appendChild(ov); }
  V.attendance = function (page) {
    header('Attendance', '#home'); loading(page);
    api('GET', '/staff/attendance').then(function (d) {
      page.textContent = ''; page.appendChild(el('div', 'sec', ['Today, ' + d.day])); if (!d.rows.length) page.appendChild(el('div', 'empty', ['No active phlebotomists.']));
      d.rows.forEach(function (a) {
        var st = a.on_leave ? ['On leave', 'leave'] : a.present ? ['Present ' + tm(new Date(a.at)), 'on'] : ['Not marked', 'warn'], c = el('div', 'card');
        c.appendChild(el('div', 'row', [el('span', 'pav', [initials(a.name)]), el('div', 'grow', [el('div', 'nm', [a.name]), el('div', 'meta', [[a.taluka, a.district].filter(Boolean).join(', ') || ''])]), el('span', 'ps ' + st[1], [st[0]])]));
        if (a.present) { var b = el('div', 'btns'); if (a.selfie) b.appendChild(el('button', { type: 'button', class: 'btn', text: 'View selfie', onclick: function () { api('GET', '/staff/attendance/selfie?id=' + encodeURIComponent(a.selfie), undefined, { blob: true }).then(function (bl) { showPhoto(URL.createObjectURL(bl)); }).catch(function (e) { toast(e.message); }); } }));
          if (a.lat != null) b.appendChild(el('a', { class: 'btn', style: 'text-align:center;text-decoration:none', href: 'https://www.google.com/maps/search/?api=1&query=' + a.lat + ',' + a.lng, target: '_blank', rel: 'noopener', text: 'Location' })); c.appendChild(b); }
        if (!a.present && !a.on_leave && a.mobile) c.appendChild(el('div', 'btns', [el('a', { class: 'btn', style: 'text-align:center;text-decoration:none', href: 'tel:+91' + a.mobile, text: 'Call ' + a.name.split(' ')[0] })]));
        page.appendChild(c);
      });
    }).catch(function (e) { fail(page, e); });
  };
  V.leaves = function (page) {
    header('Leave', '#home'); loading(page);
    api('GET', '/staff/leaves').then(function (d) {
      page.textContent = ''; if (!d.leaves.length) page.appendChild(el('div', 'empty', ['No upcoming leave.']));
      d.leaves.forEach(function (l) { page.appendChild(el('div', 'card', [el('div', 'nm', [l.name]), el('div', 'meta', [l.from + (l.to !== l.from ? ' to ' + l.to : '')]), l.reason ? el('div', 'meta', [l.reason]) : null])); });
    }).catch(function (e) { fail(page, e); });
  };
  V.sos = function (page) {
    header('SOS alerts', '#home'); loading(page);
    function load() {
      api('GET', '/staff/sos').then(function (d) {
        page.textContent = ''; if (!d.sos.length) page.appendChild(el('div', 'empty', ['No SOS alerts.']));
        d.sos.forEach(function (x) {
          var c = el('div', 'card' + (x.ack_at ? '' : ' sosc')); c.appendChild(el('div', 'nm', [x.name])); c.appendChild(el('div', 'meta', [dt(x.created) + (x.note ? ' - ' + x.note : '')]));
          var b = el('div', 'btns'); if (x.lat != null) b.appendChild(el('a', { class: 'btn', style: 'text-align:center;text-decoration:none', href: 'https://www.google.com/maps/search/?api=1&query=' + x.lat + ',' + x.lng, target: '_blank', rel: 'noopener', text: 'Location' }));
          if (!x.ack_at) b.appendChild(el('button', { type: 'button', class: 'btn pri', text: 'Acknowledge', onclick: function () { api('POST', '/staff/sos/' + x.id + '/ack').then(load).catch(function (e) { toast(e.message); }); } })); else c.appendChild(el('div', 'meta', ['Acknowledged by ' + (x.ack_by || 'staff')]));
          if (b.childNodes.length) c.appendChild(b); page.appendChild(c);
        });
      }).catch(function (e) { fail(page, e); });
    }
    load();
  };

  V.screening = function (page) {
    header('Screening results', '#home'); loading(page);
    api('GET', '/staff/screening').then(function (d) {
      page.textContent = ''; var url = location.origin + location.pathname.replace(/[^\/]*$/, '') + 'phlebo-test.html';
      page.appendChild(el('div', 'card', [el('div', 'nm', ['Test link for candidates']), el('div', 'meta', [url]), el('div', 'btns', [
        el('button', { type: 'button', class: 'btn', text: 'Copy link', onclick: function () { try { navigator.clipboard.writeText(url); toast('Link copied'); } catch (e) { toast(url); } } }),
        el('a', { class: 'btn pri', style: 'text-align:center;text-decoration:none', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent('Trinetri Diagnostics phlebotomist pre-screening test: ' + url), text: 'Share on WhatsApp' })])]));
      page.appendChild(el('div', 'sec', ['Candidates (' + d.results.length + '), pass mark ' + d.pass + '%']));
      if (!d.results.length) page.appendChild(el('div', 'empty', ['No one has taken the test yet.']));
      d.results.forEach(function (x) { var pct = Math.round(x.score * 100 / x.total);
        page.appendChild(el('div', 'card', [el('div', 'row', [el('span', 'pav', [initials(x.name)]), el('div', 'grow', [el('div', 'nm', [x.name]), el('div', 'meta', [[x.district, x.experience].filter(Boolean).join(' - ') + ' - ' + dt(x.created)])]), el('span', 'ps ' + (x.passed ? 'on' : 'off'), [pct + '%'])]),
          el('div', 'btns', [el('a', { class: 'btn', style: 'text-align:center;text-decoration:none', href: 'tel:+91' + x.mobile, text: 'Call' }), el('a', { class: 'btn', style: 'text-align:center;text-decoration:none', target: '_blank', rel: 'noopener', href: 'https://wa.me/91' + x.mobile, text: 'WhatsApp' }), el('button', { type: 'button', class: 'btn pri', text: 'Add as phlebo', onclick: function () { try { sessionStorage.setItem('trin.tl.pre', JSON.stringify({ name: x.name, mobile: x.mobile, district: x.district })); } catch (e) { } location.hash = '#edit'; } })])]));
      });
    }).catch(function (e) { fail(page, e); });
  };

  /* ---------- add / edit a phlebotomist ---------- */
  function takePre() { var p = {}; try { p = JSON.parse(sessionStorage.getItem('trin.tl.pre') || '{}'); sessionStorage.removeItem('trin.tl.pre'); } catch (e) { } return p; }
  V.edit = function (page, id) {
    header(id ? 'Edit phlebotomist' : 'Add phlebotomist', id ? '#member/' + encodeURIComponent(id) : '#home');
    var f = el('div', 'form'); page.appendChild(f); f.appendChild(el('div', 'empty', ['Loading...']));
    (id ? api('GET', '/staff/phlebotomists').then(function (d) { return d.phlebotomists.filter(function (x) { return x.id === id; })[0]; }) : Promise.resolve(takePre())).then(function (p) {
      if (!p) throw new Error('Phlebotomist not found.'); f.textContent = '';
      function fld(label, node) { f.appendChild(el('label', { text: label })); f.appendChild(node); return node; }
      var name = fld('Name', el('input', { value: p.name || '', maxlength: 60 })), mob = fld('Mobile (10 digits)', el('input', { value: p.mobile || '', inputmode: 'numeric', maxlength: 10 })), user = fld('Username', el('input', { value: p.username || '', autocapitalize: 'none', maxlength: 30 })),
        dist = fld('District', el('input', { value: p.district || '' })), tal = fld('Taluk', el('input', { value: p.taluka || '' })), pins = fld('PIN codes (6 digits, separate with comma or space)', el('input', { value: (p.pincodes || []).join(', '), inputmode: 'numeric' })),
        join = fld('Joining date (offer letter)', el('input', { type: 'date', value: p.joined || new Date(Date.now() + 19800000).toISOString().slice(0, 10) })), pw = fld(id ? 'New password (leave empty to keep)' : 'Password (8+ characters)', el('input', { type: 'text', autocomplete: 'off' }));
      var act = null; if (id) { act = el('select', null, [el('option', { value: '1', text: 'Active' }), el('option', { value: '0', text: 'Disabled (cannot log in)' })]); act.value = p.active ? '1' : '0'; fld('Status', act); }
      var msg = el('p', 'msg'), save = el('button', { type: 'button', class: 'big', text: id ? 'Save changes' : 'Add phlebotomist & send offer letter', onclick: function () {
        var body = { name: name.value.trim(), mobile: mob.value.trim(), username: user.value.trim(), district: dist.value.trim(), taluka: tal.value.trim(), pincodes: pins.value.split(/[\s,]+/).filter(Boolean), joined: join.value };
        if (pw.value) body.password = pw.value; if (act) body.active = act.value === '1';
        save.disabled = true; say(msg, 'Saving...', '');
        api('POST', id ? '/staff/phlebotomists/' + encodeURIComponent(id) : '/staff/phlebotomists', body).then(function (r) {
          toast(!id ? (r.offer_sent ? 'Added. Offer letter sent on WhatsApp.' : 'Added. Offer letter not sent: ' + r.offer_error) : 'Saved'); location.hash = '#member/' + encodeURIComponent(r.phlebotomist.id);
        }).catch(function (e) { save.disabled = false; say(msg, e.message, 'err'); });
      } });
      f.appendChild(save); f.appendChild(msg);
    }).catch(function (e) { fail(page, e); });
  };

  V.password = function (page) {
    header('Password', '#home'); var f = el('div', 'form'); page.appendChild(f);
    function fld(label) { f.appendChild(el('label', { text: label })); var i = el('input', { type: 'password', autocomplete: 'off' }); f.appendChild(i); return i; }
    var a = fld('Current password'), b = fld('New password (8+ characters)'), c = fld('Repeat the new password'), msg = el('p', 'msg');
    var go = el('button', { type: 'button', class: 'big', text: 'Change password', onclick: function () {
      if (b.value !== c.value) { say(msg, 'The two new passwords do not match.', 'err'); return; } go.disabled = true;
      api('POST', '/staff/password', { old: a.value, new: b.value }).then(function () { say(msg, 'Password changed.', 'ok'); a.value = b.value = c.value = ''; go.disabled = false; }).catch(function (e) { go.disabled = false; say(msg, e.message, 'err'); });
    } }); f.appendChild(go); f.appendChild(msg);
  };

  /* ---------- start ---------- */
  function route() {
    if (!ME) return; clearInterval(timer);
    var parts = location.hash.replace(/^#/, '').split('/'), v = V[parts[0]] ? parts[0] : 'home', arg = parts[1] ? decodeURIComponent(parts[1]) : '';
    var page = $('#page'); page.textContent = ''; V[v](page, arg); window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  function enter(staff, token) {
    if (staff.role !== 'phleb_lead' && staff.role !== 'admin') { TOKEN = ''; tok(null); say($('#lmsg'), 'This app is for phlebo team leads. Other staff use the lab console or the phlebotomist app.', 'err'); $('#login').hidden = false; return; }
    ME = staff; TOKEN = token; tok(token); $('#login').hidden = true; $('#app').hidden = false; route();
  }
  var fl = $('#fl'), lmsg = $('#lmsg');
  fl.addEventListener('submit', function (e) {
    e.preventDefault(); var u = $('#lu').value.trim(), p = $('#lp').value; if (!u || !p) { say(lmsg, 'Enter your username and password.', 'err'); return; }
    var btn = $('button[type=submit]', fl); btn.disabled = true; say(lmsg, 'Checking...', '');
    TOKEN = ''; api('POST', '/staff/login', { username: u, password: p }).then(function (r) { btn.disabled = false; say(lmsg, '', ''); enter(r.staff, r.token); }).catch(function (er) { btn.disabled = false; say(lmsg, er.message, 'err'); });
  });
  var t0 = tok();
  if (t0) { TOKEN = t0; api('GET', '/staff/me', undefined, { quiet: true }).then(function (r) { enter(r.staff, t0); }).catch(function () { TOKEN = ''; tok(null); $('#login').hidden = false; }); } else $('#login').hidden = false;
})();
