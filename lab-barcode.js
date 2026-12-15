/* Trinetri Diagnostics lab console: vial barcode labels. Random unique codes (TR + 6 digits), Code 128 barcode, Trinetri branded sticker. */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, fld = L.fld, api = L.api, toast = L.toast, say = L.say;
  var libP = null;
  function lib() { if (window.JsBarcode) return Promise.resolve(); if (!libP) libP = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'jsbarcode.min.js?v=1'; s.onload = ok; s.onerror = function () { libP = null; no(new Error('Could not load the barcode library. Check your internet and try again.')); }; document.head.appendChild(s); }); return libP; }
  var NS = 'http://www.w3.org/2000/svg';
  function label(code, o) {
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'bc-svg');
    window.JsBarcode(svg, code, { format: 'CODE128', displayValue: false, margin: 0, width: 2, height: 60 });
    svg.setAttribute('preserveAspectRatio', 'none');
    return el('div', 'bc-label', [
      el('div', 'bc-head', [el('img', { src: 'icon.png', alt: '' }), el('div', 'bc-brand', [el('b', { text: 'Trinetri' }), el('span', { text: 'Diagnostics' })])]),
      el('div', 'bc-body', [el('div', 'bc-bcw', [el('div', 'bc-rot', [svg])]), el('div', 'bc-txt', [code]), o.box ? el('div', 'bc-box') : null])]);
  }
  var CSS_ID = 'bc-print-css';
  function printSheet(codes, o) {
    return lib().then(function () {
      var sheet = el('div', 'bc-sheet ' + o.mode); codes.forEach(function (c) { sheet.appendChild(label(c, o)); });
      var host = el('div', { id: 'bc-print' }, [sheet]), st = document.getElementById(CSS_ID); if (st) st.remove();
      st = el('style', { id: CSS_ID, text: '@page{size:' + (o.mode === 'roll' ? '36mm 56mm;margin:0' : 'A4;margin:7mm') + '}' }); document.head.appendChild(st); document.body.appendChild(host); document.body.classList.add('bc-printing');
      var imgs = Array.prototype.slice.call(host.querySelectorAll('img')), wait = Promise.all(imgs.map(function (i) { return i.complete ? 1 : new Promise(function (r) { i.onload = i.onerror = r; }); }));
      return wait.then(function () { return new Promise(function (res) { var done = function () { window.removeEventListener('afterprint', done); document.body.classList.remove('bc-printing'); host.remove(); st.remove(); res(); }; window.addEventListener('afterprint', done); setTimeout(function () { window.print(); }, 150); }); });
    });
  }
  L.views.barcodes = function (page, _a, done) {
    var cnt = el('input', { type: 'number', min: 1, max: 500, value: 24, style: 'width:110px' }), mode = el('select', null, [el('option', { value: 'sheet', text: 'A4 sheet (many labels per page)' }), el('option', { value: 'roll', text: 'Label roll (one 36 x 56 mm label per page)' })]),
      boxC = el('input', { type: 'checkbox', checked: true }), ms = el('span', 'msg'), prev = el('div', 'bc-prev'), hist = el('div');
    function opts() { return { mode: mode.value, box: boxC.checked }; }
    function showPrev(codes) { prev.textContent = ''; lib().then(function () { codes.slice(0, 6).forEach(function (c) { prev.appendChild(label(c, opts())); }); if (codes.length > 6) prev.appendChild(el('p', { class: 'note', text: '+ ' + (codes.length - 6) + ' more labels' })); }).catch(function (e) { say(ms, e.message, 'err'); }); }
    function loadHist() {
      api('GET', '/staff/barcodes').then(function (d) {
        hist.textContent = ''; if (!d.batches.length) { hist.appendChild(el('div', { class: 'empty', text: 'No labels made yet.' })); return; }
        hist.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Date', 'Labels', 'From', 'To', 'Made by', ''].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, d.batches.map(function (b) {
          return el('tr', null, [el('td', { text: L.fdt(b.created) }), el('td', { text: String(b.count) }), el('td', { text: b.first }), el('td', { text: b.last }), el('td', { text: b.by || '-' }), el('td', null, [el('button', { type: 'button', class: 'btn sm ghost', text: 'Print again', onclick: function () { api('GET', '/staff/barcodes/' + encodeURIComponent(b.batch)).then(function (r) { showPrev(r.codes); return printSheet(r.codes, opts()); }).catch(function (e) { toast(e.message); }); } })])]);
        }))])));
      }).catch(function (e) { hist.textContent = e.message; });
    }
    var go = el('button', { type: 'button', class: 'btn', text: 'Generate & print labels', onclick: function () {
      var n = parseInt(cnt.value, 10); if (!(n >= 1 && n <= 500)) { say(ms, 'Enter a number from 1 to 500.', 'err'); return; } go.disabled = true; say(ms, 'Generating...', 'info');
      api('POST', '/staff/barcodes/generate', { count: n }).then(function (r) { say(ms, n + ' unique barcodes created. Opening print...', 'ok'); showPrev(r.codes); loadHist(); return printSheet(r.codes, opts()); }).then(function () { go.disabled = false; say(ms, '', ''); }).catch(function (e) { go.disabled = false; say(ms, e.message, 'err'); });
    } });
    page.appendChild(el('div', 'card', [el('h2', { text: 'Vial barcode labels' }), el('p', { class: 'note', text: 'Each label gets a random unique code (TR + 6 digits) as a Code 128 barcode with the Trinetri logo. Stick it on the vial; the phlebo app and your scanner read it.' }),
      el('div', 'form2', [fld('How many labels', cnt), fld('Print layout', mode), el('label', { class: 'chk' }, [boxC, ' Blank box for writing the patient name'])]), go, ms]));
    page.appendChild(el('h3', { class: 'rd-h', text: 'Preview' })); page.appendChild(prev); showPrev(['TR102621', 'TR560318']);
    page.appendChild(el('h3', { class: 'rd-h', text: 'Earlier batches' })); page.appendChild(hist); loadHist(); done();
  };
})();
