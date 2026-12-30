/* Trinetri Diagnostics lab console: Expense manager (daily lab expenses with receipts). */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, fld = L.fld, api = L.api, toast = L.toast, say = L.say, modal = L.modal;
  function rs(n) { return '\u20b9' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }
  function iso(d) { var z = new Date(d.getTime() - d.getTimezoneOffset() * 60000); return z.toISOString().slice(0, 10); }
  function addDays(n) { var d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; }
  function pretty(s) { var p = s.split('-'); return p[2] + '-' + p[1] + '-' + p[0]; }
  var MODES = [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['bank', 'Bank transfer']];
  /* shrink a photo to a JPEG under about 400 KB; PDFs are sent as they are */
  function readReceipt(file) {
    return new Promise(function (res, rej) {
      if (!file) return res('');
      if (file.type === 'application/pdf') { if (file.size > 1900000) return rej(new Error('The PDF is larger than 2 MB. Use a photo instead.')); var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(new Error('Could not read the file.')); }; return r.readAsDataURL(file); }
      if (!/^image\//.test(file.type)) return rej(new Error('Attach a photo (JPG or PNG) or a PDF.'));
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () { var m = 1600, k = Math.min(1, m / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', 0.8)); };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('That photo could not be read.')); }; im.src = url;
    });
  }
  function viewReceipt(x) {
    api('GET', '/staff/expenses/' + x.id + '/receipt', undefined, { blob: true }).then(function (b) {
      var u = URL.createObjectURL(b), node = x.receipt_type === 'pdf' ? el('iframe', { src: u, style: 'width:100%;height:70vh;border:0' }) : el('img', { src: u, alt: 'Receipt', style: 'max-width:100%;max-height:70vh;display:block;margin:auto' });
      modal('Receipt: ' + x.cat_name + ' ' + rs(x.amount) + ' (' + pretty(x.day) + ')', node, [{ text: 'Close', cls: 'ghost', fn: function () { setTimeout(function () { URL.revokeObjectURL(u); }, 500); } }]);
    }).catch(function (e) { toast(e.message); });
  }
  L.views.expenses = function (page, _a, done) {
    var CATS = [], range = el('select', null, [['0', 'Today'], ['-1', 'Yesterday'], ['w', 'This week'], ['-6', 'Last 7 days'], ['m', 'This month'], ['lm', 'Last month'], ['c', 'Custom dates']].map(function (x) { return el('option', { value: x[0], text: x[1] }); })),
      f = el('input', { type: 'date' }), t = el('input', { type: 'date' }), catSel = el('select'), box = el('div'), form = el('div', 'card');
    range.value = '0';
    function bounds() {
      var v = range.value, today = new Date();
      if (v === 'c') return f.value && t.value ? [f.value, t.value] : null;
      if (v === '0') return [iso(today), iso(today)]; if (v === '-1') return [iso(addDays(-1)), iso(addDays(-1))];
      if (v === 'w') return [iso(addDays(-((today.getDay() + 6) % 7))), iso(today)];
      if (v === 'm') { var a = new Date(); a.setDate(1); return [iso(a), iso(today)]; }
      if (v === 'lm') { var s0 = new Date(today.getFullYear(), today.getMonth() - 1, 1, 12), e0 = new Date(today.getFullYear(), today.getMonth(), 0, 12); return [iso(s0), iso(e0)]; }
      return [iso(addDays(Number(v))), iso(today)];
    }
    /* ---- add form ---- */
    var day = el('input', { type: 'date', value: iso(new Date()), max: iso(new Date()) }), cat = el('select'), amt = el('input', { type: 'number', min: 1, inputmode: 'numeric', placeholder: 'Amount in rupees' }),
      mode = el('select', null, MODES.map(function (x) { return el('option', { value: x[0], text: x[1] }); })), note = el('input', { placeholder: 'Paid to / what for (optional)', maxlength: '200' }),
      file = el('input', { type: 'file', accept: 'image/*,application/pdf' }), rcpt = el('div', 'note'), msg = el('div');
    function catInfo() { return CATS.filter(function (c) { return c.key === cat.value; })[0] || { receipt: true }; }
    function syncReceipt() { var need = catInfo().receipt; rcpt.textContent = need ? 'Payment receipt is required for this expense. Take a photo or attach a PDF.' : 'Receipt is not needed for tea / coffee. You can still attach one.'; rcpt.style.color = need ? '#b45309' : ''; }
    cat.addEventListener('change', syncReceipt);
    var save = el('button', { type: 'button', class: 'btn', text: 'Add expense', onclick: function () {
      if (!amt.value || Number(amt.value) < 1) return say(msg, 'Enter the amount.', 'err');
      if (catInfo().receipt && !file.files[0]) return say(msg, 'Attach the payment receipt. It is needed for every expense except tea / coffee.', 'err');
      save.disabled = true;
      readReceipt(file.files[0]).then(function (data) { return api('POST', '/staff/expenses', { day: day.value, cat: cat.value, amount: Number(amt.value), mode: mode.value, note: note.value, receipt: data }); })
        .then(function () { toast('Expense added.'); amt.value = ''; note.value = ''; file.value = ''; msg.textContent = ''; save.disabled = false; load(); })
        .catch(function (e) { save.disabled = false; say(msg, e.message, 'err'); });
    } });
    form.appendChild(el('h2', { text: 'Add an expense' }));
    form.appendChild(el('div', 'form2', [fld('Date', day), fld('Expense type', cat), fld('Amount (\u20b9)', amt), fld('Paid by', mode), fld('Note', note, 'full'), fld('Payment receipt', file, 'full')]));
    form.appendChild(rcpt); form.appendChild(el('div', 'row', [save])); form.appendChild(msg);
    /* ---- list ---- */
    function csv(D) {
      var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; }, rows = [['Date', 'Type', 'Amount', 'Paid by', 'Note', 'Receipt attached', 'Entered by']].concat(D.expenses.map(function (x) { return [pretty(x.day), x.cat_name, x.amount, x.mode.toUpperCase(), x.note, x.has_receipt ? 'Yes' : 'No', x.by]; }));
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (r) { return r.map(q).join(','); }).join('\r\n')], { type: 'text/csv' })); a.download = 'expenses-' + iso(new Date()) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
    }
    function draw(D) {
      box.textContent = '';
      var tiles = [el('div', 'rdk k-ord', [el('div', { class: 'rdk-l', text: 'Total expenses' }), el('div', { class: 'rdk-v', text: rs(D.total) }), el('div', { class: 'rdk-s', text: D.count + ' entries' })])];
      D.by_cat.slice(0, 5).forEach(function (c) { tiles.push(el('div', 'rdk', [el('div', { class: 'rdk-l', text: c.name }), el('div', { class: 'rdk-v', text: rs(c.amount) }), el('div', { class: 'rdk-s', text: Math.round(c.amount * 100 / (D.total || 1)) + '% of total' })])); });
      box.appendChild(el('div', 'rdk-row', tiles));
      if (!D.expenses.length) { box.appendChild(el('p', { class: 'empty', text: 'No expenses in this period.' })); return; }
      if (D.by_day.length > 1) {
        box.appendChild(el('h3', { class: 'rd-h', text: 'Day-wise total' }));
        box.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Date' }), el('th', { class: 'num', text: 'Expense' })])), el('tbody', null, D.by_day.slice().reverse().map(function (d) { return el('tr', null, [el('td', null, pretty(d.day)), el('td', 'num', rs(d.amount))]); }))])));
      }
      box.appendChild(el('h3', { class: 'rd-h', text: 'Expense entries' }));
      box.appendChild(el('div', 'row', [el('button', { type: 'button', class: 'btn sm ghost', text: 'Download Excel (CSV)', onclick: function () { csv(D); } })]));
      box.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Date', 'Type', 'Note', 'Paid by', 'Entered by', 'Receipt', 'Amount', ''].map(function (h, i) { return el('th', { class: i === 6 ? 'num' : '', text: h }); }))),
        el('tbody', null, D.expenses.map(function (x) {
          return el('tr', null, [el('td', null, pretty(x.day)), el('td', null, [el('b', { text: x.cat_name })]), el('td', null, x.note || ''), el('td', null, x.mode.toUpperCase()), el('td', null, x.by || ''),
            el('td', null, x.has_receipt ? el('button', { type: 'button', class: 'btn sm ghost', text: 'View', onclick: function () { viewReceipt(x); } }) : el('span', { class: 'note', text: 'Not needed' })), el('td', 'num', rs(x.amount)),
            el('td', null, D.can_delete ? el('button', { type: 'button', class: 'btn sm ghost', text: 'Delete', onclick: function () { L.confirmBox('Delete this expense of ' + rs(x.amount) + '? The receipt is removed too.', 'Delete', function () { api('POST', '/staff/expenses/' + x.id + '/delete', {}).then(function () { toast('Deleted.'); load(); }, function (e) { toast(e.message); }); }); } }) : null)]);
        }))])));
    }
    function load() {
      var b = bounds(); f.parentNode.hidden = t.parentNode.hidden = range.value !== 'c'; if (!b) { box.textContent = ''; return Promise.resolve(); }
      box.textContent = ''; box.appendChild(el('p', { class: 'note', text: 'Loading expenses...' }));
      return api('GET', '/staff/expenses?from=' + b[0] + '&to=' + b[1] + '&cat=' + encodeURIComponent(catSel.value) + '&tz=' + (-new Date().getTimezoneOffset())).then(function (D) {
        if (!CATS.length) { CATS = D.cats; CATS.forEach(function (c) { cat.appendChild(el('option', { value: c.key, text: c.name })); catSel.appendChild(el('option', { value: c.key, text: c.name })); }); catSel.insertBefore(el('option', { value: '', text: 'All types' }), catSel.firstChild); catSel.value = ''; cat.value = 'tea'; syncReceipt(); }
        draw(D);
      }).catch(function (e) { box.textContent = ''; box.appendChild(el('p', { class: 'msg err', text: e.message })); });
    }
    [range, f, t, catSel].forEach(function (x) { x.addEventListener('change', load); });
    page.appendChild(form);
    page.appendChild(el('div', 'card', [el('div', 'filters', [fld('Period', range), fld('From', f), fld('To', t), fld('Type', catSel)])]));
    page.appendChild(box);
    load().then(function () { done && done(); });
  };
})();
