<?php
/* Referring doctors: the list used in "Referred by", and the analytics (daily / weekly / monthly referrals and the doctor's share). */
function refDocKey($n) { return mb_strtolower(trim((string)$n)); }
function refDocDefault() { $r = one("SELECT v FROM crm_settings WHERE k='ref_share_default'"); return $r ? (float)$r['v'] : 0.0; }
function refDocDefaultType() { $r = one("SELECT v FROM crm_settings WHERE k='ref_share_default_type'"); return $r && $r['v'] === 'fixed' ? 'fixed' : 'pct'; }
function refDocShare($amt, $rate, $type) { return $type === 'fixed' ? (float)$rate : $amt * $rate / 100; }
function refDocRate($v, $type) { if (!is_numeric($v) || $v < 0) throw bad('Enter the share as a number.'); if ($type === 'fixed') { if ($v > 100000) throw bad('A fixed share per order can be at most Rs 1,00,000.'); } elseif ($v > 100) throw bad('Share must be between 0 and 100 percent.'); return (float)$v; }
function refDocAdd($name, $mobile, $x = []) {
  $name = clean($name, 80); if ($name === '') return null;
  $ex = one('SELECT id FROM ref_doctors WHERE LOWER(name)=?', [refDocKey($name)]); if ($ex) return $ex['id'];
  $id = rnd(8); $m = preg_replace('/\D/', '', (string)$mobile); $m = strlen($m) >= 10 ? substr($m, -10) : '';
  q('INSERT INTO ref_doctors (id, name, mobile, speciality, clinic, city, share_pct, share_type, active, created) VALUES (?,?,?,?,?,?,?,?,1,?)',
    [$id, $name, $m, clean($x['speciality'] ?? '', 60), clean($x['clinic'] ?? '', 100), clean($x['city'] ?? '', 60), isset($x['share_pct']) && $x['share_pct'] !== '' && $x['share_pct'] !== null ? (float)$x['share_pct'] : null, isset($x['share_pct']) && $x['share_pct'] !== '' && $x['share_pct'] !== null ? (($x['share_type'] ?? '') === 'fixed' ? 'fixed' : 'pct') : null, nowms()]);
  return $id;
}
/* the first time, load the doctors that were in doctors.js */
function refDocSeed() {
  if (one("SELECT 1 AS x FROM crm_settings WHERE k='ref_seeded'")) return;
  q("INSERT INTO crm_settings (k, v) VALUES ('ref_seeded', '1')");
  $f = dirname(__DIR__) . '/doctors.js'; if (!is_file($f)) return;
  if (preg_match_all('/\["([^"]+)","(\d{10})"\]/', (string)file_get_contents($f), $m, PREG_SET_ORDER)) foreach ($m as $r) refDocAdd($r[1], $r[2]);
}
/* called when an order is saved: a doctor typed in as "Other" joins the list */
function refDocEnsure($name, $mobile) {
  $name = clean($name, 80); if ($name === '' || preg_match('/^self$/i', $name)) return; refDocSeed();
  $ex = one('SELECT id, mobile FROM ref_doctors WHERE LOWER(name)=?', [refDocKey($name)]);
  if (!$ex) refDocAdd($name, $mobile); elseif ($ex['mobile'] === '' && strlen((string)$mobile) === 10) q('UPDATE ref_doctors SET mobile=? WHERE id=?', [$mobile, $ex['id']]);
}
function refDocBody($s, $old = null) {
  $b = body(); $o = []; $name = isset($b['name']) ? clean($b['name'], 80) : ($old['name'] ?? ''); if (mb_strlen($name) < 2) throw bad('Enter the doctor name.');
  $mob = preg_replace('/\D/', '', (string)($b['mobile'] ?? ($old['mobile'] ?? ''))); $mob = strlen($mob) >= 10 ? substr($mob, -10) : $mob; if ($mob !== '' && !preg_match('/^[6-9]\d{9}$/', $mob)) throw bad('Enter a valid 10-digit mobile number.');
  $sp = isset($b['speciality']) ? clean($b['speciality'], 60) : ($old['speciality'] ?? ''); $cl = isset($b['clinic']) ? clean($b['clinic'], 100) : ($old['clinic'] ?? ''); $ci = isset($b['city']) ? clean($b['city'], 60) : ($old['city'] ?? '');
  $sh = $old ? $old['share_pct'] : null; $st = $old ? $old['share_type'] : null;
  if (staff_can($s, 'office') && array_key_exists('share_pct', $b)) { $v = $b['share_pct']; if ($v === '' || $v === null) { $sh = null; $st = null; } else { $st = ($b['share_type'] ?? '') === 'fixed' ? 'fixed' : 'pct'; $sh = refDocRate($v, $st); } }
  return [$name, $mob, $sp, $cl, $ci, $sh, $st, isset($b['active']) ? ($b['active'] ? 1 : 0) : (int)($old['active'] ?? 1)];
}
function refDocRoutes($path, $m, $s) {
  refDocSeed();
  if ($path === '/staff/refdoctors/analytics' && $m === 'GET') refDocAnalytics($s);
  need($s, 'billing'); $office = staff_can($s, 'office');
  if ($path === '/staff/refdoctors' && $m === 'GET') {
    $cnt = []; foreach (all("SELECT LOWER(TRIM(ref_doctor)) AS k, COUNT(*) AS n, MAX(created) AS last FROM orders WHERE ref_doctor IS NOT NULL AND ref_doctor<>'' GROUP BY LOWER(TRIM(ref_doctor))") as $r) $cnt[$r['k']] = $r;
    $rows = array_map(function ($d) use ($cnt, $office) { $c = $cnt[refDocKey($d['name'])] ?? null;
      $x = ['id' => $d['id'], 'name' => $d['name'], 'mobile' => (string)$d['mobile'], 'speciality' => (string)$d['speciality'], 'clinic' => (string)$d['clinic'], 'city' => (string)$d['city'], 'active' => (int)$d['active'] === 1, 'orders' => $c ? (int)$c['n'] : 0, 'last' => $c ? (int)$c['last'] : null];
      if ($office) { $x['share_pct'] = $d['share_pct'] === null ? null : (float)$d['share_pct']; $x['share_type'] = $d['share_type'] === 'fixed' ? 'fixed' : 'pct'; } return $x; }, all('SELECT * FROM ref_doctors ORDER BY name'));
    $o = ['doctors' => $rows]; if ($office) { $o['default_share'] = refDocDefault(); $o['default_type'] = refDocDefaultType(); } out($o);
  }
  if ($path === '/staff/refdoctors' && $m === 'POST') {
    list($name, $mob, $sp, $cl, $ci, $sh, $st) = refDocBody($s); if (one('SELECT 1 AS x FROM ref_doctors WHERE LOWER(name)=?', [refDocKey($name)])) throw bad('A doctor with this name is already in the list.');
    $id = refDocAdd($name, $mob, ['speciality' => $sp, 'clinic' => $cl, 'city' => $ci, 'share_pct' => $sh, 'share_type' => $st]); out(['id' => $id], 201);
  }
  if ($path === '/staff/refdoctors/default' && $m === 'POST') {
    need($s, 'office'); $b = body(); $ty = ($b['share_type'] ?? '') === 'fixed' ? 'fixed' : 'pct'; $v = refDocRate(field($b, 'share_pct'), $ty);
    q("DELETE FROM crm_settings WHERE k IN ('ref_share_default','ref_share_default_type')"); q("INSERT INTO crm_settings (k, v) VALUES ('ref_share_default', ?)", [(string)$v]); q("INSERT INTO crm_settings (k, v) VALUES ('ref_share_default_type', ?)", [$ty]); out(['ok' => true]);
  }
  /* super admin: mark a doctor's existing orders as TDC or Doctor family (family bills earn 50% of the usual share) */
  if ($path === '/staff/refdoctors/orders' && $m === 'GET') {
    need($s, 'family_edit'); $k = refDocKey((string)($_GET['name'] ?? '')); if ($k === '') throw bad('Choose a doctor.');
    $rows = all('SELECT code, name, mobile, amount, created, ref_type FROM orders WHERE LOWER(TRIM(ref_doctor))=? ORDER BY created DESC LIMIT 1000', [$k]);
    $dd = null; foreach (all('SELECT * FROM ref_doctors') as $x) if (refDocKey($x['name']) === $k) $dd = $x;
    $pct = $dd ? ($dd['share_pct'] === null ? refDocDefault() : (float)$dd['share_pct']) : refDocDefault(); $ty = $dd ? ($dd['share_pct'] === null ? refDocDefaultType() : ($dd['share_type'] === 'fixed' ? 'fixed' : 'pct')) : refDocDefaultType();
    out(['orders' => array_map(function ($o) use ($pct, $ty) { $fam = ($o['ref_type'] ?? '') === 'family'; $a = (int)$o['amount'];
      return ['code' => $o['code'], 'name' => $o['name'], 'amount' => $a, 'created' => (int)$o['created'], 'type' => $fam ? 'family' : 'tdc', 'share' => $fam ? 0 : round(refDocShare($a, $pct, $ty), 2), 'adj' => $fam ? round($a / 2, 2) : 0, 'pays' => $fam ? round($a / 2, 2) : 0]; }, $rows)]);
  }
  if ($path === '/staff/refdoctors/orders-type' && $m === 'POST') {
    need($s, 'family_edit'); $b = body(100000); $k = refDocKey((string)field($b, 'name')); $ty = field($b, 'type') === 'family' ? 'family' : 'tdc'; $codes = is_array($b['codes'] ?? null) ? array_slice($b['codes'], 0, 1000) : [];
    if ($k === '' || !$codes) throw bad('Choose the orders to change.'); $n = 0;
    foreach ($codes as $c) { $o = one('SELECT id FROM orders WHERE code=? AND LOWER(TRIM(ref_doctor))=?', [clean($c, 30), $k]); if ($o) { q('UPDATE orders SET ref_type=? WHERE id=?', [$ty, $o['id']]); $n++; } }
    out(['ok' => true, 'changed' => $n]);
  }
  /* payments made to a doctor: payable = all-time share earned - everything paid so far */
  if ($path === '/staff/refdoctors/payouts' && $m === 'GET') {
    need($s, 'office'); $k = refDocKey((string)($_GET['name'] ?? '')); if ($k === '') throw bad('Choose a doctor.');
    out(['payouts' => array_map(function ($p) { return ['id' => $p['id'], 'amount' => (float)$p['amount'], 'paid_on' => (int)$p['paid_on'], 'note' => (string)$p['note'], 'by' => (string)$p['by_name']]; }, all('SELECT * FROM ref_payouts WHERE doc_key=? ORDER BY paid_on DESC, created DESC LIMIT 500', [$k]))]);
  }
  if ($path === '/staff/refdoctors/payouts' && $m === 'POST') {
    need($s, 'office'); $b = body(); $name = clean(field($b, 'name'), 100); $k = refDocKey($name); if ($k === '') throw bad('Choose a doctor.');
    $amt = field($b, 'amount'); if (!is_numeric($amt) || $amt <= 0 || $amt > 10000000) throw bad('Enter the amount paid.'); $on = (int)field($b, 'paid_on'); if ($on < 1 || $on > nowms() + 86400000) $on = nowms();
    $id = rnd(10); q('INSERT INTO ref_payouts (id, doc_key, doc_name, amount, paid_on, note, by_name, created) VALUES (?,?,?,?,?,?,?,?)', [$id, $k, $name, round((float)$amt, 2), $on, clean(field($b, 'note'), 200), $s['name'], nowms()]); out(['id' => $id], 201);
  }
  if ($m === 'POST' && preg_match('#^/staff/refdoctors/payouts/([A-Za-z0-9_-]+)/delete$#', $path, $r)) { need($s, 'family_edit'); q('DELETE FROM ref_payouts WHERE id=?', [$r[1]]); out(['ok' => true]); }
  if ($m === 'POST' && preg_match('#^/staff/refdoctors/([^/]+?)(?:/(delete))?$#', $path, $r)) {
    $d = one('SELECT * FROM ref_doctors WHERE id=?', [rawurldecode($r[1])]); if (!$d) throw new HttpErr(404, 'Doctor not found.');
    if (($r[2] ?? '') === 'delete') { need($s, 'office'); q('DELETE FROM ref_doctors WHERE id=?', [$d['id']]); out(['ok' => true]); }
    list($name, $mob, $sp, $cl, $ci, $sh, $st, $act) = refDocBody($s, $d);
    if (refDocKey($name) !== refDocKey($d['name'])) {
      if (one('SELECT 1 AS x FROM ref_doctors WHERE LOWER(name)=? AND id<>?', [refDocKey($name), $d['id']])) throw bad('A doctor with this name is already in the list.');
      q('UPDATE orders SET ref_doctor=? WHERE LOWER(TRIM(ref_doctor))=?', [$name, refDocKey($d['name'])]); q('UPDATE ref_payouts SET doc_key=?, doc_name=? WHERE doc_key=?', [refDocKey($name), $name, refDocKey($d['name'])]);   // old orders follow the new name
    }
    q('UPDATE ref_doctors SET name=?, mobile=?, speciality=?, clinic=?, city=?, share_pct=?, share_type=?, active=? WHERE id=?', [$name, $mob, $sp, $cl, $ci, $sh, $st, $act, $d['id']]); out(['ok' => true]);
  }
  throw new HttpErr(404, 'Not found.');
}
function refDocAnalytics($s) {
  need($s, 'office');
  $to = (int)($_GET['to'] ?? 0); if ($to <= 0) $to = nowms() + 86400000;
  out(refDocBuild((int)($_GET['tz'] ?? 330), (int)($_GET['from'] ?? 0), $to));
}
/* the analytics as an array (used by the screen and by the daily email) */
function refDocBuild($tz, $from, $to) {
  $off = $tz * 60000; $now = nowms();
  $def = refDocDefault(); $defT = refDocDefaultType(); $docs = []; foreach (all('SELECT * FROM ref_doctors') as $d) $docs[refDocKey($d['name'])] = $d;
  $dayI = function ($ms) use ($off) { return (int)floor(((int)$ms + $off) / 86400000); };
  $today = $dayI($now); $wk = function ($di) { return (int)floor(($di + 3) / 7); }; $thisWk = $wk($today); $mon = function ($ms) use ($off) { return gmdate('Y-m', (int)(((int)$ms + $off) / 1000)); }; $thisMon = $mon($now);
  $prevMon = gmdate('Y-m', strtotime(gmdate('Y-m-01', (int)(($now + $off) / 1000)) . ' -1 month'));
  $mk = function () { return ['orders' => 0, 'billed' => 0, 'share' => 0.0]; };
  $per = []; $dayS = []; $wkS = []; $monS = []; $tot = $mk(); $pTot = ['today' => $mk(), 'yday' => $mk(), 'week' => $mk(), 'lweek' => $mk(), 'month' => $mk(), 'lmonth' => $mk()];
  $all = $mk(); $selfN = 0; $selfB = 0; $rangeAll = ['orders' => 0, 'billed' => 0];
  $add = function (&$a, $amt, $sh) { $a['orders']++; $a['billed'] += $amt; $a['share'] += $sh; };
  $mix = ['tdc' => ['orders' => 0, 'billed' => 0], 'family' => ['orders' => 0, 'billed' => 0], 'self' => ['orders' => 0, 'billed' => 0]]; $tt = []; $spec = []; $city = [];
  foreach (all('SELECT ref_doctor, ref_type, amount, created, tests FROM orders') as $o) {
    $c = (int)$o['created']; $amt = (int)$o['amount']; $inR = $c >= $from && $c < $to; $key = refDocKey($o['ref_doctor']);
    if ($inR) { $rangeAll['orders']++; $rangeAll['billed'] += $amt; }
    if ($key === '' || $key === 'self') { if ($inR) { $selfN++; $selfB += $amt; $mix['self']['orders']++; $mix['self']['billed'] += $amt; } continue; }
    $d = $docs[$key] ?? null; $pct = $d ? ($d['share_pct'] === null ? $def : (float)$d['share_pct']) : $def; $ty = $d ? ($d['share_pct'] === null ? $defT : ($d['share_type'] === 'fixed' ? 'fixed' : 'pct')) : $defT; $sh = refDocShare($amt, $pct, $ty); $fam = ($o['ref_type'] ?? '') === 'family'; if ($fam) $sh = -0.5 * $amt;
    if ($inR) { $mk2 = $fam ? 'family' : 'tdc'; $mix[$mk2]['orders']++; $mix[$mk2]['billed'] += $amt;
      foreach (json_decode((string)$o['tests'], true) ?: [] as $t) { $tn = trim((string)($t['name'] ?? '')); if ($tn === '') continue; if (!isset($tt[$tn])) $tt[$tn] = ['name' => $tn, 'n' => 0, 'rev' => 0]; $tt[$tn]['n']++; $tt[$tn]['rev'] += (int)($t['price'] ?? 0); }
      $sp = $d && trim((string)$d['speciality']) !== '' ? trim($d['speciality']) : 'Not set'; $ct = $d && trim((string)$d['city']) !== '' ? trim($d['city']) : 'Not set';
      foreach ([[&$spec, $sp], [&$city, $ct]] as $gx) { $gk = mb_strtolower($gx[1]); if (!isset($gx[0][$gk])) $gx[0][$gk] = ['name' => $gx[1], 'orders' => 0, 'billed' => 0]; $gx[0][$gk]['orders']++; $gx[0][$gk]['billed'] += $amt; } }   /* doctor family: half of the billed amount is adjusted against the doctor's share, so the doctor pays nothing */
    if (!isset($per[$key])) $per[$key] = ['id' => $d ? $d['id'] : '', 'name' => $d ? $d['name'] : trim($o['ref_doctor']), 'pct' => $pct, 'type' => $ty, 'listed' => (bool)$d, 'range' => $mk(), 'today' => $mk(), 'week' => $mk(), 'month' => $mk(), 'all' => $mk(), 'last' => 0, 'first' => $c, 'months' => [], 'fam' => ['orders' => 0, 'billed' => 0, 'adj' => 0.0]];
    $p =& $per[$key]; if ($fam) { $p['fam']['orders']++; $p['fam']['billed'] += $amt; $p['fam']['adj'] += 0.5 * $amt; } $di = $dayI($c); $w = $wk($di); $mm = $mon($c);
    $add($p['all'], $amt, $sh); $add($all, $amt, $sh); $p['last'] = max($p['last'], $c); $p['first'] = min($p['first'], $c);
    if ($inR) { $add($p['range'], $amt, $sh); $add($tot, $amt, $sh); }
    if ($di === $today) { $add($p['today'], $amt, $sh); $add($pTot['today'], $amt, $sh); } if ($di === $today - 1) $add($pTot['yday'], $amt, $sh);
    if ($w === $thisWk) { $add($p['week'], $amt, $sh); $add($pTot['week'], $amt, $sh); } if ($w === $thisWk - 1) $add($pTot['lweek'], $amt, $sh);
    if ($mm === $thisMon) { $add($p['month'], $amt, $sh); $add($pTot['month'], $amt, $sh); } if ($mm === $prevMon) $add($pTot['lmonth'], $amt, $sh);
    if ($today - $di < 30) { if (!isset($dayS[$di])) $dayS[$di] = $mk(); $add($dayS[$di], $amt, $sh); }
    if ($thisWk - $w < 12) { if (!isset($wkS[$w])) $wkS[$w] = $mk(); $add($wkS[$w], $amt, $sh); }
    $mi = ((int)substr($mm, 0, 4)) * 12 + (int)substr($mm, 5, 2) - 1; $ni = ((int)substr($thisMon, 0, 4)) * 12 + (int)substr($thisMon, 5, 2) - 1;
    if ($ni - $mi < 12) { if (!isset($monS[$mm])) $monS[$mm] = $mk(); $add($monS[$mm], $amt, $sh); if (!isset($p['months'][$mm])) $p['months'][$mm] = $mk(); $add($p['months'][$mm], $amt, $sh); }
    unset($p);
  }
  /* continuous series (empty days, weeks and months show as zero) */
  $series = ['day' => [], 'week' => [], 'month' => []];
  for ($i = 29; $i >= 0; $i--) { $di = $today - $i; $series['day'][] = array_merge(['label' => gmdate('j M', $di * 86400), 'key' => $di], $dayS[$di] ?? $mk()); }
  for ($i = 11; $i >= 0; $i--) { $w = $thisWk - $i; $mon1 = $w * 7 - 3; $series['week'][] = array_merge(['label' => gmdate('j M', $mon1 * 86400), 'key' => $w], $wkS[$w] ?? $mk()); }
  $y = (int)gmdate('Y', (int)(($now + $off) / 1000)); $mo = (int)gmdate('n', (int)(($now + $off) / 1000));
  for ($i = 11; $i >= 0; $i--) { $t = mktime(0, 0, 0, $mo - $i, 1, $y); $k = date('Y-m', $t); $series['month'][] = array_merge(['label' => date('M y', $t), 'key' => $k], $monS[$k] ?? $mk()); }
  $paidBy = []; foreach (all('SELECT doc_key, SUM(amount) AS a FROM ref_payouts GROUP BY doc_key') as $x) $paidBy[$x['doc_key']] = (float)$x['a'];
  $rows = []; $dueTot = 0.0; $paidTot = 0.0; foreach ($per as $p) { $pk = refDocKey($p['name']); $p['paid'] = round($paidBy[$pk] ?? 0, 2); $p['payable'] = round($p['all']['share'] - $p['paid'], 2); $dueTot += $p['payable']; $paidTot += $p['paid']; $mons = []; foreach ($series['month'] as $sm) $mons[] = array_merge(['label' => $sm['label']], $p['months'][$sm['key']] ?? $mk()); unset($p['months']); $p['month_series'] = $mons; $rows[] = $p; }
  /* doctors on the list who never referred */
  $listed = count($docs); $active = 0; foreach ($docs as $d) if ((int)$d['active'] === 1) $active++; $quiet = 0; $noShare = 0;
  foreach ($docs as $k => $d) { if (!isset($per[$k])) $quiet++; if ($d['share_pct'] === null && $def == 0) $noShare++; }
  $topT = array_values($tt); usort($topT, function ($a, $b) { return $b['n'] <=> $a['n']; });
  $specL = array_values($spec); usort($specL, function ($a, $b) { return $b['billed'] <=> $a['billed']; }); $cityL = array_values($city); usort($cityL, function ($a, $b) { return $b['billed'] <=> $a['billed']; });
  $dormL = array_values(array_filter($rows, function ($x) use ($now) { return $x['all']['orders'] >= 2 && $x['last'] < $now - 30 * 86400000; })); usort($dormL, function ($a, $b) { return $b['all']['billed'] <=> $a['all']['billed']; });
  $dormL = array_map(function ($x) { return ['name' => $x['name'], 'last' => $x['last'], 'orders' => $x['all']['orders'], 'billed' => $x['all']['billed'], 'payable' => $x['payable']]; }, array_slice($dormL, 0, 8));
  /* insights */
  $in = []; $rangeRows = array_values(array_filter($rows, function ($r) { return $r['range']['orders'] > 0; })); usort($rangeRows, function ($a, $b) { return $b['range']['billed'] <=> $a['range']['billed']; });
  if ($rangeRows) { $t1 = $rangeRows[0]; $in[] = ['kind' => 'good', 'text' => $t1['name'] . ' is the top referrer in this period: ' . $t1['range']['orders'] . ' orders worth Rs ' . number_format($t1['range']['billed']) . ($tot['billed'] ? ' (' . round($t1['range']['billed'] * 100 / $tot['billed']) . '% of referred revenue).' : '.')]; }
  if (count($rangeRows) >= 3 && $tot['billed']) { $c3 = $rangeRows[0]['range']['billed'] + $rangeRows[1]['range']['billed'] + $rangeRows[2]['range']['billed']; $pc = round($c3 * 100 / $tot['billed']); $in[] = ['kind' => $pc >= 60 ? 'warn' : 'info', 'text' => 'The top 3 doctors bring ' . $pc . '% of referred revenue' . ($pc >= 60 ? '. Business depends on a few doctors, so build more referral partners.' : '. Referrals are well spread across doctors.')]; }
  if ($rangeAll['orders']) $in[] = ['kind' => 'info', 'text' => round($tot['orders'] * 100 / $rangeAll['orders']) . '% of orders in this period came through a referring doctor (' . $tot['orders'] . ' of ' . $rangeAll['orders'] . '), the rest were self / walk-in.'];
  if ($pTot['lmonth']['billed'] > 0) { $g = round(($pTot['month']['billed'] - $pTot['lmonth']['billed']) * 100 / $pTot['lmonth']['billed']); $in[] = ['kind' => $g >= 0 ? 'good' : 'warn', 'text' => 'Referred revenue this month is Rs ' . number_format($pTot['month']['billed']) . ', ' . ($g >= 0 ? 'up ' : 'down ') . abs($g) . '% against the whole of last month (Rs ' . number_format($pTot['lmonth']['billed']) . ').']; }
  $dorm = array_filter($rows, function ($r) use ($now) { return $r['all']['orders'] >= 3 && $r['last'] < $now - 30 * 86400000; }); usort($dorm, function ($a, $b) { return $b['all']['billed'] <=> $a['all']['billed']; });
  if ($dorm) $in[] = ['kind' => 'warn', 'text' => count($dorm) . ' regular doctor' . (count($dorm) > 1 ? 's have' : ' has') . ' not referred anyone for 30+ days. Worth a visit or call: ' . implode(', ', array_map(function ($r) { return $r['name']; }, array_slice(array_values($dorm), 0, 3))) . '.'];
  $newD = array_filter($rows, function ($r) use ($now) { return $r['first'] >= $now - 30 * 86400000; }); if ($newD) $in[] = ['kind' => 'good', 'text' => count($newD) . ' doctor' . (count($newD) > 1 ? 's' : '') . ' sent the first referral in the last 30 days.'];
  if ($quiet) $in[] = ['kind' => 'info', 'text' => $quiet . ' of ' . $listed . ' doctors on your list have never referred an order yet.'];
  if ($noShare) $in[] = ['kind' => 'warn', 'text' => $noShare . ' doctor' . ($noShare > 1 ? 's have' : ' has') . ' no share % set, so their share shows as Rs 0. Set a default share % or a share per doctor.'];
  $best = null; foreach ($series['day'] as $dd) if (!$best || $dd['billed'] > $best['billed']) $best = $dd; if ($best && $best['billed'] > 0) $in[] = ['kind' => 'info', 'text' => 'Best referral day in the last 30 days: ' . $best['label'] . ' with ' . $best['orders'] . ' orders (Rs ' . number_format($best['billed']) . ').'];
  return ['default_share' => $def, 'default_type' => $defT, 'listed' => $listed, 'active' => $active, 'range' => ['from' => $from, 'to' => $to, 'referred' => $tot, 'all_orders' => $rangeAll['orders'], 'all_billed' => $rangeAll['billed'], 'self_orders' => $selfN, 'self_billed' => $selfB, 'doctors' => count($rangeRows)], 'all_time' => $all,
    'mix' => $mix, 'top_tests' => array_slice($topT, 0, 8), 'by_spec' => array_slice($specL, 0, 7), 'by_city' => array_slice($cityL, 0, 7), 'dormant' => $dormL,
    'periods' => $pTot, 'series' => $series, 'doctors' => $rows, 'payable' => ['due' => round($dueTot, 2), 'paid' => round($paidTot, 2), 'earned' => round($all['share'], 2)], 'insights' => $in];
}
