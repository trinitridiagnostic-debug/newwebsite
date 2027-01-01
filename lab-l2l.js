/* Trinetri Diagnostics lab console: L2L partner labs (the list used by "Select lab" on New order when the Order type is L2L). */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, fld = L.fld, api = L.api, toast = L.toast, say = L.say, modal = L.modal;
  function btn(text, cls, fn) { return el('button', { type: 'button', class: 'btn sm ' + (cls || ''), text: text, onclick: fn }); }
  function norm(h) { return String(h == null ? '' : h).toLowerCase().replace(/\s+/g, ' ').trim(); }
  function labForm(d, reload) {
    var isNew = !d, d0 = d || {}, code = el('input', { value: d0.code || '', placeholder: 'e.g. ABL-GADAG' }), name = el('input', { value: d0.name || '', placeholder: 'Lab name' }), place = el('input', { value: d0.place || '' }), pin = el('input', { value: d0.pincode || '', inputmode: 'numeric' }), ph = el('input', { value: d0.phone || '', inputmode: 'tel' }), kp = el('input', { value: d0.key_person || '' }), pm = el('select', null, [['', 'Not set'], ['Daily', 'Daily'], ['Monthly', 'Monthly']].map(function (x) { return el('option', { value: x[0], text: x[1], selected: x[0] === (d0.pay_mode || '') }); })), ms = el('span', 'msg');
    if (!isNew) code.disabled = true;
    modal(isNew ? 'Add an L2L lab' : 'Edit lab', el('div', 'form2', [fld('Lab code', code), fld('Lab name', name, 'full'), fld('Place', place), fld('Pincode', pin), fld('Phone', ph), fld('Key person', kp), fld('Payment mode', pm), ms]), [{ text: 'Cancel', cls: 'ghost' }, {
      text: 'Save', keep: true, fn: function (close) {
        if (!code.value.trim() || !name.value.trim()) return say(ms, 'Enter the lab code and name.', 'err');
        api('POST', '/staff/l2l-labs', { code: code.value, name: name.value, place: place.value, pincode: pin.value, phone: ph.value, key_person: kp.value, pay_mode: pm.value }).then(function () { toast('Saved.'); close(); L.labs = null; reload(); }, function (e) { say(ms, e.message, 'err'); });
      }
    }]);
  }
  L.views.l2l = function (page, _a, done) {
    var rows = [], q = el('input', { placeholder: 'Search by lab name, code, place or key person', style: 'max-width:360px' }), tb = el('tbody'), sum = el('p', 'note'), up = el('div', 'card'), file = el('input', { type: 'file', accept: '.xlsx,.xls,.csv' }), ms = el('span', 'msg'), pv = el('div'), parsed = [];
    up.appendChild(el('h2', { text: 'Import labs from Excel' }));
    up.appendChild(el('p', { class: 'note', text: 'Choose your L2L sheet (columns: AccountCode, Account Name Address, Place, Pincode, Phone No, Key Person, Payment Type with Daily or Monthly). Labs with a code already in the list are updated, new ones are added. Nothing is deleted.' }));
    up.appendChild(el('div', 'row', [file])); up.appendChild(pv); up.appendChild(ms);
    file.addEventListener('change', function () {
      var f = file.files && file.files[0]; pv.textContent = ''; parsed = []; if (!f) return;
      if (!window.XLSX) return say(ms, 'The Excel reader did not load. Reload the page (Ctrl+F5).', 'err');
      var rd = new FileReader(); rd.onload = function () {
        try {
          var wb = XLSX.read(rd.result, { type: 'array' }), ws = wb.Sheets[wb.SheetNames[0]], all = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false }), hi = -1;
          for (var i = 0; i < Math.min(all.length, 10); i++) if (all[i].some(function (c) { return /account\s*code|^code$|lab code/.test(norm(c)); })) { hi = i; break; }
          if (hi < 0) return say(ms, 'Could not find the heading row. The sheet needs an "AccountCode" column and an "Account Name" column.', 'err');
          var h = all[hi].map(norm), col = function (re) { for (var k = 0; k < h.length; k++) if (re.test(h[k])) return k; return -1; };
          var c = { code: col(/account\s*code|^code$|lab code/), name: col(/account name|^name$|lab name/), place: col(/^place|city|town/), pin: col(/pin/), phone: col(/phone|mobile|contact no/), kp: col(/key person|contact person/), pm: col(/payment/) };
          if (c.code < 0 || c.name < 0) return say(ms, 'The sheet needs an "AccountCode" column and an "Account Name" column.', 'err');
          all.slice(hi + 1).forEach(function (r) { var code = String(r[c.code] || '').trim(), name = String(r[c.name] || '').replace(/\s+/g, ' ').trim(); if (code && name) parsed.push({ code: code, name: name, place: c.place >= 0 ? r[c.place] : '', pincode: c.pin >= 0 ? r[c.pin] : '', phone: c.phone >= 0 ? r[c.phone] : '', key_person: c.kp >= 0 ? r[c.kp] : '', pay_mode: c.pm >= 0 ? r[c.pm] : '' }); });
          if (!parsed.length) return say(ms, 'No labs found in the file.', 'err');
          say(ms, '', 'info'); pv.appendChild(el('p', { text: parsed.length + ' labs found, for example: ' + parsed.slice(0, 3).map(function (x) { return x.name; }).join(' / ') }));
          pv.appendChild(btn('Import ' + parsed.length + ' labs', '', function () {
            say(ms, 'Importing...', 'info'); var chunks = [], i2; for (i2 = 0; i2 < parsed.length; i2 += 150) chunks.push(parsed.slice(i2, i2 + 150)); var tot = { added: 0, updated: 0, skipped: 0 };
            chunks.reduce(function (p, ch) { return p.then(function () { return api('POST', '/staff/l2l-labs/import', { rows: ch }).then(function (r) { tot.added += r.added; tot.updated += r.updated; tot.skipped += r.skipped; }); }); }, Promise.resolve())
              .then(function () { say(ms, 'Done: ' + tot.added + ' added, ' + tot.updated + ' updated' + (tot.skipped ? ', ' + tot.skipped + ' skipped' : '') + '.', 'ok'); pv.textContent = ''; file.value = ''; L.labs = null; load(); }, function (e) { say(ms, e.message, 'err'); });
          }));
        } catch (e) { say(ms, 'Could not read that file.', 'err'); }
      }; rd.readAsArrayBuffer(f);
    });
    var list = el('div', 'card');
    function draw() {
      var t = q.value.trim().toLowerCase(); tb.textContent = '';
      var hits = rows.filter(function (x) { return !t || (x.name + ' ' + x.code + ' ' + x.place + ' ' + x.key_person).toLowerCase().indexOf(t) >= 0; });
      sum.textContent = hits.length + ' of ' + rows.length + ' labs' + (rows.some(function (x) { return !x.active; }) ? ' (disabled labs are greyed out and not offered on New order)' : '');
      hits.forEach(function (x) {
        tb.appendChild(el('tr', { style: x.active ? '' : 'opacity:.5' }, [el('td', { text: x.code }), el('td', null, [el('b', { text: x.name }), el('div', { class: 'upd', text: [x.place, x.pincode].filter(Boolean).join(' ') })]), el('td', { text: x.phone || '' }), el('td', { text: x.key_person || '' }), el('td', null, [x.pay_mode ? el('span', { class: 'badge', text: x.pay_mode }) : el('span', { class: 'upd', text: '-' })]),
          el('td', null, [btn('Edit', 'ghost', function () { labForm(x, load); }), ' ', btn(x.active ? 'Disable' : 'Enable', 'ghost', function () { api('POST', '/staff/l2l-labs/' + encodeURIComponent(x.code) + '/active', { active: !x.active }).then(function () { L.labs = null; load(); }, function (e) { toast(e.message); }); })])]));
      });
    }
    function load() { return api('GET', '/staff/l2l-labs').then(function (r) { rows = r.labs || []; draw(); }); }
    q.addEventListener('input', draw);
    list.appendChild(el('div', 'row', [el('h2', { text: 'L2L labs' }), btn('Add a lab', '', function () { labForm(null, load); })])); list.appendChild(q); list.appendChild(sum);
    list.appendChild(el('div', { class: 'tbl-wrap' }, [el('table', 'tbl', [el('thead', null, [el('tr', null, ['Code', 'Lab', 'Phone', 'Key person', 'Payment', ''].map(function (h) { return el('th', { text: h }); }))]), tb])]));
    /* L2L rate list (MRP vs L2L rate) */
    var rc = el('div', 'card'), rfile = el('input', { type: 'file', accept: '.xlsx,.xls,.csv' }), rms = el('div'), rinfo = el('p', 'note'), rparsed = [];
    rc.appendChild(el('h2', { text: 'L2L rate list' })); rc.appendChild(el('p', { class: 'note', text: 'Choose your price sheet (columns: Item Name, Short Name, MRP, L2L). When the order type is L2L, New order shows these L2L rates instead of the MRP. Uploading again replaces the whole rate list.' }));
    rc.appendChild(rinfo); rc.appendChild(el('div', 'row', [rfile])); rc.appendChild(rms);
    function rateInfo() { L.loadL2lRates(true).then(function (r) { rinfo.textContent = r.length ? r.length + ' tests have an L2L rate.' : 'No L2L rate list yet.'; }).catch(function () { }); }
    rfile.addEventListener('change', function () {
      var f = rfile.files && rfile.files[0]; rms.textContent = ''; rparsed = []; if (!f) return; if (!window.XLSX) return say(rms, 'The Excel reader did not load. Reload the page (Ctrl+F5).', 'err');
      var rd = new FileReader(); rd.onload = function () {
        try {
          var wb = XLSX.read(rd.result, { type: 'array' }), all = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: true }), hi = -1;
          for (var i = 0; i < Math.min(all.length, 10); i++) if (all[i].some(function (c) { return /^l2l/.test(norm(c)); }) && all[i].some(function (c) { return /item|test|name/.test(norm(c)); })) { hi = i; break; }
          if (hi < 0) return say(rms, 'Could not find the heading row. The sheet needs "Item Name" and "L2L" columns.', 'err');
          var h = all[hi].map(norm), ni = h.findIndex(function (x) { return /item name|test name|^name$/.test(x) || /item|test/.test(x) && !/short|code/.test(x); }), si = h.findIndex(function (x) { return /short/.test(x); }), mi = h.findIndex(function (x) { return /mrp/.test(x); }), li = h.findIndex(function (x) { return /^l2l/.test(x); });
          all.slice(hi + 1).forEach(function (r) { var n = String(r[ni] || '').trim(), p = Math.round(Number(String(r[li]).replace(/[^0-9.]/g, ''))), m = Math.round(Number(String(r[mi]).replace(/[^0-9.]/g, ''))); if (n && p > 0) rparsed.push({ name: n, short: si >= 0 ? String(r[si] || '').trim() : '', mrp: m > 0 ? m : 0, price: p }); });
          if (!rparsed.length) return say(rms, 'No rows with a test name and an L2L rate were found.', 'err');
          rms.appendChild(el('p', { class: 'note', text: rparsed.length + ' tests found. Example: ' + rparsed[0].name + ', MRP \u20b9' + rparsed[0].mrp + ', L2L \u20b9' + rparsed[0].price + '.' }));
          rms.appendChild(el('button', { type: 'button', class: 'btn', text: 'Save L2L rates', onclick: function (ev) { var b = ev.target; b.disabled = true; api('POST', '/staff/l2l-prices', { rows: rparsed }).then(function (r) { rms.textContent = ''; say(rms, 'Saved ' + r.saved + ' L2L rates.', 'ok'); rfile.value = ''; rateInfo(); }).catch(function (e) { b.disabled = false; say(rms, e.message, 'err'); }); } }));
        } catch (e) { say(rms, 'Could not read that file.', 'err'); }
      }; rd.readAsArrayBuffer(f);
    });
    rateInfo();
    page.appendChild(rc); page.appendChild(up); page.appendChild(list); load().then(function () { done(); }).catch(function (e) { L.fail ? L.fail(page, e) : toast(e.message); done(); });
  };
})();
