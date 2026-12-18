<?php
/* Kit stock: the lab scans the kit packet barcodes (USB scanner) to give kits to a phlebotomist. When the phlebotomist
   scans a kit on a visit, that kit is taken out of their stock. */
function kitView($k) { return ['code' => $k['code'], 'phleb' => $k['phleb_id'], 'assigned' => (int)$k['assigned'], 'by' => (string)$k['assigned_by'], 'used' => $k['used'] === null ? null : (int)$k['used'], 'order' => (string)($k['ocode'] ?? '')]; }
function kitCodes($b) {
  $c = field($b, 'codes'); if (!is_array($c)) throw bad('Scan at least one kit barcode.');
  $out = []; foreach (array_slice($c, 0, 300) as $x) { $x = strtoupper(preg_replace('/[^A-Za-z0-9\-]/', '', (string)$x)); if ($x !== '') $out[$x] = 1; }
  if (!$out) throw bad('Scan at least one kit barcode.'); return array_keys($out);
}
function kitRoutes($path, $m, $s) {
  if ($path !== '/staff/kits' && strpos($path, '/staff/kits/') !== 0) return;
  need($s, 'stock');
  if ($path === '/staff/kits' && $m === 'GET') {
    $cnt = []; foreach (all('SELECT phleb_id, SUM(CASE WHEN used IS NULL THEN 1 ELSE 0 END) AS have, SUM(CASE WHEN used IS NOT NULL THEN 1 ELSE 0 END) AS usedn FROM kits WHERE phleb_id IS NOT NULL GROUP BY phleb_id') as $r) $cnt[$r['phleb_id']] = [(int)$r['have'], (int)$r['usedn']];
    $free = one('SELECT COUNT(*) AS n FROM kits WHERE phleb_id IS NULL AND used IS NULL');
    $since = (nowms() - 30 * 86400000); $day = []; $tz = 19800;   /* kits given / used per day (India time) for the last 30 days, per phlebotomist */
    foreach (all('SELECT phleb_id, assigned, used FROM kits WHERE phleb_id IS NOT NULL AND (assigned >= ? OR used >= ?) LIMIT 20000', [$since, $since]) as $r) {
      if ((int)$r['assigned'] >= $since) { $d = gmdate('Y-m-d', intdiv((int)$r['assigned'], 1000) + $tz); $day[$d . '|' . $r['phleb_id']][0] = ($day[$d . '|' . $r['phleb_id']][0] ?? 0) + 1; }
      if ($r['used'] !== null && (int)$r['used'] >= $since) { $d = gmdate('Y-m-d', intdiv((int)$r['used'], 1000) + $tz); $day[$d . '|' . $r['phleb_id']][1] = ($day[$d . '|' . $r['phleb_id']][1] ?? 0) + 1; }
    }
    $daily = []; foreach ($day as $key => $v) { [$d, $p] = explode('|', $key, 2); $daily[] = ['d' => $d, 'phleb' => $p, 'given' => (int)($v[0] ?? 0), 'used' => (int)($v[1] ?? 0)]; }
    out(['phlebs' => array_map(function ($x) use ($cnt) { $c = $cnt[$x['id']] ?? [0, 0]; return ['id' => $x['id'], 'name' => $x['name'], 'district' => (string)($x['district'] ?? ''), 'taluka' => (string)($x['taluka'] ?? ''), 'pincode' => (string)($x['pincode'] ?? ''), 'have' => $c[0], 'used' => $c[1]]; }, all("SELECT id, name, district, taluka, pincode FROM staff WHERE role='phlebotomist' AND active=1 ORDER BY name")), 'returned' => (int)$free['n'], 'daily' => $daily, 'today' => gmdate('Y-m-d', intdiv(nowms(), 1000) + $tz)]);
  }
  if ($m === 'GET' && preg_match('#^/staff/kits/([A-Za-z0-9_-]+)$#', $path, $r)) {
    out(['kits' => array_map('kitView', all('SELECT k.*, o.code AS ocode FROM kits k LEFT JOIN orders o ON o.id=k.order_id WHERE k.phleb_id=? ORDER BY k.assigned DESC, k.code LIMIT 300', [$r[1]]))]);
  }
  if ($path === '/staff/kits/assign' && $m === 'POST') {
    $b = body(); $pid = clean(field($b, 'phleb'), 32); $p = one("SELECT id, name FROM staff WHERE id=? AND role='phlebotomist' AND active=1", [$pid]); if (!$p) throw bad('Choose the phlebotomist.');
    $ok = 0; $skip = []; $now = nowms();
    foreach (kitCodes($b) as $c) {
      if (strlen($c) < 4 || strlen($c) > 24) { $skip[] = [$c, 'Not a valid barcode']; continue; }
      if (one('SELECT id FROM vials WHERE barcode=?', [$c])) { $skip[] = [$c, 'This is a vial barcode']; continue; }
      $k = one('SELECT * FROM kits WHERE code=?', [$c]);
      if ($k) {
        if ($k['used'] !== null) { $skip[] = [$c, 'Already used on a visit']; continue; }
        if ($k['phleb_id'] === $p['id']) { $skip[] = [$c, 'Already with ' . $p['name']]; continue; }
        q('UPDATE kits SET phleb_id=?, assigned=?, assigned_by=? WHERE code=?', [$p['id'], $now, $s['name'], $c]);
      } else q('INSERT INTO kits (code, phleb_id, assigned, assigned_by) VALUES (?,?,?,?)', [$c, $p['id'], $now, $s['name']]);
      $ok++;
    }
    out(['ok' => true, 'assigned' => $ok, 'skipped' => $skip]);
  }
  if ($path === '/staff/kits/return' && $m === 'POST') {
    $ok = 0; $skip = [];
    foreach (kitCodes(body()) as $c) {
      $k = one('SELECT * FROM kits WHERE code=?', [$c]);
      if (!$k || $k['phleb_id'] === null) { $skip[] = [$c, 'Not with any phlebotomist']; continue; }
      if ($k['used'] !== null) { $skip[] = [$c, 'Already used on a visit']; continue; }
      q('UPDATE kits SET phleb_id=NULL WHERE code=?', [$c]); $ok++;
    }
    out(['ok' => true, 'returned' => $ok, 'skipped' => $skip]);
  }
  throw new HttpErr(404, 'Not found.');
}
