<?php
/* Sample vials: ONE photo of the empty vials, then for each vial a 4-digit code (first 2 letters of the patient's name + last 2 digits of the barcode) and a scan of the barcode, ONE photo of the filled vials, and a selfie,
   all before the visit can be marked "sample collected". The lab sees the photos on the order and marks the samples verified. */

const VIAL_TYPES = ['Serum', 'EDTA', 'Fluoride', 'Citrate', 'Heparin', 'ESR', 'Urine', 'Stool', 'Swab / other'];
const VIAL_TYPES_OLD = ['EDTA (lavender top)', 'Serum / SST (gold or red top)', 'Fluoride (grey top)', 'Citrate (blue top)', 'Heparin (green top)', 'Urine container', 'Stool container', 'Swab / other'];

function vialDir() { $d = cfg()['storage_dir'] . '/vials'; if (!is_dir($d)) @mkdir($d, 0775, true); return $d; }
function vialJpeg($img, $what) {
  if (!preg_match('#^data:image/jpeg;base64,([A-Za-z0-9+/=]+)$#', (string)$img, $mm)) throw bad('Take the ' . $what . ' photo first.');
  $raw = base64_decode($mm[1], true);
  if ($raw === false || strlen($raw) < 3000 || strlen($raw) > 900000 || substr($raw, 0, 3) !== "\xFF\xD8\xFF") throw bad('The ' . $what . ' photo could not be read. Please take it again.');
  return $raw;
}
function vialSave($raw, $prefix) { $f = $prefix . '-' . bin2hex(random_bytes(4)) . '.jpg'; if (@file_put_contents(vialDir() . '/' . $f, $raw, LOCK_EX) === false) throw new Exception('Cannot save the photo.'); return $f; }
function vialUnlink($f) { if ($f) @unlink(vialDir() . '/' . basename($f)); }
function vialView($v) { return ['id' => $v['id'], 'seq' => (int)$v['seq'], 'type' => $v['vtype'], 'barcode' => (string)$v['barcode'], 'code' => (string)($v['code4'] ?? '')]; }
function vialPrefix($o) { $p = strtoupper(preg_replace('/[^A-Za-z]/', '', (string)$o['name'])); return str_pad(substr($p, 0, 2), 2, 'X'); }
function vialList($oid) { return all('SELECT * FROM vials WHERE order_id=? ORDER BY seq, created', [$oid]); }
function vialDone($o) {   /* what is still missing before the sample can be marked collected */
  $vs = vialList($o['id']); $miss = [];
  if (empty($o['kit_barcode'])) $miss[] = 'Kit barcode scan';
  if (empty($o['ph_empty'])) $miss[] = 'Empty vial photo';
  if (!$vs) $miss[] = 'Add at least one vial.';
  foreach ($vs as $v) if ($v['barcode'] === '' || $v['barcode'] === null) $miss[] = $v['vtype'] . ' barcode';
  if (empty($o['ph_filled'])) $miss[] = 'Filled vial photo';
  if (empty($o['ph_selfie'])) $miss[] = 'Your selfie';
  if (empty($o['parent_code'])) foreach (all("SELECT name FROM orders WHERE parent_code=? AND (ph_status IS NULL OR ph_status<>'collected')", [$o['code']]) as $c) $miss[] = 'Beneficiary ' . $c['name'] . ' not finished';
  return $miss;
}
function vialState($o) { $m = vialDone($o); return ['vials' => array_map('vialView', vialList($o['id'])), 'kit' => (string)($o['kit_barcode'] ?? ''), 'kit_code' => (string)($o['kit_code'] ?? ''), 'kit_stock' => (int)one('SELECT COUNT(*) AS n FROM kits WHERE phleb_id=? AND used IS NULL', [(string)$o['ph_id']])['n'], 'empty' => !empty($o['ph_empty']), 'filled' => !empty($o['ph_filled']), 'selfie' => !empty($o['ph_selfie']), 'prefix' => vialPrefix($o), 'missing' => $m, 'complete' => !$m, 'types' => VIAL_TYPES]; }
function vialOrder($code, $me) {
  $o = one("SELECT * FROM orders WHERE code=? AND kind='home'", [$code]);
  if (!$o || $o['ph_id'] !== $me) throw new HttpErr(404, 'Visit not found.');
  if ($o['ph_status'] === 'collected') throw bad('This visit is already done.');
  if ((int)$o['ph_pin_ok'] !== 1) throw bad('Verify the patient\'s PIN first.');
  return $o;
}
function vialBarcode($v) {
  $b = strtoupper(preg_replace('/[^A-Za-z0-9\-]/', '', (string)$v)); if (strlen($b) < 4 || strlen($b) > 24) throw bad('The barcode must be 4 to 24 letters or digits.'); return $b;
}

function vialRoutes($path, $m, $s) {
  /* ---------- phlebotomist ---------- */
  if (preg_match('#^/staff/phleb/orders/([^/]+)/(vials|selfie)(?:/([^/]+)(?:/(photo|delete))?)?$#', $path, $r)) {
    need($s, 'phleb'); $me = $s['id']; $code = rawurldecode($r[1]); $kind = $r[2]; $vid = $r[3] ?? ''; $act = $r[4] ?? '';
    if ($kind === 'vials' && $vid === '' && $m === 'GET') {
      $o = one("SELECT * FROM orders WHERE code=? AND kind='home'", [$code]); if (!$o || $o['ph_id'] !== $me) throw new HttpErr(404, 'Visit not found.'); out(vialState($o));
    }
    $o = vialOrder($code, $me);
    if ($kind === 'selfie' && $m === 'POST') {
      $raw = vialJpeg(field(body(1500000), 'image'), 'selfie'); $f = vialSave($raw, 'self-' . $o['id']); vialUnlink($o['ph_selfie']);
      q('UPDATE orders SET ph_selfie=? WHERE id=?', [$f, $o['id']]); out(vialState(sFresh($o['id'])));
    }
    if ($kind === 'vials' && $vid === 'photo' && $m === 'POST') {   /* ONE photo for all empty vials, ONE for all filled vials */
      $b = body(1500000); $k = field($b, 'kind') === 'filled' ? 'filled' : 'empty'; $col = 'ph_' . $k;
      if ($k === 'filled' && empty($o['ph_empty'])) throw bad('Take the empty vial photo first.');
      if ($k === 'empty' && empty($o['kit_barcode'])) throw bad('Scan the kit barcode before the empty vial photo.');
      $raw = vialJpeg(field($b, 'image'), $k . ' vial'); $f = vialSave($raw, 'o-' . $o['id'] . '-' . $k); vialUnlink($o[$col]);
      q('UPDATE orders SET ' . $col . '=? WHERE id=?', [$f, $o['id']]); out(vialState(sFresh($o['id'])));
    }
    if ($kind === 'vials' && $vid === 'kit' && $m === 'POST') {   /* scan the kit packet barcode first; same 4-character check as a vial */
      $b = body(); $bc = vialBarcode(field($b, 'barcode')); $c4 = strtoupper(trim((string)field($b, 'code')));
      if (!preg_match('/^[A-Z]{2}[0-9]{2}$/', $c4)) throw bad('The code is 2 letters and 2 digits, for example ' . vialPrefix($o) . '78.');
      if (substr($c4, 0, 2) !== vialPrefix($o)) throw bad('The code must start with the first 2 letters of the patient\'s name: ' . vialPrefix($o) . '.');
      if (substr($bc, -2) !== substr($c4, 2)) throw bad('This kit barcode ends with ' . substr($bc, -2) . ', not ' . substr($c4, 2) . '. Scan the right kit.');
      if (one('SELECT id FROM orders WHERE kit_barcode=? AND id<>?', [$bc, $o['id']])) throw bad('This kit is already used on another visit. Check the packet.');
      if (one('SELECT id FROM vials WHERE barcode=?', [$bc])) throw bad('This is a vial barcode, not the kit barcode. Scan the kit packet.');
      $k = one('SELECT * FROM kits WHERE code=?', [$bc]);   /* the kit must be in this phlebotomist's stock; scanning it takes it out */
      if (!$k || $k['phleb_id'] === null) throw bad('This kit is not in your stock. Ask the lab to give it to you first.');
      if ($k['phleb_id'] !== $o['ph_id']) throw bad('This kit was given to another phlebotomist.');
      if ($k['used'] !== null && $k['order_id'] !== $o['id']) throw bad('This kit is already used on another visit.');
      q('UPDATE kits SET used=NULL, order_id=NULL WHERE order_id=? AND code<>?', [$o['id'], $bc]);   /* a mistaken earlier scan goes back to stock */
      q('UPDATE kits SET used=?, order_id=? WHERE code=?', [nowms(), $o['id'], $bc]);
      q('UPDATE orders SET kit_barcode=?, kit_code=? WHERE id=?', [$bc, $c4, $o['id']]); out(vialState(sFresh($o['id'])));
    }
    if ($kind === 'vials' && $vid === 'plan' && $m === 'POST') {   /* vials needed for the tests, worked out in the app */
      if (!vialList($o['id'])) { $ts = field(body(), 'types'); $ts = is_array($ts) ? array_slice($ts, 0, 12) : [];
        $n = 0; foreach ($ts as $t) { $t = clean((string)$t, 40); if ($t === '') continue; $n++; q('INSERT INTO vials (id, order_id, seq, vtype, barcode, created) VALUES (?,?,?,?,?,?)', [rnd(9), $o['id'], $n, $t, '', nowms()]); } }
      out(vialState(sFresh($o['id'])));
    }
    if ($kind === 'vials' && $vid === '' && $m === 'POST') {
      $b = body(); $type = clean(field($b, 'type'), 40); if ($type === '') $type = VIAL_TYPES[0];
      $c = one('SELECT COUNT(*) AS n, COALESCE(MAX(seq),0) AS mx FROM vials WHERE order_id=?', [$o['id']]); if ((int)$c['n'] >= 12) throw bad('That is the maximum number of vials for one visit.');
      $id = rnd(9); q('INSERT INTO vials (id, order_id, seq, vtype, barcode, created) VALUES (?,?,?,?,?,?)', [$id, $o['id'], (int)$c['mx'] + 1, $type, '', nowms()]); out(vialState($o), 201);
    }
    $v = $vid !== '' ? one('SELECT * FROM vials WHERE id=? AND order_id=?', [$vid, $o['id']]) : null; if (!$v) throw new HttpErr(404, 'Vial not found.');
    if ($act === 'delete' && $m === 'POST') { vialUnlink($v['empty_file']); vialUnlink($v['filled_file']); q('DELETE FROM vials WHERE id=?', [$v['id']]); out(vialState(sFresh($o['id']))); }
    if ($act === 'photo' && $m === 'POST') {
      $b = body(1500000); $k = field($b, 'kind') === 'filled' ? 'filled' : 'empty';
      if ($k === 'filled' && (empty($v['empty_file']) || (string)$v['barcode'] === '')) throw bad('Take the empty vial photo and save the barcode first.');
      $raw = vialJpeg(field($b, 'image'), $k . ' vial'); $f = vialSave($raw, 'v-' . $v['id'] . '-' . $k); vialUnlink($v[$k . '_file']);
      q('UPDATE vials SET ' . $k . '_file=? WHERE id=?', [$f, $v['id']]); out(vialState(sFresh($o['id'])));
    }
    if ($act === '' && $m === 'POST') {   /* save barcode and/or type */
      $b = body(); $sets = []; $args = [];
      if (array_key_exists('type', $b)) { $t = clean(field($b, 'type'), 40); if ($t !== '') { $sets[] = 'vtype=?'; $args[] = $t; } }
      if (array_key_exists('barcode', $b)) {
        $bc = vialBarcode(field($b, 'barcode')); $c4 = strtoupper(trim((string)field($b, 'code')));
        if ($c4 !== '') {   /* the 4-digit code: first 2 letters of the patient's name + last 2 digits of the barcode */
          if (!preg_match('/^[A-Z]{2}[0-9]{2}$/', $c4)) throw bad('The code is 2 letters and 2 digits, for example ' . vialPrefix($o) . '78.');
          if (substr($c4, 0, 2) !== vialPrefix($o)) throw bad('The code must start with the first 2 letters of the patient\'s name: ' . vialPrefix($o) . '.');
          if (substr($bc, -2) !== substr($c4, 2)) throw bad('This barcode ends with ' . substr($bc, -2) . ', not ' . substr($c4, 2) . '. Scan the right vial.');
          $sets[] = 'code4=?'; $args[] = $c4;
        }
        if (one('SELECT id FROM orders WHERE kit_barcode=?', [$bc])) throw bad('This is the kit barcode, not a vial barcode. Scan the vial sticker.');
        $dup = one('SELECT order_id FROM vials WHERE barcode=? AND id<>?', [$bc, $v['id']]);
        if ($dup) throw bad('This barcode is already used on another vial. Check the sticker.'); $sets[] = 'barcode=?'; $args[] = $bc;
      }
      if ($sets) { $args[] = $v['id']; q('UPDATE vials SET ' . implode(', ', $sets) . ' WHERE id=?', $args); } out(vialState(sFresh($o['id'])));
    }
    throw new HttpErr(404, 'Not found.');
  }

  /* ---------- lab console ---------- */
  if (preg_match('#^/staff/orders/([^/]+)/(vials|vialimg|verifysample)$#', $path, $r)) {
    $o = one('SELECT * FROM orders WHERE code=?', [rawurldecode($r[1])]); if (!$o) throw new HttpErr(404, 'Order not found.');
    if ($r[2] === 'vials' && $m === 'GET') {
      need($s, 'view'); $ph = $o['ph_id'] ? one('SELECT name FROM staff WHERE id=?', [$o['ph_id']]) : null; $vb = !empty($o['sample_ok_by']) ? one('SELECT name FROM staff WHERE id=?', [$o['sample_ok_by']]) : null;
      out(['kit' => (string)($o['kit_barcode'] ?? ''), 'kit_code' => (string)($o['kit_code'] ?? ''), 'vials' => array_map('vialView', vialList($o['id'])), 'empty' => !empty($o['ph_empty']), 'filled' => !empty($o['ph_filled']), 'selfie' => !empty($o['ph_selfie']), 'phlebotomist' => $ph ? $ph['name'] : null,
           'verified_at' => $o['sample_ok'] === null ? null : (int)$o['sample_ok'], 'verified_by' => $vb ? $vb['name'] : null]);
    }
    if ($r[2] === 'vialimg' && $m === 'GET') {
      need($s, 'view'); $k = (string)($_GET['k'] ?? ''); $f = '';
      if ($k === 'selfie') $f = (string)$o['ph_selfie'];
      elseif (($k === 'empty' || $k === 'filled') && (string)($_GET['v'] ?? '') === '') $f = (string)$o['ph_' . $k];
      else { $v = one('SELECT * FROM vials WHERE id=? AND order_id=?', [(string)($_GET['v'] ?? ''), $o['id']]); if ($v && ($k === 'empty' || $k === 'filled')) $f = (string)$v[$k . '_file']; }
      $p = $f !== '' ? vialDir() . '/' . basename($f) : ''; if ($p === '' || !is_file($p)) throw new HttpErr(404, 'No photo.');
      header('Content-Type: image/jpeg'); header('Cache-Control: private, max-age=3600'); header('Content-Length: ' . filesize($p)); readfile($p); exit;
    }
    if ($r[2] === 'verifysample' && $m === 'POST') {
      need($s, 'results'); if ($o['ph_status'] !== 'collected') throw bad('The phlebotomist has not marked this sample collected yet.');
      $on = !array_key_exists('verified', body()) || field(body(), 'verified') ? true : false;
      q('UPDATE orders SET sample_ok=?, sample_ok_by=? WHERE id=?', [$on ? nowms() : null, $on ? $s['id'] : null, $o['id']]); out(['ok' => true, 'verified' => $on]);
    }
  }
}
