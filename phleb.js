/* Trinetri Diagnostics: Phlebotomist app (home sample collection). Talks to the same PHP server as the lab console. */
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
    sched: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M8 2v4M16 2v4M3 9h18M8 14h3M13 14h3M8 18h3"/>', leave: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M8 3v4M16 3v4M3 10h18M9 15l2 2 4-4"/>', orders: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/><path d="M13 7l4 4"/>',
    offer: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7"/>',
    served: '<rect x="3" y="3" width="14" height="14" rx="2"/><path d="M7 10l3 3 5-6M7 21h14V8"/>', pool: '<path d="M4 7h10M4 12h10M4 17h6M16 15l2 2 4-5"/>',
    pw: '<rect x="3" y="7" width="18" height="10" rx="2"/><path d="M7 12h.01M12 12h.01M17 12h.01"/>', out: '<path d="M9 4H5v16h4M16 8l4 4-4 4M20 12H9"/>',
    back: '<path d="M15 5l-7 7 7 7"/>', home: '<path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10"/>', call: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z"/>'
  };
  function svg(k, w) { var s = el('span', { html: '<svg viewBox="0 0 24 24" width="' + (w || 24) + '" height="' + (w || 24) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICON[k] + '</svg>' }); s.style.display = 'flex'; return s; }
  var toastT; function toast(m) { var t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function () { t.hidden = true; }, 3200); }
  function say(n, t, c) { n.textContent = t; n.className = 'msg ' + (c || ''); }
  function api(method, path, body, quiet) {
    var h = {}; if (TOKEN) { h.Authorization = 'Bearer ' + TOKEN; h['X-Portal-Token'] = TOKEN; } var init = { method: method, headers: h };
    if (body !== undefined) { h['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
    return fetch(BASE + path, init).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (!r.ok) { if (r.status === 401 && TOKEN && !quiet) logout('Please log in again.'); var e = new Error(j.error || 'Something went wrong. Please try again.'); e.status = r.status; throw e; }
        return j;
      });
    }, function () { throw new Error('No internet connection. Please try again.'); });
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function tm(d) { var h = d.getHours(), ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12; return p2(h) + ':' + p2(d.getMinutes()) + ' ' + ap; }
  function when(o) {
    if (!o.slot_at) return 'Time not fixed';
    var d = new Date(o.slot_at), e = new Date(o.slot_at + (o.slot_mins || 20) * 60000);
    return p2(d.getDate()) + '-' + p2(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' + tm(d) + ' - ' + tm(e);
  }
  var STLAB = { assigned: 'ASSIGNED', accepted: 'ACCEPTED', started: 'STARTED', collected: 'COLLECTED' };
  function tok(v) { try { if (v === null) localStorage.removeItem('trin.ph.tok'); else if (v) localStorage.setItem('trin.ph.tok', v); else return localStorage.getItem('trin.ph.tok') || ''; } catch (e) { } return ''; }
  function logout(msg) { TOKEN = ''; ME = null; tok(null); clearInterval(timer); $('#app').hidden = true; $('#login').hidden = false; if (msg) say($('#lmsg'), msg, 'err'); }

  /* ---------- header ---------- */
  function header(title, back) {
    var h = $('#top'); h.textContent = '';
    if (!title) {
      h.appendChild(el('div', 'av', [(ME.name || '?').charAt(0).toUpperCase()]));
      h.appendChild(el('div', 'who', ['Welcome,', el('br'), el('b', { text: ME.name })]));
    } else {
      h.appendChild(el('button', { type: 'button', 'aria-label': 'Back', onclick: function () { location.hash = back || '#home'; } }, [svg('back', 26)]));
      h.appendChild(el('h2', { text: title }));
    }
    h.appendChild(el('button', { type: 'button', class: 'sos', text: 'SOS', onclick: sos }));
    if (title) h.appendChild(el('button', { type: 'button', 'aria-label': 'Home', onclick: function () { location.hash = '#home'; } }, [svg('home', 26)]));
  }
  function sos() {
    var bg = el('div', 'modalbg'), m = el('div', 'modal', [el('h3', { text: 'Send SOS to the lab?' }), el('p', { text: 'Use this only if you are in danger or need urgent help. The lab is alerted with your location.' }),
      el('div', 'btns', [el('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: function () { bg.remove(); } }), el('button', { type: 'button', class: 'btn pri', text: 'Send SOS', onclick: function () {
        bg.remove(); function send(c) { api('POST', '/staff/phleb/sos', c || {}).then(function () { toast('SOS sent. The lab has been alerted.'); }).catch(function (e) { toast(e.message); }); }
        if (navigator.geolocation) navigator.geolocation.getCurrentPosition(function (p) { send({ lat: p.coords.latitude, lng: p.coords.longitude }); }, function () { send(); }, { timeout: 6000, maximumAge: 60000 }); else send();
      } })])]);
    bg.appendChild(m); document.body.appendChild(bg);
  }

  /* ---------- screens ---------- */
  var V = {};
  function downloadOffer() {
    var h = { Authorization: 'Bearer ' + TOKEN, 'X-Portal-Token': TOKEN };
    fetch(BASE + '/staff/phleb/offer', { headers: h }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(j.error || 'Your offer letter is not uploaded yet. Please ask the lab.'); });
      return r.blob();
    }).then(function (b) { var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'Trinetri-offer-letter.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 20000); toast('Offer letter downloaded'); })
      .catch(function (e) { toast(e.message || 'No internet connection.'); });
  }
  V.home = function (page) {
    header(null);
    var hr = new Date().getHours(), gr = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
    var chipO = el('b', { text: '0' }), chipP = el('b', { text: '0' }), hero = el('div', 'hero', [el('div', 'hg', [gr + ',']), el('div', 'hn', [ME.name.split(' ')[0] + ' \ud83d\udc4b']), el('div', 'hd', [new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })]),
      el('div', 'hchips', [el('a', { class: 'hchip', href: '#orders' }, [chipO, el('span', { text: 'to do' })]), el('a', { class: 'hchip', href: '#pool' }, [chipP, el('span', { text: 'open to pick' })])])]);
    page.appendChild(hero); page.appendChild(el('div', 'hello', ['Quick Links']));
    function countTo(node, n) { var from = parseInt(node.textContent, 10) || 0; if (from === n) return; var t0 = performance.now(); (function f(t) { var p = Math.min(1, (t - t0) / 700); node.textContent = Math.round(from + (n - from) * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(f); })(t0); }
    var grid = el('div', 'grid'), badge = {};
    function tile(key, label, icon, hash, fn) {
      var b = el('button', { type: 'button', onclick: fn || function () { location.hash = hash; } }, [svg(icon, 30), el('span', { text: label })]); b.appendChild(el('span', { class: 'n', hidden: true })); grid.appendChild(b); badge[key] = $('.n', b);
    }
    tile('orders', 'Orders', 'orders', '#orders'); tile('served', 'Served', 'served', '#served'); tile('pool', 'Pick Order', 'pool', '#pool');
    tile('sched', 'Schedule', 'sched', '#schedule'); tile('leave', 'Leave', 'leave', '#leave'); tile('pw', 'Password', 'pw', '#password'); tile('offer', 'Offer letter', 'offer', null, downloadOffer); tile('out', 'Logout', 'out', null, function () { logout(); });
    var bar = el('div', 'leavebar', ['You are on leave today. You cannot pick new visits.']); bar.hidden = true; page.appendChild(bar); var sb = el('a', { class: 'schedbar', href: '#schedule' }); sb.hidden = true; page.appendChild(sb); page.appendChild(grid);
    function load() { api('GET', '/staff/phleb/home').then(function (d) { countTo(chipO, d.orders || 0); countTo(chipP, d.pool || 0); [['orders', d.orders], ['pool', d.pool]].forEach(function (x) { badge[x[0]].textContent = x[1]; badge[x[0]].hidden = !x[1]; }); bar.hidden = !d.on_leave; sb.hidden = !d.sched_unset; sb.textContent = 'Tell us your availability for ' + d.sched_unset + ' more day' + (d.sched_unset > 1 ? 's' : '') + '. Tap to set your schedule.'; }).catch(function (e) { toast(e.message); }); }
    load(); timer = setInterval(load, 30000);
  };
  function card(o, onTap, extra) {
    var c = el(onTap && !extra ? 'button' : 'div', { class: 'card', type: onTap && !extra ? 'button' : null, onclick: onTap });
    if (onTap && extra) c.style.cursor = 'pointer';
    c.appendChild(el('div', 'nm', [o.name])); c.appendChild(el('div', 'id', [o.code])); c.appendChild(el('div', 'meta', [when(o)]));
    if (o.addr) c.appendChild(el('div', 'meta', [o.addr]));
    if (o.ph_status) c.appendChild(el('span', 'st ' + o.ph_status, ['Status : ' + (STLAB[o.ph_status] || o.ph_status)]));
    if (extra) c.appendChild(extra); return c;
  }
  function listScreen(title, scope, empty, mk) {
    return function (page) {
      header(title); var box = el('div'); page.appendChild(box);
      function load() { api('GET', '/staff/phleb/orders?scope=' + scope).then(function (d) { box.textContent = ''; if (!d.orders.length) box.appendChild(el('div', 'empty', [empty])); d.orders.forEach(function (o) { box.appendChild(mk(o, load)); }); }).catch(function (e) { box.textContent = ''; box.appendChild(el('div', 'empty', [e.message])); }); }
      box.appendChild(el('div', 'empty', ['Loading...'])); load(); timer = setInterval(load, 30000);
    };
  }
  V.orders = listScreen('Visit Orders', 'mine', 'No visits assigned to you right now.', function (o, reload) {
    var x = null;
    if (o.ph_status === 'assigned') {
      var ab = el('button', { type: 'button', class: 'btn pri', text: 'Accept order', onclick: function (ev) {
        ev.stopPropagation(); ab.disabled = true;
        api('POST', '/staff/phleb/orders/' + encodeURIComponent(o.code) + '/accept').then(function () { toast('Accepted'); reload(); }).catch(function (e) { ab.disabled = false; toast(e.message); });
      } });
      x = el('div', 'btns', [ab]);
    }
    return card(o, function () { location.hash = '#order/' + encodeURIComponent(o.code); }, x);
  });
  V.served = listScreen('Served', 'served', 'No collected samples yet.', function (o) { return card(o, function () { location.hash = '#order/' + encodeURIComponent(o.code); }, o.due > 0 ? el('div', 'meta', ['Payment due: Rs. ' + o.due]) : (o.pay_mode === 'online' ? el('div', 'meta', ['Paid online']) : null)); });
  V.pool = listScreen('Pick Order', 'pool', 'No unassigned visits right now.', function (o, reload) {
    var b = el('button', { type: 'button', class: 'btn pri', text: 'Accept order', onclick: function () {
      b.disabled = true; api('POST', '/staff/phleb/orders/' + encodeURIComponent(o.code) + '/pick').then(function () { toast('Added to your orders'); reload(); }).catch(function (e) { b.disabled = false; toast(e.message); reload(); });
    } });
    return card(o, null, el('div', 'btns', [b]));
  });
  function tick(sz) { return el('span', { class: 'tick', html: '<svg viewBox="0 0 52 52" width="' + sz + '" height="' + sz + '"><circle class="tc" cx="26" cy="26" r="23" fill="none"/><path class="tk" fill="none" d="M14 27l8 8 16-17"/></svg>' }); }
  function pinCard(o, after) {
    var c = el('div', 'card pin'), inp = el('input', { class: 'pininp', inputmode: 'numeric', pattern: '[0-9]*', maxlength: '6', placeholder: '------', autocomplete: 'one-time-code', 'aria-label': 'Patient PIN' }), msg = el('p', 'msg'),
      go = el('button', { type: 'button', class: 'btn pri', style: 'width:100%', text: 'Verify PIN' });
    inp.addEventListener('input', function () { inp.value = inp.value.replace(/\D/g, '').slice(0, 6); });
    c.appendChild(el('div', 'nm', ['Collect the patient PIN'])); c.appendChild(el('div', 'meta', ['Ask the patient or family for the 6-digit PIN the lab gave them. Verify it before taking the sample.'])); c.appendChild(inp); c.appendChild(go); c.appendChild(msg);
    function submit() {
      if (inp.value.length !== 6) { say(msg, 'Enter the 6-digit PIN.', 'err'); return; }
      go.disabled = true; inp.disabled = true; say(msg, 'Checking...', '');
      api('POST', '/staff/phleb/orders/' + encodeURIComponent(o.code) + '/verifypin', { pin: inp.value }).then(function (r) {
        c.textContent = ''; c.appendChild(el('div', 'verified', [el('span', { class: 'vbig', html: '<svg viewBox="0 0 52 52" width="96" height="96"><circle class="tc" cx="26" cy="26" r="23" fill="none"/><path class="tk" fill="none" d="M14 27l8 8 16-17"/></svg>' }), el('div', 'nm', ['PIN verified']), el('div', 'meta', ['You can collect the sample now.'])]));
        setTimeout(function () { after(r.order); }, 1500);
      }).catch(function (e) { go.disabled = false; inp.disabled = false; inp.value = ''; inp.focus(); say(msg, e.message, 'err'); });
    }
    go.addEventListener('click', submit); inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); }); return c;
  }
  function payCard(o) {
    var c = el('div', 'card pay'), area = el('div'), poll = null;
    function stop() { clearInterval(poll); poll = null; }
    function done() { stop(); c.textContent = ''; c.appendChild(el('div', 'nm', ['Paid online'])); c.appendChild(el('div', 'paid', ['Payment received. The invoice has been sent to the patient on WhatsApp.'])); }
    if (o.due < 1) { c.appendChild(el('div', 'nm', [o.pay_mode === 'online' ? 'Paid online' : 'Payment received'])); c.appendChild(el('div', 'meta', ['Rs. ' + o.paid + ' paid for ' + o.code + '.'])); return c; }
    c.appendChild(el('div', 'nm', ['Payment due: Rs. ' + o.due])); c.appendChild(el('div', 'meta', ['Show the QR to the patient. Any UPI app works. It is marked paid here as soon as the payment arrives.']));
    var msg = el('p', 'msg'), btn = el('button', { type: 'button', class: 'btn pri', style: 'width:100%', text: 'Show payment QR', onclick: function () {
      btn.disabled = true; say(msg, 'Making the QR...', '');
      api('POST', '/staff/phleb/orders/' + encodeURIComponent(o.code) + '/payqr').then(function (r) {
        say(msg, '', ''); area.textContent = '';
        area.appendChild(el('img', { class: 'qr', src: r.qr.image_url, alt: 'UPI payment QR for Rs. ' + r.qr.amount })); area.appendChild(el('div', 'meta', ['Scan to pay Rs. ' + r.qr.amount + '. Waiting for the payment...']));
        area.appendChild(el('button', { type: 'button', class: 'btn', style: 'width:100%;margin-top:8px', text: 'New QR', onclick: function () { stop(); btn.disabled = false; btn.click(); } }));
        stop(); poll = setInterval(function () {
          if (!document.body.contains(c)) { stop(); return; }
          api('GET', '/staff/phleb/orders/' + encodeURIComponent(o.code) + '/paystatus', undefined, true).then(function (s) { if (s.paid_online) done(); else if (s.order.due < 1) { stop(); area.textContent = ''; area.appendChild(el('div', 'paid', ['Payment received.'])); } }).catch(function () { });
        }, 4000);
      }).catch(function (e) { btn.disabled = false; say(msg, e.message, 'err'); });
    } });
    c.appendChild(btn); c.appendChild(msg); c.appendChild(area); return c;
  }
  /* ---- sample collection: one empty-vials photo, a 4-digit code + barcode scan for each vial, one filled-vials photo, then a selfie ---- */
  var PIC = {};   /* photos taken on this phone, kept in memory only to show thumbnails */
  function shot(facing, done) {
    var inp = el('input', { type: 'file', accept: 'image/*', capture: facing }); inp.style.display = 'none'; document.body.appendChild(inp);
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      var img = new Image(), url = URL.createObjectURL(f);
      img.onload = function () {
        var sc = Math.min(1, 1000 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); done(c.toDataURL('image/jpeg', 0.72), c);
      };
      img.onerror = function () { toast('That photo could not be opened. Please try again.'); }; img.src = url;
    };
    inp.click();
  }
  var VCOL = { 'serum': '#F4C20D', 'edta': '#7B3FA0', 'fluoride': '#9AA0A6', 'citrate': '#2FA8E0', 'heparin': '#2E9E5B', 'esr': '#222222', 'urine': '#FFFFFF', 'stool': '#8D6E63' };
  var CAPTYPE = { 'yellow': 'Serum', 'yellow(special)': 'Serum', 'purple': 'EDTA', 'ash colour': 'Fluoride', 'sky blue': 'Citrate', 'green': 'Heparin', 'black': 'ESR', 'white': 'Urine' };
  function vdot(type) { var c = VCOL[String(type).toLowerCase().split(' ')[0]] || '#BBBBBB'; return el('span', { class: 'vdot', style: 'background:' + c + (c === '#FFFFFF' ? ';border:1.5px solid #8a96a0' : '') }); }
  function plannedTypes(o) {   /* the vials this visit needs, from the tests' cap colours */
    var seen = {}, out = [], order = ['Serum', 'EDTA', 'Fluoride', 'Citrate', 'Heparin', 'ESR', 'Urine'];
    (o.tests || []).forEach(function (t) { var c = window.TVIAL ? String(TVIAL.colour(t)).toLowerCase() : ''; if (CAPTYPE[c]) seen[CAPTYPE[c]] = 1; });
    order.forEach(function (t) { if (seen[t]) out.push(t); }); return out.length ? out : ['Serum'];
  }
  function showPhoto(src) {
    var ov = el('div', { class: 'imgov', onclick: function () { ov.remove(); } }, [el('img', { src: src, alt: 'Photo' }), el('div', { class: 'imgx', text: 'Tap to close' })]); document.body.appendChild(ov);
  }
  function sampleCard(o, draw, act) {
    var c = el('div', 'card smp'), base = '/staff/phleb/orders/' + encodeURIComponent(o.code), st = null, editing = null, stream = null, stage = 'scan';
    function stopCam() { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } }
    function post(path, body, ok) { return api('POST', base + path, body).then(function (r) { st = r; render(); if (ok) toast(ok); return r; }).catch(function (e) { toast(e.message); }); }
    function photoSection(kind, title, hint) {
      var sec = el('div', 'psec'), have = kind === 'empty' ? st.empty : st.filled, pic = PIC[kind];
      sec.appendChild(el('div', 'ptitle', [title]));
      function take() { shot('environment', function (d) { PIC[kind] = d; post('/vials/photo', { kind: kind, image: d }, (kind === 'empty' ? 'Empty' : 'Filled') + ' vial image uploaded successfully'); }); }
      if (!have) { if (hint) sec.appendChild(el('div', 'meta', [hint])); sec.appendChild(el('button', { type: 'button', class: 'btn pri takebtn', html: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 8h3l2-2h6l2 2h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg> TAKE A PHOTO', onclick: take })); return sec; }
      var row = el('div', 'prow'), th = el('div', 'pth');
      if (pic) th.appendChild(el('img', { src: pic, alt: title })); else th.appendChild(el('div', 'pok', ['✓']));
      th.appendChild(el('button', { type: 'button', class: 'px', 'aria-label': 'Retake', text: '×', onclick: function () { if (confirm('Retake this photo?')) take(); } }));
      row.appendChild(th); if (pic) row.appendChild(el('button', { type: 'button', class: 'link', text: 'Preview', onclick: function () { showPhoto(pic); } })); else row.appendChild(el('span', 'meta', ['Saved']));
      sec.appendChild(row); return sec;
    }
    function codeStep(v) {
      var box = el('div', 'codebox'), msg = el('div', 'msg');
      box.appendChild(el('div', 'ctitle', [v.kit ? 'Enter 4 digit Code to Scan the KIT Barcode' : 'Enter 4 digit Code to Scan Barcode']));
      box.appendChild(el('div', 'chint', ['Please enter first 2 letters of name and last 2 digits of ' + (v.kit ? 'the kit barcode' : 'barcode')]));
      var inp = el('input', { type: 'text', class: 'codeinp', placeholder: 'Enter Code', maxlength: 4, autocapitalize: 'characters', autocomplete: 'off', 'aria-label': 'Code' });
      box.appendChild(el('div', 'crow', [el('span', 'cv', [vdot(v.type), ' ' + v.type.toUpperCase()]), inp])); box.appendChild(msg);
      if (editing) box.appendChild(el('button', { type: 'button', class: 'link', text: 'Cancel', onclick: function () { editing = null; render(); } }));
      inp.addEventListener('input', function () {
        inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4); msg.textContent = '';
        if (inp.value.length < 4) return;
        if (!/^[A-Z]{2}[0-9]{2}$/.test(inp.value)) { say(msg, 'The code is 2 letters and 2 digits, for example ' + st.prefix + '78.', 'err'); return; }
        if (inp.value.slice(0, 2) !== st.prefix) { say(msg, 'The code must start with ' + st.prefix + ' (first 2 letters of the patient name).', 'err'); return; }
        scan(box, v, inp.value);
      });
      return box;
    }
    function scan(box, v, code) {
      var last2 = code.slice(2); box.textContent = '';
      var vid = el('video', { class: 'cam', playsinline: 'true', muted: 'true', autoplay: 'true' }), note = el('div', 'camnote', ['Place a barcode inside the viewfinder rectangle to scan it.']), msg = el('div', 'msg'), done = false;
      var man = el('input', { type: 'text', placeholder: 'Or type the barcode', autocapitalize: 'characters', maxlength: 24, class: 'bcinp' });
      function save(val) {
        if (done) return; val = String(val).toUpperCase().replace(/[^A-Z0-9\-]/g, '');
        if (val.slice(-2) !== last2) { say(msg, 'This barcode ends with ' + val.slice(-2) + ', not ' + last2 + '. Scan the correct ' + (v.kit ? 'kit' : 'vial') + '.', 'err'); return; }
        done = true; stopCam(); say(msg, 'Saving...', '');
        api('POST', base + (v.kit ? '/vials/kit' : '/vials/' + v.id), { barcode: val, code: code }).then(function (r) { st = r; editing = null; render(); toast(v.kit ? 'Kit barcode saved' : 'Barcode saved'); }).catch(function (e) { done = false; toast(e.message); render(); });
      }
      var wrap = el('div', 'camwrap', [vid, el('div', 'frame'), note]); box.appendChild(wrap);
      box.appendChild(el('div', 'bcrow', [man, el('button', { type: 'button', class: 'btn pri', text: 'Save', onclick: function () { if (man.value.trim().length < 4) { say(msg, 'Type the whole barcode.', 'err'); return; } save(man.value.trim()); } })])); box.appendChild(msg);
      box.appendChild(el('button', { type: 'button', class: 'link', text: 'Cancel', onclick: function () { stopCam(); done = true; editing = null; render(); } }));
      if (!('BarcodeDetector' in window) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { wrap.hidden = true; say(msg, 'This phone cannot scan. Type the barcode below.', 'info'); return; }
      var det; try { det = new window.BarcodeDetector(); } catch (e) { wrap.hidden = true; return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }).then(function (s) {
        stream = s; vid.srcObject = s; vid.play().catch(function () { });
        var seen = '', seenAt = 0;
        (function loop() {
          if (done || !stream || !document.body.contains(vid)) { stopCam(); return; }
          det.detect(vid).then(function (r) {
            if (r && r[0] && r[0].rawValue) { var val = String(r[0].rawValue), now = Date.now(); if (val !== seen || now - seenAt > 2500) { seen = val; seenAt = now; save(val); } }
          }).catch(function () { }).then(function () { setTimeout(loop, 250); });
        })();
      }).catch(function () { wrap.hidden = true; say(msg, 'The camera could not open. Type the barcode below.', 'info'); });
    }
    function render() {
      if (stage === 'checkout') return renderCheckout();
      stopCam(); c.textContent = '';
      var age0 = (o.age != null ? o.age + ({ D: 'd', M: 'm' }[o.age_unit] || 'y') : '') + (o.sex ? '/' + String(o.sex).toLowerCase() : '');
      if (!st.kit || editing === 'kit') {   /* step 1: scan the barcode on the kit packet, before any photo */
        c.appendChild(el('div', 'ptitle', ['Step 1: Scan the KIT barcode']));
        c.appendChild(el('div', 'pname', [o.name + (age0 ? ' (' + age0 + ')' : '')]));
        c.appendChild(codeStep({ id: 'kit', type: 'Kit', kit: true }));
        if (st.kit_stock != null) c.appendChild(el('div', 'meta', ['Kits in your stock: ' + st.kit_stock]));
        var b0 = el('div', 'pbar'), g0 = el('button', { type: 'button', class: 'btn pbtn', text: 'PROCEED' }); g0.disabled = true;
        b0.appendChild(g0); c.appendChild(b0); c.appendChild(el('div', 'meta', ['Scan the kit packet barcode first. Then take the empty vials photo.']));
        return;
      }
      var kr = el('div', 'vr'); kr.appendChild(el('span', 'vt', [vdot('Kit'), ' KIT']));
      kr.appendChild(el('span', 'vb', [el('b', { text: st.kit }), st.kit_code ? el('small', { text: st.kit_code }) : '']));
      kr.appendChild(tick(22)); kr.appendChild(el('span', 'vact', [el('button', { type: 'button', class: 'ic', 'aria-label': 'Scan kit again', html: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20l1-4L16 5l3 3L8 19z"/></svg>', onclick: function () { editing = 'kit'; render(); } })]));
      c.appendChild(el('div', 'vtab', [kr]));
      c.appendChild(photoSection('empty', 'Upload EMPTY Vial Image', 'Take one photo showing all the empty vials together.'));
      if (st.empty) {
        var age = (o.age != null ? o.age + ({ D: 'd', M: 'm' }[o.age_unit] || 'y') : '') + (o.sex ? '/' + String(o.sex).toLowerCase() : '');
        c.appendChild(el('div', 'pname', [o.name + (age ? ' (' + age + ')' : '')]));
        var pend = editing ? st.vials.filter(function (v) { return v.id === editing; })[0] : st.vials.filter(function (v) { return !v.barcode; })[0];
        if (pend) c.appendChild(codeStep(pend));
        var n = st.vials.filter(function (v) { return v.barcode; }).length;
        c.appendChild(el('div', 'scnt', ['Scanned Vials (' + n + '/' + st.vials.length + ')']));
        var tb = el('div', 'vtab'); tb.appendChild(el('div', 'vhd', [el('span', { text: 'TEST TYPE' }), el('span', { text: 'BARCODE#' })]));
        st.vials.forEach(function (v) {
          var r = el('div', 'vr'); r.appendChild(el('span', 'vt', [vdot(v.type), ' ' + v.type.toUpperCase()]));
          r.appendChild(el('span', 'vb', [v.barcode ? el('b', { text: v.barcode }) : '-', v.code ? el('small', { text: v.code }) : '']));
          r.appendChild(v.barcode ? tick(22) : el('span'));
          var ac = el('span', 'vact');
          if (st.vials.length > 1) ac.appendChild(el('button', { type: 'button', class: 'ic', 'aria-label': 'Remove vial', html: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>', onclick: function () { if (confirm('Remove the ' + v.type + ' vial?')) { editing = null; post('/vials/' + v.id + '/delete', {}); } } }));
          if (v.barcode) ac.appendChild(el('button', { type: 'button', class: 'ic', 'aria-label': 'Scan again', html: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 20l1-4L16 5l3 3L8 19z"/></svg>', onclick: function () { editing = v.id; render(); } }));
          r.appendChild(ac); tb.appendChild(r);
        }); c.appendChild(tb);
        var sel = el('select', { class: 'addv', 'aria-label': 'Add a vial' }, [el('option', { value: '', text: '+ Add another vial...' })]); st.types.forEach(function (t) { sel.appendChild(el('option', { value: t, text: t })); });
        sel.onchange = function () { if (sel.value) post('/vials', { type: sel.value }); }; c.appendChild(sel);
      }
      var allBc = st.empty && st.vials.length && st.vials.every(function (v) { return v.barcode; });
      var due = o.due != null ? o.due : 0;
      var bar = el('div', 'pbar'), go = el('button', { type: 'button', class: 'btn pbtn', text: 'PROCEED' });
      bar.appendChild(el('div', 'ptot', [el('span', { text: 'Total Tests (' + (o.tests ? o.tests.length : 0) + ')' }), el('b', { text: 'Amount : ₹' + due })]));
      go.disabled = !allBc;
      go.onclick = function () {
        if (st.filled) { stage = 'checkout'; render(); window.scrollTo(0, 0); return; }
        shot('environment', function (d) { PIC.filled = d; api('POST', base + '/vials/photo', { kind: 'filled', image: d }).then(function (r) { st = r; stage = 'checkout'; toast('Filled vial image uploaded successfully'); render(); window.scrollTo(0, 0); }).catch(function (e) { toast(e.message); }); });
      };
      bar.appendChild(go); c.appendChild(bar);
      if (!allBc) c.appendChild(el('div', 'meta', ['Scan the kit, take the empty vials photo and scan every vial barcode to continue.']));
    }
    function renderCheckout() {
      stopCam(); c.textContent = '';
      var age = (o.age != null ? o.age : '') + (o.sex ? ' | ' + String(o.sex).toLowerCase() : '');
      c.appendChild(el('div', 'ck', [el('div', 'ckname', [o.name + (age ? ' (' + age + ')' : '')]), el('div', 'cktests', [(o.tests || []).join(', ')]),
        el('div', 'ckvials', st.vials.map(function (v) { return el('div', null, [v.type.toUpperCase() + ' : ' + v.barcode]); })),
        el('div', 'ckexp', ['Report expected in 24 Hours']), el('div', 'ckproc', ['Your order will be processed at Trinetri Diagnostics'])]));
      var sf = el('div', 'cksel');
      var cap = el('button', { type: 'button', class: 'btn selfiebtn', text: st.selfie ? 'Retake Selfie' : 'Capture Selfie', onclick: function () { shot('user', function (d) { PIC.selfie = d; post('/selfie', { image: d }, 'Selfie saved'); }); } });
      sf.appendChild(cap); if (st.selfie && PIC.selfie) sf.appendChild(el('button', { type: 'button', class: 'link', text: 'View Image', onclick: function () { showPhoto(PIC.selfie); } })); else if (st.selfie) sf.appendChild(el('span', 'meta', ['Saved']));
      c.appendChild(sf); c.appendChild(el('div', 'cknote', ['Note: Take Selfie while removing PPE']));
      c.appendChild(el('button', { type: 'button', class: 'link', style: 'margin:10px 0', text: '← Back to vial scan', onclick: function () { stage = 'scan'; render(); } }));
      var bar = el('div', 'pbar'), sub = el('button', { type: 'button', class: 'btn pbtn go', text: 'Submit  ›', onclick: function () { var self = this; if (confirm('Confirm that the sample of ' + o.name + ' has been collected?')) act('collected', 'Marked as collected').call(self); } });
      bar.appendChild(el('div', 'ptot', [el('b', { text: due0() })])); sub.disabled = !st.complete; bar.appendChild(sub); c.appendChild(bar);
      if (st.missing.length) c.appendChild(el('div', 'meta', ['Still needed: ' + st.missing.join('; ')]));
    }
    function due0() { return (o.due != null && o.due > 0) ? 'To collect: ₹' + o.due : 'Paid'; }
    c.appendChild(el('div', 'empty', ['Loading...']));
    api('GET', base + '/vials').then(function (r) { st = r; if (st.filled && st.empty && st.vials.length && st.vials.every(function (v) { return v.barcode; })) stage = 'checkout'; if (!st.vials.length) api('POST', base + '/vials/plan', { types: plannedTypes(o) }).then(function (r2) { st = r2; render(); }).catch(function (e) { toast(e.message); st = r; render(); }); else render(); }).catch(function (e) { c.textContent = ''; c.appendChild(el('div', 'empty', [e.message])); });
    return c;
  }
  /* ---- extra beneficiaries (family members) added at the door; each one repeats the same sample process ---- */
  var CATL = null;
  function loadCatalog(cb) {
    if (CATL) return cb(CATL);
    function js(src, ok) { var x = document.createElement('script'); x.src = src; x.onload = ok; x.onerror = function () { toast('Could not load the test list. Check the internet and try again.'); }; document.head.appendChild(x); }
    function build() {
      var C = window.CATALOG || {}, hid = {}, ed = C.editedTests || {}; (C.hiddenTests || []).forEach(function (h) { hid[h] = 1; });
      var tests = (window.RAW || []).filter(function (r) { return !hid[r[0] + ':' + r[1]]; }).map(function (r) { var e = ed[r[0] + ':' + r[1]]; return { key: r[0] + ':' + r[1], name: (e && e.n) || r[2], price: e && e.m > 0 ? e.m : r[3] }; })
        .concat((C.extraTests || []).filter(function (t) { return !hid['T:' + t.k]; }).map(function (t) { return { key: 'T:' + t.k, name: t.n, price: t.m }; }));
      CATL = (C.packages || []).map(function (p) { return { key: 'K:' + p.id, name: p.name, price: p.price, pkg: true }; }).concat(tests); cb(CATL);
    }
    js('data.js', function () { js('catalog.js', build); });
  }
  function beneCard(o) {
    var c = el('div', 'card bene'); c.appendChild(el('div', 'nm', ['Beneficiaries']));
    c.appendChild(el('div', 'meta', ['Family member or reference with you? Add them here and collect their sample the same way.']));
    (o.bene || []).forEach(function (b) {
      var done = b.ph_status === 'collected', row = el('button', { type: 'button', class: 'brow', onclick: function () { location.hash = '#order/' + encodeURIComponent(b.code); } }, [
        el('span', 'bav', [b.name.charAt(0).toUpperCase()]), el('span', 'bnm', [el('b', { text: b.name }), el('small', { text: (b.age != null ? b.age + ' yrs' : '') + (b.sex ? ' - ' + b.sex : '') + ' - ' + b.code })]),
        el('span', 'bst' + (done ? ' ok' : ''), [done ? 'Collected' : 'Open ›'])]); c.appendChild(row);
    });
    c.appendChild(el('button', { type: 'button', class: 'btn pri', style: 'width:100%;margin-top:10px', text: '+ Add Beneficiary', onclick: function () { addBeneficiary(o); } })); return c;
  }
  function addBeneficiary(o) {
    loadCatalog(function (cat) {
      var chosen = [], bg = el('div', 'modalbg'), m = el('div', 'modal bmodal'), msg = el('p', 'msg');
      var nm = el('input', { type: 'text', placeholder: 'Full name', maxlength: 60, autocomplete: 'off' }), age = el('input', { type: 'text', inputmode: 'numeric', placeholder: 'Age', maxlength: 3, style: 'width:90px' });
      var sex = el('select', null, [el('option', { value: '', text: 'Sex' }), el('option', { value: 'M', text: 'Male' }), el('option', { value: 'F', text: 'Female' })]);
      var q = el('input', { type: 'search', placeholder: 'Search tests or packages', autocomplete: 'off' }), res = el('div', 'bres'), sel = el('div', 'bsel'), tot = el('div', 'btot');
      age.addEventListener('input', function () { age.value = age.value.replace(/\D/g, ''); });
      function drawSel() {
        sel.textContent = ''; chosen.forEach(function (t, i) { sel.appendChild(el('span', 'chip', [window.TVIAL && TVIAL.node ? TVIAL.node(t.name, 18) : '', t.name + ' - ₹' + t.price, el('button', { type: 'button', 'aria-label': 'Remove', text: '×', onclick: function () { chosen.splice(i, 1); drawSel(); search(); } })])); });
        tot.textContent = chosen.length ? 'Total: ₹' + chosen.reduce(function (a, t) { return a + t.price; }, 0) : '';
      }
      function search() {
        res.textContent = ''; var terms = q.value.toLowerCase().split(/\s+/).filter(Boolean); if (!terms.length) return; var n = 0;
        for (var i = 0; i < cat.length && n < 25; i++) { var t = cat[i], hay = (t.name + ' ' + t.key).toLowerCase(); if (terms.every(function (w) { return hay.indexOf(w) >= 0; }) && !chosen.some(function (x) { return x.key === t.key; })) {
          n++; (function (t) { res.appendChild(el('button', { type: 'button', class: 'bopt', onclick: function () { chosen.push(t); q.value = ''; drawSel(); search(); } }, [el('span', { text: t.name }), el('b', { text: '₹' + t.price })])); })(t); } }
        if (!n) res.appendChild(el('div', 'meta', ['No matching test.']));
      }
      q.addEventListener('input', search);
      function close() { bg.remove(); }
      var save = el('button', { type: 'button', class: 'btn pri', text: 'Add & start collection', onclick: function () {
        if (nm.value.trim().length < 2) { say(msg, 'Enter the name.', 'err'); return; } if (!age.value) { say(msg, 'Enter the age.', 'err'); return; } if (!sex.value) { say(msg, 'Choose male or female.', 'err'); return; } if (!chosen.length) { say(msg, 'Add at least one test.', 'err'); return; }
        save.disabled = true; say(msg, 'Adding...', '');
        api('POST', '/staff/phleb/orders/' + encodeURIComponent(o.code) + '/beneficiary', { name: nm.value.trim(), age: parseInt(age.value, 10), sex: sex.value, tests: chosen.map(function (t) { return t.key; }) })
          .then(function (r) { close(); toast('Beneficiary added'); location.hash = '#order/' + encodeURIComponent(r.order.code); }).catch(function (e) { save.disabled = false; say(msg, e.message, 'err'); });
      } });
      m.appendChild(el('h3', { text: 'Add Beneficiary' })); m.appendChild(nm); m.appendChild(el('div', 'bar2', [age, sex])); m.appendChild(q); m.appendChild(res); m.appendChild(sel); m.appendChild(tot); m.appendChild(msg);
      m.appendChild(el('div', 'btns', [el('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: close }), save])); bg.appendChild(m); bg.addEventListener('click', function (e) { if (e.target === bg) close(); }); document.body.appendChild(bg); nm.focus();
    });
  }
  function editTests(o, after) {
    loadCatalog(function (cat) {
      var rm = {}, add = [], bg = el('div', 'modalbg'), m = el('div', 'modal bmodal'), msg = el('p', 'msg'), cur = el('div', 'bsel'), res = el('div', 'bres'), tot = el('div', 'btot');
      var q = el('input', { type: 'search', placeholder: 'Search tests or packages to add', autocomplete: 'off' }), items = o.test_items || (o.tests || []).map(function (n) { return { name: n, price: 0 }; });
      function drawCur() {
        cur.textContent = ''; var t = 0;
        items.forEach(function (x, i) { if (rm[i]) return; t += x.price; cur.appendChild(el('span', 'chip', [window.TVIAL && TVIAL.node ? TVIAL.node(x.name, 18) : '', x.name + ' - ₹' + x.price, el('button', { type: 'button', 'aria-label': 'Remove', text: '×', onclick: function () { rm[i] = 1; drawCur(); } })])); });
        add.forEach(function (x, i) { t += x.price; cur.appendChild(el('span', 'chip new', [window.TVIAL && TVIAL.node ? TVIAL.node(x.name, 18) : '', x.name + ' - ₹' + x.price + ' (new)', el('button', { type: 'button', 'aria-label': 'Remove', text: '×', onclick: function () { add.splice(i, 1); drawCur(); } })])); });
        tot.textContent = 'Total: ₹' + t;
      }
      function search() {
        res.textContent = ''; var terms = q.value.toLowerCase().split(/\s+/).filter(Boolean); if (!terms.length) return; var n = 0;
        for (var i = 0; i < cat.length && n < 25; i++) { var t = cat[i], hay = (t.name + ' ' + t.key).toLowerCase(); if (terms.every(function (w) { return hay.indexOf(w) >= 0; }) && !add.some(function (x) { return x.key === t.key; }) && !items.some(function (x, k) { return !rm[k] && x.name === t.name; })) {
          n++; (function (t) { res.appendChild(el('button', { type: 'button', class: 'bopt', onclick: function () { add.push(t); q.value = ''; drawCur(); search(); } }, [el('span', { text: t.name }), el('b', { text: '₹' + t.price })])); })(t); } }
        if (!n) res.appendChild(el('div', 'meta', ['No matching test.']));
      }
      q.addEventListener('input', search); drawCur();
      function close() { bg.remove(); }
      var save = el('button', { type: 'button', class: 'btn pri', text: 'Save tests', onclick: function () {
        var rr = []; Object.keys(rm).forEach(function (i) { rr.push(Number(i)); }); if (!rr.length && !add.length) { close(); return; }
        save.disabled = true; say(msg, 'Saving...', '');
        api('POST', '/staff/phleb/orders/' + encodeURIComponent(o.code) + '/tests', { remove: rr, add: add.map(function (t) { return t.key; }) }).then(function (r) { close(); toast('Tests updated'); after(r.order); }).catch(function (e) { save.disabled = false; say(msg, e.message, 'err'); });
      } });
      m.appendChild(el('h3', { text: 'Add / Edit Tests' })); m.appendChild(el('div', 'meta', [o.name + ' (' + o.code + ')'])); m.appendChild(cur); m.appendChild(tot); m.appendChild(q); m.appendChild(res); m.appendChild(msg);
      m.appendChild(el('div', 'btns', [el('button', { type: 'button', class: 'btn', text: 'Cancel', onclick: close }), save])); bg.appendChild(m); bg.addEventListener('click', function (e) { if (e.target === bg) close(); }); document.body.appendChild(bg);
    });
  }
  V.order = function (page, code) {
    header('Visit Order', '#orders'); var box = el('div'); page.appendChild(box);
    function act(a, label) { return function () { var btn = this; btn.disabled = true; api('POST', '/staff/phleb/orders/' + encodeURIComponent(code) + '/' + a).then(function (r) { toast(label); if (a === 'release') location.hash = r.order.parent ? '#order/' + encodeURIComponent(r.order.parent) : '#orders'; else if (a === 'collected' && r.order.parent) location.hash = '#order/' + encodeURIComponent(r.order.parent); else draw(r.order); }).catch(function (e) { btn.disabled = false; toast(e.message); }); }; }
    function draw(o) {
      box.textContent = ''; if (o.parent) header('Beneficiary', '#order/' + encodeURIComponent(o.parent));
      var dt = el('div', 'card dt'), tests = el('ul', 'tests'); o.tests.forEach(function (t) { var P = (window.CATALOG && window.CATALOG.packages) || [], inc = null; P.forEach(function (p) { if (p.name === t && (p.includes || []).length) inc = p.includes; }); tests.appendChild(el('li', null, [window.TVIAL && TVIAL.node(t, 46), ' ' + t, inc ? el('div', 'pkinc', ['Includes: ' + inc.join(' \u00b7 ')]) : null])); }); tests.hidden = false;
      var fast = el('div', 'meta', [o.fasting ? 'Fasting of 10 to 12 hours is needed for these tests. Please confirm with the patient.' : 'No fasting is needed.']); fast.hidden = true;
      dt.appendChild(el('div', 'row', [el('div', 'grow', [el('div', 'nm', [o.name]), el('div', 'id', [o.code]), el('div', 'meta', [when(o)]), el('div', 'meta', [(o.bene && o.bene.length ? (o.bene.length + 1) + ' Beneficiaries - this one' : o.parent ? 'Beneficiary of ' + o.parent : '1 Beneficiary') + (o.age != null ? ' - ' + o.age + ' yrs' : '') + (o.sex ? ' - ' + ({ M: 'Male', F: 'Female', O: 'Other' }[o.sex] || '') : '')])]),
        el('a', { class: 'call', href: 'tel:+91' + o.mobile, 'aria-label': 'Call patient' }, [el('span', { html: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + ICON.call + '</svg>' })])]));
      dt.appendChild(el('button', { type: 'button', class: 'link', text: 'Tests (' + o.tests.length + ') - tap to hide', onclick: function () { tests.hidden = !tests.hidden; } })); dt.appendChild(tests);
      if (o.ph_status === 'assigned' || o.ph_status === 'accepted' || o.ph_status === 'started') dt.appendChild(el('button', { type: 'button', class: 'btn', style: 'width:100%;margin:6px 0', text: '+ Add / Edit Tests', onclick: function () { editTests(o, function (n) { draw(n); }); } }));
      dt.appendChild(el('button', { type: 'button', class: 'link', text: o.fasting ? 'Check Fasting' : 'Fasting info', onclick: function () { fast.hidden = !fast.hidden; } })); dt.appendChild(fast);
      dt.appendChild(el('div', 'addr', [o.addr || 'Address not given. Call the patient.']));
      if (o.addr) dt.appendChild(el('a', { class: 'link', href: 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(o.addr), target: '_blank', rel: 'noopener', text: 'Open in Maps' }));
      if (o.due > 0) dt.appendChild(el('div', 'meta', ['Amount to collect from the patient: Rs. ' + o.due]));
      if (o.notes) dt.appendChild(el('div', 'meta', ['Note: ' + o.notes]));
      dt.appendChild(el('span', 'st ' + (o.ph_status || ''), ['Status : ' + (STLAB[o.ph_status] || 'OPEN')]));
      var b = el('div', 'btns');
      if (o.ph_status === 'assigned') b.appendChild(el('button', { type: 'button', class: 'btn pri', text: 'Accept order', onclick: act('accept', 'Accepted') }));
      if (o.ph_status === 'assigned' || o.ph_status === 'accepted') {
        var opens = o.slot_at ? o.slot_at - 3 * 3600000 : 0, wait = opens - Date.now();   /* Start opens 3 hours before the visit */
        if (wait > 0) {
          b.appendChild(el('div', 'meta', ['Start opens 3 hours before the visit, at ' + new Date(opens).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) + '.']));
          if (wait < 2147000000) setTimeout(function () { if (document.body.contains(dt)) draw(o); }, wait + 500);
        } else b.appendChild(el('button', { type: 'button', class: 'btn pri', text: 'Start', onclick: act('start', 'Started. Safe travels.') }));
      }
      dt.appendChild(b); box.appendChild(dt);
      if (o.ph_status === 'started' && !o.pin_ok) box.appendChild(pinCard(o, draw)); else if (o.ph_status === 'started' || (o.ph_status === 'collected' && o.pin_ok)) dt.insertBefore(el('div', 'pinok', [tick(22), 'Patient PIN verified']), b);
      if (o.ph_status === 'started' && o.pin_ok && !o.parent) box.appendChild(beneCard(o));
      if (o.ph_status === 'started' && o.pin_ok) box.appendChild(sampleCard(o, draw, act));
      if (o.ph_status === 'collected') box.appendChild(payCard(o));
      if (o.ph_status !== 'collected' && !o.parent && !(o.bene && o.bene.length)) box.appendChild(el('button', { type: 'button', class: 'btn', style: 'width:100%', text: 'Order release', onclick: function () { var self = this; if (confirm('Release this visit back to the pool? Another phlebotomist can pick it.')) act('release', 'Released').call(self); } }));
    }
    box.appendChild(el('div', 'empty', ['Loading...']));
    api('GET', '/staff/phleb/orders/' + encodeURIComponent(code)).then(function (d) { draw(d.order); }).catch(function (e) { box.textContent = ''; box.appendChild(el('div', 'empty', [e.message])); });
  };
  V.schedule = function (page) {
    header('Schedule', true);
    var data = null, sel = '', picked = {}, strip = el('div', 'dstrip'), body = el('div'), ms = el('p', 'msg');
    var DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    function parts(d) { var a = d.split('-'); return new Date(+a[0], +a[1] - 1, +a[2]); }
    function longd(d) { var x = parts(d); return p2(x.getDate()) + '-' + MON[x.getMonth()] + '-' + x.getFullYear(); }
    function hh(h) { return p2(h) + ':00'; }
    function cur() { return data.days.filter(function (x) { return x.day === sel; })[0]; }
    function pickDay(d) { sel = d; var c = cur(); picked = {}; if (c.state === 'yes') c.slots.forEach(function (h) { picked[h] = true; }); say(ms, '', ''); draw(); }
    function allSlots() { var o = {}; for (var h = data.first; h <= data.last; h++) o[h] = true; return o; }
    function save(avail, slots, jump) {
      say(ms, 'Saving...', '');
      api('POST', '/staff/phleb/schedule', { day: sel, available: avail, slots: slots }).then(function (r) {
        data = r; say(ms, '', ''); toast(avail ? 'Slots confirmed for ' + longd(sel) : 'Marked not available on ' + longd(sel));
        var nxt = data.days.filter(function (x) { return x.state === 'unset'; })[0]; pickDay(jump && nxt ? nxt.day : sel);
      }).catch(function (e) { say(ms, e.message, 'err'); });
    }
    function draw() {
      strip.textContent = '';
      data.days.forEach(function (d) {
        var x = parts(d.day); strip.appendChild(el('button', { type: 'button', class: 'dchip ' + d.state + (d.day === sel ? ' cur' : ''), onclick: function () { pickDay(d.day); } }, [el('span', 'dw', [DOW[x.getDay()]]), el('b', { text: p2(x.getDate()) }), el('span', 'dm', [MON[x.getMonth()]])]));
      });
      var c = cur(); body.textContent = '';
      var yes = el('button', { type: 'button', class: 'yn yes' + (c.state === 'yes' || Object.keys(picked).length ? ' on' : ''), text: 'YES', onclick: function () { picked = allSlots(); c.state = 'yes'; draw(); } }),
        no = el('button', { type: 'button', class: 'yn no' + (c.state === 'no' ? ' on' : ''), text: 'NO', onclick: function () { save(false, [], true); } });
      body.appendChild(el('div', 'qrow', [el('span', 'q', ['Are you available on']), el('b', { text: longd(sel) }), yes, no]));
      if (c.on_leave) body.appendChild(el('div', 'leavebar', ['You have leave applied on this date.']));
      if (c.state === 'no') body.appendChild(el('div', 'empty', ['You marked not available on this date.']));
      if (c.state === 'yes') {
        var g = el('div', 'slots');
        for (var h = data.first; h <= data.last; h++) (function (h) { g.appendChild(el('button', { type: 'button', class: 'slot' + (picked[h] ? ' on' : ''), text: hh(h), onclick: function () { if (picked[h]) delete picked[h]; else picked[h] = true; draw(); } })); })(h);
        body.appendChild(el('div', 'selrow', [el('span', { class: 'note', text: Object.keys(picked).length + ' of ' + (data.last - data.first + 1) + ' slots selected' }), el('button', { type: 'button', class: 'link', text: Object.keys(picked).length === data.last - data.first + 1 ? 'Clear all' : 'Select all', onclick: function () { picked = Object.keys(picked).length === data.last - data.first + 1 ? {} : allSlots(); draw(); } })]));
        body.appendChild(g);
        body.appendChild(el('button', { type: 'button', class: 'big', style: 'margin-top:14px', text: 'Confirm Slots', onclick: function () { var s = Object.keys(picked).map(Number); if (!s.length) { say(ms, 'Choose at least one slot, or tap NO.', 'err'); return; } save(true, s, true); } }));
      }
    }
    page.appendChild(el('div', 'note2', ['Tell the lab which days and hours you can take home visits in the next 8 days.']));
    page.appendChild(strip); page.appendChild(body); page.appendChild(ms);
    api('GET', '/staff/phleb/schedule').then(function (d) { data = d; var first = d.days.filter(function (x) { return x.state === 'unset'; })[0] || d.days[0]; pickDay(first.day); }).catch(function (e) { say(ms, e.message, 'err'); });
  };
  V.leave = function (page) {
    header('Leave'); var today = new Date(); var iso = today.getFullYear() + '-' + p2(today.getMonth() + 1) + '-' + p2(today.getDate());
    var f = el('input', { type: 'date', min: iso, value: iso }), t = el('input', { type: 'date', min: iso, value: iso }), r = el('input', { placeholder: 'Reason (optional)', maxlength: '150' }), ms = el('p', 'msg'), list = el('div');
    page.appendChild(el('div', 'form', [el('label', { text: 'From' }), f, el('label', { text: 'To' }), t, el('label', { text: 'Reason' }), r,
      el('button', { type: 'button', class: 'big', text: 'Apply for leave', onclick: function () { say(ms, 'Saving...', ''); api('POST', '/staff/phleb/leaves', { from: f.value, to: t.value, reason: r.value }).then(function () { say(ms, 'Leave saved. The lab can see it.', 'ok'); r.value = ''; load(); }).catch(function (e) { say(ms, e.message, 'err'); }); } }), ms]));
    page.appendChild(el('div', 'sec', ['Your upcoming leave'])); page.appendChild(list);
    function load() { api('GET', '/staff/phleb/leaves').then(function (d) { list.textContent = ''; if (!d.leaves.length) list.appendChild(el('div', 'empty', ['No leave planned.'])); d.leaves.forEach(function (x) { list.appendChild(el('div', 'card', [el('div', 'nm', [x.from === x.to ? x.from : x.from + ' to ' + x.to]), x.reason ? el('div', 'meta', [x.reason]) : null, el('div', 'btns', [el('button', { type: 'button', class: 'btn', text: 'Cancel leave', onclick: function () { api('POST', '/staff/phleb/leaves/' + x.id + '/cancel').then(load).catch(function (e) { toast(e.message); }); } })])])); }); }).catch(function (e) { toast(e.message); }); }
    load();
  };
  V.password = function (page) {
    header('Password'); var o = el('input', { type: 'password', autocomplete: 'current-password' }), n = el('input', { type: 'password', autocomplete: 'new-password' }), n2 = el('input', { type: 'password', autocomplete: 'new-password' }), ms = el('p', 'msg');
    page.appendChild(el('div', 'form', [el('label', { text: 'Current password' }), o, el('label', { text: 'New password (8+ characters)' }), n, el('label', { text: 'Repeat the new password' }), n2,
      el('button', { type: 'button', class: 'big', text: 'Change password', onclick: function () { if (n.value !== n2.value) return say(ms, 'The two new passwords do not match.', 'err'); say(ms, 'Saving...', ''); api('POST', '/staff/password', { old: o.value, new: n.value }).then(function () { o.value = n.value = n2.value = ''; say(ms, 'Password changed.', 'ok'); }).catch(function (e) { say(ms, e.message, 'err'); }); } }), ms]));
    if (window.TRIN_PWEYE) window.TRIN_PWEYE();
  };

  function route() {
    if (!ME) return; clearInterval(timer);
    var parts = location.hash.replace(/^#/, '').split('/'), v = V[parts[0]] ? parts[0] : 'home', arg = parts[1] ? decodeURIComponent(parts[1]) : '';
    var page = $('#page'); page.textContent = ''; V[v](page, arg); window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  function enter(staff, token) {
    if (staff.role !== 'phlebotomist') { TOKEN = ''; tok(null); say($('#lmsg'), staff.role === 'admin' || staff.role === 'reception' || staff.role === 'technician' ? 'This app is for phlebotomists. Staff logins use the lab console.' : 'This login cannot use this app.', 'err'); $('#login').hidden = false; return; }
    ME = staff; TOKEN = token; tok(token); $('#login').hidden = true; $('#app').hidden = false; route(); checkAttendance();
  }
  /* ---------- daily attendance: selfie + GPS, asked on the first open of each day ---------- */
  var attOpen = false;
  function checkAttendance() {
    if (!ME || attOpen) return;
    api('GET', '/staff/phleb/home', undefined, true).then(function (h) { if (!h.attendance && !h.on_leave) attendance(); }).catch(function () { });
  }
  document.addEventListener('visibilitychange', function () { if (!document.hidden) checkAttendance(); });
  var PIN_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s7-6.2 7-12a7 7 0 10-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/></svg>';
  var CAM_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  var OK_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 13l4 4 10-10"/></svg>';
  var FACE = '<svg viewBox="0 0 64 64" width="96" height="96" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"><circle cx="32" cy="24" r="11"/><path d="M10 58c2-13 12-19 22-19s20 6 22 19"/></svg>';
  function attendance() {
    attOpen = true; var shot = '', pos = null, stream = null, busy = false, clock = null;
    var ov = el('div', 'att'), msg = el('p', 'msg'), video = el('video', { autoplay: '', playsinline: '', muted: '' }), main = el('button', { type: 'button', class: 'btn', text: 'Capture Selfie' }),
      file = el('input', { type: 'file', accept: 'image/*', capture: 'user', hidden: 'hidden' }), photo = el('img', { alt: 'Your selfie' }), frame = el('div', 'frame'), faceEl = el('span', { class: 'face', html: FACE }),
      sCam = el('div', 'step on', [el('span', { class: 'ic', html: CAM_SVG }), 'Selfie']), sLoc = el('div', 'step', [el('span', { class: 'ic', html: PIN_SVG }), el('span', { class: 'lt', text: 'Location' })]), sOk = el('div', 'step', [el('span', { class: 'ic', html: OK_SVG }), 'Mark']);
    video.muted = true; video.hidden = true; photo.hidden = true;
    for (var i = 0; i < 9; i++) ov.appendChild(el('i', { class: 'bub b' + i }));
    var hr = new Date().getHours(), hi = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening', tEl = el('div', 'tm'), dEl = el('div', 'dt');
    function tick() { var d = new Date(); tEl.textContent = tm(d); dEl.textContent = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()] + ', ' + d.getDate() + ' ' + MON[d.getMonth()] + ' ' + d.getFullYear(); }
    tick(); clock = setInterval(tick, 20000);
    frame.appendChild(el('div', 'ring')); frame.appendChild(el('div', 'inner', [faceEl, video, photo, el('div', 'scan')]));
    var sheet = el('div', 'sheet', [el('div', 'steps', [sCam, el('span', 'ln'), sLoc, el('span', 'ln'), sOk]), msg, main, file]);
    ov.appendChild(el('div', 'atop', [el('div', 'hi', [hi + ',']), el('div', 'nm2', [ME.name]), tEl, dEl])); ov.appendChild(frame); ov.appendChild(el('div', 'hint', ['Mark your attendance to start your day'])); ov.appendChild(sheet); document.body.appendChild(ov);
    function stopCam() { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } }
    function done(el_) { el_.classList.add('on'); }
    function locate() {
      pos = null; sLoc.className = 'step busy'; sLoc.querySelector('.lt').textContent = 'Locating...';
      if (!navigator.geolocation) { sLoc.className = 'step bad'; say(msg, 'This phone cannot share its location.', 'err'); return; }
      navigator.geolocation.getCurrentPosition(function (p) { pos = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }; sLoc.className = 'step on'; sLoc.querySelector('.lt').textContent = 'Location locked'; ready(); }, function (e) {
        sLoc.className = 'step bad'; sLoc.querySelector('.lt').textContent = 'Location needed';
        say(msg, e.code === 1 ? 'Allow location access for this site in the browser settings, then tap Retake.' : 'Could not get your location. Switch on GPS and tap Retake.', 'err'); retake();
      }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    }
    function useImage(img) {
      var w = img.videoWidth || img.naturalWidth, h = img.videoHeight || img.naturalHeight, k = Math.min(1, 480 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); shot = c.toDataURL('image/jpeg', 0.7); stopCam(); video.hidden = true; faceEl.hidden = true; photo.src = shot; photo.hidden = false; frame.className = 'frame done';
      main.textContent = 'Getting location...'; main.disabled = true; say(msg, '', ''); locate();
    }
    function ready() { if (!shot || !pos) return; say(msg, '', ''); main.disabled = false; main.textContent = 'Proceed'; main.className = 'btn pri'; main.onclick = send; retake(); }
    function retake() {
      if (ov.querySelector('.rt')) return;
      sheet.appendChild(el('button', { type: 'button', class: 'rt', text: 'Retake selfie', onclick: function () { shot = ''; pos = null; photo.hidden = true; faceEl.hidden = false; frame.className = 'frame'; main.className = 'btn'; main.disabled = false; main.textContent = 'Capture Selfie'; main.onclick = capture; sLoc.className = 'step'; sLoc.querySelector('.lt').textContent = 'Location'; sOk.className = 'step'; var r = ov.querySelector('.rt'); if (r) r.remove(); say(msg, '', ''); } }));
    }
    function send() {
      if (busy) return; busy = true; main.disabled = true; say(msg, 'Saving your attendance...', '');
      api('POST', '/staff/phleb/attendance', { selfie: shot, lat: pos.lat, lng: pos.lng, acc: pos.acc }).then(function () {
        done(sOk); clearInterval(clock); ov.classList.add('ok'); frame.className = 'frame done';
        ov.appendChild(el('div', 'okpop', [el('span', { class: 'vbig', html: '<svg viewBox="0 0 52 52" width="110" height="110"><circle class="tc" cx="26" cy="26" r="23" fill="#e6f5ec"/><path class="tk" fill="none" d="M14 27l8 8 16-17"/></svg>' }), el('div', 'nm3', ['Attendance marked']), el('div', 'meta2', ['Have a safe day, ' + ME.name.split(' ')[0] + '.'])]));
        setTimeout(function () { ov.remove(); attOpen = false; route(); }, 1900);
      }).catch(function (e) { busy = false; main.disabled = false; say(msg, e.message, 'err'); });
    }
    function capture() {
      locate();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { file.click(); return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then(function (s) {
        stream = s; video.srcObject = s; video.hidden = false; faceEl.hidden = true; frame.className = 'frame live'; video.play().catch(function () { }); main.textContent = 'Take photo'; main.className = 'btn pri'; main.disabled = false;
        main.onclick = function () { if (!video.videoWidth) return; useImage(video); };
      }).catch(function () { file.click(); });
    }
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; if (!f) return; var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () { useImage(im); URL.revokeObjectURL(u); }; im.onerror = function () { say(msg, 'Could not read that photo. Please try again.', 'err'); }; im.src = u;
    });
    main.onclick = capture;
  }

  $('#fl').addEventListener('submit', function (e) {
    e.preventDefault(); var m = $('#lmsg'), u = $('#lu').value.trim(), p = $('#lp').value; if (!u || !p) return say(m, 'Enter your username and password.', 'err');
    say(m, 'Logging in...', ''); api('POST', '/staff/login', { username: u, password: p }, true).then(function (r) { $('#lp').value = ''; say(m, '', ''); enter(r.staff, r.token); }).catch(function (er) { say(m, er.message, 'err'); });
  });
  var saved = tok();
  if (saved) { TOKEN = saved; api('GET', '/staff/me', undefined, true).then(function (r) { enter(r.staff, saved); }).catch(function () { TOKEN = ''; tok(null); $('#login').hidden = false; }); } else $('#login').hidden = false;
})();
