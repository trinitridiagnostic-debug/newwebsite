/* Trinetri Diagnostics lab console: Phlebotomist screening test results (candidates who took phlebo-test.html). */
(function () {
  'use strict';
  var L = window.LAB; if (!L) return;
  var el = L.el, api = L.api, toast = L.toast, modal = L.modal, fld = L.fld;
  function csv(rows) {
    var q = function (v) { return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"'; };
    var t = [['Date', 'Name', 'Mobile', 'District', 'Experience', 'Score', 'Out of', 'Percent', 'Result']].concat(rows.map(function (x) { return [L.fdt(x.created), x.name, x.mobile, x.district, x.experience, x.score, x.total, Math.round(x.score * 100 / x.total), x.passed ? 'Passed' : 'Not passed']; })).map(function (r) { return r.map(q).join(','); }).join('\r\n');
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + t], { type: 'text/csv' })); a.download = 'phlebo-screening-' + new Date().toISOString().slice(0, 10) + '.csv'; document.body.appendChild(a); a.click(); a.remove();
  }
  L.views.screening = function (page, _a, done) {
    var rows = [], pass = 70, fs = 'all', qs = '', sum = el('div'), list = el('div'), link = location.origin + location.pathname.replace(/[^\/]*$/, '') + 'phlebo-test.html';
    function tile(n, t, cls) { return el('div', 'phk ' + (cls || ''), [el('b', { text: String(n) }), el('span', { text: t })]); }
    function detail(x) {
      var box = el('div', null, [el('p', { class: 'note', text: 'Loading...' })]);
      modal(x.name + ' - ' + x.score + ' of ' + x.total, box, [{ text: 'Close', cls: 'ghost' }]);
      api('GET', '/staff/screening/' + x.id).then(function (d) {
        box.textContent = '';
        d.questions.forEach(function (q, i) {
          box.appendChild(el('div', { style: 'padding:8px 0;border-bottom:1px solid #e4e7ee' }, [el('b', { text: (i + 1) + '. ' + q.q }),
            el('div', { class: 'note', style: 'color:' + (q.ok ? '#2e9e5b' : '#c0392b'), text: (q.ok ? 'Correct: ' : 'Answered: ') + q.chosen }), q.ok ? null : el('div', { class: 'note', text: 'Right answer: ' + q.right })]));
        });
      }).catch(function (e) { box.textContent = e.message; });
    }
    function draw() {
      var p = rows.filter(function (x) { return x.passed; }).length, avg = rows.length ? Math.round(rows.reduce(function (a, x) { return a + x.score * 100 / x.total; }, 0) / rows.length) : 0;
      sum.textContent = ''; sum.appendChild(el('div', 'phtiles', [tile(rows.length, 'Candidates tested'), tile(p, 'Passed (' + pass + '%+)', 'ok'), tile(rows.length - p, 'Not passed', rows.length - p ? 'warn' : ''), tile(avg + '%', 'Average score')]));
      var s = qs.toLowerCase(), shown = rows.filter(function (x) { return (fs === 'all' || (fs === 'pass') === x.passed) && (!s || (x.name + ' ' + x.mobile + ' ' + x.district).toLowerCase().indexOf(s) >= 0); });
      list.textContent = ''; if (!shown.length) { list.appendChild(el('div', { class: 'empty', text: rows.length ? 'No one matches.' : 'No one has taken the test yet. Share the test link with candidates.' })); return; }
      var trs = shown.map(function (x) {
        var pct = Math.round(x.score * 100 / x.total);
        return el('tr', null, [el('td', { text: L.fdt(x.created) }), el('td', null, [el('b', { text: x.name }), el('div', { class: 'note', text: x.mobile })]), el('td', { text: [x.district, x.experience].filter(Boolean).join(', ') || '-' }),
          el('td', { text: x.score + ' / ' + x.total + ' (' + pct + '%)' }), el('td', null, [el('span', { class: 'badge2 b-' + (x.passed ? 'completed' : 'cancelled'), text: x.passed ? 'Passed' : 'Not passed' })]),
          el('td', null, [el('button', { type: 'button', class: 'btn sm ghost', text: 'View answers', onclick: function () { detail(x); } }), ' ', el('a', { class: 'btn sm ghost', href: 'https://wa.me/91' + x.mobile, target: '_blank', rel: 'noopener', text: 'WhatsApp' })])]);
      });
      list.appendChild(el('div', 'tbl-wrap', el('table', 'tbl', [el('thead', null, el('tr', null, ['Date', 'Candidate', 'District / experience', 'Score', 'Result', ''].map(function (h) { return el('th', { text: h }); }))), el('tbody', null, trs)])));
    }
    var sel = el('select', null, [el('option', { value: 'all', text: 'All results' }), el('option', { value: 'pass', text: 'Passed' }), el('option', { value: 'fail', text: 'Not passed' })]);
    var srch = el('input', { type: 'search', placeholder: 'Search name, mobile, district' });
    sel.addEventListener('change', function () { fs = sel.value; draw(); }); srch.addEventListener('input', function () { qs = srch.value; draw(); });
    page.appendChild(el('div', 'row', [el('p', { class: 'note', text: 'Candidates take the test at ' + link }),
      el('button', { type: 'button', class: 'btn sm', text: 'Copy test link', onclick: function () { try { navigator.clipboard.writeText(link); toast('Link copied'); } catch (e) { toast(link); } } }), ' ',
      el('a', { class: 'btn sm ghost', target: '_blank', rel: 'noopener', href: 'https://wa.me/?text=' + encodeURIComponent('Trinetri Diagnostics phlebotomist pre-screening test: ' + link), text: 'Share on WhatsApp' }), ' ',
      el('button', { type: 'button', class: 'btn sm ghost', text: 'Download Excel (CSV)', onclick: function () { if (rows.length) csv(rows); else toast('No results yet'); } })]));
    page.appendChild(sum); page.appendChild(el('div', 'row', [fld('Show', sel), fld('Search', srch)])); page.appendChild(list);
    api('GET', '/staff/screening').then(function (d) { rows = d.results; pass = d.pass; draw(); done(); }).catch(function (e) { L.fail(page, e); done(); });
  };
})();
