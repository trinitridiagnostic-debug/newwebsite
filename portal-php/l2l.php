<?php
/* L2L partner labs: the list a New order picks from when the Order type is L2L. Imported from the lab's Excel sheet on the L2L labs page. */
function l2lPayMode($v) { $v = strtolower((string)$v); return strpos($v, 'daily') !== false ? 'Daily' : (strpos($v, 'month') !== false ? 'Monthly' : ''); }
function l2lClean($v, $n) { return mb_substr(trim(preg_replace('/\s+/u', ' ', (string)$v)), 0, $n); }
function l2lView($r) { return ['code' => $r['code'], 'name' => $r['name'], 'place' => $r['place'], 'pincode' => $r['pincode'], 'phone' => $r['phone'], 'key_person' => $r['key_person'], 'pay_mode' => (string)($r['pay_mode'] ?? ''), 'active' => (int)$r['active'] === 1]; }
function l2lUpsert($d, $keepBlank = false) {
  $code = strtoupper(l2lClean($d['code'] ?? '', 30)); $name = l2lClean($d['name'] ?? '', 200);
  if ($code === '' || $name === '') return null;
  $row = [$name, l2lClean($d['place'] ?? '', 60), preg_replace('/\D/', '', (string)($d['pincode'] ?? '')), substr(preg_replace('/[^\d+, ]/', '', (string)($d['phone'] ?? '')), 0, 40), l2lClean($d['key_person'] ?? '', 80), l2lPayMode($d['pay_mode'] ?? '')];
  $cur = one('SELECT * FROM l2l_labs WHERE code=?', [$code]);
  if ($cur) { if ($keepBlank) { $f = ['name', 'place', 'pincode', 'phone', 'key_person', 'pay_mode']; foreach ($f as $i => $k) if ($row[$i] === '') $row[$i] = (string)($cur[$k] ?? ''); }
    q('UPDATE l2l_labs SET name=?, place=?, pincode=?, phone=?, key_person=?, pay_mode=? WHERE code=?', array_merge($row, [$code])); return 'updated'; }
  q('INSERT INTO l2l_labs (name, place, pincode, phone, key_person, pay_mode, code, active, created) VALUES (?,?,?,?,?,?,?,1,?)', array_merge($row, [$code, nowms()])); return 'added';
}
/* used by New order and Edit order: a lab is needed only when the type is L2L */
function l2lPick($b, $type, $cur = null) {
  if ($type !== 'L2L') return ['', ''];
  $code = strtoupper(trim((string)field($b, 'l2l_code')));
  if ($code === '' && $cur && !empty($cur['l2l_code'])) return [$cur['l2l_code'], (string)$cur['l2l_name']];
  if ($code === '') throw bad('Select the lab for this L2L order.');
  $r = one('SELECT * FROM l2l_labs WHERE code=?', [$code]);
  if (!$r || ((int)$r['active'] !== 1 && !($cur && $cur['l2l_code'] === $code))) throw bad('That lab is not in the L2L list. Pick one from the list.');
  return [$r['code'], $r['name']];
}
function l2lRoutes($path, $m, $s) {
  if ($path === '/staff/l2l-prices' && $m === 'GET') {
    if (!(staff_can($s, 'new_order') || staff_can($s, 'view') || staff_can($s, 'office'))) throw new HttpErr(403, 'Your role does not allow this.');
    $rows = all('SELECT tkey, name, sname, mrp, price, updated FROM l2l_prices ORDER BY name'); $u = 0; foreach ($rows as $r) $u = max($u, (int)$r['updated']);
    out(['count' => count($rows), 'updated' => $u, 'rows' => array_map(function ($r) { return ['key' => $r['tkey'], 'name' => $r['name'], 'short' => (string)$r['sname'], 'mrp' => (int)$r['mrp'], 'price' => (int)$r['price']]; }, $rows)]);
  }
  if ($path === '/staff/l2l-prices' && $m === 'POST') {
    need($s, 'office'); $b = body(3000000); $rows = is_array($b['rows'] ?? null) ? $b['rows'] : []; if (!$rows) throw bad('No rates found in the file.');
    if (count($rows) > 3000) throw bad('Too many rows (3000 max).');
    $clean = []; $now = nowms();
    foreach ($rows as $r) {
      if (!is_array($r)) continue; $n = clean(field($r, 'name'), 200); $p = (int)round((float)field($r, 'price')); $mrp = max(0, min(1000000, (int)round((float)field($r, 'mrp')))); $sh = clean(field($r, 'short'), 30);
      if ($n === '' || $p < 1 || $p > 1000000) continue;
      $slug = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($n)), '-'); $k = 'L:' . substr($slug, 0, 50); $i = 2; while (isset($clean[$k])) $k = 'L:' . substr($slug, 0, 46) . '-' . $i++;
      $clean[$k] = [$n, $sh, $mrp, $p];
    }
    if (!$clean) throw bad('No valid rows (each needs a test name and an L2L rate above 0).');
    q('DELETE FROM l2l_prices');
    foreach ($clean as $k => $v) q('INSERT INTO l2l_prices (tkey, name, sname, mrp, price, updated) VALUES (?,?,?,?,?,?)', [$k, $v[0], $v[1], $v[2], $v[3], $now]);
    out(['saved' => count($clean)]);
  }
  if (strpos($path, '/staff/l2l-labs') !== 0) return;
  if ($path === '/staff/l2l-labs' && $m === 'GET') {
    if (!(staff_can($s, 'new_order') || staff_can($s, 'view') || staff_can($s, 'office'))) throw new HttpErr(403, 'Your role does not allow this.');
    $adm = staff_can($s, 'office'); $rows = all('SELECT * FROM l2l_labs ' . ($adm ? '' : 'WHERE active=1 ') . 'ORDER BY name');
    out(['labs' => array_map('l2lView', $rows), 'can_edit' => $adm]);
  }
  need($s, 'office');
  if ($path === '/staff/l2l-labs' && $m === 'POST') {
    $b = body(5000); $r = l2lUpsert($b); if (!$r) throw bad('Enter the lab code and name.'); out(['ok' => true, 'result' => $r]);
  }
  if ($path === '/staff/l2l-labs/import' && $m === 'POST') {
    $b = body(900000); $rows = is_array($b['rows'] ?? null) ? $b['rows'] : []; if (count($rows) > 600) throw bad('Too many rows at once (600 at most).');
    $n = ['added' => 0, 'updated' => 0, 'skipped' => 0];
    foreach ($rows as $d) { $r = is_array($d) ? l2lUpsert($d, true) : null; if ($r) $n[$r]++; else $n['skipped']++; }
    out($n);
  }
  if (preg_match('#^/staff/l2l-labs/([^/]+)/active$#', $path, $r) && $m === 'POST') {
    $b = body(500); q('UPDATE l2l_labs SET active=? WHERE code=?', [!empty($b['active']) ? 1 : 0, strtoupper(rawurldecode($r[1]))]); out(['ok' => true]);
  }
  throw new HttpErr(404, 'Not found.');
}
