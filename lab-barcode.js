/* Trinetri Diagnostics lab console: vial barcode labels, 80 x 50 mm. Random unique codes (TR + 6 digits), Code 128 barcode standing up,
   brand name beside it, and a blank box for the customer name. */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, fld = L.fld, api = L.api, toast = L.toast, say = L.say;
  var W = 80, H = 50;   /* label size in mm */
  var libP = null;
  function lib() { if (window.JsBarcode) return Promise.resolve(); if (!libP) libP = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'jsbarcode.min.js?v=1'; s.onload = ok; s.onerror = function () { libP = null; no(new Error('Could not load the barcode library. Check your internet and try again.')); }; document.head.appendChild(s); }); return libP; }
  var NS = 'http://www.w3.org/2000/svg';
  function label(code) {
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'bc-svg');
    window.JsBarcode(svg, code, { format: 'CODE128', displayValue: false, margin: 0, width: 2, height: 60 }); svg.setAttribute('preserveAspectRatio', 'none');
    return el('div', 'bc-label', [
      el('div', 'bc-bcw', [el('div', 'bc-rot', [svg])]), el('div', 'bc-txt', [code]),
      el('div', 'bc-head', [el('img', { class: 'bc-logo', src: 'icon.png', alt: '' }), el('div', 'bc-brand', ['Trinetri'])]), el('div', 'bc-box')]);
  }
  var CSS_ID = 'bc-print-css';
  function printSheet(codes, mode) {
    return lib().then(function () {
      var sheet = el('div', 'bc-sheet ' + mode); codes.forEach(function (c) { sheet.appendChild(label(c)); });
      var host = el('div', { id: 'bc-print' }, [sheet]), st = document.getElementById(CSS_ID); if (st) st.remove();
      st = el('style', { id: CSS_ID, text: '@page{size:' + (mode === 'roll' ? W + 'mm ' + H + 'mm;margin:0' : 'A4;margin:7mm') + '}' }); document.head.appendChild(st); document.body.appendChild(host); document.body.classList.add('bc-printing');
      var imgs = Array.prototype.slice.call(host.querySelectorAll('img')), wait = Promise.all(imgs.map(function (i) { return i.complete ? 1 : new Promise(function (r) { i.onload = i.onerror = r; }); }));
      return wait.then(function () { return new Promise(function (res) { var done = function () { window.removeEventListener('afterprint', done); document.body.classList.remove('bc-printing'); host.remove(); st.remove(); res(); }; window.addEventListener('afterprint', done); setTimeout(function () { window.print(); }, 150); }); });
    });
  }
  /* exact-size PDF (one 80 x 50 mm label per page) */
  function pdfLabels(codes) {
    var P = window.PDFLib; if (!P) return Promise.reject(new Error('The PDF tool did not load. Refresh the page and try again.'));
    return lib().then(function () { return fetch('icon.png').then(function (r) { return r.arrayBuffer(); }); }).then(function (png) {
      return P.PDFDocument.create().then(function (doc) {
        return Promise.all([doc.embedPng(png), doc.embedFont(P.StandardFonts.TimesRomanBold), doc.embedFont(P.StandardFonts.HelveticaBold)]).then(function (a) {
          var logo = a[0], fT = a[1], fH = a[2], mm = 72 / 25.4, ink = P.rgb(0.106, 0.169, 0.294), red = P.rgb(0.91, 0.314, 0.227), blk = P.rgb(0, 0, 0);
          function Y(t) { return (H - t) * mm; }   /* distance from the top in mm -> pdf y */
          function vtext(pg, txt, font, size, cx, cy, color) { var s = size * mm, tw = font.widthOfTextAtSize(txt, s); pg.drawText(txt, { x: (cx + size * 0.35) * mm, y: Y(cy) - tw / 2, size: s, font: font, color: color, rotate: P.degrees(90) }); }
          codes.forEach(function (code) {
            var pg = doc.addPage([W * mm, H * mm]), enc = {}; window.JsBarcode(enc, code, { format: 'CODE128', displayValue: false }); var bits = enc.encodings.map(function (e) { return e.data; }).join('');
            var bx = 8, bt = 16, bw = 16, bh = 30, mod = bh / bits.length;   /* barcode stands up; the start of the code is at the bottom */
            for (var i = 0; i < bits.length; i++) if (bits[i] === '1') { var j = i; while (j < bits.length && bits[j] === '1') j++; pg.drawRectangle({ x: bx * mm, y: Y(bt + bh) + i * mod * mm, width: bw * mm, height: (j - i) * mod * mm, color: blk, borderWidth: 0 }); i = j - 1; }
            vtext(pg, code, fH, 6, 30, bt + bh / 2, blk);
            var bs = 7.6, bwid = fT.widthOfTextAtSize('Trinetri', bs * mm) / mm, lw = 9.5 * 272 / 262, gap = 2, x0 = (W - (lw + gap + bwid)) / 2;
            pg.drawImage(logo, { x: x0 * mm, y: Y(3.5 + 9.5), width: lw * mm, height: 9.5 * mm });
            pg.drawText('Trinetri', { x: (x0 + lw + gap) * mm, y: Y(3.5 + 9.5 / 2 + bs * 0.32), size: bs * mm, font: fT, color: ink });
            pg.drawRectangle({ x: 38.4 * mm, y: Y(bt + bh) + 0.4 * mm, width: 33.2 * mm, height: (bh - 0.8) * mm, borderColor: blk, borderWidth: 0.8 * mm });
          });
          return doc.save();
        });
      });
    }).then(function (bytes) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = 'trinetri-barcode-labels-80x50mm.pdf'; document.body.appendChild(a); a.click(); a.remove(); });
  }
  L.views.barcodes = function (page, _a, done) {
    var cnt = el('input', { type: 'number', min: 1, max: 500, value: 24, style: 'width:110px' }), mode = el('select', null, [el('option', { value: 'roll', text: 'Label printer, one label at a time (TSC TE244)' }), el('option', { value: 'sheet', text: 'A4 sheet (many labels per page)' })]),
      ms = el('span', 'msg'), prev = el('div', 'bc-prev'), hist = el('div'), lastCodes = [];
    function showPrev(codes) { prev.textContent = ''; lib().then(function () { codes.slice(0, 4).forEach(function (c) { prev.appendChild(label(c)); }); if (codes.length > 4) prev.appendChild(el('p', { class: 'note', text: '+ ' + (codes.length - 4) + ' more labels' })); }).catch(function (e) { say(ms, e.message, 'err'); }); }
    function loadHist() {
      api('GET', '/staff/barcodes').then(function (d) {
        hist.textContent = ''; if (!d.batches.length) { hist.appendChild(el('div', { class: 'empty', text: 'No labels made yet.' })); return; }
        hist.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Date', 'Labels', 'From', 'To', 'Made by', ''].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, d.batches.map(function (b) {
          return el('tr', null, [el('td', { text: L.fdt(b.created) }), el('td', { text: String(b.count) }), el('td', { text: b.first }), el('td', { text: b.last }), el('td', { text: b.by || '-' }), el('td', null, [
            el('button', { type: 'button', class: 'btn sm ghost', text: 'PDF', onclick: function () { api('GET', '/staff/barcodes/' + encodeURIComponent(b.batch)).then(function (r) { return pdfLabels(r.codes); }).catch(function (e) { toast(e.message); }); } }), ' ',
            el('button', { type: 'button', class: 'btn sm ghost', text: 'Print again', onclick: function () { api('GET', '/staff/barcodes/' + encodeURIComponent(b.batch)).then(function (r) { showPrev(r.codes); return printSheet(r.codes, mode.value); }).catch(function (e) { toast(e.message); }); } })])]);
        }))])));
      }).catch(function (e) { hist.textContent = e.message; });
    }
    var pdfBtn = el('button', { type: 'button', class: 'btn ghost', text: 'Download PDF of these labels', hidden: true, style: 'margin-left:8px', onclick: function () { pdfLabels(lastCodes).catch(function (e) { say(ms, e.message, 'err'); }); } });
    var go = el('button', { type: 'button', class: 'btn', text: 'Generate & print labels', onclick: function () {
      var n = parseInt(cnt.value, 10); if (!(n >= 1 && n <= 500)) { say(ms, 'Enter a number from 1 to 500.', 'err'); return; } go.disabled = true; say(ms, 'Generating...', 'info');
      api('POST', '/staff/barcodes/generate', { count: n }).then(function (r) { say(ms, n + ' unique barcodes created. Opening print...', 'ok'); lastCodes = r.codes; pdfBtn.hidden = false; showPrev(r.codes); loadHist(); return printSheet(r.codes, mode.value); }).then(function () { go.disabled = false; say(ms, '', ''); }).catch(function (e) { go.disabled = false; say(ms, e.message, 'err'); });
    } });
    page.appendChild(el('div', 'card', [el('h2', { text: 'Vial barcode labels (80 x 50 mm)' }), el('p', { class: 'note', text: 'Each label gets a random unique code (TR + 6 digits) as a Code 128 barcode, with the Trinetri logo and name on top and a blank box to write the customer name. Stick it on the vial; the phlebo app and your scanner read it.' }),
      el('div', 'form2', [fld('How many labels', cnt), fld('Print on', mode)]), el('div', null, [go, pdfBtn]), ms,
      el('p', { class: 'note', text: 'Printer setup (once): in the TSC TE244 printing preferences, make a Stock called 80x50 with width 80 mm and height 50 mm (labels with gaps). In the print window choose the TE244, Paper size 80x50, Margins None, Scale 100%. If a print comes out blank or cut, use the PDF button and print the PDF at Actual size.' })]));
    page.appendChild(el('h3', { class: 'rd-h', text: 'Preview' })); page.appendChild(prev); showPrev(['TR102621', 'TR560318']);
    page.appendChild(el('h3', { class: 'rd-h', text: 'Earlier batches' })); page.appendChild(hist); loadHist(); done();
  };
})();
