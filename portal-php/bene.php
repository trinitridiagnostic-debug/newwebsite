<?php
/* Extra beneficiaries on a home visit: the phlebotomist adds a family member (or a reference) at the patient's door.
   Each beneficiary becomes its own order (own report, own vials) linked to the visit with orders.parent_code.
   Prices always come from the website's own test list (data.js + catalog.js), never from the phone. */
function beneCatalog() {
  static $c = null; if ($c !== null) return $c; $c = []; $dir = dirname(__DIR__);
  $raw = @file_get_contents($dir . '/data.js'); $cat = @file_get_contents($dir . '/catalog.js');
  $rows = $raw && ($a = strpos($raw, '[')) !== false ? json_decode(substr($raw, $a, strrpos($raw, ']') - $a + 1), true) : [];
  $cj = $cat && ($a = strpos($cat, '{')) !== false ? json_decode(substr($cat, $a, strrpos($cat, '}') - $a + 1), true) : [];
  $hid = array_flip($cj['hiddenTests'] ?? []); $ed = $cj['editedTests'] ?? [];
  foreach ((array)$rows as $r) { if (!is_array($r) || count($r) < 4) continue; $k = $r[0] . ':' . $r[1]; if (isset($hid[$k])) continue; $e = $ed[$k] ?? null;
    $c[$k] = ['name' => ($e['n'] ?? '') !== '' ? $e['n'] : $r[2], 'price' => ($e['m'] ?? 0) > 0 ? (int)$e['m'] : (int)$r[3]]; }
  foreach ($cj['extraTests'] ?? [] as $t) if (!isset($hid['T:' . $t['k']])) $c['T:' . $t['k']] = ['name' => $t['n'], 'price' => (int)$t['m']];
  foreach ($cj['packages'] ?? [] as $p) $c['K:' . $p['id']] = ['name' => $p['name'], 'price' => (int)$p['price']];
  return $c;
}
function beneAdd($parent, $me, $b) {
  if ($parent['ph_status'] !== 'started' || (int)$parent['ph_pin_ok'] !== 1) throw bad('Start the visit and verify the patient PIN before adding a beneficiary.');
  if (!empty($parent['parent_code'])) throw bad('Add the beneficiary from the main visit.');
  $n = one('SELECT COUNT(*) AS n FROM orders WHERE parent_code=?', [$parent['code']]); if ((int)$n['n'] >= 10) throw bad('That is the maximum number of beneficiaries for one visit.');
  $name = clean(field($b, 'name'), 60); if (mb_strlen($name) < 2) throw bad('Enter the beneficiary name.');
  $age = (int)field($b, 'age'); if ($age < 0 || $age > 120) throw bad('Enter a valid age.');
  $sex = strtoupper(substr(trim((string)field($b, 'sex')), 0, 1)); if (!in_array($sex, ['M', 'F', 'O'], true)) throw bad('Choose male or female.');
  $keys = field($b, 'tests'); if (!is_array($keys) || !$keys) throw bad('Add at least one test.');
  $cat = beneCatalog(); $tests = []; $seen = [];
  foreach (array_slice($keys, 0, 60) as $k) { $k = (string)$k; if (isset($seen[$k])) continue; $seen[$k] = 1; if (!isset($cat[$k])) throw bad('One of the tests is not in the price list. Refresh the app and try again.'); $tests[] = ['key' => $k, 'name' => $cat[$k]['name'], 'price' => $cat[$k]['price']]; }
  $amount = array_sum(array_column($tests, 'price')); $now = nowms(); $id = rnd(9); $pin = (string)random_int(100000, 999999);
  for ($try = 0; ; $try++) {
    $code = nextCode();
    try {
      q('INSERT INTO orders (id, code, mobile, name, tests, amount, status, times, created, pin_hash, age, sex, kind, notes, discount, paid, created_by, addr, slot_at, slot_mins, ph_id, ph_status, ph_at, ph_pin_ok, parent_code) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        [$id, $code, $parent['mobile'], $name, json_encode($tests, JSON_UNESCAPED_UNICODE), $amount, 'booked', json_encode(['booked' => $now]), $now, pinHash($code, $pin), $age, $sex, 'home',
         'Beneficiary added by the phlebotomist at the visit ' . $parent['code'], 0, 0, 'Phlebotomist app', $parent['addr'], $parent['slot_at'], $parent['slot_mins'], $me, 'started', $now, 1, $parent['code']]);
      break;
    } catch (PDOException $e) { if ($try > 5) throw $e; }
  }
  return sFresh($id);
}

/* Add / remove tests on an existing order. Prices of added tests always come from the website test list. */
function testsEdit($o, $b, $s = null) {
  if ($o['res_status'] === 'approved' && !$s) throw bad('The report is already approved. Tests can no longer be changed from here. Ask the lab.');
  $tests = json_decode($o['tests'], true) ?: []; $rm = []; foreach ((is_array($b['remove'] ?? null) ? $b['remove'] : []) as $i) $rm[(int)$i] = 1;
  $out = []; foreach ($tests as $i => $t) if (!isset($rm[$i])) $out[] = $t;
  $cat = beneCatalog(); $have = []; foreach ($out as $t) if (!empty($t['key'])) $have[$t['key']] = 1;
  foreach (array_slice(is_array($b['add'] ?? null) ? $b['add'] : [], 0, 40) as $k) {
    $k = (string)$k; if (isset($have[$k])) continue; if (!isset($cat[$k])) throw bad('One of the tests is not in the price list. Refresh the page and try again.');
    $out[] = ['key' => $k, 'name' => $cat[$k]['name'], 'price' => $cat[$k]['price']]; $have[$k] = 1;
  }
  if (!$out) throw bad('An order needs at least one test.');
  $sub = array_sum(array_column($out, 'price')); $disc = min($sub, (int)$o['discount']); $amount = $sub - $disc;
  q('UPDATE orders SET tests=?, amount=?, discount=? WHERE id=?', [json_encode($out, JSON_UNESCAPED_UNICODE), $amount, $disc, $o['id']]);
  if ($o['res_status'] === 'approved') q("UPDATE orders SET res_status=? WHERE id=?", [empty($o['results']) ? 'uploaded' : 'entered', $o['id']]);   /* the report must be approved again for the new test list */
  q("DELETE FROM vials WHERE order_id=? AND (barcode IS NULL OR barcode='') AND (empty_file IS NULL OR empty_file='')", [$o['id']]);   /* vials not scanned yet are planned again from the new tests */
  return sFresh($o['id']);
}
