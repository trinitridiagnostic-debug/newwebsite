/* Trinetri Diagnostics lab console: part 2 (new order, patients, inbox, reports, stock, templates, staff, account). */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, add = L.add, fld = L.fld, api = L.api, inr = L.inr, toast = L.toast, say = L.say, badge = L.badge, can = L.can, modal = L.modal, fdt = L.fdt, fdate = L.fdate, $ = L.$;
  function btn(text, cls, fn) { return el('button', { type: 'button', class: 'btn sm ' + (cls || ''), text: text, onclick: fn }); }
  function num(v) { var n = Number(v); return isNaN(n) ? 0 : n; }
  function opts(list, sel) { return list.map(function (o) { return el('option', { value: o[0], text: o[1], selected: o[0] === sel }); }); }

  /* ======================= NEW ORDER (registration + billing) ======================= */
  L.views.new = function (page, _a, done) {
    var pre = L.prefill || null; L.prefill = null; var bookingId = pre ? pre.id : 0;
    var items = [], pct = 0, discTouched = false;
    var mobile = el('input', { inputmode: 'tel', placeholder: '10-digit mobile', autocomplete: 'off' }), name = el('input', { autocomplete: 'off' }), age = el('input', { type: 'number', min: 0, max: 120, placeholder: 'Age', 'aria-label': 'Patient age' }), ageF = L.ageField(age, 'Y');
    var sex = el('select', null, opts([['', 'Select'], ['M', 'Male'], ['F', 'Female'], ['O', 'Other']], '')), docp = window.docPicker(L, '', ''), kind = el('select', null, opts([['walk-in', 'Walk-in'], ['home', 'Home collection']], 'walk-in')), notes = el('input', { placeholder: 'Optional' });
    var phsel = el('select', null, [el('option', { value: '', text: 'Assign later' })]), addr = el('textarea', { placeholder: 'Full address with landmark' }), vtime = el('input', { type: 'datetime-local' });
    var info = el('div', 'note');
    function lookup() {
      var m = L.mob(mobile.value); info.textContent = ''; pct = 0; if (m.length !== 10) return;
      api('GET', '/staff/patient?mobile=' + m).then(function (r) {
        if (!r.found) { info.textContent = 'New patient.' + (r.hasAccount ? '' : ''); return; }
        if (!name.value) name.value = r.name || ''; if (!age.value && r.age != null) { age.value = r.age; ageF.set(r.age_unit); } if (!sex.value && r.sex) sex.value = r.sex;
        pct = r.discountPct || 0;
        info.textContent = 'Returning patient (' + r.orders + ' earlier order' + (r.orders === 1 ? '' : 's') + ')' + (r.hasAccount ? ', has an online account' : ', no online account yet') + (r.membership ? ', membership ' + r.membership.tier + ' (' + r.membership.status + ')' : '') + (pct ? '. ' + pct + '% member discount available.' : '.');
        autoDisc(); draw();
      }).catch(function () { });
    }
    mobile.addEventListener('change', lookup); mobile.addEventListener('blur', lookup);

    var q = el('input', { type: 'search', placeholder: 'Search tests or packages (e.g. thyroid, CBC, HbA1c)', autocomplete: 'off' }), sugg = el('div', 'sugg', null); sugg.hidden = true;
    q.addEventListener('input', function () {
      var r = srch(q.value); sugg.textContent = ''; sugg.hidden = !r.length;
      r.forEach(function (t) { sugg.appendChild(el('button', { type: 'button', onclick: function () { addItem(t); } }, [el('span', { class: 'nw-sg' }, [window.TVIAL && TVIAL.node(t.name, 24), (t.pkg ? '[Package] ' : '') + t.name + (t.short ? ' (' + t.short + ')' : '')]), t.l2l ? el('span', { class: 'l2l-pr' }, [el('b', { text: 'L2L ' + inr(t.price) }), el('s', { text: 'MRP ' + inr(t.mrp) })]) : el('span', { text: inr(t.price) })])); });
    });
    function addItem(t) { if (items.some(function (x) { return x.key === t.key && x.name === t.name; })) { toast('Already added'); return; } items.push({ key: t.key, name: t.name, price: t.price, base: t.l2l ? t.mrp : t.price, l2l: !!t.l2l, custom: !t.key }); q.value = ''; sugg.hidden = true; q.focus(); autoDisc(); draw(); }
    var chips = el('div', 'pkchips'); L.packages.forEach(function (p) { chips.appendChild(el('button', { type: 'button', text: p.name + ' ' + inr(p.price), onclick: function () { addItem(p); } })); });

    var cn = el('input', { placeholder: 'Test not in the list, e.g. CBC' }), cp = el('input', { type: 'number', min: 0, placeholder: 'Price' });
    var custom = el('div', 'filters', [fld('Custom test name', cn), fld('Price (\u20B9)', cp), btn('Add custom test', 'ghost', function () { if (cn.value.trim().length < 2) return toast('Enter the test name'); addItem({ key: '', name: cn.value.trim(), price: Math.max(0, num(cp.value)) }); cn.value = cp.value = ''; })]);
    var tbody = el('tbody'), sum = el('div', 'sum');
    var disc = el('input', { type: 'number', min: 0, value: 0 }), paid = el('input', { type: 'number', min: 0, value: 0 }), mode = el('select', null, opts([['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card']], 'cash'));
    var memBtn = btn('Apply member discount', 'ghost', function () { discTouched = false; autoDisc(true); draw(); }); memBtn.hidden = true;
    function isL2L() { return typeof otype !== 'undefined' && otype && otype.value === 'L2L'; }
    function srch(x) { return isL2L() ? L.searchL2L(x) : L.search(x); }
    /* switching the order type re-prices what is already added: L2L rate for L2L, MRP otherwise */
    function reprice() {
      var miss = 0;
      items.forEach(function (it) {
        if (isL2L()) { if (it.l2l) return; var r = L.l2lFor(it.name); if (r) { it.base = it.price; it.price = r.price; it.l2l = true; it.key = it.key; } else if (!it.custom) miss++; }
        else if (it.l2l) { var c = (L.catalog || []).filter(function (x) { return x.name === it.name; })[0]; it.price = c ? c.price : (it.base || it.price); it.l2l = false; }
      });
      if (miss) toast(miss + ' test' + (miss > 1 ? 's have' : ' has') + ' no L2L rate. Check the price.'); autoDisc(true); draw();
    }
    function subtotal() { return items.reduce(function (a, i) { return a + num(i.price); }, 0); }
    function autoDisc(force) { if (pct && (force || !discTouched)) disc.value = Math.round(subtotal() * pct / 100); if (!pct && !discTouched) disc.value = 0; }
    disc.addEventListener('input', function () { discTouched = true; draw(); });
    paid.addEventListener('input', draw);
    function totals() { var s = subtotal(), d = !can('billing') ? 0 : Math.min(s, Math.max(0, num(disc.value))), t = s - d, p = Math.min(t, Math.max(0, num(paid.value))); return { s: s, d: d, t: t, p: p, due: t - p }; }
    function draw() {
      tbody.textContent = '';
      items.forEach(function (it, i) {
        var pr = el('input', { type: 'number', min: 0, value: it.price, style: 'width:100px', 'aria-label': 'Price' }); pr.addEventListener('input', function () { it.price = Math.max(0, num(pr.value)); autoDisc(); sumDraw(); });
        tbody.appendChild(el('tr', 'nw-row', [el('td', null, [window.TVIAL && TVIAL.node(it.name, 30), ' ' + it.name, it.l2l ? el('span', { class: 'l2l-tag', text: 'L2L rate' }) : (isL2L() && !it.custom ? el('span', { class: 'l2l-tag warn', text: 'No L2L rate, check price' }) : null), L.incNode(it)]), el('td', 'num', pr), el('td', 'num', el('button', { type: 'button', class: 'x', 'aria-label': 'Remove ' + it.name, text: '×', onclick: function () { items.splice(i, 1); autoDisc(); draw(); } }))]));
      });
      if (!items.length) tbody.appendChild(el('tr', null, el('td', { colspan: 3, class: 'empty', text: 'No tests added yet.' })));
      memBtn.hidden = !pct || !items.length; memBtn.textContent = 'Apply ' + pct + '% member discount'; sumDraw();
    }
    function sumDraw() { var t = totals(); sum.textContent = ''; add(sum, [el('span', { text: 'Sub total' }), el('b', { text: inr(t.s) }), el('span', { text: 'Discount' }), el('b', { text: '- ' + inr(t.d) }), el('span', 'gt', 'Total'), el('b', { class: 'gt', text: inr(t.t) }), el('span', { text: 'Paid now' }), el('b', { text: inr(t.p) }), el('span', { text: 'Balance due' }), el('b', { style: t.due > 0 ? 'color:#b3261e' : '', text: inr(t.due) })]); }
    var ms = el('span', 'msg'), go = btn('Create order', 'nw-go', create);
    function create() {
      if (otype.value === 'L2L' && !labP.get()) return say(ms, 'Select the lab for this L2L order.', 'err');
      var m = L.mob(mobile.value); if (m.length !== 10) return say(ms, 'Enter a valid 10-digit mobile number.', 'err'); if (name.value.trim().length < 2) return say(ms, 'Enter the patient name.', 'err'); if (!items.length) return say(ms, 'Add at least one test.', 'err');
      var dr = docp.get(); if (dr.mobile && dr.mobile.length !== 10) return say(ms, 'Enter a valid 10-digit doctor mobile number.', 'err'); if (!dr.name && !dr.mobile && docp.node.querySelector('select').value === 'other') return say(ms, 'Enter the doctor name.', 'err');
      var t = totals(); go.disabled = true; say(ms, 'Creating...', 'info');
      api('POST', '/staff/orders', { name: name.value, mobile: m, age: age.value, age_unit: ageF.unit(), sex: sex.value, ref_doctor: dr.name, ref_doc_mobile: dr.mobile, ref_type: dr.type, order_type: otype.value, l2l_code: otype.value === 'L2L' ? labP.get() : '', kind: kind.value, address: kind.value === 'home' ? addr.value : '', slot: kind.value === 'home' ? L.fromLocalInput(vtime.value) : '', phleb: kind.value === 'home' ? phsel.value : '', notes: notes.value, booking_id: bookingId, tests: items, discount: t.d, paid: t.p, pay_mode: t.p ? mode.value : '' })
        .then(function (r) { L.refreshDash(); if (r.order.kind !== 'home' && can('billing')) { toast('Order ' + r.order.code + ' created'); L.go('order', r.order.code); return; } success(r.order, r.pin, r.pin_sent, r.pin_error, r.order.kind === 'home'); }).catch(function (e) { go.disabled = false; say(ms, e.message, 'err'); });
    }
    function success(o, pin, sent, perr, home) {
      page.textContent = '';
      page.appendChild(el('section', 'card', [el('h2', { text: 'Order created' }), el('p', null, [el('b', { text: o.code }), ' for ' + o.name + ' (' + o.mobile + ')']),
        el('p', { class: 'note', text: 'Report PIN (shown only now. Give it to the patient. They need it to see reports online):' }), el('div', { class: 'pin', text: pin }), sent ? el('p', { class: 'note', text: 'The verification PIN was also sent to the customer on WhatsApp.' }) : (home ? el('p', { class: 'msg err', text: 'The PIN was NOT sent on WhatsApp. ' + (perr || '') + ' Give the PIN above to the customer.' }) : null),
        el('div', 'sum', [el('span', { text: 'Total' }), el('b', { text: inr(o.amount) }), el('span', { text: 'Paid' }), el('b', { text: inr(o.paid) }), el('span', { text: 'Balance due' }), el('b', { text: inr(o.due) })]),
        el('div', 'row', [btn('Print receipt', '', function () { L.receipt(o, pin); }), home ? null : btn('Send on WhatsApp', 'ghost', function () { window.open(L.waLink(o, pin), '_blank'); }), can('billing') ? btn('Open order', 'ghost', function () { L.go('order', o.code); }) : null, btn('New order', 'ghost', function () { L.go('new'); })])]));
    }
    if (pre) {   // opened from a website booking: fill in what the customer sent
      name.value = pre.name || ''; mobile.value = pre.mobile || ''; kind.value = 'home'; addr.value = pre.address || ''; if (/^\d{4}-\d{2}-\d{2}$/.test(pre.date || '')) vtime.value = pre.date + 'T08:00'; if (L.homeFields) L.homeFields();
      notes.value = ('Website booking #' + pre.id + (pre.date ? ', ' + pre.date : '') + (pre.slot ? ' ' + pre.slot : '') + (pre.address ? ', ' + pre.address : '') + (pre.note ? ', ' + pre.note : '')).slice(0, 480);
      var left = [];
      String(pre.tests || '').split(/\s*,\s*|\n/).forEach(function (s) {
        s = s.trim(); if (!s) return; var hit = srch(s).filter(function (t) { return t.name.toLowerCase() === s.toLowerCase(); })[0];
        if (hit) { if (!items.some(function (x) { return x.key === hit.key && x.name === hit.name; })) items.push({ key: hit.key, name: hit.name, price: hit.price, base: hit.l2l ? hit.mrp : hit.price, l2l: !!hit.l2l }); } else left.push(s);
      });
      page.appendChild(el('div', 'card', [el('h2', { text: 'From website booking #' + pre.id }),
        el('p', { class: 'note', text: 'Check the details below, add or change tests, then create the order. The booking is marked done automatically.' + (left.length ? ' Not matched to the price list, add them yourself: ' + left.join(', ') + '.' : '') })]));
      lookup();
    }
    var otype = el('select', null, opts(L.ORDER_TYPES.map(function (x) { return [x, x]; }), 'TDC'));
    var labP = L.l2lPick(''), labF = fld('Select lab', labP.node); labF.hidden = true;
    otype.addEventListener('change', function () { labF.hidden = otype.value !== 'L2L'; chips.hidden = otype.value === 'L2L'; if (chips.previousSibling) chips.previousSibling.hidden = otype.value === 'L2L'; q.placeholder = otype.value === 'L2L' ? 'Search L2L tests (name or short name)' : 'Search tests or packages (e.g. thyroid, CBC, HbA1c)'; q.value = ''; sugg.hidden = true;
      if (otype.value === 'L2L') { L.loadL2lRates().then(function () { if (!L.l2lRates.length) toast('No L2L rate list yet. Import it on the L2L labs page.'); reprice(); labP.focus(); }).catch(function (e) { toast(e.message); }); } else reprice(); });
    page.appendChild(el('div', 'card nw', [el('div', 'form2', [fld('Order type', otype), labF])]));
    page.appendChild(el('div', 'card nw nw1', [el('h2', 'nw-h', [el('span', 'nw-n', '1'), ' Patient']), el('div', 'form2', [fld('Mobile number', mobile), fld('Patient name', name), fld('Age', ageF.node), fld('Sex', sex), fld('Referred by', docp.node), fld('Collection', kind), (function () { var a = fld('Home collection address', addr, 'full'), t = fld('Visit date and time', vtime, 'full'), pf = fld('Assign to phlebotomist', phsel, 'full'); pf.hidden = true; function sh() { a.hidden = t.hidden = kind.value !== 'home'; pf.hidden = kind.value !== 'home' || !can('assign') || phsel.options.length < 2; } kind.addEventListener('change', sh); sh(); L.homeFields = sh; if (can('assign')) api('GET', '/staff/phlebs').then(function (d) { (d.phlebs || []).forEach(function (p) { phsel.appendChild(el('option', { value: p.id, text: p.name })); }); sh(); }).catch(function () { }); return el('div', 'full', [a, t, pf]); })(), fld('Notes', notes, 'full'), info])]));
    page.appendChild(el('div', 'card nw nw2', [el('h2', 'nw-h', [el('span', 'nw-n', '2'), ' Tests']), fld('Add test or package', q), sugg, el('p', { class: 'upd', text: 'Quick packages:' }), chips, custom,
      el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Test' }), el('th', { class: 'num', text: 'Price' }), el('th')])), tbody]))]));
    page.appendChild(el('div', 'card nw nw3', [el('h2', 'nw-h', [el('span', 'nw-n', '3'), can('billing') ? ' Billing' : ' Order summary']), can('billing') ? el('div', 'filters', [fld('Paid now (₹)', paid), fld('Payment mode', mode), btn('Paid in full', 'ghost', function () { paid.value = totals().t; draw(); })]) : null, sum,
      !can('billing') ? null : el('div', 'nw-disc', [el('h3', { class: 'rd-h', text: 'Discount', style: 'margin:14px 0 6px' }), el('div', 'filters', [fld('Discount amount (₹)', disc), memBtn]), el('p', { class: 'upd', text: 'Type the discount in rupees. The Total above updates at once.' })]), el('div', 'row', [go, ms])]));
    draw(); done(); mobile.focus();
  };

  /* ======================= WEBSITE BOOKINGS ======================= */
  L.views.bookings = function (page, arg, done) {
    var tab = arg || 'new', tabs = el('div', 'tabs2'), pane = el('div');
    [['new', 'New requests'], ['done', 'Done'], ['cancelled', 'Cancelled']].forEach(function (t) { tabs.appendChild(el('button', { type: 'button', 'aria-selected': String(t[0] === tab), text: t[1], onclick: function () { L.go('bookings', t[0]); } })); });
    page.appendChild(tabs); page.appendChild(pane);
    function setStatus(b, s) { api('POST', '/staff/bookings/' + b.id + '/status', { status: s }).then(function () { toast('Updated'); L.refreshDash(); L.go('bookings', tab); }).catch(function (e) { toast(e.message); }); }
    api('GET', '/staff/bookings?status=' + encodeURIComponent(tab)).then(function (r) {
      if (!r.bookings.length) pane.appendChild(el('p', { class: 'empty', text: tab === 'new' ? 'No new booking requests from the website.' : 'Nothing here.' }));
      r.bookings.forEach(function (b) {
        var acts = el('div', 'row');
        if (tab === 'new') {
          acts.appendChild(btn('Create order', '', function () { L.prefill = { id: b.id, name: b.name, mobile: b.mobile, tests: b.tests, date: b.date, slot: b.slot, address: b.address, note: b.note }; L.go('new'); }));
          acts.appendChild(btn('WhatsApp', 'ghost', function () { window.open('https://wa.me/91' + b.mobile, '_blank'); }));
          acts.appendChild(btn('Mark done', 'ghost', function () { setStatus(b, 'done'); }));
          acts.appendChild(btn('Cancel', 'ghost', function () { setStatus(b, 'cancelled'); }));
        } else {
          if (b.orderCode) acts.appendChild(btn('Open order ' + b.orderCode, '', function () { L.go('order', b.orderCode); }));
          acts.appendChild(btn('Move back to new', 'ghost', function () { setStatus(b, 'new'); }));
        }
        pane.appendChild(el('section', 'card', [
          el('h2', { text: b.name }),
          el('p', null, [el('a', { href: 'tel:' + b.mobile, text: b.mobile }), '  \u00b7  received ' + fdt(b.created) + '  \u00b7  ' + (b.source === 'book' ? 'Booking page' : 'Home page form')]),
          el('p', null, [el('b', { text: 'Tests: ' }), b.tests || 'Not chosen, please advise']),
          (function () { var n = null; String(b.tests || '').split(/\s*,\s*/).forEach(function (x) { var i = L.incNode({ name: x }); if (i) { n = n || el('div'); n.appendChild(el('div', null, [el('b', { text: x })])); n.appendChild(i); } }); return n; })(),
          el('p', null, [el('b', { text: 'Preferred: ' }), (b.date || '-') + (b.slot ? ', ' + b.slot : '')]),
          b.address ? el('p', null, [el('b', { text: 'Address: ' }), b.address]) : null,
          b.note ? el('p', null, [el('b', { text: 'Note: ' }), b.note]) : null, acts].filter(Boolean)));
      });
      done();
    }).catch(function (e) { L.fail($('#page'), e); });
  };

  /* ======================= PATIENTS ======================= */
  L.views.patients = function (page, _a, done) {
    var q = el('input', { type: 'search', placeholder: 'Search by name or mobile' }), body = el('div'), act = L.can('billing') || L.can('delete_orders');
    function editP(p) {
      var n = el('input', { value: p.name }), ag = el('input', { type: 'number', min: 0, value: p.age == null ? '' : p.age }), agF = L.ageField(ag, p.age_unit), sx = el('select', null, [['', 'Sex'], ['M', 'Male'], ['F', 'Female'], ['O', 'Other']].map(function (x) { return el('option', { value: x[0], text: x[1], selected: x[0] === (p.sex || '') }); })), ms = el('span', 'msg');
      L.modal('Edit patient - ' + p.mobile, el('div', 'form2', [fld('Name', n, 'full'), fld('Age', agF.node), fld('Sex', sx), el('p', { class: 'note full', text: 'This updates the name, age and sex on all ' + p.orders + ' order(s) of this patient. The mobile number is the patient ID, so it cannot be changed here; to correct a mobile number, edit the order.' }), ms]), [{ text: 'Cancel', cls: 'ghost' }, { text: 'Save', keep: true, fn: function (close) {
        L.api('POST', '/staff/patients/' + p.mobile + '/edit', { name: n.value, age: ag.value, age_unit: agF.unit(), sex: sx.value }).then(function () { close(); L.toast('Patient updated'); load(); }).catch(function (e) { L.say(ms, e.message, 'err'); });
      } }]);
    }
    function delP(p) {
      L.confirmDo('Delete patient ' + p.name + ' (' + p.mobile + ') and all ' + p.orders + ' order(s), with their vials, payments and reports? This cannot be undone.', 'Delete patient', function () {
        return L.api('POST', '/staff/patients/' + p.mobile + '/delete', {}).then(function () { L.toast('Patient deleted'); load(); }).catch(function (e) { L.toast(e.message); });
      });
    }
    function load() {
      api('GET', '/staff/patients?q=' + encodeURIComponent(q.value.trim())).then(function (r) {
        body.textContent = ''; if (!r.patients.length) body.appendChild(el('p', { class: 'empty', text: 'No patients found.' }));
        else body.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Patient', 'Mobile', 'Orders', 'Last visit', 'Billed', 'Due', 'Membership'].concat(act ? [''] : []).map(function (h, i) { return el('th', { class: i > 1 && i < 6 ? 'num' : '', text: h }); }))),
          el('tbody', null, r.patients.map(function (p) {
            return el('tr', { class: 'click', tabindex: 0, onclick: function () { L.go('orders', '?q=' + p.mobile); }, onkeydown: function (e) { if (e.target === this && e.key === 'Enter') L.go('orders', '?q=' + p.mobile); } }, [el('td', null, [el('b', { text: p.name }), el('div', { class: 'upd', text: (p.age != null ? L.ageTxt(p, true) + ' ' : '') + (p.sex || '') })]), el('td', { text: p.mobile }), el('td', 'num', String(p.orders)), el('td', 'num', fdate(p.last)),
              el('td', 'num', inr(p.billed)), el('td', 'num', p.due > 0 ? el('span', { style: 'color:#b3261e', text: inr(p.due) }) : '-'), el('td', null, p.membership ? [el('span', 'tag', p.membership.tier), ' ', badge(p.membership.status)] : '-')].concat(act ? [el('td', { style: 'white-space:nowrap', onclick: function (e) { e.stopPropagation(); } }, [L.can('billing') ? el('button', { type: 'button', class: 'btn sm ghost', text: 'Edit', onclick: function (e) { e.stopPropagation(); editP(p); } }) : null, ' ', L.can('delete_orders') ? el('button', { type: 'button', class: 'btn sm danger', text: 'Delete', onclick: function (e) { e.stopPropagation(); delP(p); } }) : null])] : []));
          }))])));
        done();
      }).catch(function (e) { L.fail($('#page'), e); });
    }
    var t; q.addEventListener('input', function () { clearTimeout(t); t = setTimeout(load, 300); });
    page.appendChild(el('div', 'card', [el('div', 'filters', fld('Search', q)), body, el('p', { class: 'upd', text: 'Click a patient to see all their orders.' })])); load();
  };

  /* ======================= INBOX (tickets, chat, memberships) ======================= */
  L.views.inbox = function (page, arg, done) {
    var tab = arg || 'tickets', pane = el('div'), tabs = el('div', 'tabs2'), timers = [];
    L.onLeave(function () { timers.forEach(clearInterval); });
    [['tickets', 'Support tickets'], ['chat', 'Live chat'], ['members', 'Memberships']].forEach(function (t) { tabs.appendChild(el('button', { type: 'button', 'aria-selected': String(t[0] === tab), text: t[1], onclick: function () { L.go('inbox', t[0]); } })); });
    page.appendChild(tabs); page.appendChild(pane);
    function bubbles(list, me) { return list.map(function (m) { return el('div', 'bub ' + (m.from === me ? 'me' : 'them'), [m.body, el('small', { text: (m.label ? m.label + ' · ' : '') + fdt(m.ts) })]); }); }

    if (tab === 'tickets') {
      var filt = el('select', null, opts([['active', 'Open and answered'], ['open', 'Waiting for us'], ['closed', 'Closed'], ['', 'All']], 'active')), list = el('div', 'list'), view = el('div'), cur = '';
      function loadList() {
        api('GET', '/staff/tickets?status=' + filt.value).then(function (r) {
          list.textContent = ''; if (!r.tickets.length) list.appendChild(el('p', { class: 'empty', text: 'No tickets.' }));
          r.tickets.forEach(function (t) { list.appendChild(el('button', { type: 'button', class: t.id === cur ? 'on' : '', onclick: function () { cur = t.id; show(t); loadList(); } }, [el('b', { text: t.subject }), el('small', { text: t.name + ' · ' + t.id + ' · ' + fdt(t.updated) }), ' ', badge(t.status)])); });
          done();
        }).catch(function (e) { L.fail($('#page'), e); });
      }
      function show(t) {
        view.textContent = ''; var reply = el('textarea', { placeholder: 'Write a reply...', 'aria-label': 'Reply' }), ms = el('span', 'msg');
        function send(close) { api('POST', '/staff/tickets/' + t.id + '/reply', { message: reply.value, close: close }).then(function (r) { toast(close ? 'Ticket closed' : 'Reply sent'); L.refreshDash(); show(r.ticket); loadList(); }).catch(function (e) { say(ms, e.message, 'err'); }); }
        view.appendChild(el('div', 'card', [el('div', 'row', [el('h3', { text: t.subject, style: 'margin:0' }), badge(t.status)]), el('p', { class: 'upd', text: t.name + ' · ' + t.mobile + ' · ' + t.category + ' · ' + t.id }), el('div', 'thread', bubbles(t.msgs, 'staff')), reply,
          el('div', 'row', [btn('Send reply', '', function () { if (!reply.value.trim()) return say(ms, 'Write a reply first.', 'err'); send(false); }), btn('Send and close', 'ghost', function () { send(true); }), t.status !== 'closed' ? btn('Close without reply', 'ghost', function () { reply.value = ''; send(true); }) : null, ms])]));
      }
      filt.addEventListener('change', loadList);
      pane.appendChild(el('div', 'split', [el('div', null, [fld('Show', filt), list]), view])); loadList(); timers.push(setInterval(loadList, 20000));
    } else if (tab === 'chat') {
      var clist = el('div', 'list'), cview = el('div'), active = '', after = 0, seen = {}, thread, ptimer;
      function loadChats() {
        api('GET', '/staff/chats').then(function (r) {
          clist.textContent = ''; if (!r.chats.length) clist.appendChild(el('p', { class: 'empty', text: 'No chats yet.' }));
          r.chats.forEach(function (c) { clist.appendChild(el('button', { type: 'button', class: c.mobile === active ? 'on' : '', onclick: function () { open(c); } }, [el('b', null, [c.name, c.unread ? el('span', 'unread') : null]), el('small', { text: (c.from === 'staff' ? 'You: ' : '') + c.preview })])); });
          done();
        }).catch(function (e) { L.fail($('#page'), e); });
      }
      function pull() { if (!active) return; api('GET', '/staff/chats/' + active + '?after=' + after, undefined, { quiet: true }).then(function (r) { r.messages.forEach(append); }).catch(function () { }); }
      function append(m) { if (seen[m.id]) return; seen[m.id] = 1; after = Math.max(after, m.ts); var near = thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80; thread.appendChild(bubbles([m], 'staff')[0]); if (near) thread.scrollTop = thread.scrollHeight; }
      function open(c) {
        active = c.mobile; after = 0; seen = {}; cview.textContent = ''; thread = el('div', 'thread'); var inp = el('input', { placeholder: 'Type a message', maxlength: 500, 'aria-label': 'Message' }), ms = el('span', 'msg');
        var form = el('form', null, [inp, btn('Send', '', null)]); form.lastChild.type = 'submit'; form.lastChild.onclick = null;
        form.addEventListener('submit', function (e) { e.preventDefault(); var v = inp.value.trim(); if (!v) return; api('POST', '/staff/chats/' + active, { body: v }).then(function (r) { inp.value = ''; append(r.message); L.refreshDash(); }).catch(function (er) { say(ms, er.message, 'err'); }); });
        cview.appendChild(el('div', 'card chat', [el('h3', { text: c.name + ' · ' + c.mobile }), thread, form, ms]));
        api('GET', '/staff/chats/' + active + '?after=0').then(function (r) { r.messages.forEach(append); thread.scrollTop = thread.scrollHeight; L.refreshDash(); loadChats(); }).catch(function (e) { say(ms, e.message, 'err'); });
        clearInterval(ptimer); ptimer = setInterval(pull, 4000); timers.push(ptimer);
      }
      pane.appendChild(el('div', 'split', [clist, cview])); loadChats(); timers.push(setInterval(loadChats, 15000));
    } else {
      var fs = el('select', null, opts([['requested', 'Requests'], ['active', 'Active members'], ['cancelled', 'Cancelled'], ['', 'All']], 'requested')), body = el('div');
      function loadM() {
        Promise.all([api('GET', '/staff/members?status=' + fs.value), api('GET', '/plans')]).then(function (x) {
          var pl = {}; x[1].plans.forEach(function (p) { pl[p.id] = p; }); body.textContent = '';
          if (!x[0].members.length) body.appendChild(el('p', { class: 'empty', text: 'Nobody here.' }));
          else body.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Customer', 'Plan', 'Status', 'Since', ''].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, x[0].members.map(function (m) {
            var p = pl[m.membership.tier] || { name: m.membership.tier, price: 0, discount: 0 };
            function set(st) { api('POST', '/staff/members', { mobile: m.mobile, tier: m.membership.tier, status: st }).then(function () { toast('Updated'); L.refreshDash(); loadM(); }).catch(function (e) { toast(e.message); }); }
            return el('tr', null, [el('td', null, [el('b', { text: m.name }), el('div', { class: 'upd', text: m.mobile })]), el('td', null, [el('span', 'tag t-' + p.id, p.name), el('div', { class: 'upd', text: inr(p.price) + '/yr · ' + p.discount + '% off' })]), el('td', null, badge(m.membership.status)),
              el('td', { text: m.membership.since ? fdate(m.membership.since) : (m.membership.requested ? 'Requested ' + fdate(m.membership.requested) : '-') }), el('td', 'row', [m.membership.status !== 'active' ? btn('Activate (payment received)', '', function () { set('active'); }) : null, m.membership.status !== 'cancelled' ? btn('Cancel', 'ghost', function () { set('cancelled'); }) : null])]);
          }))])));
          done();
        }).catch(function (e) { L.fail($('#page'), e); });
      }
      fs.addEventListener('change', loadM); pane.appendChild(el('div', 'card', [el('div', 'filters', fld('Show', fs)), body, el('p', { class: 'note', text: 'Collect the plan fee first (counter, UPI or WhatsApp), then press Activate. Active members get their discount suggested automatically when you bill them.' })])); loadM();
    }
  };

  /* ======================= REPORTS ======================= */
  L.views.reports = function (page, _a, done) {
    var range = el('select', null, opts([['0', 'Today'], ['-1', 'Yesterday'], ['-6', 'Last 7 days'], ['-29', 'Last 30 days'], ['w', 'This week'], ['m', 'This month'], ['lm', 'Last month'], ['c', 'Custom dates']], '-6'));
    var f = el('input', { type: 'date' }), t = el('input', { type: 'date' }), body = el('div'), last = null;
    function bounds() {
      var v = range.value, now = L.dayStart(0), DAY = 86400000;
      if (v === '0') return [now, now + DAY]; if (v === '-1') return [L.dayStart(-1), now]; if (v === 'm') { var d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return [d.getTime(), now + DAY]; }
      if (v === 'w') { var wd = (new Date().getDay() + 6) % 7; return [L.dayStart(-wd), now + DAY]; }
      if (v === 'lm') { var e = new Date(); e.setDate(1); e.setHours(0, 0, 0, 0); var s0 = new Date(e.getFullYear(), e.getMonth() - 1, 1).getTime(); return [s0, e.getTime()]; }
      if (v === 'c') { if (!f.value || !t.value) return null; var a = new Date(f.value + 'T00:00:00').getTime(), b = new Date(t.value + 'T00:00:00').getTime() + DAY; return [a, b]; }
      return [L.dayStart(Number(v)), now + DAY];
    }
    function dayLabel(d) { var x = new Date(d * 86400000); return x.getUTCDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][x.getUTCMonth()]; }
    var tab = 'over', deptHost = el('div'), dept = L.deptReport ? L.deptReport(deptHost) : null, pkgHost = el('div'), pkg = L.pkgReport ? L.pkgReport(pkgHost) : null, payHost = el('div'), pay = L.payReport ? L.payReport(payHost) : null, l2lHost = el('div'), l2lR = L.l2lReport ? L.l2lReport(l2lHost) : null, tabs = el('div', 'rd-chips'), csvBtn = null;
    function setTab(k) { tab = k; Array.prototype.forEach.call(tabs.children, function (c) { c.classList.toggle('on', c.getAttribute('data-k') === k); }); body.hidden = k !== 'over'; deptHost.hidden = k !== 'dept'; pkgHost.hidden = k !== 'pkg'; payHost.hidden = k !== 'pay'; l2lHost.hidden = k !== 'l2l'; if (csvBtn) csvBtn.hidden = k !== 'over'; load(); }
    [['over', 'Overview'], ['dept', 'Departments'], ['pkg', 'Packages sold'], ['pay', 'Payments by mode'], ['l2l', 'L2L labs']].forEach(function (x) { if ((x[0] === 'dept' && !dept) || (x[0] === 'pkg' && !pkg) || (x[0] === 'pay' && !pay) || (x[0] === 'l2l' && !l2lR)) return; tabs.appendChild(el('button', { type: 'button', class: 'rd-chip' + (x[0] === tab ? ' on' : ''), 'data-k': x[0], text: x[1], onclick: function () { setTab(x[0]); } })); });
    function dailyEmail() {
      api('GET', '/staff/reports/daily-email').then(function (c) {
        var to = el('input', { type: 'text', value: c.to || '', placeholder: 'owner@example.com, manager@example.com' }), on = el('input', { type: 'checkbox' }); on.checked = !!c.on;
        var wa = el('textarea', { placeholder: 'Mr. Suresh Patil, 9876543210\nOne person per line: name, mobile', style: 'min-height:80px' }); wa.value = c.wa_to || '';
        var won = el('input', { type: 'checkbox' }); won.checked = !!c.wa_on; var camp = el('input', { type: 'text', value: c.wa_campaign || 'daily_report_management' });
        var when = el('select', null, opts([['today', 'Today so far'], ['yesterday', 'Yesterday']], 'today')), st = el('div', 'muted', (c.last ? 'Last email: ' + c.last + '. ' : 'No email sent yet. ') + (c.wa_last ? 'Last WhatsApp: ' + c.wa_last + '.' : 'No WhatsApp sent yet.'));
        function save() { return api('POST', '/staff/reports/daily-email', { to: to.value, on: on.checked, wa_to: wa.value, wa_on: won.checked, wa_campaign: camp.value }); }
        function test(ch) { st.textContent = 'Sending...'; save().then(function () { return api('POST', '/staff/reports/daily-email/send', { when: when.value, channel: ch }); }).then(function (r) {
          if (ch === 'wa') st.textContent = r.error ? r.error : 'WhatsApp sent to ' + r.sent + ' of ' + r.total + ' numbers. The PDF is attached to the message.';
          else st.textContent = r.ok ? 'Sent to ' + r.sent_to.join(', ') + '. Check the inbox (and Spam).' : r.error; }, function (e) { st.textContent = e.message; }); }
        modal('Daily report: email and WhatsApp', el('div', null, [
          el('p', { class: 'muted', text: 'The daily report has revenue, department-wise tests, the complete test list and the referring doctors share. It is sent by a scheduled job on the server (cron), set up once in cPanel.' }),
          el('h3', { text: 'Email' }), fld('Send to (separate several with commas)', to), el('label', { class: 'chk' }, [on, ' Send the email every day']),
          el('h3', { text: 'WhatsApp (PDF)' }), fld('WhatsApp numbers, one per line', wa), fld('AiSensy campaign name', camp), el('label', { class: 'chk' }, [won, ' Send the PDF on WhatsApp every day']),
          fld('Send a test now for', when), st]),
          [{ text: 'Save', cls: 'pri', fn: function () { save().then(function () { toast('Saved.'); }, function (e) { toast(e.message); }); } },
           { text: 'Test email', keep: true, fn: function () { test('email'); } }, { text: 'Test WhatsApp', keep: true, fn: function () { test('wa'); } },
           { text: 'Close', cls: 'ghost' }]);
      }, function (e) { toast(e.message); });
    }
    function load() {
      if (tab === 'l2l') { var bl = bounds(); f.parentNode.hidden = t.parentNode.hidden = range.value !== 'c'; if (!bl) { l2lHost.textContent = ''; return; } l2lR.load(bl[0], bl[1]); return; }
      if (tab === 'pay') { var bq = bounds(); f.parentNode.hidden = t.parentNode.hidden = range.value !== 'c'; if (!bq) { payHost.textContent = ''; return; } pay.load(bq[0], bq[1]); return; }
      if (tab === 'pkg') { var bp = bounds(); f.parentNode.hidden = t.parentNode.hidden = range.value !== 'c'; if (!bp) { pkgHost.textContent = ''; return; } pkg.load(bp[0], bp[1]); return; }
      if (tab === 'dept') { var bd = bounds(); f.parentNode.hidden = t.parentNode.hidden = range.value !== 'c'; if (!bd) { deptHost.textContent = ''; return; } dept.load(bd[0], bd[1]); return; }
      loadOverview();
    }
    function loadOverview() {
      var b = bounds(); f.parentNode.hidden = t.parentNode.hidden = range.value !== 'c'; if (!b) { body.textContent = ''; return; }
      api('GET', '/staff/summary?from=' + b[0] + '&to=' + b[1] + '&tz=' + (-new Date().getTimezoneOffset())).then(function (r) {
        last = r; body.textContent = '';
        body.appendChild(el('div', 'grid4', [el('div', 'kpi', [el('b', { text: String(r.orders) }), el('span', { text: 'Orders' })]), el('div', 'kpi', [el('b', { text: inr(r.billed) }), el('span', { text: 'Billed' })]), el('div', 'kpi', [el('b', { text: inr(r.paid) }), el('span', { text: 'Collected' })]), el('div', 'kpi warn', [el('b', { text: inr(r.due) }), el('span', { text: 'Not yet collected' })])]));
        var max = Math.max.apply(null, r.by_day.map(function (d) { return d.billed; }).concat([1]));
        body.appendChild(el('section', 'card', [el('h2', { text: 'Billing by day' })].concat(r.by_day.length ? r.by_day.map(function (d) { return el('div', 'bar', [el('span', { text: dayLabel(d.day) }), el('i', { style: 'width:' + Math.max(1, Math.round(d.billed / max * 60)) + '%' }), el('span', { text: inr(d.billed) + ' · ' + d.orders + ' orders' })]); }) : [el('p', { class: 'empty', text: 'No orders in this period.' })])));
        var modes = Object.keys(r.by_mode);
        body.appendChild(el('section', 'card', [el('h2', { text: 'Money received by mode' }), modes.length ? el('div', 'chips', modes.map(function (m) { return el('span', 'chip', m.toUpperCase() + ': ' + inr(r.by_mode[m])); })) : el('p', { class: 'empty', text: 'Nothing collected.' })]));
        body.appendChild(el('section', 'card', [el('h2', { text: 'Most billed tests' }), r.top_tests.length ? el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Test' }), el('th', { class: 'num', text: 'Count' }), el('th', { class: 'num', text: 'Revenue' })])),
          el('tbody', null, r.top_tests.map(function (x) { return el('tr', null, [el('td', { text: x.name }), el('td', 'num', String(x.count)), el('td', 'num', inr(x.revenue))]); }))])) : el('p', { class: 'empty', text: 'No data.' })]));
        done();
      }).catch(function (e) { if (e.status === 400) { body.textContent = ''; body.appendChild(el('p', { class: 'msg err', text: e.message })); done(); } else L.fail($('#page'), e); });
    }
    function csv() {
      if (!last) return; var rows = [['Date', 'Orders', 'Billed']].concat(last.by_day.map(function (d) { return [dayLabel(d.day), d.orders, d.billed]; })).concat([[], ['Test', 'Count', 'Revenue']]).concat(last.top_tests.map(function (x) { return [x.name, x.count, x.revenue]; }));
      var text = rows.map(function (r) { return r.map(function (c) { c = String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(','); }).join('\r\n');
      var a = el('a', { href: URL.createObjectURL(new Blob([text], { type: 'text/csv' })), download: 'trinetri-report.csv' }); document.body.appendChild(a); a.click(); a.remove();
    }
    [range, f, t].forEach(function (x) { x.addEventListener('change', load); });
    csvBtn = btn('Download CSV', 'ghost', csv); page.appendChild(tabs); page.appendChild(el('div', 'card', [el('div', 'filters', [fld('Period', range), fld('From', f), fld('To', t), csvBtn, btn('Daily email', 'ghost', dailyEmail)])])); page.appendChild(body); deptHost.hidden = true; pkgHost.hidden = true; payHost.hidden = true; l2lHost.hidden = true; page.appendChild(deptHost); page.appendChild(pkgHost); page.appendChild(payHost); page.appendChild(l2lHost); loadOverview();
  };

  /* ======================= STOCK ======================= */
  L.views.stock = function (page, _a, done) {
    var body = el('div');
    function load() {
      api('GET', '/staff/stock').then(function (r) {
        body.textContent = ''; if (!r.items.length) body.appendChild(el('p', { class: 'empty', text: 'No stock items yet. Add reagents, tubes, gloves and so on below.' }));
        else body.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Item' }), el('th', { class: 'num', text: 'In stock' }), el('th', { class: 'num', text: 'Alert at' }), el('th', { text: 'Updated' }), el('th')])), el('tbody', null, r.items.map(function (i) {
          return el('tr', { class: i.low ? 'lowrow' : '' }, [el('td', null, [el('b', { text: i.name }), i.low ? [' ', el('span', 'badge2 b-open', 'Low')] : null]), el('td', 'num', i.qty + ' ' + i.unit), el('td', 'num', i.min + ' ' + i.unit), el('td', { text: fdate(i.updated) }),
            el('td', 'row', [btn('Adjust', '', function () { adjust(i); }), btn('History', 'ghost', function () { hist(i); }), btn('Edit', 'ghost', function () { edit(i); })])]);
        }))])));
        done();
      }).catch(function (e) { L.fail($('#page'), e); });
    }
    function adjust(i) {
      var d = el('input', { type: 'number', step: 1, placeholder: 'e.g. 10 or -2' }), n = el('input', { placeholder: 'e.g. Purchase, used for CBC' }), ms = el('span', 'msg');
      modal('Adjust stock: ' + i.name, el('div', null, [el('p', { class: 'note', text: 'Now ' + i.qty + ' ' + i.unit + '. Enter a positive number when stock arrives and a negative number when it is used.' }), fld('Change', d), fld('Note', n), ms]), [{ text: 'Cancel', cls: 'ghost' }, { text: 'Save', keep: true, fn: function (close) { api('POST', '/staff/stock/' + i.id + '/adjust', { delta: d.value, note: n.value }).then(function () { close(); toast('Stock updated'); L.refreshDash(); load(); }).catch(function (e) { say(ms, e.message, 'err'); }); } }]);
    }
    function hist(i) { api('GET', '/staff/stock/' + i.id + '/log').then(function (r) { modal('History: ' + i.name, r.log.length ? el('table', 'tbl', el('tbody', null, r.log.map(function (l) { return el('tr', null, [el('td', { text: fdt(l.ts) }), el('td', 'num', (l.delta > 0 ? '+' : '') + l.delta), el('td', { text: (l.note || '') + (l.by ? ' (' + l.by + ')' : '') })]); }))) : el('p', { text: 'No history.' }), [{ text: 'Close', cls: 'ghost' }]); }).catch(function (e) { toast(e.message); }); }
    function edit(i) {
      var n = el('input', { value: i.name }), u = el('input', { value: i.unit }), m = el('input', { type: 'number', min: 0, value: i.min }), ms = el('span', 'msg');
      modal('Edit item', el('div', 'form2', [fld('Name', n, 'full'), fld('Unit', u), fld('Alert when stock is at or below', m), ms]), [{ text: 'Remove item', cls: 'danger', keep: true, fn: function (close) { api('POST', '/staff/stock', { id: i.id, name: n.value, unit: u.value, min: m.value, remove: true }).then(function () { close(); L.refreshDash(); load(); }).catch(function (e) { say(ms, e.message, 'err'); }); } }, { text: 'Cancel', cls: 'ghost' },
        { text: 'Save', keep: true, fn: function (close) { api('POST', '/staff/stock', { id: i.id, name: n.value, unit: u.value, min: m.value }).then(function () { close(); L.refreshDash(); load(); }).catch(function (e) { say(ms, e.message, 'err'); }); } }]);
    }
    var nn = el('input', { placeholder: 'e.g. EDTA tubes' }), nu = el('input', { placeholder: 'box, pcs, ml' }), nq = el('input', { type: 'number', min: 0, value: 0 }), nm = el('input', { type: 'number', min: 0, value: 0 }), ms = el('span', 'msg');
    /* ---- kit stock: scan kit packet barcodes with the USB scanner to give kits to a phlebotomist ---- */
    (function () {
      var sumBox = el('div'), who = el('select', { 'aria-label': 'Phlebotomist' }), mode = el('select', { 'aria-label': 'Action' }, [el('option', { value: 'assign', text: 'Give kits to the phlebotomist' }), el('option', { value: 'return', text: 'Take kits back from the phlebotomist' })]),
        scan = el('input', { placeholder: 'Click here, then scan each kit with the barcode scanner', autocomplete: 'off', autocapitalize: 'characters', style: 'min-width:280px' }), chips = el('div', { style: 'display:flex;flex-wrap:wrap;gap:6px;margin:8px 0' }), res = el('div'), msg = el('span', 'msg'), codes = [], go;
      function draw() {
        chips.textContent = ''; codes.forEach(function (c, i) { chips.appendChild(el('span', 'badge2 b-open', [c + ' ', el('a', { href: '#', 'aria-label': 'Remove ' + c, text: '×', onclick: function (e) { e.preventDefault(); codes.splice(i, 1); draw(); } })])); });
        var give = mode.value === 'assign', nm = who.options[who.selectedIndex] ? who.options[who.selectedIndex].text.replace(/ \(.*$/, '') : '';
        go.textContent = codes.length ? (give ? 'Give ' + codes.length + ' kit' + (codes.length > 1 ? 's' : '') + ' to ' + nm : 'Take back ' + codes.length + ' kit' + (codes.length > 1 ? 's' : '')) : (give ? 'Give kits' : 'Take kits back'); go.disabled = !codes.length;
      }
      function add(v) { v = String(v).toUpperCase().replace(/[^A-Z0-9\-]/g, ''); if (v.length < 4) { if (v) say(msg, 'That is not a kit barcode.', 'err'); return; } if (codes.indexOf(v) >= 0) { say(msg, v + ' is already in the list.', 'err'); return; } say(msg, '', ''); codes.push(v); draw(); }
      scan.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); if (scan.value.trim()) add(scan.value); scan.value = ''; scan.focus(); } });
      scan.addEventListener('paste', function (e) { var t = (e.clipboardData || window.clipboardData).getData('text'); if (/[\s,;]/.test(t.trim())) { e.preventDefault(); t.split(/[\s,;]+/).forEach(function (x) { if (x) add(x); }); } });
      who.onchange = mode.onchange = draw;
      go = btn('Give kits', '', function () {
        var give = mode.value === 'assign'; if (!codes.length) return; if (give && !who.value) { say(msg, 'Choose the phlebotomist first.', 'err'); return; }
        go.disabled = true; api('POST', give ? '/staff/kits/assign' : '/staff/kits/return', give ? { phleb: who.value, codes: codes } : { codes: codes }).then(function (r) {
          res.textContent = ''; var n = give ? r.assigned : r.returned; toast(n + ' kit' + (n === 1 ? '' : 's') + (give ? ' given' : ' taken back'));
          if (r.skipped && r.skipped.length) res.appendChild(el('div', { class: 'note', style: 'color:#b3261e' }, [(r.skipped.length) + ' not changed: ' + r.skipped.map(function (x) { return x[0] + ' (' + x[1] + ')'; }).join(', ')]));
          codes = []; draw(); loadSum(); scan.focus();
        }).catch(function (e) { go.disabled = false; say(msg, e.message, 'err'); });
      });
      /* ---- colourful analytics: district / taluka / pin code / phlebotomist, with filters ---- */
      var PAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'], DATA = null, anBox = el('div', 'kan'), an = { by: 'district', d: '', t: '', p: '', ph: '', days: 30 }, tipEl = el('div', { class: 'ktip', hidden: true });
      function S(tag, at, kids) { var n = document.createElementNS('http://www.w3.org/2000/svg', tag); Object.keys(at || {}).forEach(function (k) { n.setAttribute(k, at[k]); }); (kids || []).forEach(function (c) { n.appendChild(c); }); return n; }
      function tip(node, html) {
        node.addEventListener('mousemove', function (e) { var b = anBox.getBoundingClientRect(); tipEl.hidden = false; tipEl.innerHTML = html; tipEl.style.left = Math.min(e.clientX - b.left + 12, b.width - 190) + 'px'; tipEl.style.top = (e.clientY - b.top + 14) + 'px'; });
        node.addEventListener('mouseleave', function () { tipEl.hidden = true; });
      }
      function pins(p) { return String(p.pincode || '').split(/[,;\s]+/).filter(Boolean); }
      function sel(label, val, opts, fn) { var s = el('select', { 'aria-label': label }, opts.map(function (o) { return el('option', { value: o[0], text: o[1] }); })); s.value = val; s.onchange = function () { fn(s.value); }; return fld(label, s); }
      function uniq(a) { var s = {}; a.forEach(function (x) { if (x) s[x] = 1; }); return Object.keys(s).sort(); }
      function drawAn() {
        if (!DATA) return; anBox.textContent = ''; anBox.appendChild(tipEl);
        var all = DATA.phlebs;
        var byD = all.filter(function (p) { return !an.d || p.district === an.d; }), byT = byD.filter(function (p) { return !an.t || p.taluka === an.t; }), byP = byT.filter(function (p) { return !an.p || pins(p).indexOf(an.p) >= 0; });
        var rows = byP.filter(function (p) { return !an.ph || p.id === an.ph; }), ids = {}; rows.forEach(function (p) { ids[p.id] = 1; });
        anBox.appendChild(el('div', 'filters', [
          sel('Group by', an.by, [['district', 'District'], ['taluka', 'Taluka'], ['pin', 'Pin code'], ['phleb', 'Phlebotomist']], function (v) { an.by = v; drawAn(); }),
          sel('District', an.d, [['', 'All districts']].concat(uniq(all.map(function (p) { return p.district; })).map(function (x) { return [x, x]; })), function (v) { an.d = v; an.t = an.p = an.ph = ''; drawAn(); }),
          sel('Taluka', an.t, [['', 'All talukas']].concat(uniq(byD.map(function (p) { return p.taluka; })).map(function (x) { return [x, x]; })), function (v) { an.t = v; an.p = an.ph = ''; drawAn(); }),
          sel('Pin code', an.p, [['', 'All pin codes']].concat(uniq([].concat.apply([], byT.map(pins))).map(function (x) { return [x, x]; })), function (v) { an.p = v; an.ph = ''; drawAn(); }),
          sel('Phlebotomist', an.ph, [['', 'All phlebotomists']].concat(byP.map(function (p) { return [p.id, p.name]; })), function (v) { an.ph = v; drawAn(); }),
          sel('Graph period', String(an.days), [['7', 'Last 7 days'], ['14', 'Last 14 days'], ['30', 'Last 30 days']], function (v) { an.days = +v; drawAn(); })]));
        if (!rows.length) { anBox.appendChild(el('p', { class: 'empty', text: 'No phlebotomists match these filters.' })); return; }
        /* groups */
        var g = {}; rows.forEach(function (p) {
          var k = an.by === 'district' ? (p.district || 'Not set') : an.by === 'taluka' ? (p.taluka || 'Not set') : an.by === 'pin' ? (pins(p)[0] || 'Not set') : p.name;
          (g[k] = g[k] || { k: k, have: 0, used: 0, n: 0 }); g[k].have += p.have; g[k].used += p.used; g[k].n++;
        });
        var gl = Object.keys(g).map(function (k) { return g[k]; }).sort(function (a, b) { return b.have - a.have || b.used - a.used || a.k.localeCompare(b.k); });
        var top = gl.slice(0, 7), rest = gl.slice(7); if (rest.length) top.push({ k: 'Other (' + rest.length + ')', have: rest.reduce(function (s, x) { return s + x.have; }, 0), used: rest.reduce(function (s, x) { return s + x.used; }, 0), n: rest.reduce(function (s, x) { return s + x.n; }, 0) });
        top.forEach(function (x, i) { x.c = PAL[i % PAL.length]; });
        var tHave = rows.reduce(function (s, p) { return s + p.have; }, 0), tUsed = rows.reduce(function (s, p) { return s + p.used; }, 0), none = rows.filter(function (p) { return p.have === 0; }).length;
        /* tiles */
        function tile(v, t, c) { return el('div', { class: 'kt', style: 'border-top:4px solid ' + c }, [el('b', { text: String(v) }), el('span', { text: t })]); }
        anBox.appendChild(el('div', 'kts', [tile(tHave, 'Kits in stock', PAL[0]), tile(tUsed, 'Kits used on visits', PAL[1]), tile(rows.length, 'Phlebotomists', PAL[2]), tile(none, 'With no kits', none ? PAL[7] : PAL[5])]));
        var grid = el('div', 'kgrid'); anBox.appendChild(grid);
        /* donut: share of kits in stock */
        (function () {
          var card = el('div', 'kcard', [el('h3', { text: 'Kits in stock by ' + ({ district: 'district', taluka: 'taluka', pin: 'pin code', phleb: 'phlebotomist' })[an.by] })]), W = 180, R = 70, C = 2 * Math.PI * R, off = 0, svg = S('svg', { viewBox: '0 0 ' + W + ' ' + W, width: W, height: W, role: 'img', 'aria-label': 'Share of kits in stock' });
          svg.appendChild(S('circle', { cx: W / 2, cy: W / 2, r: R, fill: 'none', stroke: '#e3eceb', 'stroke-width': 26 }));
          if (tHave > 0) top.forEach(function (x) {
            if (!x.have) return; var len = x.have / tHave * C, ci = S('circle', { cx: W / 2, cy: W / 2, r: R, fill: 'none', stroke: x.c, 'stroke-width': 26, 'stroke-dasharray': Math.max(0, len - 2) + ' ' + (C - Math.max(0, len - 2)), 'stroke-dashoffset': -off, transform: 'rotate(-90 ' + W / 2 + ' ' + W / 2 + ')' });
            tip(ci, '<b>' + x.k + '</b><br>' + x.have + ' kits in stock (' + Math.round(x.have / tHave * 100) + '%)<br>' + x.n + ' phlebotomist' + (x.n === 1 ? '' : 's')); svg.appendChild(ci); off += len;
          });
          var t1 = S('text', { x: W / 2, y: W / 2 + 4, 'text-anchor': 'middle', 'font-size': 26, 'font-weight': 700, fill: '#1c2b29' }); t1.textContent = tHave; var t2 = S('text', { x: W / 2, y: W / 2 + 22, 'text-anchor': 'middle', 'font-size': 11, fill: '#5d6f6c' }); t2.textContent = 'kits in stock'; svg.appendChild(t1); svg.appendChild(t2);
          var lg = el('div', 'klg', top.map(function (x) { return el('div', null, [el('i', { style: 'background:' + x.c }), el('span', { text: x.k }), el('b', { text: x.have + (tHave ? ' (' + Math.round(x.have / tHave * 100) + '%)' : '') })]); }));
          card.appendChild(el('div', 'kdn', [svg, lg])); grid.appendChild(card);
        })();
        /* bars: in stock vs used */
        (function () {
          var mx = Math.max(1, Math.max.apply(null, top.map(function (x) { return Math.max(x.have, x.used); }))), card = el('div', 'kcard', [el('h3', { text: 'In stock and used' }), el('div', 'klg2', [el('span', null, [el('i', { style: 'background:' + PAL[0] }), 'In stock']), el('span', null, [el('i', { style: 'background:' + PAL[1] }), 'Used on visits'])])]);
          top.forEach(function (x) {
            var row = el('div', 'kbr', [el('span', { class: 'kbl', text: x.k, title: x.k }), el('div', 'kbb', [el('div', { class: 'kb', style: 'width:' + (x.have / mx * 100) + '%;background:' + PAL[0] }, [el('em', { text: String(x.have) })]), el('div', { class: 'kb', style: 'width:' + (x.used / mx * 100) + '%;background:' + PAL[1] }, [el('em', { text: String(x.used) })])])]);
            tip(row, '<b>' + x.k + '</b><br>' + x.have + ' in stock<br>' + x.used + ' used<br>' + x.n + ' phlebotomist' + (x.n === 1 ? '' : 's')); card.appendChild(row);
          }); grid.appendChild(card);
        })();
        /* line: kits given and used per day */
        (function () {
          var days = [], base = new Date(DATA.today + 'T00:00:00Z'); for (var i = an.days - 1; i >= 0; i--) { var dt = new Date(base.getTime() - i * 86400000); days.push(dt.toISOString().slice(0, 10)); }
          var gv = {}, us = {}; days.forEach(function (d) { gv[d] = 0; us[d] = 0; }); DATA.daily.forEach(function (x) { if (ids[x.phleb] && gv[x.d] !== undefined) { gv[x.d] += x.given; us[x.d] += x.used; } });
          var W = 560, H = 200, L = 30, Rr = 10, T = 10, B = 24, mx = Math.max(2, Math.max.apply(null, days.map(function (d) { return Math.max(gv[d], us[d]); }))), card = el('div', 'kcard kwide', [el('h3', { text: 'Kits given and used per day' }), el('div', 'klg2', [el('span', null, [el('i', { style: 'background:' + PAL[0] }), 'Given to phlebotomists']), el('span', null, [el('i', { style: 'background:' + PAL[1] }), 'Used on visits'])])]);
          var svg = S('svg', { viewBox: '0 0 ' + W + ' ' + H, width: '100%', role: 'img', 'aria-label': 'Kits given and used per day' }), X = function (i) { return L + (days.length === 1 ? 0 : i * (W - L - Rr) / (days.length - 1)); }, Y = function (v) { return T + (H - T - B) * (1 - v / mx); };
          for (var gi = 0; gi <= 4; gi++) { var yv = mx * gi / 4, yy = Y(yv); svg.appendChild(S('line', { x1: L, x2: W - Rr, y1: yy, y2: yy, stroke: '#e3eceb', 'stroke-width': 1 })); var tx = S('text', { x: L - 5, y: yy + 3, 'text-anchor': 'end', 'font-size': 9, fill: '#5d6f6c' }); tx.textContent = Math.round(yv); svg.appendChild(tx); }
          var step = Math.ceil(days.length / 7); days.forEach(function (d, i) { if (i % step === 0 || i === days.length - 1) { var t = S('text', { x: X(i), y: H - 8, 'text-anchor': 'middle', 'font-size': 9, fill: '#5d6f6c' }); t.textContent = d.slice(8) + '/' + d.slice(5, 7); svg.appendChild(t); } });
          [[gv, PAL[0]], [us, PAL[1]]].forEach(function (s) {
            var pts = days.map(function (d, i) { return X(i) + ',' + Y(s[0][d]); });
            svg.appendChild(S('polygon', { points: X(0) + ',' + Y(0) + ' ' + pts.join(' ') + ' ' + X(days.length - 1) + ',' + Y(0), fill: s[1], opacity: 0.12 }));
            svg.appendChild(S('polyline', { points: pts.join(' '), fill: 'none', stroke: s[1], 'stroke-width': 2, 'stroke-linejoin': 'round' }));
            days.forEach(function (d, i) { if (s[0][d] > 0) svg.appendChild(S('circle', { cx: X(i), cy: Y(s[0][d]), r: 3.5, fill: s[1], stroke: '#fff', 'stroke-width': 1.5 })); });
          });
          days.forEach(function (d, i) { var w = (W - L - Rr) / Math.max(1, days.length - 1), r = S('rect', { x: X(i) - w / 2, y: T, width: w, height: H - T - B, fill: 'transparent' }); tip(r, '<b>' + d.slice(8) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) + '</b><br>' + gv[d] + ' given<br>' + us[d] + ' used'); svg.appendChild(r); });
          card.appendChild(svg); grid.appendChild(card);
        })();
        /* table */
        anBox.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: ({ district: 'District', taluka: 'Taluka', pin: 'Pin code', phleb: 'Phlebotomist' })[an.by] }), el('th', { class: 'num', text: 'Phlebotomists' }), el('th', { class: 'num', text: 'Kits in stock' }), el('th', { class: 'num', text: 'Used' })])), el('tbody', null, gl.map(function (x) { return el('tr', null, [el('td', { text: x.k }), el('td', 'num', String(x.n)), el('td', 'num', String(x.have)), el('td', 'num', String(x.used))]); }))])));
        if (an.by === 'pin') anBox.appendChild(el('p', { class: 'note', text: 'The pin code view uses the first pin code of each phlebotomist. The Pin code filter matches any of their pin codes.' }));
      }
      function loadSum() {
        api('GET', '/staff/kits').then(function (r) {
          DATA = r; drawAn();
          var cur = who.value; who.textContent = ''; who.appendChild(el('option', { value: '', text: 'Choose phlebotomist...' })); r.phlebs.forEach(function (p) { who.appendChild(el('option', { value: p.id, text: p.name + ' (' + p.have + ' in stock)' })); }); who.value = cur; draw();
          sumBox.textContent = ''; if (!r.phlebs.length) { sumBox.appendChild(el('p', { class: 'empty', text: 'No phlebotomists yet.' })); return; }
          sumBox.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Phlebotomist' }), el('th', { class: 'num', text: 'Kits in stock' }), el('th', { class: 'num', text: 'Used on visits' }), el('th')])), el('tbody', null, r.phlebs.map(function (p) {
            return el('tr', { class: p.have === 0 ? 'lowrow' : '' }, [el('td', null, [el('b', { text: p.name }), p.have === 0 ? [' ', el('span', 'badge2 b-open', 'No kits')] : null]), el('td', 'num', String(p.have)), el('td', 'num', String(p.used)), el('td', 'row', [btn('Kits', 'ghost', function () { kitList(p); })])]);
          }))])));
          if (r.returned) sumBox.appendChild(el('p', { class: 'note', text: r.returned + ' kit' + (r.returned === 1 ? '' : 's') + ' taken back and not with anyone now.' }));
        }).catch(function (e) { sumBox.textContent = ''; sumBox.appendChild(el('p', { class: 'empty', text: e.message })); });
      }
      function kitList(p) {
        api('GET', '/staff/kits/' + p.id).then(function (r) {
          modal('Kits: ' + p.name, r.kits.length ? el('div', { style: 'max-height:60vh;overflow:auto' }, el('table', 'tbl', [el('thead', null, el('tr', null, [el('th', { text: 'Kit' }), el('th', { text: 'Status' }), el('th', { text: 'Given' })])), el('tbody', null, r.kits.map(function (k) {
            return el('tr', null, [el('td', null, [el('b', { text: k.code })]), el('td', { text: k.used ? 'Used' + (k.order ? ' on ' + k.order : '') + ' (' + fdt(k.used) + ')' : 'In stock' }), el('td', { text: fdt(k.assigned) })]);
          }))])) : el('p', { text: 'No kits given yet.' }), [{ text: 'Close', cls: 'ghost' }]);
        }).catch(function (e) { toast(e.message); });
      }
      page.appendChild(el('div', 'card', [el('h2', { text: 'Kit stock for phlebotomists' }),
        el('p', { class: 'note', text: 'Choose the phlebotomist, click the box and scan each kit packet with the barcode scanner. Press the button to give them. When the phlebotomist scans a kit on a visit, it is taken out of their stock.' }),
        el('div', 'filters', [fld('Action', mode), fld('Phlebotomist', who)]), fld('Scan kits', scan), chips, el('div', 'row', [go, msg]), res, el('h3', { text: 'Kit analytics', style: 'margin-top:16px' }), anBox, el('h3', { text: 'Kits with each phlebotomist', style: 'margin-top:16px' }), sumBox]));
      loadSum(); setTimeout(function () { try { scan.focus(); } catch (e) { } }, 300);
    })();
    page.appendChild(el('div', 'card', [el('h2', { text: 'Add an item' }), el('div', 'filters', [fld('Item', nn), fld('Unit', nu), fld('Quantity now', nq), fld('Alert at or below', nm), btn('Add', '', function () { api('POST', '/staff/stock', { name: nn.value, unit: nu.value, qty: nq.value, min: nm.value }).then(function () { nn.value = nu.value = ''; nq.value = nm.value = 0; say(ms, '', ''); toast('Added'); L.refreshDash(); load(); }).catch(function (e) { say(ms, e.message, 'err'); }); }), ms])]));
    page.appendChild(el('div', 'card', [el('h2', { text: 'Stock' }), body])); load();
  };

  /* ======================= RESULT TEMPLATES ======================= */
  L.views.templates = function (page, arg, done) {
    var canEdit = can('templates'), list = el('div', 'list'), view = el('div'), search = el('input', { type: 'search', placeholder: 'Search templates' }), all = [], cur = arg || '';
    function drawList() {
      var q = search.value.toLowerCase(); list.textContent = '';
      all.filter(function (t) { return !q || (t.name + t.key).toLowerCase().indexOf(q) >= 0; }).forEach(function (t) { list.appendChild(el('button', { type: 'button', class: t.key === cur ? 'on' : '', onclick: function () { cur = t.key; drawList(); editor(t); } }, [el('b', { text: t.name }), el('small', { text: t.key + ' · ' + t.params.length + ' parameters' })])); });
    }
    function editor(t) {
      view.textContent = ''; var isNew = !t; t = t || { key: '', name: '', params: [{ name: '', unit: '', low: null, high: null, flo: null, fhi: null, ref: '' }], match: [] };
      var key = el('input', { value: t.key, placeholder: 'T:CODE (price-list test) or P:NAME or C:CUSTOM', disabled: !isNew }), name = el('input', { value: t.name }), match = el('input', { value: (t.match || []).join(', '), placeholder: 'words in a billed test name that select this template, e.g. CBC, HEMOGRAM' }), ms = el('span', 'msg');
      var ps = JSON.parse(JSON.stringify(t.params)), rows = el('div');
      function nv(v) { return v == null ? '' : v; }
      function draw() {
        rows.textContent = ''; rows.appendChild(el('div', 'trow h', ['Parameter', 'Unit', 'Low', 'High', 'F low', 'F high', 'Reference text', ''].map(function (h) { return el('span', { text: h }); })));
        ps.forEach(function (p, i) { function inp(k, ph, type) { var e = el('input', { value: nv(p[k]), placeholder: ph, 'aria-label': ph, type: type || 'text', step: 'any', disabled: !canEdit }); e.addEventListener('input', function () { p[k] = e.value; }); return e; }
          rows.appendChild(el('div', 'trow', [inp('name', 'Parameter'), inp('unit', 'Unit'), inp('low', 'Low', 'number'), inp('high', 'High', 'number'), inp('flo', 'Female low', 'number'), inp('fhi', 'Female high', 'number'), inp('ref', 'Reference text'), canEdit ? el('button', { type: 'button', class: 'x', 'aria-label': 'Remove', text: '×', onclick: function () { ps.splice(i, 1); draw(); } }) : el('span')])); });
        if (canEdit) rows.appendChild(btn('+ Add parameter', 'ghost', function () { ps.push({ name: '', unit: '', low: null, high: null, flo: null, fhi: null, ref: '' }); draw(); }));
      }
      draw();
      var acts = el('div', 'row');
      if (canEdit) {
        acts.appendChild(btn('Save template', '', function () { api('POST', '/staff/templates', { key: key.value, name: name.value, params: ps, match: match.value.split(',') }).then(function () { L.resetTemplates(); cur = key.value.toUpperCase(); toast('Template saved'); L.go('templates', cur); }).catch(function (e) { say(ms, e.message, 'err'); }); }));
        if (!isNew) acts.appendChild(btn('Delete', 'danger', function () { L.confirmBox('Delete the template "' + t.name + '"?', 'Delete', function () { api('POST', '/staff/templates/delete', { key: t.key }).then(function () { L.resetTemplates(); toast('Deleted'); L.go('templates'); }).catch(function (e) { toast(e.message); }); }); }));
      }
      acts.appendChild(ms);
      view.appendChild(el('div', 'card', [el('h2', { text: isNew ? 'New template' : t.name }), el('div', 'form2', [fld('Key', key), fld('Name shown on the report', name), fld('Auto-select words', match, 'full')]), el('div', 'tbl-wrap', rows), acts,
        el('p', { class: 'note', text: 'Low and High drive the H and L flags. "F low / F high" are used instead for female patients. Ranges depend on your analyser and kits. Have your pathologist review them before issuing reports.' })]));
    }
    api('GET', '/staff/templates').then(function (r) {
      all = r.templates; search.addEventListener('input', drawList); drawList();
      page.appendChild(el('div', 'split', [el('div', null, [fld('Search', search), canEdit ? el('p', null, btn('+ New template', '', function () { cur = ''; drawList(); editor(null); })) : null, list]), view]));
      var t = all.filter(function (x) { return x.key === cur; })[0]; if (t) editor(t); else view.appendChild(el('p', { class: 'empty', text: 'Choose a template to view or edit.' })); done();
    }).catch(function (e) { L.fail($('#page'), e); });
  };

  /* ======================= STAFF ======================= */
  L.views.staff = function (page, _a, done) {
    var body = el('div');
    function load() {
      api('GET', '/staff/users').then(function (r) {
        body.textContent = ''; body.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Name', 'Username', 'Role', 'Status', ''].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, r.users.map(function (u) {
          return el('tr', null, [el('td', null, [el('b', { text: u.name }), u.title ? el('div', { class: 'upd', text: u.title }) : null]), el('td', { text: u.username }), el('td', { text: L.roles[u.role] || u.role }), el('td', null, u.active ? badge('active', 'Active') : badge('closed', 'Disabled')), el('td', null, btn('Edit', 'ghost', function () { edit(u); }))]);
        }))]))); done();
      }).catch(function (e) { L.fail($('#page'), e); });
    }
    function roleSel(v) { return el('select', null, opts([['reception', 'Reception: register, bill, inbox, memberships'], ['technician', 'Technician: samples, upload and send reports, stock'], ['phlebotomist', 'Phlebotomist: home collection app only'], ['phleb_lead', 'Phlebo team lead: manages all phlebotomists in the TL app'], ['doctor', 'Doctor partner: doctor app (books home visits, pays B2B by QR)'], ['telecaller', 'Telecaller (CRM): works own leads'], ['marketing', 'Digital marketing (CRM): adds and imports leads, views all'], ['teamlead', 'Team leader (CRM): manages a team of telecallers'], ['manager', 'Manager (CRM): all leads, team, integrations'], ['catalog', 'Catalog manager: only adds and edits tests and packages (Catalog admin page)'], ['admin', 'Super admin: everything incl. staff and CRM']], v)); }
    function edit(u) {
      var n = el('input', { value: u.name }), t = el('input', { value: u.title || '' }), r = roleSel(u.role), a = el('select', null, opts([['1', 'Active'], ['0', 'Disabled (cannot log in)']], u.active ? '1' : '0')), pw = el('input', { type: 'password', placeholder: 'Leave empty to keep', autocomplete: 'new-password' }), ms = el('span', 'msg');
      modal('Edit ' + u.username, el('div', 'form2', [fld('Name', n), fld('Title on reports', t), fld('Role', r, 'full'), fld('Status', a), fld('New password', pw), ms]), [{ text: 'Cancel', cls: 'ghost' }, { text: 'Save', keep: true, fn: function (close) {
        var b = { name: n.value, title: t.value, role: r.value, active: a.value === '1' }; if (pw.value) b.password = pw.value;
        api('POST', '/staff/users/' + u.id, b).then(function () { close(); toast('Saved'); load(); }).catch(function (e) { say(ms, e.message, 'err'); });
      } }]);
    }
    var un = el('input', { autocapitalize: 'none', autocomplete: 'off' }), nn = el('input'), tt = el('input', { placeholder: 'e.g. MD Pathology, KMC Reg. No. 12345' }), rr = roleSel('reception'), pp = el('input', { type: 'password', autocomplete: 'new-password' }), ms = el('span', 'msg');
    page.appendChild(el('div', 'card', [el('h2', { text: 'Add a staff login' }), el('div', 'form2', [fld('Name', nn), fld('Username', un), fld('Role', rr, 'full'), fld('Password (8+ characters)', pp)]),
      el('div', 'row', [btn('Create login', '', function () { api('POST', '/staff/users', { name: nn.value, username: un.value, role: rr.value, title: tt.value, password: pp.value }).then(function () { nn.value = un.value = tt.value = pp.value = ''; say(ms, 'Login created.', 'ok'); load(); }).catch(function (e) { say(ms, e.message, 'err'); }); }), ms])]));
    page.appendChild(el('div', 'card', [el('h2', { text: 'Staff' }), body])); load();
  };

  /* ======================= MY ACCOUNT ======================= */
  L.views.acct = function (page, _a, done) {
    api('GET', '/staff/me').then(function (r) {
      var s = r.staff, o = el('input', { type: 'password', autocomplete: 'current-password' }), n = el('input', { type: 'password', autocomplete: 'new-password' }), ms = el('span', 'msg');
      page.appendChild(el('div', 'card', [el('h2', { text: s.name }), el('p', { text: (L.roles[s.role] || s.role) + ' · username ' + s.username }), s.title ? el('p', { class: 'note', text: 'Shown on approved reports: ' + s.title }) : null]));
      page.appendChild(el('div', 'card', [el('h2', { text: 'Change password' }), el('div', 'form2', [fld('Current password', o), fld('New password (8+ characters)', n)]), el('div', 'row', [btn('Change password', '', function () { api('POST', '/staff/password', { old: o.value, new: n.value }).then(function () { o.value = n.value = ''; say(ms, 'Password changed.', 'ok'); }).catch(function (e) { say(ms, e.message, 'err'); }); }), ms])]));
      done();
    }).catch(function (e) { L.fail($('#page'), e); });
  };
})();
