<?php
/* L2L partner-lab insights: per-lab billing, dues, growth, top tests, dormant labs; PDF + WhatsApp. */
require_once __DIR__ . '/dailyreport.php';
function l2lNorm($s) { return trim(preg_replace('/[^a-z0-9]+/', ' ', strtolower((string)$s))); }
function l2lDayOf($ms, $tz) { return gmdate('Y-m-d', (int)(($ms + $tz * 60000) / 1000)); }
function l2lCollect($from, $to, $mrpMap) {
  $R = []; $tests = []; $tot = ['orders' => 0, 'tests' => 0, 'billed' => 0, 'paid' => 0, 'due' => 0, 'mrp' => 0];
  foreach (all("SELECT code, amount, paid, tests, created, l2l_code, l2l_name FROM orders WHERE order_type='L2L' AND created>=? AND created<? ORDER BY created", [$from, $to]) as $o) {
    $k = trim((string)$o['l2l_code']) !== '' ? (string)$o['l2l_code'] : '-'; $amt = (int)$o['amount']; $pd = min((int)$o['paid'], $amt);
    if (!isset($R[$k])) $R[$k] = ['code' => $k, 'name' => (string)($o['l2l_name'] ?: 'No lab selected'), 'orders' => 0, 'tests' => 0, 'billed' => 0, 'paid' => 0, 'due' => 0, 'mrp' => 0, 'last' => 0];
    $n = 0; $mrp = 0;
    foreach (json_decode((string)$o['tests'], true) ?: [] as $t) {
      $n++; $nm = (string)($t['name'] ?? ''); $pr = (int)($t['price'] ?? 0); $mrp += $mrpMap[l2lNorm($nm)] ?? $pr;
      $tk = l2lNorm($nm); if (!isset($tests[$tk])) $tests[$tk] = ['name' => $nm, 'n' => 0, 'rev' => 0]; $tests[$tk]['n']++; $tests[$tk]['rev'] += $pr;
    }
    $R[$k]['orders']++; $R[$k]['tests'] += $n; $R[$k]['billed'] += $amt; $R[$k]['paid'] += $pd; $R[$k]['due'] += $amt - $pd; $R[$k]['mrp'] += $mrp; $R[$k]['last'] = max($R[$k]['last'], (int)$o['created']);
    $tot['orders']++; $tot['tests'] += $n; $tot['billed'] += $amt; $tot['paid'] += $pd; $tot['due'] += $amt - $pd; $tot['mrp'] += $mrp;
  }
  return [$R, $tests, $tot];
}
function l2lBuild($from, $to, $tz = 330) {
  $mrpMap = []; foreach (all('SELECT name, mrp FROM l2l_prices WHERE mrp>0') as $r) $mrpMap[l2lNorm($r['name'])] = (int)$r['mrp'];
  list($cur, $tests, $T) = l2lCollect($from, $to, $mrpMap); $len = $to - $from; list($prevR, , $P) = l2lCollect($from - $len, $from, $mrpMap);
  $labs = []; foreach (all('SELECT code, name, place, key_person, phone, pay_mode, active FROM l2l_labs') as $l) $labs[$l['code']] = $l;
  $dueAll = []; $dueTot = 0; foreach (all("SELECT l2l_code, SUM(amount - paid) AS d, COUNT(*) AS n FROM orders WHERE order_type='L2L' AND amount>paid GROUP BY l2l_code") as $r) { $k = trim((string)$r['l2l_code']) !== '' ? (string)$r['l2l_code'] : '-'; $dueAll[$k] = (int)$r['d']; $dueTot += (int)$r['d']; }
  $firstSeen = []; foreach (all("SELECT l2l_code, MIN(created) AS f, MAX(created) AS l FROM orders WHERE order_type='L2L' GROUP BY l2l_code") as $r) $firstSeen[trim((string)$r['l2l_code']) !== '' ? (string)$r['l2l_code'] : '-'] = [(int)$r['f'], (int)$r['l']];
  $rows = []; foreach ($cur as $k => $r) {
    $l = $labs[$k] ?? []; $r['place'] = (string)($l['place'] ?? ''); $r['key_person'] = (string)($l['key_person'] ?? ''); $r['phone'] = (string)($l['phone'] ?? ''); $r['pay_mode'] = (string)($l['pay_mode'] ?? ''); if (!empty($l['name'])) $r['name'] = $l['name'];
    $r['avg'] = $r['orders'] ? (int)round($r['billed'] / $r['orders']) : 0; $r['prev_billed'] = $prevR[$k]['billed'] ?? 0; $r['prev_orders'] = $prevR[$k]['orders'] ?? 0;
    $r['due_all'] = $dueAll[$k] ?? 0; $r['saving'] = max(0, $r['mrp'] - $r['billed']); $r['share'] = $T['billed'] ? (int)round($r['billed'] * 100 / $T['billed']) : 0;
    $r['is_new'] = isset($firstSeen[$k]) && $firstSeen[$k][0] >= $from; $rows[] = $r;
  }
  usort($rows, function ($a, $b) { return $b['billed'] <=> $a['billed']; });
  $dorm = []; foreach ($labs as $k => $l) { if ((int)$l['active'] !== 1 || isset($cur[$k])) continue; $dorm[] = ['code' => $k, 'name' => $l['name'], 'place' => (string)$l['place'], 'phone' => (string)$l['phone'], 'pay_mode' => (string)$l['pay_mode'], 'last' => $firstSeen[$k][1] ?? 0, 'due_all' => $dueAll[$k] ?? 0]; }
  usort($dorm, function ($a, $b) { return $b['last'] <=> $a['last']; });
  $dues = []; foreach ($dueAll as $k => $v) if ($v > 0) $dues[] = ['code' => $k, 'name' => $labs[$k]['name'] ?? 'No lab selected', 'pay_mode' => (string)($labs[$k]['pay_mode'] ?? ''), 'due' => $v]; usort($dues, function ($a, $b) { return $b['due'] <=> $a['due']; });
  uasort($tests, function ($a, $b) { return $b['n'] <=> $a['n']; }); $top = array_slice(array_values($tests), 0, 15);
  $days = []; foreach (all("SELECT created, amount FROM orders WHERE order_type='L2L' AND created>=? AND created<?", [$from, $to]) as $o) { $d = l2lDayOf((int)$o['created'], $tz); if (!isset($days[$d])) $days[$d] = ['day' => $d, 'orders' => 0, 'billed' => 0]; $days[$d]['orders']++; $days[$d]['billed'] += (int)$o['amount']; }
  ksort($days);
  $T['labs'] = count($rows); $T['avg'] = $T['orders'] ? (int)round($T['billed'] / $T['orders']) : 0; $T['saving'] = max(0, $T['mrp'] - $T['billed']); $T['due_all'] = $dueTot; $T['active_labs'] = count(array_filter($labs, function ($l) { return (int)$l['active'] === 1; })); $T['new_labs'] = count(array_filter($rows, function ($r) { return $r['is_new']; }));
  return ['from' => $from, 'to' => $to, 'cur' => $T, 'prev' => $P, 'labs' => $rows, 'dormant' => $dorm, 'dues' => $dues, 'top_tests' => $top, 'days' => array_values($days)];
}
function l2lLabel($from, $to, $tz) { $a = gmdate('d M Y', (int)(($from + $tz * 60000) / 1000)); $b = gmdate('d M Y', (int)(($to - 1 + $tz * 60000) / 1000)); return $a === $b ? $a : $a . ' to ' . $b; }
function l2lPdf($d, $label) {
  $teal = [0.247, 0.482, 0.510]; $ink = [0.1, 0.15, 0.16]; $gray = [0.4, 0.45, 0.46]; $red = [0.74, 0.12, 0.1]; $grn = [0.0, 0.54, 0.09]; $band = [0.91, 0.95, 0.96]; $pale = [0.95, 0.97, 0.97];
  $L = 40; $R = MiniPdf::W - 40; $bottom = MiniPdf::H - 56; $pdf = new MiniPdf(__DIR__ . '/logo.jpg'); $y = 0; $c = $d['cur']; $p = $d['prev'];
  $rs = function ($n) { return str_replace("\u{20B9}", 'Rs.', dailyRs($n)); };
  $head = function ($first) use ($pdf, $teal, $gray, $ink, $L, $R, $label, &$y) {
    if ($first) { $pdf->logo($L, 28, 46); $x = $pdf->hasLogo() ? $L + 56 : $L; $pdf->text($x, 50, LAB_NAME, 19, true, $teal); $pdf->text($x, 64, LAB_ADDR, 8.5, false, $gray); $pdf->text($x, 75, LAB_PHONE, 8.5, false, $gray);
      $pdf->textRight($R, 48, 'L2L LABS REPORT', 11, true, $ink); $pdf->textRight($R, 62, $label, 9, false, $gray); $pdf->line($L, 90, $R, 90, $teal, 1.4); $y = 108; }
    else { $pdf->text($L, 34, LAB_NAME . ' - L2L labs report', 9, true, $teal); $pdf->textRight($R, 34, $label, 8.5, false, $gray); $pdf->line($L, 42, $R, 42, $teal, 0.8); $y = 60; }
  };
  $need = function ($h) use ($pdf, $head, &$y, $bottom) { if ($y + $h > $bottom) { $pdf->addPage(); $head(false); } };
  $title = function ($t) use ($pdf, $need, $ink, $L, &$y) { $need(40); $pdf->text($L, $y + 10, $t, 12, true, $ink); $y += 20; };
  $table = function ($cols, $rows) use ($pdf, $need, $ink, $gray, $band, $L, $R, &$y) {
    $need(40); $pdf->rect($L, $y, $R - $L, 17, $band);
    foreach ($cols as $c) { if ($c[2] === 'r') $pdf->textRight($L + $c[1], $y + 12, $c[0], 8.5, true, $gray); else $pdf->text($L + $c[1], $y + 12, $c[0], 8.5, true, $gray); }
    $y += 17;
    foreach ($rows as $r) { $need(18); $tot = !empty($r['_b']);
      foreach ($cols as $i => $c) { $v = (string)($r[$i] ?? ''); $col = $r['_c'][$i] ?? $ink; if ($c[2] === 'r') $pdf->textRight($L + $c[1], $y + 12, $v, 9, $tot, $col); else $pdf->text($L + $c[1], $y + 12, dailyTrunc($v, $c[3] ?? 250, 9, $tot), 9, $tot, $col); }
      $pdf->line($L, $y + 17, $R, $y + 17, [0.9, 0.93, 0.93], 0.5); $y += 17; }
    $y += 8;
  };
  $head(true);
  $tile = function ($i, $row, $t, $v, $sub, $col = null) use ($pdf, $ink, $gray, $pale, $L, $R, &$y) { $w = ($R - $L - 18) / 4; $x = $L + $i * ($w + 6); $yy = $y + $row * 58; $pdf->rect($x, $yy, $w, 52, $pale); $pdf->text($x + 8, $yy + 14, $t, 8.5, false, $gray); $pdf->text($x + 8, $yy + 33, $v, 15, true, $ink); $pdf->text($x + 8, $yy + 46, $sub, 8, false, $col ?: $gray); };
  $tile(0, 0, 'L2L billed', $rs($c['billed']), dailyPct($c['billed'], $p['billed']) . ' vs previous period', $c['billed'] >= $p['billed'] ? $grn : $red);
  $tile(1, 0, 'Collected', $rs($c['paid']), $c['billed'] ? round($c['paid'] * 100 / $c['billed']) . '% of billed' : '-');
  $tile(2, 0, 'Outstanding (all time)', $rs($c['due_all']), 'still to collect from labs', $c['due_all'] > 0 ? $red : $grn);
  $tile(3, 0, 'Orders', (string)$c['orders'], dailyPct($c['orders'], $p['orders']) . ' vs previous period');
  $tile(0, 1, 'Tests', (string)$c['tests'], $c['orders'] ? round($c['tests'] / $c['orders'], 1) . ' per order' : '-');
  $tile(1, 1, 'Labs that sent samples', (string)$c['labs'], 'of ' . $c['active_labs'] . ' active labs');
  $tile(2, 1, 'Average order', $rs($c['avg']), 'billed per order');
  $tile(3, 1, 'Rate benefit to labs', $rs($c['saving']), 'MRP minus L2L rate');
  $y += 124;
  $title('1. Lab-wise business');
  if (!$d['labs']) { $pdf->text($L, $y + 10, 'No L2L orders in this period.', 9, false, $gray); $y += 20; }
  else { $rows = []; foreach ($d['labs'] as $r) $rows[] = [$r['name'] . ($r['place'] ? ' (' . $r['place'] . ')' : ''), (string)$r['orders'], (string)$r['tests'], $rs($r['billed']), dailyPct($r['billed'], $r['prev_billed']), $rs($r['due_all']), '_c' => [4 => $r['billed'] < $r['prev_billed'] ? $red : $grn, 5 => $r['due_all'] > 0 ? $red : $ink]];
    $rows[] = ['Total', (string)$c['orders'], (string)$c['tests'], $rs($c['billed']), dailyPct($c['billed'], $p['billed']), $rs($c['due_all']), '_b' => 1];
    $table([['Lab', 6, 'l', 230], ['Orders', 280, 'r'], ['Tests', 322, 'r'], ['Billed', 392, 'r'], ['vs prev', 441, 'r'], ['Due (all)', 515, 'r']], $rows); }
  if ($d['dues']) { $title('2. Outstanding payments from labs'); $rows = []; foreach ($d['dues'] as $x) $rows[] = [$x['name'], $x['pay_mode'] ?: '-', $rs($x['due'])]; $table([['Lab', 6, 'l', 260], ['Pays', 380, 'r'], ['Amount due', 515, 'r']], $rows); }
  if ($d['top_tests']) { $title('3. Most ordered tests'); $rows = []; foreach ($d['top_tests'] as $x) $rows[] = [$x['name'], (string)$x['n'], $rs($x['rev'])]; $table([['Test', 6, 'l', 330], ['Count', 400, 'r'], ['Billed', 515, 'r']], $rows); }
  if ($d['dormant']) { $title('4. Active labs with no orders in this period'); $rows = []; foreach (array_slice($d['dormant'], 0, 40) as $x) $rows[] = [$x['name'] . ($x['place'] ? ' (' . $x['place'] . ')' : ''), $x['last'] ? gmdate('d M Y', (int)(($x['last'] + 19800000) / 1000)) : 'never', $x['phone']]; $table([['Lab', 6, 'l', 270], ['Last order', 390, 'r'], ['Phone', 515, 'r']], $rows); }
  if (count($d['days']) > 1) { $title('5. Day-wise L2L billing'); $rows = []; foreach ($d['days'] as $x) $rows[] = [gmdate('D, d M', strtotime($x['day'])), (string)$x['orders'], $rs($x['billed'])]; $table([['Day', 6, 'l', 200], ['Orders', 330, 'r'], ['Billed', 515, 'r']], $rows); }
  return $pdf->output(function ($pp, $n, $t) use ($L, $R, $gray) { $pp->line($L, MiniPdf::H - 36, $R, MiniPdf::H - 36, [0.85, 0.88, 0.88], 0.6); $pp->text($L, MiniPdf::H - 24, 'Confidential - automated management report', 8, false, $gray); $pp->textRight($R, MiniPdf::H - 24, 'Page ' . $n . ' of ' . $t, 8, false, $gray); });
}
function l2lWaSend($from, $to, $tz = 330) {
  $c = cfg(); $camp = crmSetting('l2l_wa_campaign', 'l2l_report_management'); $rcp = dailyWaList();
  if (!$rcp) throw bad('Add at least one WhatsApp number first (Reports, Daily email button).');
  if ($c['aisensy_key'] === '') throw new HttpErr(503, 'WhatsApp sending is not set up yet (aisensy_key in config.php).');
  $d = l2lBuild($from, $to, $tz); $label = l2lLabel($from, $to, $tz); $pdf = l2lPdf($d, $label);
  $fn = 'Trinetri-L2L-report-' . gmdate('Y-m-d', (int)(($from + $tz * 60000) / 1000)) . '_to_' . gmdate('Y-m-d', (int)(($to - 1 + $tz * 60000) / 1000)) . '.pdf'; file_put_contents(dailyPdfDir() . '/' . $fn, $pdf);
  $n = function ($v) { return number_format(round((float)$v)); }; $k = $d['cur']; $sent = 0; $err = '';
  foreach ($rcp as $r) {
    $payload = ['apiKey' => $c['aisensy_key'], 'campaignName' => $camp, 'destination' => '91' . $r['mobile'], 'userName' => $c['aisensy_name'],
      'templateParams' => [waText($r['name'], 40), $label, (string)$k['labs'], (string)$k['orders'], $n($k['billed']), $n($k['due_all'])], 'source' => 'trinetri-lab', 'media' => ['url' => dailyPdfLink($fn), 'filename' => $fn]];
    list($st, $res) = httpPost(rtrim($c['aisensy_base'], '/') . '/campaign/t1/api/v2', ['Content-Type: application/json'], json_encode($payload));
    if ($st >= 200 && $st < 300) $sent++; else { error_log('[trinetri-portal] aisensy l2l ' . $st . ' ' . substr($res, 0, 300)); $j = json_decode($res, true); $err = 'WhatsApp refused (' . $st . ')' . (is_array($j) && !empty($j['message']) ? ': ' . substr((string)$j['message'], 0, 160) : '') . '. Check that the campaign "' . $camp . '" exists and is live in AiSensy.'; }
  }
  return ['sent' => $sent, 'total' => count($rcp), 'error' => $err];
}
function l2lRoutes2($path, $m, $s) {
  need($s, 'office'); $tz = (int)($_GET['tz'] ?? 330);
  $rng = function ($b) { $from = (int)($b['from'] ?? 0); $to = (int)($b['to'] ?? 0); if ($to <= $from || $to - $from > 400 * 86400000) throw bad('Choose a range of up to one year.'); return [$from, $to]; };
  if ($path === '/staff/reports/l2l' && $m === 'GET') { list($f, $t) = $rng($_GET); $d = l2lBuild($f, $t, $tz); $d['label'] = l2lLabel($f, $t, $tz); $d['wa_campaign'] = crmSetting('l2l_wa_campaign', 'l2l_report_management'); $d['wa_to'] = array_map(function ($r) { return $r['name'] . ' ' . $r['mobile']; }, dailyWaList()); out($d); }
  if ($path === '/staff/reports/l2l/pdf' && $m === 'GET') { list($f, $t) = $rng($_GET); $pdf = l2lPdf(l2lBuild($f, $t, $tz), l2lLabel($f, $t, $tz)); header('Content-Type: application/pdf'); header('Content-Disposition: inline; filename="Trinetri-L2L-report.pdf"'); header('Content-Length: ' . strlen($pdf)); echo $pdf; exit; }
  if ($path === '/staff/reports/l2l/send' && $m === 'POST') {
    $b = body(); list($f, $t) = $rng($b); $camp = preg_replace('/[^A-Za-z0-9_.-]/', '', (string)($b['campaign'] ?? '')); if ($camp !== '') crmSet('l2l_wa_campaign', $camp);
    $r = l2lWaSend($f, $t, $tz); out(['ok' => $r['sent'] > 0 && $r['error'] === '', 'sent' => $r['sent'], 'total' => $r['total'], 'error' => $r['error']]);
  }
}
function l2lReportRoutes($path, $m, $s) {
  if (strpos($path, '/staff/reports/l2l') !== 0) return;
  try { l2lRoutes2($path, $m, $s); }
  catch (HttpErr $e) { throw $e; }
  catch (Throwable $e) { error_log('[trinetri-portal] l2l report: ' . $e); throw new HttpErr(500, 'L2L report problem: ' . $e->getMessage() . ' (' . basename($e->getFile()) . ' line ' . $e->getLine() . ')'); }
}
