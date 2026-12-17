/* Trinetri Diagnostics lab console: vial barcode labels, 80 x 50 mm. Random unique codes (TR + 6 digits), Code 128 barcode standing up,
   brand name beside it, and a blank box for the customer name. */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, fld = L.fld, api = L.api, toast = L.toast, say = L.say;
  var SH = {
    wide: { name: 'Vial label: Wide 80 x 50 mm', w: 80, h: 50, hd: { top: 3.5, lh: 9.5, bs: 7.6 }, bc: { x: 8, y: 16, w: 16, h: 30 }, tx: { x: 26, w: 8, s: 6 }, bx: { x: 38, y: 16, w: 34, h: 30 } },
    kit: { name: 'KIT PACKET label 100 x 70 mm (logo, address, EQAS / ISO line)', w: 100, h: 70, kit: true },
    tall: { name: 'Vial label: Tall 50 x 80 mm (same as the Thyrocare sample)', w: 50, h: 80, hd: { top: 6, lh: 8.5, bs: 6.4 }, bc: { x: 8.5, y: 20, w: 13, h: 53 }, tx: { x: 22.5, w: 9, s: 7 }, bx: { x: 33, y: 20, w: 12, h: 53 } }
  };
  var shape = 'tall'; try { shape = localStorage.getItem('trin.bc.shape') || 'tall'; } catch (e) { }
  if (!SH[shape]) shape = 'tall';
  var G = SH[shape], W = G.w, H = G.h;   /* label size in mm */
  function setShape(k) { shape = k; G = SH[k]; W = G.w; H = G.h; try { localStorage.setItem('trin.bc.shape', k); } catch (e) { } }
  var libP = null;
  function lib() { if (window.JsBarcode) return Promise.resolve(); if (!libP) libP = new Promise(function (ok, no) { var s = document.createElement('script'); s.src = 'jsbarcode.min.js?v=1'; s.onload = ok; s.onerror = function () { libP = null; no(new Error('Could not load the barcode library. Check your internet and try again.')); }; document.head.appendChild(s); }); return libP; }
  var NS = 'http://www.w3.org/2000/svg';
  /* ---- kit packet label (100 x 70 mm): logo + company details, barcode, name box, EQAS / ISO line ---- */
  var KT = '#3f706a', KD = '#3d3d3d', EQ1 = 'Participating in EQAS with CMC Vellore (ISO 13528:2015) and', EQ2 = 'ISHTM-AIIMS, New Delhi - EQAP as per ISO/IEC 17043:2023 Standard.', FOOT1 = '+91 91873 15972   |   trinitridiagnostic@gmail.com   |   www.trinetridiagnostic.com', FOOT2 = 'K.C. Rani Road, 3rd Cross, Near Lakhani Hospital, Gadag - 582 101';
  /* measure the real ink of the three header lines so D (DIAGNOSTICS) sits exactly under T (TRINETRI) and both lines end at the same place */
  var KH = null;
  function kitHead() {
    if (KH) return KH; var X0 = 20, d = { tl: X0, dl: X0, al: X0, track: 1 };
    try {
      var c = document.createElement('canvas').getContext('2d'), M = function (font, txt) { c.font = font; var m = c.measureText(txt); return { l: -m.actualBoundingBoxLeft, w: m.actualBoundingBoxRight + m.actualBoundingBoxLeft }; };
      var t = M('bold 200px Arial, Helvetica, sans-serif', 'TRINETRI'), k1 = 7.4 / 200, g = M('200px Arial, Helvetica, sans-serif', 'DIAGNOSTICS'), k2 = 2.8 / 200, a = M('italic 200px Georgia, serif', 'Accurate'), k3 = 2.3 / 200;
      var inkT = t.w * k1 + 0.35 * 7; d.tl = X0 - t.l * k1; d.dl = X0 - g.l * k2; d.al = X0 - a.l * k3; d.track = (inkT - g.w * k2) / 10; if (!(d.track > 0 && d.track < 3)) d.track = 1;
    } catch (e) { }
    return (KH = d);
  }
  function kitLabel(code) {
    var kh = kitHead();
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'bc-svg'); svg.setAttribute('preserveAspectRatio', 'none');
    window.JsBarcode(svg, code, { format: 'CODE128', displayValue: false, margin: 0, width: 2, height: 60 });
    function ab(style, kids, attrs) { var a = attrs || {}; a.style = 'position:absolute;' + style; return el(kids && kids.tagName === 'IMG' ? 'div' : 'div', a, kids || []); }
    return el('div', { class: 'bc-label kit', style: 'width:100mm;height:70mm' }, [
      el('img', { src: 'icon.png', alt: '', style: 'position:absolute;left:5mm;top:3mm;height:13mm;width:auto' }),
      ab('left:' + kh.tl + 'mm;top:2.6mm;width:42mm;font:800 7.4mm/1 Arial,Helvetica,sans-serif;letter-spacing:.35mm;white-space:nowrap;color:' + KD, ['TRINETRI']),
      ab('left:' + kh.dl + 'mm;top:11mm;width:42mm;font:400 2.8mm/1 Arial,Helvetica,sans-serif;letter-spacing:' + kh.track + 'mm;white-space:nowrap;color:' + KT, ['DIAGNOSTICS']),
      ab('left:' + kh.al + 'mm;top:14.2mm;width:42mm;font:italic 400 2.3mm/1 Georgia,serif;color:' + KD + ';white-space:nowrap', ['Accurate Results Brisk Dispatch']),
      ab('left:64mm;top:4.5mm;width:31mm;height:8mm;background:' + KT + ';border-radius:1.2mm;color:#fff;font:700 2.9mm/1.15 Arial,Helvetica,sans-serif;display:flex;align-items:center;justify-content:center;text-align:center;letter-spacing:.2mm', ['SAMPLE COLLECTION KIT']),
      ab('left:5mm;right:5mm;top:18.6mm;height:.6mm;background:' + KT, []),
      ab('left:15mm;top:22.4mm;width:70mm;height:18mm', [el('div', { style: 'width:100%;height:100%' }, [svg])]),
      ab('left:5mm;top:41.6mm;width:90mm;text-align:center;font:700 6.6mm/1 Arial,Helvetica,sans-serif;letter-spacing:.9mm;color:#000', [code]),
      el('img', { src: 'iso-seal.png', alt: '', style: 'position:absolute;left:84.4mm;top:48.5mm;width:10.6mm;height:10.6mm' }),
      el('img', { src: 'eqas-icon.png', alt: '', style: 'position:absolute;left:5mm;top:50.8mm;height:4.2mm;width:auto' }),
      ab('left:11mm;top:50.5mm;font:700 2mm/1.4 Arial,Helvetica,sans-serif;color:' + KT + ';white-space:nowrap', [EQ1, el('br'), EQ2]),
      ab('left:0;right:0;top:59.6mm;height:10.4mm;background:' + KT + ';color:#fff;text-align:center;font:400 2.5mm/1.5 Arial,Helvetica,sans-serif;padding-top:1.3mm;box-sizing:border-box;white-space:nowrap', [FOOT1, el('br'), FOOT2])]);
  }
  function label(code) {
    if (G.kit) return kitLabel(code);
    var svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'bc-svg');
    window.JsBarcode(svg, code, { format: 'CODE128', displayValue: false, margin: 0, width: 2, height: 60 }); svg.setAttribute('preserveAspectRatio', 'none');
    var g = G, mm = function (v) { return v + 'mm'; };
    return el('div', { class: 'bc-label', style: 'width:' + mm(g.w) + ';height:' + mm(g.h) }, [
      el('div', { class: 'bc-bcw', style: 'left:' + mm(g.bc.x) + ';top:' + mm(g.bc.y) + ';width:' + mm(g.bc.w) + ';height:' + mm(g.bc.h) }, [el('div', { class: 'bc-rot', style: 'top:' + mm(g.bc.h) + ';width:' + mm(g.bc.h) + ';height:' + mm(g.bc.w) }, [svg])]),
      el('div', { class: 'bc-txt', style: 'left:' + mm(g.tx.x) + ';top:' + mm(g.bc.y) + ';width:' + mm(g.tx.w) + ';height:' + mm(g.bc.h) + ';font:700 ' + mm(g.tx.s) + '/1 Arial,sans-serif;color:#000;writing-mode:vertical-rl;transform:rotate(180deg);display:flex;align-items:center;justify-content:center' }, [code]),
      el('div', { class: 'bc-head', style: 'position:absolute;left:0;right:0;display:flex;align-items:center;justify-content:center;gap:2mm;top:' + mm(g.hd.top) + ';height:' + mm(g.hd.lh) }, [el('img', { class: 'bc-logo', style: 'position:static;display:block;width:auto;height:' + mm(g.hd.lh), src: 'icon.png', alt: '' }), el('div', { class: 'bc-brand', style: 'position:static;height:auto;font:800 ' + mm(g.hd.bs) + '/1 Georgia,"Times New Roman",serif;color:#1b2b4b;white-space:nowrap' }, ['Trinetri'])]),
      el('div', { class: 'bc-box', style: 'left:' + mm(g.bx.x) + ';top:' + mm(g.bx.y) + ';width:' + mm(g.bx.w) + ';height:' + mm(g.bx.h) })]);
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
  function kitPdf(doc, P, a, codes) {
    var logo = a[0], fHB = a[2], eq = a[3], seal = a[6], fH = a[4], fTI = a[5], mm = 72 / 25.4, teal = P.rgb(0.247, 0.439, 0.416), dark = P.rgb(0.239, 0.239, 0.239), blk = P.rgb(0, 0, 0), gry = P.rgb(0.35, 0.35, 0.35), wht = P.rgb(1, 1, 1), W = 100, H = 70;
    function Y(t) { return (H - t) * mm; }
    function tracked(pg, txt, font, size, x, top, track, color) { var s = size * mm, cx = x * mm; for (var i = 0; i < txt.length; i++) { pg.drawText(txt[i], { x: cx, y: Y(top + size * 0.8), size: s, font: font, color: color }); cx += font.widthOfTextAtSize(txt[i], s) + track * mm; } }
    function spaced(pg, txt, font, size, x, top, width, color) {   /* letters spread to fill an exact width */
      var s = size * mm, base = 0, i, ws = []; for (i = 0; i < txt.length; i++) { ws.push(font.widthOfTextAtSize(txt[i], s)); base += ws[i]; } var gap = (width * mm - base) / Math.max(1, txt.length - 1), cx = x * mm;
      for (i = 0; i < txt.length; i++) { pg.drawText(txt[i], { x: cx, y: Y(top + size * 0.8), size: s, font: font, color: color }); cx += ws[i] + gap; }
    }
    function centre(pg, txt, font, size, x, w, top, color, track) { var s = size * mm, tw = font.widthOfTextAtSize(txt, s) + (track || 0) * mm * (txt.length - 1), cx = (x + w / 2) * mm - tw / 2; for (var i = 0; i < txt.length; i++) { pg.drawText(txt[i], { x: cx, y: Y(top + size * 0.8), size: s, font: font, color: color }); cx += font.widthOfTextAtSize(txt[i], s) + (track || 0) * mm; } }
    function fitLine(pg, txt, font, size, cxmm, top, color, maxw) { var s = size * mm, tw = font.widthOfTextAtSize(txt, s); if (tw > maxw * mm) { s = s * maxw * mm / tw; tw = maxw * mm; } pg.drawText(txt, { x: cxmm * mm - tw / 2, y: Y(top + size * 0.8), size: s, font: font, color: color }); }
    codes.forEach(function (code) {
      var pg = doc.addPage([W * mm, H * mm]), enc = {}; window.JsBarcode(enc, code, { format: 'CODE128', displayValue: false }); var bits = enc.encodings.map(function (e) { return e.data; }).join(''), mod = 70 / bits.length;
      pg.drawImage(logo, { x: 5 * mm, y: Y(3 + 13), width: 13 * 272 / 262 * mm, height: 13 * mm });
      var kh = kitHead(); tracked(pg, 'TRINETRI', fHB, 7.4, kh.tl, 2.6, 0.35, dark); tracked(pg, 'DIAGNOSTICS', fH, 2.8, kh.dl, 11, kh.track, teal);
      pg.drawText('Accurate Results Brisk Dispatch', { x: kh.al * mm, y: Y(14.2 + 2.3 * 0.8), size: 2.3 * mm, font: fTI, color: dark });
      pg.drawRectangle({ x: 64 * mm, y: Y(4.5 + 8), width: 31 * mm, height: 8 * mm, color: teal, borderRadius: 1.2 * mm });
      centre(pg, 'SAMPLE', fHB, 2.9, 64, 31, 5.1, wht, 0.2); centre(pg, 'COLLECTION KIT', fHB, 2.9, 64, 31, 8.4, wht, 0.2);
      pg.drawRectangle({ x: 5 * mm, y: Y(18.6 + 0.6), width: 90 * mm, height: 0.6 * mm, color: teal });
      for (var i = 0; i < bits.length; i++) if (bits[i] === '1') { var j = i; while (j < bits.length && bits[j] === '1') j++; pg.drawRectangle({ x: (15 + i * mod) * mm, y: Y(22.4 + 18), width: (j - i) * mod * mm, height: 18 * mm, color: blk, borderWidth: 0 }); i = j - 1; }
      centre(pg, code, fHB, 6.6, 5, 90, 41.6, blk, 0.9);
      pg.drawImage(seal, { x: 84.4 * mm, y: Y(48.5 + 10.6), width: 10.6 * mm, height: 10.6 * mm });
      pg.drawImage(eq, { x: 5 * mm, y: Y(50.8 + 4.2), width: 4.2 * 240 / 180 * mm, height: 4.2 * mm });
      pg.drawText(EQ1, { x: 11.5 * mm, y: Y(50.5 + 2 * 0.85), size: 2 * mm, font: fHB, color: teal }); pg.drawText(EQ2, { x: 11.5 * mm, y: Y(50.5 + 2 * 0.85 + 2.8), size: 2 * mm, font: fHB, color: teal });
      pg.drawRectangle({ x: 0, y: 0, width: W * mm, height: 10.4 * mm, color: teal });
      fitLine(pg, FOOT1, fH, 2.5, 50, 61.1, wht, 92); fitLine(pg, FOOT2, fH, 2.5, 50, 65.1, wht, 92);
    });
    return doc.save();
  }
  /* exact-size PDF (one label per page) */
  function pdfLabels(codes) {
    var codesRef = codes;
    var P = window.PDFLib; if (!P) return Promise.reject(new Error('The PDF tool did not load. Refresh the page and try again.'));
    return lib().then(function () { return Promise.all([fetch('icon.png').then(function (r) { return r.arrayBuffer(); }), fetch('eqas-icon.png').then(function (r) { return r.arrayBuffer(); }), fetch('iso-seal.png').then(function (r) { return r.arrayBuffer(); })]); }).then(function (pngs) {
      var png = pngs[0];
      return P.PDFDocument.create().then(function (doc) {
        return Promise.all([doc.embedPng(png), doc.embedFont(P.StandardFonts.TimesRomanBold), doc.embedFont(P.StandardFonts.HelveticaBold), doc.embedPng(pngs[1]), doc.embedFont(P.StandardFonts.Helvetica), doc.embedFont(P.StandardFonts.TimesRomanItalic), doc.embedPng(pngs[2])]).then(function (a) {
          if (G.kit) return kitPdf(doc, P, a, codesRef);
          var logo = a[0], fT = a[1], fH = a[2], mm = 72 / 25.4, ink = P.rgb(0.106, 0.169, 0.294), red = P.rgb(0.91, 0.314, 0.227), blk = P.rgb(0, 0, 0);
          function Y(t) { return (H - t) * mm; }   /* distance from the top in mm -> pdf y */
          function vtext(pg, txt, font, size, cx, cy, color) { var s = size * mm, tw = font.widthOfTextAtSize(txt, s); pg.drawText(txt, { x: (cx + size * 0.35) * mm, y: Y(cy) - tw / 2, size: s, font: font, color: color, rotate: P.degrees(90) }); }
          codes.forEach(function (code) {
            var pg = doc.addPage([W * mm, H * mm]), enc = {}; window.JsBarcode(enc, code, { format: 'CODE128', displayValue: false }); var bits = enc.encodings.map(function (e) { return e.data; }).join('');
            var bx = G.bc.x, bt = G.bc.y, bw = G.bc.w, bh = G.bc.h, mod = bh / bits.length;   /* barcode stands up; the start of the code is at the bottom */
            for (var i = 0; i < bits.length; i++) if (bits[i] === '1') { var j = i; while (j < bits.length && bits[j] === '1') j++; pg.drawRectangle({ x: bx * mm, y: Y(bt + bh) + i * mod * mm, width: bw * mm, height: (j - i) * mod * mm, color: blk, borderWidth: 0 }); i = j - 1; }
            vtext(pg, code, fH, G.tx.s, G.tx.x + G.tx.w / 2, bt + bh / 2, blk);
            var bs = G.hd.bs, lh = G.hd.lh, bwid = fT.widthOfTextAtSize('Trinetri', bs * mm) / mm, lw = lh * 272 / 262, gap = 2, x0 = (W - (lw + gap + bwid)) / 2;
            pg.drawImage(logo, { x: x0 * mm, y: Y(G.hd.top + lh), width: lw * mm, height: lh * mm });
            pg.drawText('Trinetri', { x: (x0 + lw + gap) * mm, y: Y(G.hd.top + lh / 2 + bs * 0.32), size: bs * mm, font: fT, color: ink });
            pg.drawRectangle({ x: (G.bx.x + 0.4) * mm, y: Y(G.bx.y + G.bx.h) + 0.4 * mm, width: (G.bx.w - 0.8) * mm, height: (G.bx.h - 0.8) * mm, borderColor: blk, borderWidth: 0.8 * mm });
          });
          return doc.save();
        });
      });
    }).then(function (bytes) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' })); a.download = 'trinetri-barcode-labels-' + W + 'x' + H + 'mm.pdf'; document.body.appendChild(a); a.click(); a.remove(); });
  }
  L.views.barcodes = function (page, _a, done) {
    var cnt = el('input', { type: 'number', min: 1, max: 500, value: 24, style: 'width:110px' }), mode = el('select', null, [el('option', { value: 'roll', text: 'Label printer, one label at a time (TSC TE244)' }), el('option', { value: 'sheet', text: 'A4 sheet (many labels per page)' })]),
      shp = el('select', null, Object.keys(SH).map(function (k) { return el('option', { value: k, text: SH[k].name }); })), setup = el('p', { class: 'note' }),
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
    page.appendChild(el('div', 'card', [el('h2', { text: 'Barcode labels: vials and kit packet' }), el('p', { class: 'note', text: 'Each label gets a random unique code (TR + 6 digits) as a Code 128 barcode, with the Trinetri logo and a blank box to write the customer name on the vial labels. Choose a vial label, or the KIT PACKET label (logo, address, phone, EQAS / ISO line) for the bag that holds the vials. Stick it on; the phlebo app and your scanner read it.' }),
      el('div', 'form2', [fld('How many labels', cnt), fld('Label shape', shp), fld('Print on', mode)]), el('div', null, [go, pdfBtn]), ms,
      setup]));
    function setupTxt() { setup.textContent = 'Printer setup (once): in the TSC TE244 printing preferences, make a Stock with width ' + W + ' mm and height ' + H + ' mm (labels with gaps). In the print window choose the TE244, Paper size ' + W + 'x' + H + ', Margins None, Scale 100%. If a print comes out blank or cut, use the PDF button and print the PDF at Actual size.'; }
    shp.value = shape; shp.onchange = function () { setShape(shp.value); setupTxt(); showPrev(lastCodes.length ? lastCodes : ['TR102621', 'TR560318']); }; setupTxt();
    page.appendChild(el('h3', { class: 'rd-h', text: 'Preview' })); page.appendChild(prev); showPrev(['TR102621', 'TR560318']);
    page.appendChild(el('h3', { class: 'rd-h', text: 'Earlier batches' })); page.appendChild(hist); loadHist(); done();
  };
})();
