/* Trinetri Diagnostics lab console: vial barcode labels. Random unique codes (TR + 6 digits), Code 128 barcode, Trinetri branded sticker. */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, fld = L.fld, api = L.api, toast = L.toast, say = L.say;
  var libP = null;
  function lib() { if (window.JsBarcode) return Promise.resolve(); if (!libP) libP = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'jsbarcode.min.js?v=1'; s.onload = ok; s.onerror = function () { libP = null; no(new Error('Could not load the barcode library. Check your internet and try again.')); }; document.head.appendChild(s); }); return libP; }
  var NS = 'http://www.w3.org/2000/svg';
  function dims(o) { var w = o.w, h = o.h; return { w: w, h: h, port: h > w, u: o.h > o.w ? Math.min(w / 36, h / 56) : Math.min(w / 50, h / 30) }; }
  function label(code, o) {
    var d = dims(o), svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'bc-svg');
    window.JsBarcode(svg, code, { format: 'CODE128', displayValue: false, margin: 0, width: 2, height: 60 });
    svg.setAttribute('preserveAspectRatio', 'none');
    var head = el('div', 'bc-head', [el('img', { src: 'icon.png', alt: '' }), el('div', 'bc-brand', [el('b', { text: 'Trinetri' }), el('span', { text: 'Diagnostics' })])]);
    var body = d.port ? el('div', 'bc-body', [el('div', 'bc-bcw', [el('div', 'bc-rot', [svg])]), el('div', 'bc-txt', [code]), o.box ? el('div', 'bc-box') : null]) : el('div', 'bc-body', [el('div', 'bc-hbar', [svg]), el('div', 'bc-htxt', [code])]);
    var n = el('div', 'bc-label ' + (d.port ? 'p' : 'l'), [head, body]); n.style.setProperty('--w', d.w + 'mm'); n.style.setProperty('--h', d.h + 'mm'); n.style.setProperty('--u', d.u + 'mm'); return n;
  }
  var CSS_ID = 'bc-print-css';
  function printSheet(codes, o) {
    return lib().then(function () {
      var sheet = el('div', 'bc-sheet ' + o.mode); codes.forEach(function (c) { sheet.appendChild(label(c, o)); });
      var host = el('div', { id: 'bc-print' }, [sheet]), st = document.getElementById(CSS_ID); if (st) st.remove();
      st = el('style', { id: CSS_ID, text: '@page{size:' + (o.mode === 'roll' ? o.w + 'mm ' + o.h + 'mm;margin:0' : 'A4;margin:7mm') + '}' }); document.head.appendChild(st); document.body.appendChild(host); document.body.classList.add('bc-printing');
      var imgs = Array.prototype.slice.call(host.querySelectorAll('img')), wait = Promise.all(imgs.map(function (i) { return i.complete ? 1 : new Promise(function (r) { i.onload = i.onerror = r; }); }));
      return wait.then(function () { return new Promise(function (res) { var done = function () { window.removeEventListener('afterprint', done); document.body.classList.remove('bc-printing'); host.remove(); st.remove(); res(); }; window.addEventListener('afterprint', done); setTimeout(function () { window.print(); }, 150); }); });
    });
  }
  /* exact-size PDF (one label per page): prints correctly on label printers through any PDF viewer */
  function pdfLabels(codes, o) {
    var P = window.PDFLib; if (!P) return Promise.reject(new Error('The PDF tool did not load. Refresh the page and try again.'));
    return lib().then(function () { return fetch('icon.png').then(function (r) { return r.arrayBuffer(); }); }).then(function (png) {
      return P.PDFDocument.create().then(function (doc) {
        return Promise.all([doc.embedPng(png), doc.embedFont(P.StandardFonts.TimesRomanBold), doc.embedFont(P.StandardFonts.HelveticaBold)]).then(function (a) {
          var logo = a[0], fT = a[1], fH = a[2], mm = 72 / 25.4, d = dims(o), u = d.u, W = d.w * mm, H = d.h * mm, ink = P.rgb(0.106, 0.169, 0.294), red = P.rgb(0.91, 0.314, 0.227);
          codes.forEach(function (code) {
            var pg = doc.addPage([W, H]), enc = {}; window.JsBarcode(enc, code, { format: 'CODE128', displayValue: false }); var bits = enc.encodings.map(function (e) { return e.data; }).join('');
            var pad = (d.port ? 2.5 : 2) * u * mm, lh = 8 * u * mm, lw = lh * 272 / 262, top = H - pad;
            pg.drawImage(logo, { x: pad, y: top - lh, width: lw, height: lh });
            var tx = pad + lw + 1.5 * u * mm; pg.drawText('Trinetri', { x: tx, y: top - 4.4 * u * mm * 0.95, size: 4.4 * u * mm, font: fT, color: ink }); pg.drawText('Diagnostics', { x: tx, y: top - lh + 0.8 * u * mm, size: 2.5 * u * mm, font: fH, color: red });
            if (d.port) {
              var y0 = top - 9 * u * mm - 2.5 * u * mm, len = 38 * u * mm, bw = 10 * u * mm, mod = len / bits.length;   /* the barcode stands up: bars run along the page height */
              for (var i = 0; i < bits.length; i++) if (bits[i] === '1') { var j2 = i; while (j2 < bits.length && bits[j2] === '1') j2++; pg.drawRectangle({ x: pad, y: y0 - j2 * mod, width: bw, height: (j2 - i) * mod, color: P.rgb(0, 0, 0), borderWidth: 0 }); i = j2 - 1; }
              var fs = 4.6 * u * mm, tw = fH.widthOfTextAtSize(code, fs); pg.drawText(code, { x: pad + bw + 1.5 * u * mm + fs * 0.8, y: y0 - len / 2 - tw / 2, size: fs, font: fH, color: ink, rotate: P.degrees(90) });
              if (o.box) pg.drawRectangle({ x: pad + bw + 1.5 * u * mm + 5 * u * mm + 2.5 * u * mm, y: y0 - len, width: W - pad - (pad + bw + 1.5 * u * mm + 5 * u * mm + 2.5 * u * mm), height: len, borderColor: ink, borderWidth: 0.5 * mm });
            } else {
              var fs2 = 4.4 * u * mm, by = pad + fs2 + 1 * u * mm, bt = top - 9 * u * mm - 1.5 * u * mm, bx = pad, bwid = W - 2 * pad, m2 = bwid / bits.length;
              for (var k = 0; k < bits.length; k++) if (bits[k] === '1') { var e2 = k; while (e2 < bits.length && bits[e2] === '1') e2++; pg.drawRectangle({ x: bx + k * m2, y: by, width: (e2 - k) * m2, height: bt - by, color: P.rgb(0, 0, 0), borderWidth: 0 }); k = e2 - 1; }
              pg.drawText(code, { x: (W - fH.widthOfTextAtSize(code, fs2)) / 2, y: pad, size: fs2, font: fH, color: ink });
            }
          });
          return doc.save();
        });
      });
    }).then(function (bytes) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = 'trinetri-barcode-labels-' + o.w + 'x' + o.h + 'mm.pdf'; document.body.appendChild(a); a.click(); a.remove(); });
  }
  L.views.barcodes = function (page, _a, done) {
    var cnt = el('input', { type: 'number', min: 1, max: 500, value: 24, style: 'width:110px' }), mode = el('select', null, [el('option', { value: 'roll', text: 'Label printer, one label at a time (TSC TE244)' }), el('option', { value: 'sheet', text: 'A4 sheet (many labels per page)' })]),
      SIZES = [['50x25', '50 x 25 mm (landscape)'], ['50x30', '50 x 30 mm (landscape)'], ['38x25', '38 x 25 mm (landscape)'], ['40x30', '40 x 30 mm (landscape)'], ['36x56', '36 x 56 mm (portrait, like the sample)'], ['custom', 'Custom size...']],
      size = el('select', null, SIZES.map(function (x) { return el('option', { value: x[0], text: x[1] }); })), cw = el('input', { type: 'number', min: 20, max: 108, value: 50, style: 'width:80px' }), ch = el('input', { type: 'number', min: 15, max: 200, value: 30, style: 'width:80px' }), cust = el('div', 'form2', [fld('Width (mm)', cw), fld('Height (mm)', ch)]),
      boxC = el('input', { type: 'checkbox', checked: true }), ms = el('span', 'msg'), prev = el('div', 'bc-prev'), hist = el('div');
    try { var sv = localStorage.getItem('trin.lab.bcsize2'); if (sv) size.value = sv; } catch (e) { }
    function opts() { var v = size.value, w, h; if (v === 'custom') { w = Math.max(20, Math.min(108, parseFloat(cw.value) || 50)); h = Math.max(15, Math.min(200, parseFloat(ch.value) || 30)); } else { w = parseInt(v.split('x')[0], 10); h = parseInt(v.split('x')[1], 10); } return { mode: mode.value, box: boxC.checked, w: w, h: h }; }
    function sizeChanged() { cust.hidden = size.value !== 'custom'; try { localStorage.setItem('trin.lab.bcsize2', size.value); } catch (e) { } showPrev(prevCodes); }
    var prevCodes = ['TR102621', 'TR560318'];
    function showPrev(codes) { prevCodes = codes; prev.textContent = ''; lib().then(function () { codes.slice(0, 6).forEach(function (c) { prev.appendChild(label(c, opts())); }); if (codes.length > 6) prev.appendChild(el('p', { class: 'note', text: '+ ' + (codes.length - 6) + ' more labels' })); }).catch(function (e) { say(ms, e.message, 'err'); }); }
    function loadHist() {
      api('GET', '/staff/barcodes').then(function (d) {
        hist.textContent = ''; if (!d.batches.length) { hist.appendChild(el('div', { class: 'empty', text: 'No labels made yet.' })); return; }
        hist.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Date', 'Labels', 'From', 'To', 'Made by', ''].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, d.batches.map(function (b) {
          return el('tr', null, [el('td', { text: L.fdt(b.created) }), el('td', { text: String(b.count) }), el('td', { text: b.first }), el('td', { text: b.last }), el('td', { text: b.by || '-' }), el('td', null, [el('button', { type: 'button', class: 'btn sm ghost', text: 'PDF', onclick: function () { api('GET', '/staff/barcodes/' + encodeURIComponent(b.batch)).then(function (r) { return pdfLabels(r.codes, opts()); }).catch(function (e) { toast(e.message); }); } }), ' ', el('button', { type: 'button', class: 'btn sm ghost', text: 'Print again', onclick: function () { api('GET', '/staff/barcodes/' + encodeURIComponent(b.batch)).then(function (r) { showPrev(r.codes); return printSheet(r.codes, opts()); }).catch(function (e) { toast(e.message); }); } })])]);
        }))])));
      }).catch(function (e) { hist.textContent = e.message; });
    }
    var pdfBtn = el('button', { type: 'button', class: 'btn ghost', text: 'Download PDF of these labels', hidden: true, style: 'margin-left:8px', onclick: function () { pdfLabels(lastCodes, opts()).catch(function (e) { say(ms, e.message, 'err'); }); } }), lastCodes = [];
    var go = el('button', { type: 'button', class: 'btn', text: 'Generate & print labels', onclick: function () {
      var n = parseInt(cnt.value, 10); if (!(n >= 1 && n <= 500)) { say(ms, 'Enter a number from 1 to 500.', 'err'); return; } go.disabled = true; say(ms, 'Generating...', 'info');
      api('POST', '/staff/barcodes/generate', { count: n }).then(function (r) { say(ms, n + ' unique barcodes created. Opening print...', 'ok'); lastCodes = r.codes; pdfBtn.hidden = false; showPrev(r.codes); loadHist(); return printSheet(r.codes, opts()); }).then(function () { go.disabled = false; say(ms, '', ''); }).catch(function (e) { go.disabled = false; say(ms, e.message, 'err'); });
    } });
    page.appendChild(el('div', 'card', [el('h2', { text: 'Vial barcode labels' }), el('p', { class: 'note', text: 'Each label gets a random unique code (TR + 6 digits) as a Code 128 barcode with the Trinetri logo. Stick it on the vial; the phlebo app and your scanner read it.' }),
      el('div', 'form2', [fld('How many labels', cnt), fld('Print on', mode), fld('Label size (the sticker roll in your printer)', size), el('label', { class: 'chk' }, [boxC, ' Blank box for the patient name (tall labels only)'])]), cust, el('div', null, [go, pdfBtn]), ms, el('p', { class: 'note', text: 'If the printer prints nothing or a blank label: use the PDF button, open the PDF and print it at Actual size (100%), choosing the TSC TE244 printer. In the print window choose the TSC TE244 printer, set Paper size to the same size as the sticker, Margins to None and Scale to 100%. Check the paper size setting once in the printer preferences; after that every print is one label per sticker.' })]));
    size.addEventListener('change', sizeChanged); cw.addEventListener('input', sizeChanged); ch.addEventListener('input', sizeChanged); cust.hidden = size.value !== 'custom';
    page.appendChild(el('h3', { class: 'rd-h', text: 'Preview' })); page.appendChild(prev); showPrev(prevCodes);
    page.appendChild(el('h3', { class: 'rd-h', text: 'Earlier batches' })); page.appendChild(hist); loadHist(); done();
  };
})();
