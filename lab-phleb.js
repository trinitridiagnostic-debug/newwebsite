/* Trinetri Diagnostics lab console: Phlebotomists tab (list, add, edit, delete, and how many we have in each district / taluk). */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, fld = L.fld, api = L.api, toast = L.toast, say = L.say, can = L.can, modal = L.modal, K = window.KARNATAKA || {};
  /* PIN code chips: type a 6-digit code and press Enter, comma or space; paste a list; click x to remove */
  function pinBox(initial) {
    var pins = [], list = el('div', 'pinchips'), inp = el('input', { inputmode: 'numeric', placeholder: 'Type PIN code, press Enter', maxlength: '40', autocomplete: 'off' }), msg = el('div', 'note'), node = el('div', 'pinbox', [list, inp, msg]);
    function draw() { list.textContent = ''; pins.forEach(function (c, i) { list.appendChild(el('span', 'pinchip', [c, el('button', { type: 'button', 'aria-label': 'Remove ' + c, text: '\u00d7', onclick: function () { pins.splice(i, 1); draw(); } })])); }); }
    function take() {
      var bad = []; String(inp.value).split(/[^0-9]+/).forEach(function (v) { if (!v) return; if (!/^[1-9]\d{5}$/.test(v)) { bad.push(v); return; } if (pins.indexOf(v) < 0) { if (pins.length >= 30) { msg.textContent = 'Up to 30 PIN codes.'; return; } pins.push(v); } });
      inp.value = bad.join(' '); msg.textContent = bad.length ? 'Not a valid 6-digit PIN code: ' + bad.join(', ') : ''; draw();
    }
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ',' || e.key === ' ') { e.preventDefault(); take(); } else if (e.key === 'Backspace' && !inp.value && pins.length) { pins.pop(); draw(); } });
    inp.addEventListener('paste', function () { setTimeout(take, 0); }); inp.addEventListener('blur', take);
    (initial || []).forEach(function (c) { if (pins.indexOf(c) < 0) pins.push(c); }); draw();
    return { node: node, get: function () { take(); return pins.slice(); } };
  }
  /* ---- download the list as CSV or a real Excel (.xlsx) file, built in the browser ---- */
  function crc32(u8) { var t = crc32.t; if (!t) { t = crc32.t = []; for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } } var r = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) r = t[(r ^ u8[i]) & 255] ^ (r >>> 8); return (r ^ 0xFFFFFFFF) >>> 0; }
  function zipStore(files) {   /* files: [{name, data(Uint8Array)}] -> Uint8Array of a .zip with no compression */
    var enc = new TextEncoder(), parts = [], cd = [], off = 0;
    function u16(v) { return [v & 255, (v >> 8) & 255]; } function u32(v) { return [v & 255, (v >> 8) & 255, (v >> 16) & 255, (v >>> 24) & 255]; }
    files.forEach(function (f) {
      var nm = enc.encode(f.name), crc = crc32(f.data), h = [].concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(f.data.length), u32(f.data.length), u16(nm.length), u16(0));
      parts.push(new Uint8Array(h), nm, f.data);
      cd.push(new Uint8Array([].concat(u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(crc), u32(f.data.length), u32(f.data.length), u16(nm.length), u16(0), u16(0), u16(0), u16(0), u32(0), u32(off))), nm);
      off += h.length + nm.length + f.data.length;
    });
    var cdLen = cd.reduce(function (s, p) { return s + p.length; }, 0);
    parts = parts.concat(cd, [new Uint8Array([].concat(u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(cdLen), u32(off), u16(0)))]);
    var total = parts.reduce(function (s, p) { return s + p.length; }, 0), out = new Uint8Array(total), pos = 0; parts.forEach(function (p) { out.set(p, pos); pos += p.length; }); return out;
  }
  function xlsxBlob(rows, sheet, widths) {
    var enc = new TextEncoder(), X = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''); };
    function col(i) { var s = ''; i++; while (i > 0) { var m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; }
    var sd = rows.map(function (r, ri) { return '<row r="' + (ri + 1) + '">' + r.map(function (v, ci) { var ref = col(ci) + (ri + 1); if (v === '' || v == null) return ''; return (typeof v === 'number') ? '<c r="' + ref + '"><v>' + v + '</v></c>' : '<c r="' + ref + '" t="inlineStr"' + (ri === 0 ? ' s="1"' : '') + '><is><t xml:space="preserve">' + X(v) + '</t></is></c>'; }).join('') + '</row>'; }).join('');
    var cols = '<cols>' + (widths || []).map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>'; }).join('') + '</cols>';
    var H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', files = [
      { name: '[Content_Types].xml', x: H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>' },
      { name: '_rels/.rels', x: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>' },
      { name: 'xl/workbook.xml', x: H + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="' + X(sheet) + '" sheetId="1" r:id="rId1"/></sheets></workbook>' },
      { name: 'xl/_rels/workbook.xml.rels', x: H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { name: 'xl/styles.xml', x: H + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF3F706A"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>' },
      { name: 'xl/worksheets/sheet1.xml', x: H + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>' + cols + '<sheetData>' + sd + '</sheetData></worksheet>' }];
    return new Blob([zipStore(files.map(function (f) { return { name: f.name, data: enc.encode(f.x) }; }))], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }
  function csvBlob(rows) { var t = rows.map(function (r) { return r.map(function (c) { c = c == null ? '' : String(c); if (/^[=+\-@]/.test(c)) c = "'" + c; return /[",\r\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n'); return new Blob(['\ufeff' + t], { type: 'text/csv;charset=utf-8' }); }
  function saveBlob(b, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
  function exportRows(list) {
    var head = ['S.No', 'Name', 'Mobile', 'Login username', 'District', 'Taluka', 'PIN codes', 'Joined on', 'Status', 'On leave today', 'Samples collected', 'Open visits', 'Advance days set', 'Added on'];
    return [head].concat(list.map(function (p, i) { return [i + 1, p.name, p.mobile, p.username, p.district, p.taluka, (p.pincodes || []).join(', '), p.joined, p.active ? 'Active' : 'Inactive', p.on_leave ? 'Yes' : 'No', p.served || 0, p.open || 0, p.sched_set || 0, p.created ? new Date(p.created + 19800000).toISOString().slice(0, 10) : '']; }));
  }
  function btn(text, cls, fn) { return el('button', { type: 'button', class: 'btn sm ' + (cls || ''), text: text, onclick: fn }); }
  var DISTRICTS = Object.keys(K).sort();
  function locPicker(d, t) {
    var ds = el('select', null, [el('option', { value: '', text: 'Select district' })].concat(DISTRICTS.map(function (x) { return el('option', { value: x, text: x, selected: x === d }); }))), ts = el('select');
    function fill() { ts.textContent = ''; ts.appendChild(el('option', { value: '', text: 'Select taluk' })); (K[ds.value] || []).forEach(function (x) { ts.appendChild(el('option', { value: x, text: x, selected: x === t })); }); ts.disabled = !ds.value; }
    ds.addEventListener('change', function () { t = ''; fill(); }); fill();
    return { ds: ds, ts: ts };
  }
  function form(p) {
    p = p || {};
    var name = el('input', { value: p.name || '', maxlength: '60', placeholder: 'Full name' }), mob = el('input', { value: p.mobile || '', inputmode: 'tel', maxlength: '10', placeholder: '10-digit mobile' }),
      user = el('input', { value: p.username || '', maxlength: '30', placeholder: 'Login username', autocapitalize: 'off' }), pw = el('input', { type: 'text', placeholder: p.id ? 'Leave empty to keep the same' : 'At least 8 characters', autocomplete: 'off' }),
      join = el('input', { type: 'date', value: p.joined || new Date(Date.now() + 19800000).toISOString().slice(0, 10) }),
      pcw = pinBox(p.pincodes || (p.pincode ? [p.pincode] : [])),
      loc = locPicker(p.district || '', p.taluka || ''), act = el('select', null, [el('option', { value: '1', text: 'Active', selected: p.active !== false }), el('option', { value: '0', text: 'Inactive (cannot log in)', selected: p.active === false })]);
    mob.addEventListener('input', function () { mob.value = mob.value.replace(/\D/g, '').slice(0, 10); });
    var ms = el('span', 'msg');
    var node = el('div', 'form2', [fld('Name', name, 'full'), fld('Mobile', mob), fld('Username', user), fld('District', loc.ds), fld('Taluk', loc.ts), fld('PIN codes (add as many as the phlebotomist covers)', pcw.node, 'full'), fld('Joining date (used in the offer letter)', join), fld(p.id ? 'New password' : 'Password', pw), p.id ? fld('Status', act) : null, ms]);
    return { node: node, ms: ms, body: function () { var b = { name: name.value, mobile: mob.value, district: loc.ds.value, taluka: loc.ts.value, pincodes: pcw.get(), joined: join.value, password: pw.value }; b.username = user.value; if (p.id) b.active = act.value === '1'; if (!b.password) delete b.password; return b; } };
  }
  L.views.phlebs = function (page, _a, done) {
    var rows = [], fd = '', ft = '', fs = '', canEdit = can('staff'), sumBox = el('div'), listBox = el('div');
    function load() {
      return api('GET', '/staff/phlebotomists').then(function (d) { rows = d.phlebotomists; draw(); }).catch(function (e) { L.fail(page, e); done(); });
    }
    function edit(p) {
      var f = form(p);
      modal(p ? 'Edit phlebotomist' : 'Add phlebotomist', f.node, [{ text: 'Cancel', cls: 'ghost' }, { text: 'Save', keep: true, fn: function (close) {
        say(f.ms, 'Saving...', 'info');
        api('POST', p ? '/staff/phlebotomists/' + encodeURIComponent(p.id) : '/staff/phlebotomists', f.body()).then(function (r) { close(); toast(!p && r.offer_sent ? 'Saved. Offer letter sent on WhatsApp.' : (!p && r.offer_error ? 'Saved. Offer letter not sent: ' + r.offer_error : 'Saved')); load(); }).catch(function (e) { say(f.ms, e.message, 'err'); });
      } }]);
    }
    function del(p) {
      L.confirmBox('Delete ' + p.name + '? Their login stops working and any unfinished visits go back to the open list. Past collected visits stay in the records.' + (p.open ? ' (' + p.open + ' unfinished visit' + (p.open > 1 ? 's' : '') + ' will be released.)' : ''), 'Delete', function () {
        api('POST', '/staff/phlebotomists/' + encodeURIComponent(p.id) + '/delete').then(function () { toast('Deleted'); load(); }).catch(function (e) { toast(e.message); });
      });
    }
    function schedule(p) {
      var box = el('div', null, [el('p', { class: 'note', text: 'Loading...' })]);
      modal('Advance schedule: ' + p.name, box, [{ text: 'Close', cls: 'ghost' }]);
      api('GET', '/staff/phlebotomists/' + encodeURIComponent(p.id) + '/schedule').then(function (d) {
        box.textContent = '';
        var yes = d.days.filter(function (x) { return x.state === 'yes'; }).length, no = d.days.filter(function (x) { return x.state === 'no'; }).length;
        box.appendChild(el('p', { class: 'note', text: yes + ' day' + (yes === 1 ? '' : 's') + ' available, ' + no + ' not available, ' + (d.days.length - yes - no) + ' not answered yet.' }));
        d.days.forEach(function (x) {
          var dt = new Date(x.day + 'T00:00:00'), label = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][dt.getDay()] + ', ' + dt.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][dt.getMonth()];
          var slots = el('div', 'slotrow');
          if (x.state === 'yes') for (var h = d.first; h <= d.last; h++) slots.appendChild(el('span', { class: 'sl' + (x.slots.indexOf(h) >= 0 ? ' on' : ''), text: ('0' + h).slice(-2) + ':00' }));
          box.appendChild(el('div', 'schday ' + x.state, [el('div', 'sh', [el('b', { text: label }), el('span', { class: 'sb', text: x.state === 'yes' ? 'Available (' + x.slots.length + ' slots)' : x.state === 'no' ? 'Not available' : 'Not answered' }), x.on_leave ? el('span', { class: 'sb lv', text: 'Leave' }) : null]), slots]));
        });
      }).catch(function (e) { box.textContent = ''; box.appendChild(el('p', { class: 'msg err', text: e.message })); });
    }
    function offerCtl(p) {
      if (!canEdit) return null;
      var base = '/staff/phlebotomists/' + encodeURIComponent(p.id) + '/offer', box = el('div', 'phc-offerbtns');
      box.appendChild(btn('Download', 'ghost', function () { api('GET', base, undefined, { blob: true }).then(function (b) { var u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = 'Offer-letter-' + p.name.replace(/[^A-Za-z0-9]+/g, '-') + '.pdf'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 20000); }).catch(function (e) { toast(e.message); }); }));
      var sb = btn('Send on WhatsApp', '', function () {
        sb.disabled = true; toast('Sending...');
        api('POST', base + '/send').then(function (r) { sb.disabled = false; toast(r.sent ? 'Offer letter sent on WhatsApp to ' + p.name : 'Not sent: ' + r.error); }).catch(function (e) { sb.disabled = false; toast(e.message); });
      });
      box.appendChild(sb);
      return box;
    }
    function counts() { var c = {}; rows.forEach(function (p) { if (p.active && p.district) c[p.district] = (c[p.district] || 0) + 1; }); return c; }
    function draw() {
      var act = rows.filter(function (p) { return p.active; }), c = counts(), keys = Object.keys(c).sort(), noLoc = act.filter(function (p) { return !p.district; }).length;
      sumBox.textContent = '';
      var onLv = act.filter(function (p) { return p.on_leave; }).length, openV = rows.reduce(function (a, p) { return a + (p.open || 0); }, 0), doneV = rows.reduce(function (a, p) { return a + (p.served || 0); }, 0);
      function tile(n, t, cls) { return el('div', 'phk ' + (cls || ''), [el('b', { text: String(n) }), el('span', { text: t })]); }
      sumBox.appendChild(el('div', 'phtiles', [tile(act.length, 'Active phlebotomists'), tile(act.length - onLv, 'Available today', 'ok'), tile(onLv, 'On leave today', onLv ? 'warn' : ''), tile(openV, 'Open visits'), tile(doneV, 'Samples collected')]));
      var chips = el('div', 'row');
      chips.appendChild(btn('All (' + act.length + ')', fd ? 'ghost' : '', function () { fd = ''; ft = ''; draw(); }));
      keys.forEach(function (k) { chips.appendChild(btn(k + ' (' + c[k] + ')', fd === k ? '' : 'ghost', function () { fd = k; ft = ''; draw(); })); });
      var talukCounts = {}; act.forEach(function (p) { if (p.district === fd && p.taluka) talukCounts[p.taluka] = (talukCounts[p.taluka] || 0) + 1; });
      var tk = fd ? Object.keys(talukCounts).sort() : [];
      var covered = keys.length, missing = DISTRICTS.filter(function (d) { return !c[d]; });
      sumBox.appendChild(el('section', 'card', [el('h2', { text: 'Coverage by district' }),
        el('p', { class: 'note', text: act.length + ' active phlebotomist' + (act.length === 1 ? '' : 's') + ' in ' + covered + ' of ' + DISTRICTS.length + ' districts' + (noLoc ? '. ' + noLoc + ' without a location set.' : '.') }), chips,
        tk.length ? el('div', 'row', [el('span', { class: 'note', text: 'Taluks in ' + fd + ':' })].concat(tk.map(function (x) { return btn(x + ' (' + talukCounts[x] + ')', ft === x ? '' : 'ghost', function () { ft = ft === x ? '' : x; draw(); }); }))) : null,
        missing.length ? el('details', null, [el('summary', { text: 'Districts with no phlebotomist (' + missing.length + ')' }), el('p', { class: 'note', text: missing.join(', ') })]) : null]));
      var shown = rows.filter(function (p) { return (!fd || p.district === fd) && (!ft || p.taluka === ft) && (!fs || p.name.toLowerCase().indexOf(fs.toLowerCase()) >= 0 || p.mobile.indexOf(fs) >= 0); });
      listBox.textContent = '';
      if (!shown.length) { listBox.appendChild(el('div', { class: 'empty', text: rows.length ? 'No phlebotomists match.' : 'No phlebotomists yet. Add the first one.' })); return; }
      var grid = el('div', 'phgrid');
      shown.forEach(function (p) {
        var ini = p.name.split(/\s+/).slice(0, 2).map(function (w) { return w.charAt(0); }).join('').toUpperCase(), hue = 0; for (var k = 0; k < p.name.length; k++) hue = (hue * 31 + p.name.charCodeAt(k)) % 360;
        var st = !p.active ? ['Inactive', 'off'] : p.on_leave ? ['On leave today', 'leave'] : ['Active', 'on'];
        var place = [p.taluka, p.district].filter(Boolean).join(', ');
        var card = el('article', 'phc' + (p.active ? '' : ' inactive'), [
          el('div', 'phc-h', [el('div', { class: 'phc-av', text: ini || '?', style: 'background:hsl(' + hue + ',45%,40%)' }), el('div', 'phc-nm', [el('b', { text: p.name }), el('span', { text: '@' + p.username })]), el('span', { class: 'phc-st ' + st[1], text: st[0] })]),
          el('div', 'phc-info', [
            el('div', null, [el('i', { text: 'Mobile' }), p.mobile ? el('a', { href: 'tel:' + p.mobile, text: p.mobile }) : el('span', { text: '-' })]),
            el('div', null, [el('i', { text: 'Area' }), el('span', { text: place || 'Not set' })]),
            el('div', null, [el('i', { text: 'PIN codes' }), (p.pincodes && p.pincodes.length) ? el('span', 'pinchips sm', p.pincodes.slice(0, 5).map(function (c) { return el('span', 'pinchip', c); }).concat(p.pincodes.length > 5 ? [el('span', 'pinchip more', '+' + (p.pincodes.length - 5))] : [])) : el('span', { text: 'Not set' })])]),
          el('div', 'phc-stats', [el('div', null, [el('b', { text: String(p.served) }), el('span', { text: 'Collected' })]), el('div', null, [el('b', { text: String(p.open) }), el('span', { text: 'Open visits' })]), el('div', null, [el('b', { text: p.active ? p.sched_set + '/8' : '-' }), el('span', { text: 'Days set' })])]),
          canEdit ? el('div', 'phc-offer', [el('i', { text: 'Offer letter' }), offerCtl(p)]) : null,
          el('div', 'phc-act', [btn('Schedule', 'ghost', function () { schedule(p); })].concat(canEdit ? [btn('Edit', 'ghost', function () { edit(p); }), btn('Delete', 'ghost danger-o', function () { del(p); })] : []))]);
        grid.appendChild(card);
      });
      listBox.appendChild(grid);
    }
    var search = el('input', { type: 'search', placeholder: 'Search by name or mobile' }); search.addEventListener('input', function () { fs = search.value; draw(); });
    search.className = 'phsearch'; function shownNow() { return rows.filter(function (p) { return (!fd || p.district === fd) && (!ft || p.taluka === ft) && (!fs || p.name.toLowerCase().indexOf(fs.toLowerCase()) >= 0 || p.mobile.indexOf(fs) >= 0); }); }
    function dl(kind) { var l = shownNow(); if (!l.length) { toast('Nothing to download.'); return; } var r = exportRows(l), d = new Date(Date.now() + 19800000).toISOString().slice(0, 10), nm = 'phlebotomists-' + d; if (kind === 'xlsx') saveBlob(xlsxBlob(r, 'Phlebotomists', [6, 24, 14, 18, 16, 16, 26, 12, 10, 14, 16, 12, 16, 12]), nm + '.xlsx'); else saveBlob(csvBlob(r), nm + '.csv'); toast(l.length + ' phlebotomist' + (l.length === 1 ? '' : 's') + ' downloaded'); }
    page.appendChild(el('div', 'phbar', [search, btn('Download Excel', 'ghost', function () { dl('xlsx'); }), btn('Download CSV', 'ghost', function () { dl('csv'); }), canEdit ? btn('+ Add phlebotomist', '', function () { edit(null); }) : null]));
    page.appendChild(sumBox); page.appendChild(listBox);
    load().then(function () { done(); });
  };

  /* ---------- daily attendance (selfie + GPS) ---------- */
  L.views.attendance = function (page, _a, done) {
    var d = el('input', { type: 'date' }), box = el('div'), now = new Date(); d.value = now.getFullYear() + '-' + ('0' + (now.getMonth() + 1)).slice(-2) + '-' + ('0' + now.getDate()).slice(-2);
    function thumb(r) {
      var img = el('img', { alt: 'Selfie of ' + r.name, class: 'selfie-t' }), a = el('button', { type: 'button', class: 'linkb', 'aria-label': 'Open selfie' }, [img]);
      api('GET', '/staff/attendance/selfie?id=' + r.selfie, undefined, { blob: true }).then(function (b) { var u = URL.createObjectURL(b); img.src = u; a.onclick = function () { modal(r.name + ' - ' + L.fdt(r.at), el('img', { src: u, style: 'max-width:100%;border-radius:10px', alt: '' }), [{ text: 'Close', cls: 'ghost' }]); }; }).catch(function () { });
      return a;
    }
    function load() {
      box.textContent = ''; box.appendChild(el('div', { class: 'empty', text: 'Loading...' }));
      api('GET', '/staff/attendance?day=' + encodeURIComponent(d.value)).then(function (r) {
        box.textContent = ''; var pres = r.rows.filter(function (x) { return x.present; }).length, lv = r.rows.filter(function (x) { return !x.present && x.on_leave; }).length;
        box.appendChild(el('p', { class: 'note', text: pres + ' present, ' + lv + ' on leave, ' + (r.rows.length - pres - lv) + ' not marked yet (of ' + r.rows.length + ' active phlebotomists).' }));
        if (!r.rows.length) { box.appendChild(el('div', { class: 'empty', text: 'No phlebotomists yet.' })); return; }
        var trs = r.rows.map(function (x) {
          return el('tr', null, [el('td', null, x.present ? thumb(x) : '-'), el('td', null, [el('b', { text: x.name }), el('div', { class: 'note', text: [x.taluka, x.district].filter(Boolean).join(', ') || x.mobile })]),
            el('td', null, [el('span', { class: 'badge2 b-' + (x.present ? 'completed' : (x.on_leave ? 'booked' : 'cancelled')), text: x.present ? 'Present' : (x.on_leave ? 'On leave' : 'Not marked') })]), el('td', { text: x.at ? L.fdt(x.at) : '-' }),
            el('td', null, x.lat != null ? el('a', { href: 'https://www.google.com/maps/search/?api=1&query=' + x.lat + ',' + x.lng, target: '_blank', rel: 'noopener', text: 'Open location' + (x.acc ? ' (±' + Math.round(x.acc) + ' m)' : '') }) : '-')]);
        });
        box.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Selfie', 'Phlebotomist', 'Status', 'Marked at', 'GPS location'].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, trs)])));
      }).catch(function (e) { box.textContent = ''; box.appendChild(el('p', { class: 'msg err', text: e.message })); });
    }
    d.addEventListener('change', load);
    var dailyHost = el('div', null, [el('div', 'row', [fld('Date', d)]), box]), insHost = el('div'), tabs = el('div', 'rd-chips'), built = false;
    function tm(m) { if (m == null) return '-'; var h = Math.floor(m / 60), mm = m % 60; return (h % 12 || 12) + ':' + ('0' + mm).slice(-2) + ' ' + (h < 12 ? 'AM' : 'PM'); }
    function iso(x) { var z = new Date(x.getTime() - x.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
    function buildInsights() {
      built = true;
      var per = el('select', null, [['m', 'This month'], ['lm', 'Last month'], ['7', 'Last 7 days'], ['30', 'Last 30 days'], ['c', 'Custom dates']].map(function (x) { return el('option', { value: x[0], text: x[1], selected: x[0] === '30' }); })), f = el('input', { type: 'date' }), t = el('input', { type: 'date' }),
        late = el('input', { type: 'time', value: '09:00' }), nosun = el('input', { type: 'checkbox' }), out = el('div'), data = null;
      function range() {
        var n = new Date(), v = per.value; if (v === 'c') return f.value && t.value ? [f.value, t.value] : null;
        if (v === 'm') return [iso(new Date(n.getFullYear(), n.getMonth(), 1, 12)), iso(n)]; if (v === 'lm') return [iso(new Date(n.getFullYear(), n.getMonth() - 1, 1, 12)), iso(new Date(n.getFullYear(), n.getMonth(), 0, 12))];
        var a = new Date(); a.setDate(a.getDate() - (Number(v) - 1)); return [iso(a), iso(n)];
      }
      function kpi(cls, l, v, sub) { return el('div', 'rdk ' + cls, [el('div', { class: 'rdk-l', text: l }), el('div', { class: 'rdk-v', text: v }), el('div', { class: 'rdk-s', text: sub || '' })]); }
      var COL = { P: ['#1f9d6b', 'Present'], T: ['#e0a800', 'Present, late'], L: ['#6a8fd8', 'On leave'], A: ['#d64545', 'Absent'], O: ['#c9d2d2', 'Week off'], '-': ['#eef2f2', 'Before joining'] };
      function csv() {
        var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }, rows = [['Phlebotomist', 'Present', 'Late', 'Leave', 'Absent', 'Attendance %', 'Average check-in', 'Earliest', 'Latest', 'Poor GPS days', 'Visits done', 'Visits per present day', 'Current streak']].concat(data.rows.map(function (r) { return [r.name, r.present, r.late, r.leave, r.absent, r.pct == null ? '' : r.pct, tm(r.avg_in), tm(r.earliest), tm(r.latest), r.poor_gps, r.visits, r.visits_per_day == null ? '' : r.visits_per_day, r.streak]; }));
        var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv' })); a.download = 'phlebo-attendance-' + data.from + '-to-' + data.to + '.csv'; document.body.appendChild(a); a.click(); a.remove();
      }
      function draw() {
        out.textContent = ''; var D = data, T = D.totals; if (!D.rows.length) { out.appendChild(el('div', { class: 'empty', text: 'No phlebotomists yet.' })); return; }
        out.appendChild(el('div', 'rdk-row', [kpi('k-rev', 'Team attendance', T.pct == null ? '-' : T.pct + '%', T.present + ' present, ' + T.absent + ' absent'), kpi('k-ord', 'On leave', String(T.leave), 'person-days'), kpi('', 'Late arrivals', String(T.late), 'after ' + tm(D.late_after)), kpi('', 'Average check-in', tm(T.avg_in), 'when they mark attendance'), kpi('', 'Visits completed', String(T.visits), 'in this period')]));
        var ranked = D.rows.filter(function (r) { return r.pct != null; }).sort(function (a, b) { return a.pct - b.pct; });
        if (ranked.length > 1) { var w = ranked[0], bst = ranked[ranked.length - 1]; out.appendChild(el('p', { class: 'note', text: 'Best attendance: ' + bst.name + ' (' + bst.pct + '%). Needs attention: ' + w.name + ' (' + w.pct + '%, ' + w.absent + (w.absent === 1 ? ' day' : ' days') + ' absent).' })); }
        out.appendChild(el('div', 'row', [el('button', { type: 'button', class: 'btn sm ghost', text: 'Download Excel (CSV)', onclick: csv })]));
        out.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Phlebotomist', 'Present', 'Late', 'Leave', 'Absent', 'Attendance', 'Avg check-in', 'Earliest / latest', 'Poor GPS', 'Visits', 'Per day', 'Streak'].map(function (h, i) { return el('th', { class: i ? 'num' : '', text: h }); }))),
          el('tbody', null, D.rows.map(function (r) {
            var bad = r.pct != null && r.pct < 75;
            return el('tr', null, [el('td', null, [el('b', { text: r.name }), el('div', { class: 'note', text: (r.active ? '' : 'Inactive. ') + r.place })]), el('td', 'num', String(r.present)), el('td', 'num', r.late ? String(r.late) : '-'), el('td', 'num', String(r.leave)), el('td', 'num', r.absent ? el('b', { text: String(r.absent), style: 'color:#b42318' }) : '0'),
              el('td', 'num', r.pct == null ? '-' : el('b', { text: r.pct + '%', style: 'color:' + (bad ? '#b42318' : '#0d7a52') })), el('td', 'num', tm(r.avg_in)), el('td', 'num', r.earliest == null ? '-' : tm(r.earliest) + ' / ' + tm(r.latest)), el('td', 'num', r.poor_gps ? String(r.poor_gps) : '-'), el('td', 'num', String(r.visits)), el('td', 'num', r.visits_per_day == null ? '-' : String(r.visits_per_day)), el('td', 'num', r.streak + ' d')]);
          }))])));
        out.appendChild(el('h3', { class: 'rd-h', text: 'Day-by-day' }));
        var leg = el('div', 'row', Object.keys(COL).filter(function (k) { return k !== '-'; }).map(function (k) { return el('span', { class: 'note', style: 'display:inline-flex;align-items:center;gap:5px;margin-right:12px' }, [el('i', { style: 'width:12px;height:12px;border-radius:3px;background:' + COL[k][0] }), COL[k][1]]); }));
        out.appendChild(leg);
        var g = el('table', { style: 'width:auto;border-collapse:separate;border-spacing:2px;font-size:11px' }), hd = el('tr', null, [el('th', { text: '', style: 'background:none;border:0' })]);
        D.days.forEach(function (d) { hd.appendChild(el('th', { text: String(Number(d.slice(8))), style: 'font-weight:500;color:#667;min-width:18px;padding:0;text-align:center;background:none;border:0;font-size:10px' })); }); g.appendChild(hd);
        D.rows.forEach(function (r) { var tr = el('tr', null, [el('td', { text: r.name, style: 'padding:0 8px 0 0;white-space:nowrap;font-weight:600;background:none;border:0' })]); r.grid.forEach(function (c, i) { tr.appendChild(el('td', { class: 'hm', title: r.name + ', ' + D.days[i].split('-').reverse().join('-') + ': ' + COL[c][1], style: 'width:18px;min-width:18px;height:18px;padding:0;border:0;border-radius:3px;background:' + COL[c][0] })); }); g.appendChild(tr); });
        out.appendChild(el('div', { style: 'overflow-x:auto' }, [g]));
        out.appendChild(el('p', { class: 'note', text: 'Attendance % = present days divided by present plus absent days. Leave days and week-off days are not counted against anyone. "Poor GPS" means the location accuracy was worse than 100 m.' }));
      }
      function load() {
        f.parentNode.hidden = t.parentNode.hidden = per.value !== 'c'; var b = range(); if (!b) { out.textContent = ''; return; }
        out.textContent = ''; out.appendChild(el('p', { class: 'note', text: 'Loading...' }));
        api('GET', '/staff/attendance/insights?from=' + b[0] + '&to=' + b[1] + '&late=' + late.value + (nosun.checked ? '&nosun=1' : '')).then(function (r) { data = r; draw(); }).catch(function (e) { out.textContent = ''; out.appendChild(el('p', { class: 'msg err', text: e.message })); });
      }
      [per, f, t, late, nosun].forEach(function (x) { x.addEventListener('change', load); });
      insHost.appendChild(el('div', 'card', [el('div', 'filters', [fld('Period', per), fld('From', f), fld('To', t), fld('Late after', late), el('label', { class: 'chk', style: 'display:flex;gap:6px;align-items:center' }, [nosun, 'Sundays are week off'])])]));
      insHost.appendChild(out); load();
    }
    var bD = el('button', { type: 'button', class: 'rd-chip on', text: 'Daily' }), bI = el('button', { type: 'button', class: 'rd-chip', text: 'Insights' });
    bD.onclick = function () { bD.className = 'rd-chip on'; bI.className = 'rd-chip'; dailyHost.hidden = false; insHost.hidden = true; };
    bI.onclick = function () { bI.className = 'rd-chip on'; bD.className = 'rd-chip'; dailyHost.hidden = true; insHost.hidden = false; if (!built) buildInsights(); };
    insHost.hidden = true; tabs.appendChild(bD); tabs.appendChild(bI);
    page.appendChild(tabs); page.appendChild(dailyHost); page.appendChild(insHost); load(); done();
  };
})();
