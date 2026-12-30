<?php
/* Expense manager: daily expenses of the whole lab (pigmy, tea/coffee, rent, reagents...). A receipt is required for every category except tea/coffee. */
const EXP_CATS = [
  'pigmy'    => ['Pigmy deposit', true],
  'tea'      => ['Tea / Coffee', false],
  'reagents' => ['Reagents and consumables', true],
  'salary'   => ['Salary / Advance', true],
  'rent'     => ['Rent', true],
  'utility'  => ['Electricity, water, internet', true],
  'transport'=> ['Transport / Fuel', true],
  'courier'  => ['Courier / Sample transport', true],
  'repair'   => ['Repairs and maintenance', true],
  'stationery'=> ['Stationery and printing', true],
  'marketing'=> ['Marketing', true],
  'fees'     => ['Taxes, licences and fees', true],
  'other'    => ['Other', true],
];
const EXP_MODES = ['cash', 'upi', 'card', 'bank'];
function expCats() { $o = []; foreach (EXP_CATS as $k => $v) $o[] = ['key' => $k, 'name' => $v[0], 'receipt' => $v[1]]; return $o; }
function expRow($r) { return ['id' => (int)$r['id'], 'day' => $r['day'], 'cat' => $r['cat'], 'cat_name' => EXP_CATS[$r['cat']][0] ?? $r['cat'], 'amount' => (int)$r['amount'], 'mode' => $r['mode'], 'note' => (string)$r['note'], 'has_receipt' => !empty($r['receipt']), 'receipt_type' => !empty($r['receipt']) ? (substr($r['receipt'], -4) === '.pdf' ? 'pdf' : 'img') : null, 'by' => $r['by_name'], 'created' => (int)$r['created']]; }
function expRoutes($path, $m, $s) {
  if ($path === '/staff/expenses' && $m === 'GET') {
    need($s, 'expense'); $tz = (int)($_GET['tz'] ?? 330);
    $f = (string)($_GET['from'] ?? ''); $t = (string)($_GET['to'] ?? '');
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $f) || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $t) || $t < $f) throw bad('Choose the dates.');
    if ((strtotime($t) - strtotime($f)) > 400 * 86400) throw bad('Choose a range of up to one year.');
    $cat = (string)($_GET['cat'] ?? ''); $sql = 'SELECT * FROM expenses WHERE day>=? AND day<=?'; $a = [$f, $t];
    if ($cat !== '' && isset(EXP_CATS[$cat])) { $sql .= ' AND cat=?'; $a[] = $cat; }
    $rows = all($sql . ' ORDER BY day DESC, id DESC', $a); $by = []; $days = []; $modes = []; $tot = 0; $list = [];
    foreach ($rows as $r) { $amt = (int)$r['amount']; $tot += $amt; $by[$r['cat']] = ($by[$r['cat']] ?? 0) + $amt; $days[$r['day']] = ($days[$r['day']] ?? 0) + $amt; $modes[$r['mode']] = ($modes[$r['mode']] ?? 0) + $amt; if (count($list) < 1000) $list[] = expRow($r); }
    ksort($days); $bc = []; foreach ($by as $k => $v) $bc[] = ['key' => $k, 'name' => EXP_CATS[$k][0] ?? $k, 'amount' => $v]; usort($bc, function ($x, $y) { return $y['amount'] <=> $x['amount']; });
    $dd = []; foreach ($days as $k => $v) $dd[] = ['day' => $k, 'amount' => $v];
    out(['expenses' => $list, 'total' => $tot, 'count' => count($rows), 'by_cat' => $bc, 'by_day' => $dd, 'by_mode' => $modes, 'cats' => expCats(), 'can_delete' => staff_can($s, 'office')]);
  }
  if ($path === '/staff/expenses' && $m === 'POST') {
    need($s, 'expense'); $b = body(3000000);
    $day = (string)field($b, 'day'); $cat = (string)field($b, 'cat'); $amt = money($b, 'amount'); $mode = strtolower((string)field($b, 'mode')); $note = clean(field($b, 'note'), 200);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $day) || !strtotime($day)) throw bad('Choose the date.');
    if ($day > gmdate('Y-m-d', time() + 19 * 3600 + 1800 + 86400)) throw bad('The date cannot be in the future.');
    if (!isset(EXP_CATS[$cat])) throw bad('Choose the expense type.');
    if ($amt < 1 || $amt > 100000000) throw bad('Enter the amount.');
    if (!in_array($mode, EXP_MODES, true)) throw bad('Choose how it was paid.');
    $file = null; $att = (string)field($b, 'receipt');
    if ($att !== '') {
      if (!preg_match('#^data:(image/jpeg|image/png|application/pdf);base64,([A-Za-z0-9+/=]+)$#', $att, $mm)) throw bad('The receipt must be a photo (JPG or PNG) or a PDF.');
      $raw = base64_decode($mm[2], true); if ($raw === false || strlen($raw) < 100 || strlen($raw) > 2000000) throw bad('The receipt is too large or unreadable. Use a photo under 2 MB.');
      $ext = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'application/pdf' => 'pdf'][$mm[1]];
      $sig = substr($raw, 0, 4); if (($ext === 'jpg' && substr($raw, 0, 3) !== "\xFF\xD8\xFF") || ($ext === 'png' && $sig !== "\x89PNG") || ($ext === 'pdf' && $sig !== '%PDF')) throw bad('That file is not a valid ' . strtoupper($ext) . '.');
      $dir = cfg()['storage_dir'] . '/expenses'; if (!is_dir($dir)) @mkdir($dir, 0755, true);
      $file = rnd(12) . '.' . $ext; if (@file_put_contents($dir . '/' . $file, $raw, LOCK_EX) === false) throw new Exception('Cannot save the receipt.');
    } elseif (EXP_CATS[$cat][1]) throw bad('Attach the payment receipt. It is needed for every expense except tea / coffee.');
    q('INSERT INTO expenses (day, cat, amount, mode, note, receipt, by_name, created) VALUES (?,?,?,?,?,?,?,?)', [$day, $cat, $amt, $mode, $note, $file, $s['name'], nowms()]);
    out(['ok' => true]);
  }
  if (preg_match('#^/staff/expenses/(\d+)/(receipt|delete)$#', $path, $mm)) {
    need($s, 'expense'); $r = one('SELECT * FROM expenses WHERE id=?', [(int)$mm[1]]); if (!$r) throw new HttpErr(404, 'Not found.');
    $f = $r['receipt'] ? cfg()['storage_dir'] . '/expenses/' . basename($r['receipt']) : '';
    if ($mm[2] === 'receipt' && $m === 'GET') {
      if ($f === '' || !is_file($f)) throw new HttpErr(404, 'No receipt.');
      $pdf = substr($f, -4) === '.pdf'; header('Content-Type: ' . ($pdf ? 'application/pdf' : (substr($f, -4) === '.png' ? 'image/png' : 'image/jpeg'))); header('X-Content-Type-Options: nosniff'); header('Cache-Control: private, max-age=600'); header('Content-Length: ' . filesize($f)); readfile($f); exit;
    }
    if ($mm[2] === 'delete' && $m === 'POST') {
      need($s, 'office'); q('DELETE FROM expenses WHERE id=?', [(int)$r['id']]); if ($f !== '' && is_file($f)) @unlink($f); out(['ok' => true]);
    }
  }
}
