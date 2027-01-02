<?php
/* Daily email: revenue, department-wise tests and referring-doctor sharing. Sent by cron (cron-daily.php) or on demand from Reports. */
require_once __DIR__ . '/crm.php';
require_once __DIR__ . '/deptreport.php';
require_once __DIR__ . '/refdoc.php';
require_once __DIR__ . '/pdf.php';
require_once __DIR__ . '/otp.php';

function dailyEmails() { return array_values(array_filter(array_map('trim', preg_split('/[,;\s]+/', crmSetting('daily_email_to', ''))), function ($e) { return filter_var($e, FILTER_VALIDATE_EMAIL); })); }
function dailyOn() { return crmSetting('daily_email_on', '0') === '1'; }
function dailyDayStart($ms, $tz) { return (int)(floor(($ms + $tz * 60000) / 86400000) * 86400000 - $tz * 60000); }
function dailyRs($n) { $n = (float)$n; return ($n < 0 ? '-' : '') . "\u{20B9}" . number_format(abs(round($n))); }
function dailyPct($cur, $prev) { if ($prev <= 0) return $cur > 0 ? 'new' : '-'; $g = round(($cur - $prev) * 100 / $prev); return ($g >= 0 ? '+' : '') . $g . '%'; }
function dailyTone($cur, $prev) { return $cur >= $prev ? '#008a17' : '#ec4647'; }

function dailyOrdersSum($from, $to) {
  $r = one('SELECT COUNT(*) AS n, COALESCE(SUM(amount),0) AS a, COALESCE(SUM(paid),0) AS p, COALESCE(SUM(discount),0) AS d FROM orders WHERE created>=? AND created<?', [$from, $to]);
  $home = one("SELECT COUNT(*) AS n FROM orders WHERE created>=? AND created<? AND kind='home'", [$from, $to]);
  $modes = []; foreach (all('SELECT pay_mode, COALESCE(SUM(paid),0) AS p FROM orders WHERE created>=? AND created<? AND paid>0 GROUP BY pay_mode', [$from, $to]) as $m) $modes[$m['pay_mode'] ?: 'other'] = (int)$m['p'];
  return ['orders' => (int)$r['n'], 'billed' => (int)$r['a'], 'paid' => (int)$r['p'], 'discount' => (int)$r['d'], 'due' => max(0, (int)$r['a'] - (int)$r['p']), 'home' => (int)$home['n'], 'modes' => $modes];
}

/* all numbers for one day */
function dailyBuild($from, $to, $tz) {
  $len = $to - $from; $cur = dailyOrdersSum($from, $to); $prev = dailyOrdersSum($from - $len, $from); $wk = dailyOrdersSum($from - 7 * $len, $to - 7 * $len);
  $ms = dailyDayStart($from, $tz); $mDay = (int)gmdate('j', (int)(($from + $tz * 60000) / 1000));
  $mStart = $from - ($mDay - 1) * 86400000; $mtd = dailyOrdersSum($mStart, $to);
  $pmStart = (int)(strtotime(gmdate('Y-m-01', (int)(($mStart + $tz * 60000) / 1000)) . ' -1 month UTC') * 1000 - $tz * 60000);
  $pmtd = dailyOrdersSum($pmStart, $pmStart + ($to - $mStart));
  $D = deptCollect($from, $to, $tz); $P = deptCollect($from - $len, $from, $tz); $dep = []; $tT = 0; $tR = 0;
  foreach ($D as $d) { $tT += $d['tests']; $tR += $d['revenue']; }
  foreach ($D as $nm => $d) { $p = $P[$nm] ?? null; $dep[] = ['name' => $nm, 'tests' => $d['tests'], 'revenue' => $d['revenue'], 'share' => $tR ? round($d['revenue'] * 100 / $tR) : 0, 'prev_tests' => $p ? $p['tests'] : 0, 'prev_revenue' => $p ? $p['revenue'] : 0, 'out' => $d['out_tests'], 'pending' => $d['pending'], 'list' => (function ($t) { $t = array_values($t); usort($t, function ($a, $b) { return $b['n'] <=> $a['n'] ?: $b['rev'] <=> $a['rev']; }); return $t; })($d['top'])]; }
  usort($dep, function ($a, $b) { return $b['revenue'] <=> $a['revenue']; });
  $pT = 0; $pR = 0; foreach ($P as $d) { $pT += $d['tests']; $pR += $d['revenue']; }
  $R = refDocBuild($tz, $from, $to); $docs = [];
  foreach ($R['doctors'] as $x) if ($x['range']['orders'] > 0) $docs[] = ['name' => $x['name'], 'orders' => $x['range']['orders'], 'billed' => $x['range']['billed'], 'share' => $x['range']['share'], 'family' => $x['fam']['orders'], 'pct' => $x['pct'], 'type' => $x['type'], 'payable' => $x['payable']];
  usort($docs, function ($a, $b) { return $b['billed'] <=> $a['billed']; });
  $types = []; foreach (all('SELECT order_type, COUNT(*) AS n, COALESCE(SUM(amount),0) AS a FROM orders WHERE created>=? AND created<? GROUP BY order_type', [$from, $to]) as $t) $types[] = ['type' => $t['order_type'] ?: 'Not set', 'orders' => (int)$t['n'], 'billed' => (int)$t['a']];
  usort($types, function ($a, $b) { return $b['billed'] <=> $a['billed']; }); $l2l = 0; foreach ($types as $t) if ($t['type'] === 'L2L') $l2l = $t['billed'];
  $open = one("SELECT COUNT(*) AS n FROM orders WHERE res_status IS NULL OR res_status<>'approved'"); 
  return ['from' => $from, 'to' => $to, 'tz' => $tz, 'cur' => $cur, 'prev' => $prev, 'week' => $wk, 'mtd' => $mtd, 'pmtd' => $pmtd, 'dept' => $dep, 'dept_totals' => ['tests' => $tT, 'revenue' => $tR, 'prev_tests' => $pT, 'prev_revenue' => $pR],
    'docs' => $docs, 'ref' => $R['range']['referred'], 'self_orders' => $R['range']['self_orders'], 'self_billed' => $R['range']['self_billed'], 'all_orders' => $R['range']['all_orders'], 'mix' => $R['mix'], 'month' => $R['periods']['month'], 'lmonth' => $R['periods']['lmonth'], 'payable' => $R['payable'], 'open_reports' => (int)$open['n'], 'types' => $types, 'l2l' => $l2l];
}

function dailyHtml($d, $label) {
  $c = $d['cur']; $e = function ($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); };
  $th = 'padding:7px 8px;text-align:left;font-size:12px;color:#5b6572;border-bottom:1px solid #dfe4ea;font-weight:600'; $td = 'padding:7px 8px;font-size:13px;border-bottom:1px solid #eef1f4;color:#1c2430';
  $tile = function ($t, $v, $sub, $col = '#5b6572') use ($e) { return '<td style="width:25%;padding:6px"><div style="background:#f5f8fb;border-radius:8px;padding:12px"><div style="font-size:12px;color:#5b6572">' . $e($t) . '</div><div style="font-size:22px;font-weight:700;color:#1c2430;margin:2px 0">' . $e($v) . '</div><div style="font-size:12px;color:' . $col . '">' . $e($sub) . '</div></div></td>'; };
  $h = '<div style="font-family:Arial,Helvetica,sans-serif;max-width:720px;margin:auto;color:#1c2430"><div style="background:#257de0;color:#fff;padding:16px 20px;border-radius:10px 10px 0 0"><div style="font-size:18px;font-weight:700">Trinetri Diagnostics - daily report</div><div style="font-size:13px;opacity:.9">' . $e($label) . '</div></div><div style="border:1px solid #dfe4ea;border-top:0;padding:14px;border-radius:0 0 10px 10px">';
  /* 1 revenue */
  $h .= '<h3 style="margin:6px 6px 4px;font-size:15px">1. Revenue</h3><table width="100%" cellspacing="0" cellpadding="0"><tr>'
    . $tile('Billed', dailyRs($c['billed']), dailyPct($c['billed'], $d['prev']['billed']) . ' vs previous day', dailyTone($c['billed'], $d['prev']['billed']))
    . $tile('Collected', dailyRs($c['paid']), $c['billed'] ? round($c['paid'] * 100 / $c['billed']) . '% of billed' : '-')
    . $tile('Balance due', dailyRs($c['due']), 'on today\'s orders', $c['due'] > 0 ? '#ec4647' : '#008a17')
    . $tile('Orders', (string)$c['orders'], $c['home'] . ' home collection, ' . ($c['orders'] - $c['home']) . ' lab') . '</tr></table>';
  $h .= '<table width="100%" cellspacing="0" cellpadding="0" style="margin-top:6px"><tr><th style="' . $th . '"></th><th style="' . $th . ';text-align:right">Orders</th><th style="' . $th . ';text-align:right">Billed</th><th style="' . $th . ';text-align:right">Change</th></tr>';
  foreach ([['This day', $c, null], ['Previous day', $d['prev'], $c['billed']], ['Same day last week', $d['week'], $c['billed']], ['Month to date', $d['mtd'], null], ['Last month, same days', $d['pmtd'], $d['mtd']['billed']]] as $r) {
    $chg = $r[2] === null ? '' : dailyPct($r[2], $r[1]['billed']); $h .= '<tr><td style="' . $td . '">' . $e($r[0]) . '</td><td style="' . $td . ';text-align:right">' . $r[1]['orders'] . '</td><td style="' . $td . ';text-align:right">' . dailyRs($r[1]['billed']) . '</td><td style="' . $td . ';text-align:right;color:' . ($r[2] === null ? '#5b6572' : dailyTone($r[2], $r[1]['billed'])) . '">' . $e($chg) . '</td></tr>';
  }
  $h .= '</table>';
  if ($c['modes']) { $h .= '<div style="margin:8px 6px;font-size:13px;color:#5b6572">Collected by mode: '; $p = []; foreach ($c['modes'] as $k => $v) $p[] = $e(ucfirst($k)) . ' ' . dailyRs($v); $h .= implode(' &middot; ', $p); if ($c['discount']) $h .= ' &middot; Discount given ' . dailyRs($c['discount']); $h .= '</div>'; }
  if ($d['types']) { $p = []; foreach ($d['types'] as $x) $p[] = $e($x['type']) . ' ' . $x['orders'] . ' (' . dailyRs($x['billed']) . ')'; $h .= '<div style="margin:0 6px 8px;font-size:13px;color:#5b6572">By order type: ' . implode(' &middot; ', $p) . '</div>'; }
  /* 2 departments */
  $t = $d['dept_totals']; $mx = 0; foreach ($d['dept'] as $x) $mx = max($mx, $x['revenue']);
  $h .= '<h3 style="margin:18px 6px 4px;font-size:15px">2. Department-wise tests</h3><div style="margin:0 6px 6px;font-size:13px;color:#5b6572">' . $t['tests'] . ' tests, ' . dailyRs($t['revenue']) . ' at list price (' . $e(dailyPct($t['tests'], $t['prev_tests'])) . ' tests vs previous day). Pending = not yet reported.</div>';
  if (!$d['dept']) $h .= '<div style="margin:6px;font-size:13px;color:#5b6572">No tests booked in this period.</div>';
  else {
    $h .= '<table width="100%" cellspacing="0" cellpadding="0"><tr><th style="' . $th . '">Department</th><th style="' . $th . ';text-align:right">Tests</th><th style="' . $th . ';text-align:right">Revenue</th><th style="' . $th . ';width:22%"></th><th style="' . $th . ';text-align:right">vs prev</th><th style="' . $th . ';text-align:right">Outlab</th><th style="' . $th . ';text-align:right">Pending</th></tr>';
    foreach ($d['dept'] as $x) { $w = $mx ? max(2, round($x['revenue'] * 100 / $mx)) : 0;
      $h .= '<tr><td style="' . $td . '">' . $e($x['name']) . '</td><td style="' . $td . ';text-align:right">' . $x['tests'] . '</td><td style="' . $td . ';text-align:right">' . dailyRs($x['revenue']) . '</td><td style="' . $td . '"><div style="background:#257de0;height:8px;border-radius:4px;width:' . $w . '%"></div></td><td style="' . $td . ';text-align:right;color:' . dailyTone($x['revenue'], $x['prev_revenue']) . '">' . $e(dailyPct($x['revenue'], $x['prev_revenue'])) . '</td><td style="' . $td . ';text-align:right">' . $x['out'] . '</td><td style="' . $td . ';text-align:right">' . $x['pending'] . '</td></tr>'; }
    $h .= '</table>';
  }
  /* 2b complete list of tests done, grouped by department */
  if ($d['dept']) {
    $h .= '<h3 style="margin:18px 6px 4px;font-size:15px">Tests done - complete list</h3>';
    foreach ($d['dept'] as $x) {
      $h .= '<table width="100%" cellspacing="0" cellpadding="0" style="margin-top:8px"><tr><th colspan="3" style="padding:7px 8px;text-align:left;font-size:13px;background:#eaf2fc;color:#1c2430">' . $e($x['name']) . ' <span style="font-weight:400;color:#5b6572">- ' . $x['tests'] . ' tests, ' . dailyRs($x['revenue']) . '</span></th></tr>';
      foreach ($x['list'] as $t) $h .= '<tr><td style="' . $td . '">' . $e($t['name']) . '</td><td style="' . $td . ';text-align:right;width:12%">x ' . $t['n'] . '</td><td style="' . $td . ';text-align:right;width:20%">' . dailyRs($t['rev']) . '</td></tr>';
      $h .= '</table>';
    }
  }
  /* 3 doctors */
  $r = $d['ref']; $mix = $d['mix'];
  $h .= '<h3 style="margin:18px 6px 4px;font-size:15px">3. Referring doctors and sharing</h3><table width="100%" cellspacing="0" cellpadding="0"><tr>'
    . $tile('Doctors who referred', (string)count($d['docs']), $r['orders'] . ' of ' . $d['all_orders'] . ' orders')
    . $tile('Referred revenue', dailyRs($r['billed']), $d['all_orders'] ? round($r['orders'] * 100 / max(1, $d['all_orders'])) . '% of orders referred' : '-')
    . $tile('Doctor share, this day', dailyRs($r['share']), 'family orders are adjusted')
    . $tile('Payable to doctors', dailyRs($d['payable']['due']), 'all time, after payments', $d['payable']['due'] > 0 ? '#f47230' : '#008a17') . '</tr></table>';
  $h .= '<div style="margin:6px;font-size:13px;color:#5b6572">Order mix: TDC ' . $mix['tdc']['orders'] . ' (' . dailyRs($mix['tdc']['billed']) . ') &middot; Doctor family ' . $mix['family']['orders'] . ' (' . dailyRs($mix['family']['billed']) . ') &middot; Self / walk-in ' . $mix['self']['orders'] . ' (' . dailyRs($mix['self']['billed']) . ')</div>';
  if ($d['docs']) {
    $h .= '<table width="100%" cellspacing="0" cellpadding="0"><tr><th style="' . $th . '">Doctor</th><th style="' . $th . ';text-align:right">Orders</th><th style="' . $th . ';text-align:right">Billed</th><th style="' . $th . ';text-align:right">Share</th><th style="' . $th . ';text-align:right">Payable now</th></tr>';
    foreach ($d['docs'] as $x) $h .= '<tr><td style="' . $td . '">' . $e($x['name']) . ($x['family'] ? ' <span style="font-size:11px;color:#6a4ce2">(' . $x['family'] . ' family)</span>' : '') . '<div style="font-size:11px;color:#5b6572">' . ($x['type'] === 'fixed' ? dailyRs($x['pct']) . ' per order' : rtrim(rtrim(number_format($x['pct'], 1), '0'), '.') . '% share') . '</div></td><td style="' . $td . ';text-align:right">' . $x['orders'] . '</td><td style="' . $td . ';text-align:right">' . dailyRs($x['billed']) . '</td><td style="' . $td . ';text-align:right;color:' . ($x['share'] < 0 ? '#ec4647' : '#1c2430') . '">' . dailyRs($x['share']) . '</td><td style="' . $td . ';text-align:right">' . dailyRs($x['payable']) . '</td></tr>';
    $h .= '<tr><td style="' . $td . ';font-weight:700">Total</td><td style="' . $td . ';text-align:right;font-weight:700">' . $r['orders'] . '</td><td style="' . $td . ';text-align:right;font-weight:700">' . dailyRs($r['billed']) . '</td><td style="' . $td . ';text-align:right;font-weight:700">' . dailyRs($r['share']) . '</td><td style="' . $td . '"></td></tr></table>';
  } else $h .= '<div style="margin:6px;font-size:13px;color:#5b6572">No doctor-referred orders in this period.</div>';
  $m = $d['month']; $lm = $d['lmonth'];
  $h .= '<div style="margin:8px 6px;font-size:13px;color:#5b6572">This month so far: ' . $m['orders'] . ' referred orders, ' . dailyRs($m['billed']) . ' billed, doctor share ' . dailyRs($m['share']) . ' (last month in full: ' . $lm['orders'] . ' orders, ' . dailyRs($lm['billed']) . ', share ' . dailyRs($lm['share']) . ').</div>';
  $h .= '<div style="margin:14px 6px 0;font-size:12px;color:#5b6572;border-top:1px solid #eef1f4;padding-top:8px">' . $d['open_reports'] . ' orders still waiting for an approved report. Open the lab console, Reports, for the full analysis. Sent automatically by Trinetri Diagnostics.</div></div></div>';
  return $h;
}

function dailySendMail($to, $subject, $html) {
  $from = cfg()['report_email_from'] ?? ''; if ($from === '') $from = 'reports@' . preg_replace('#^www\.#', '', (string)parse_url(cfg()['public_url'], PHP_URL_HOST));
  $dump = getenv('PORTAL_MAIL_DUMP'); if ($dump) { file_put_contents($dump, "TO: " . implode(',', $to) . "\nSUBJECT: $subject\n\n$html\n", FILE_APPEND); return true; }
  $hd = "MIME-Version: 1.0\r\nContent-Type: text/html; charset=UTF-8\r\nFrom: Trinetri Diagnostics <$from>\r\nReply-To: $from\r\n"; $ok = true;
  foreach ($to as $a) if (!@mail($a, '=?UTF-8?B?' . base64_encode($subject) . '?=', $html, $hd, '-f' . $from)) $ok = false;
  return $ok;
}
/* $mode: 'today' (day so far) or 'yesterday' */
function dailySend($mode = 'today', $tz = 330) {
  $to = dailyEmails(); if (!$to) throw bad('Add at least one email address first.');
  $now = nowms(); $s = dailyDayStart($now, $tz); if ($mode === 'yesterday') { $from = $s - 86400000; $end = $s; } else { $from = $s; $end = $s + 86400000; }
  $d = dailyBuild($from, $end, $tz); $day = gmdate('l, j F Y', (int)(($from + $tz * 60000) / 1000));
  $subject = 'Trinetri daily report - ' . gmdate('j M Y', (int)(($from + $tz * 60000) / 1000)) . ' - ' . dailyRs($d['cur']['billed']) . ' billed, ' . $d['dept_totals']['tests'] . ' tests';
  $ok = dailySendMail($to, $subject, dailyHtml($d, $day . ($mode === 'today' ? ' (till ' . gmdate('g:i a', (int)(($now + $tz * 60000) / 1000)) . ')' : '')));
  crmSet('daily_email_last', gmdate('Y-m-d H:i', (int)(($now + $tz * 60000) / 1000)) . ($ok ? ' sent' : ' FAILED'));
  return $ok;
}

function dailyRoutes($path, $m, $s) {
  if (strpos($path, '/staff/reports/daily-email') !== 0) return;
  try { dailyRoutes2($path, $m, $s); }
  catch (HttpErr $e) { throw $e; }
  catch (Throwable $e) { error_log('[trinetri-portal] daily email: ' . $e); throw new HttpErr(500, 'Daily email problem: ' . $e->getMessage() . ' (' . basename($e->getFile()) . ' line ' . $e->getLine() . ')'); }
}
function dailyRoutes2($path, $m, $s) {
  if ($path === '/staff/reports/daily-email' && $m === 'GET') { need($s, 'office'); out(['to' => crmSetting('daily_email_to', ''), 'on' => dailyOn(), 'last' => crmSetting('daily_email_last', ''), 'from' => cfg()['report_email_from'] ?? '', 'wa_to' => str_replace(';', "\n", crmSetting('daily_wa_to', '')), 'wa_on' => dailyWaOn(), 'wa_campaign' => crmSetting('daily_wa_campaign', 'daily_report_management'), 'wa_last' => crmSetting('daily_wa_last', '')]); }
  if ($path === '/staff/reports/daily-email' && $m === 'POST') {
    need($s, 'office'); $b = body(); $list = trim((string)($b['to'] ?? ''));
    $ok = array_values(array_filter(array_map('trim', preg_split('/[,;\s]+/', $list)), function ($x) { return $x !== ''; }));
    foreach ($ok as $a) if (!filter_var($a, FILTER_VALIDATE_EMAIL)) throw bad('"' . $a . '" is not a valid email address.');
    $str = implode(', ', $ok); if (strlen($str) > 190) throw bad('Too many addresses. Keep it to a few.');
    crmSet('daily_email_to', $str); crmSet('daily_email_on', !empty($b['on']) && $ok ? '1' : '0');
    if (array_key_exists('wa_to', $b)) {
      $lines = []; foreach (preg_split('/[;\n]+/', (string)$b['wa_to']) as $ln) { $ln = trim($ln); if ($ln === '') continue; $p = preg_split('/[:,]/', $ln, 2); $mob = substr(preg_replace('/\D/', '', (string)end($p)), -10); if (!preg_match('/^[6-9]\d{9}$/', $mob)) throw bad('"' . $ln . '" does not have a valid 10-digit mobile number.'); $nm = count($p) > 1 ? trim(preg_replace('/[;:,]/', ' ', $p[0])) : ''; $lines[] = ($nm !== '' ? $nm . ':' : '') . $mob; }
      $ws = implode(';', $lines); if (strlen($ws) > 190) throw bad('Too many WhatsApp numbers. Keep it to about 6.');
      $camp = preg_replace('/[^A-Za-z0-9_.-]/', '', (string)($b['wa_campaign'] ?? '')); if ($camp === '') $camp = 'daily_report_management';
      crmSet('daily_wa_to', $ws); crmSet('daily_wa_campaign', $camp); crmSet('daily_wa_on', !empty($b['wa_on']) && $lines ? '1' : '0');
    }
    out(['to' => $str, 'on' => dailyOn()]);
  }
  if ($path === '/staff/reports/daily-email/send' && $m === 'POST' && (body()['channel'] ?? '') === 'wa') { need($s, 'office'); $b = body(); $r = dailySendWa(($b['when'] ?? '') === 'yesterday' ? 'yesterday' : 'today'); out(['ok' => $r['sent'] > 0 && $r['error'] === '', 'sent' => $r['sent'], 'total' => $r['total'], 'error' => $r['error']]); }
  if ($path === '/staff/reports/daily-email/send' && $m === 'POST') { need($s, 'office'); $b = body(); $ok = dailySend(($b['when'] ?? '') === 'yesterday' ? 'yesterday' : 'today'); out(['ok' => $ok, 'sent_to' => dailyEmails(), 'error' => $ok ? '' : 'The server could not send the email. Check the From address in config.php or ask BigRock support to enable mail().']); }
}

/* ---------- PDF + WhatsApp ---------- */
function dailyTrunc($t, $w, $size, $bold = false) { $t = (string)$t; if (MiniPdf::width($t, $size, $bold) <= $w) return $t; while ($t !== '' && MiniPdf::width($t . '...', $size, $bold) > $w) $t = mb_substr($t, 0, -1); return $t . '...'; }
function dailyPdf($d, $label) {
  $teal = [0.247, 0.482, 0.510]; $ink = [0.1, 0.15, 0.16]; $gray = [0.4, 0.45, 0.46]; $red = [0.74, 0.12, 0.1]; $grn = [0.0, 0.54, 0.09]; $band = [0.91, 0.95, 0.96]; $pale = [0.95, 0.97, 0.97];
  $L = 40; $R = MiniPdf::W - 40; $bottom = MiniPdf::H - 56; $pdf = new MiniPdf(__DIR__ . '/logo.jpg'); $y = 0; $c = $d['cur'];
  $rs = function ($n) { return str_replace("\u{20B9}", 'Rs.', dailyRs($n)); };
  $head = function ($first) use ($pdf, $teal, $gray, $ink, $L, $R, $label, &$y) {
    if ($first) { $pdf->logo($L, 28, 46); $x = $pdf->hasLogo() ? $L + 56 : $L; $pdf->text($x, 50, LAB_NAME, 19, true, $teal); $pdf->text($x, 64, LAB_ADDR, 8.5, false, $gray); $pdf->text($x, 75, LAB_PHONE, 8.5, false, $gray);
      $pdf->textRight($R, 48, 'DAILY MANAGEMENT REPORT', 11, true, $ink); $pdf->textRight($R, 62, $label, 9, false, $gray); $pdf->line($L, 90, $R, 90, $teal, 1.4); $y = 108; }
    else { $pdf->text($L, 34, LAB_NAME . ' - daily management report', 9, true, $teal); $pdf->textRight($R, 34, $label, 8.5, false, $gray); $pdf->line($L, 42, $R, 42, $teal, 0.8); $y = 60; }
  };
  $need = function ($h) use ($pdf, $head, &$y, $bottom) { if ($y + $h > $bottom) { $pdf->addPage(); $head(false); } };
  $title = function ($t) use ($pdf, $need, $ink, $L, &$y) { $need(40); $pdf->text($L, $y + 10, $t, 12, true, $ink); $y += 20; };
  $table = function ($cols, $rows, $bold = false) use ($pdf, $need, $ink, $gray, $band, $L, $R, &$y) {   /* cols: [title, x offset, align (l|r), width] */
    $need(40); $pdf->rect($L, $y, $R - $L, 17, $band);
    foreach ($cols as $c) { if ($c[2] === 'r') $pdf->textRight($L + $c[1], $y + 12, $c[0], 8.5, true, $gray); else $pdf->text($L + $c[1], $y + 12, $c[0], 8.5, true, $gray); }
    $y += 17;
    foreach ($rows as $r) { $need(18); $tot = !empty($r['_b']);
      foreach ($cols as $i => $c) { $v = (string)($r[$i] ?? ''); $col = $r['_c'][$i] ?? $ink; if ($c[2] === 'r') $pdf->textRight($L + $c[1], $y + 12, $v, 9, $tot, $col); else $pdf->text($L + $c[1], $y + 12, dailyTrunc($v, $c[3] ?? 250, 9, $tot), 9, $tot, $col); }
      $pdf->line($L, $y + 17, $R, $y + 17, [0.9, 0.93, 0.93], 0.5); $y += 17; }
    $y += 8;
  };
  $head(true);
  /* KPI tiles */
  $tile = function ($i, $row, $t, $v, $sub, $col = null) use ($pdf, $ink, $gray, $pale, $L, $R, $y) { $w = ($R - $L - 18) / 4; $x = $L + $i * ($w + 6); $yy = $y + $row * 58; $pdf->rect($x, $yy, $w, 52, $pale); $pdf->text($x + 8, $yy + 14, $t, 8.5, false, $gray); $pdf->text($x + 8, $yy + 33, $v, 15, true, $ink); $pdf->text($x + 8, $yy + 46, $sub, 8, false, $col ?: $gray); };
  $tile(0, 0, 'Billed', $rs($c['billed']), dailyPct($c['billed'], $d['prev']['billed']) . ' vs previous day', dailyTone($c['billed'], $d['prev']['billed']) === '#008a17' ? $grn : $red);
  $tile(1, 0, 'Collected', $rs($c['paid']), $c['billed'] ? round($c['paid'] * 100 / $c['billed']) . '% of billed' : '-');
  $tile(2, 0, 'Balance due', $rs($c['due']), 'on these orders', $c['due'] > 0 ? $red : $grn);
  $tile(3, 0, 'Orders', (string)$c['orders'], $c['home'] . ' home, ' . ($c['orders'] - $c['home']) . ' lab');
  $tile(0, 1, 'Tests done', (string)$d['dept_totals']['tests'], dailyPct($d['dept_totals']['tests'], $d['dept_totals']['prev_tests']) . ' vs previous day');
  $tile(1, 1, 'Doctor share', $rs($d['ref']['share']), count($d['docs']) . ' doctors referred');
  $tile(2, 1, 'L2L billed', $rs($d['l2l']), 'order type L2L');
  $tile(3, 1, 'Payable to doctors', $rs($d['payable']['due']), 'all time, after payments');
  $y += 124;
  $title('1. Revenue');
  $rows = []; foreach ([['This day', $c, null], ['Previous day', $d['prev'], $c['billed']], ['Same day last week', $d['week'], $c['billed']], ['Month to date', $d['mtd'], null], ['Last month, same days', $d['pmtd'], $d['mtd']['billed']]] as $r) {
    $g = $r[2] === null ? '' : dailyPct($r[2], $r[1]['billed']); $rows[] = [$r[0], (string)$r[1]['orders'], $rs($r[1]['billed']), $g, '_c' => [3 => ($r[2] !== null && $r[2] < $r[1]['billed']) ? $red : $grn]]; }
  $table([['', 6, 'l', 200], ['Orders', 280, 'r'], ['Billed', 390, 'r'], ['Change', 480, 'r']], $rows);
  $m = []; foreach ($c['modes'] as $k => $v) $m[] = ucfirst($k) . ' ' . $rs($v); if ($c['discount']) $m[] = 'Discount given ' . $rs($c['discount']);
  if ($m) { $pdf->text($L, $y + 8, 'Collected by: ' . implode('   |   ', $m), 8.5, false, $gray); $y += 16; }
  if ($d['types']) { $rows = []; foreach ($d['types'] as $x) $rows[] = [$x['type'], (string)$x['orders'], $rs($x['billed'])]; $title('Order type'); $table([['Type', 6, 'l', 200], ['Orders', 280, 'r'], ['Billed', 390, 'r']], $rows); }
  $title('2. Department-wise tests');
  $rows = []; foreach ($d['dept'] as $x) $rows[] = [$x['name'], (string)$x['tests'], $rs($x['revenue']), $x['share'] . '%', dailyPct($x['revenue'], $x['prev_revenue']), (string)$x['out'], (string)$x['pending'], '_c' => [4 => $x['revenue'] < $x['prev_revenue'] ? $red : $grn]];
  $t = $d['dept_totals']; $rows[] = ['Total', (string)$t['tests'], $rs($t['revenue']), '', dailyPct($t['revenue'], $t['prev_revenue']), '', '', '_b' => 1];
  if (!$d['dept']) { $pdf->text($L, $y + 10, 'No tests booked in this period.', 9, false, $gray); $y += 20; }
  else $table([['Department', 6, 'l', 190], ['Tests', 250, 'r'], ['Revenue', 330, 'r'], ['Share', 365, 'r'], ['vs prev', 415, 'r'], ['Outlab', 462, 'r'], ['Pending', 515, 'r']], $rows);
  if ($d['dept']) {
    $title('3. Tests done - complete list');
    foreach ($d['dept'] as $x) { $need(52); $pdf->rect($L, $y, $R - $L, 17, $band); $pdf->text($L + 6, $y + 12, $x['name'], 9.5, true, $ink); $pdf->textRight($R - 6, $y + 12, $x['tests'] . ' tests, ' . $rs($x['revenue']), 8.5, false, $gray); $y += 17;
      foreach ($x['list'] as $tt) { $need(16); $pdf->text($L + 8, $y + 11, dailyTrunc($tt['name'], 340, 9), 9, false, $ink); $pdf->textRight($L + 400, $y + 11, 'x ' . $tt['n'], 9, false, $ink); $pdf->textRight($R - 6, $y + 11, $rs($tt['rev']), 9, false, $ink); $pdf->line($L, $y + 15, $R, $y + 15, [0.92, 0.94, 0.94], 0.4); $y += 15; }
      $y += 6; }
  }
  $title('4. Referring doctors and sharing');
  $mix = $d['mix']; $pdf->text($L, $y + 8, 'Order mix:  TDC ' . $mix['tdc']['orders'] . ' (' . $rs($mix['tdc']['billed']) . ')   |   Doctor family ' . $mix['family']['orders'] . ' (' . $rs($mix['family']['billed']) . ')   |   Self / walk-in ' . $mix['self']['orders'] . ' (' . $rs($mix['self']['billed']) . ')', 8.5, false, $gray); $y += 18;
  if ($d['docs']) {
    $rows = []; foreach ($d['docs'] as $x) $rows[] = [$x['name'] . ($x['family'] ? ' (' . $x['family'] . ' family)' : ''), (string)$x['orders'], $rs($x['billed']), $rs($x['share']), $rs($x['payable']), '_c' => [3 => $x['share'] < 0 ? $red : $ink]];
    $r = $d['ref']; $rows[] = ['Total', (string)$r['orders'], $rs($r['billed']), $rs($r['share']), '', '_b' => 1];
    $table([['Doctor', 6, 'l', 220], ['Orders', 290, 'r'], ['Billed', 370, 'r'], ['Share', 440, 'r'], ['Payable now', 515, 'r']], $rows);
  } else { $pdf->text($L, $y + 10, 'No doctor-referred orders in this period.', 9, false, $gray); $y += 20; }
  $mm = $d['month']; $lm = $d['lmonth'];
  $need(30); $pdf->text($L, $y + 10, 'This month so far: ' . $mm['orders'] . ' referred orders, ' . $rs($mm['billed']) . ' billed, doctor share ' . $rs($mm['share']) . '.  Last month in full: ' . $lm['orders'] . ' orders, ' . $rs($lm['billed']) . ', share ' . $rs($lm['share']) . '.', 8.5, false, $gray); $y += 18;
  $pdf->text($L, $y + 10, $d['open_reports'] . ' orders are still waiting for an approved report.', 8.5, false, $gray);
  /* L2L labs: the full partner-lab insights go in this same PDF */
  require_once __DIR__ . '/l2lreport.php';
  $pdf->addPage(); $head(false); $pdf->text($L, $y + 14, 'L2L LABS - PARTNER LAB INSIGHTS', 14, true, $teal); $pdf->line($L, $y + 22, $R, $y + 22, $teal, 1); $y += 36;
  l2lPdfBody(l2lBuild($d['from'], $d['to'], $d['tz']), $pdf, $need, $title, $table, $rs, $y);
  return $pdf->output(function ($p, $n, $t) use ($L, $R, $gray) { $p->line($L, MiniPdf::H - 36, $R, MiniPdf::H - 36, [0.85, 0.88, 0.88], 0.6); $p->text($L, MiniPdf::H - 24, 'Confidential - automated management report', 8, false, $gray); $p->textRight($R, MiniPdf::H - 24, 'Page ' . $n . ' of ' . $t, 8, false, $gray); });
}
function dailyPdfDir() { $d = cfg()['storage_dir'] . '/daily'; if (!is_dir($d)) @mkdir($d, 0755, true); return $d; }
function dailyPdfLink($file) {
  $e = nowms() + 7 * 86400000; $sg = b64u(hash_hmac('sha256', 'daily|' . $file . '|' . $e, secret(), true));
  return rtrim(cfg()['public_url'], '/') . '/portal-api/public/daily/' . rawurlencode($file) . '?e=' . $e . '&s=' . $sg;
}
function dailyWaList() {
  $out = []; foreach (preg_split('/[;\n]+/', crmSetting('daily_wa_to', '')) as $ln) { $ln = trim($ln); if ($ln === '') continue; $p = preg_split('/[:,]/', $ln, 2); $mob = substr(preg_replace('/\D/', '', (string)end($p)), -10); $nm = count($p) > 1 ? trim($p[0]) : 'Sir'; if (preg_match('/^[6-9]\d{9}$/', $mob)) $out[] = ['name' => $nm !== '' ? $nm : 'Sir', 'mobile' => $mob]; }
  return $out;
}
function dailyWaOn() { return crmSetting('daily_wa_on', '0') === '1'; }
/* the management template: {{1}} name, {{2}} date, {{3}} payment collected, {{4}} tests done, {{5}} doctor share, {{6}} L2L; the PDF is the header file */
function dailySendWa($mode = 'today', $tz = 330) {
  $c = cfg(); $camp = crmSetting('daily_wa_campaign', 'daily_report_management'); $to = dailyWaList();
  if (!$to) throw bad('Add at least one WhatsApp number first.');
  if ($c['aisensy_key'] === '') throw new HttpErr(503, 'WhatsApp sending is not set up yet (aisensy_key in config.php).');
  $now = nowms(); $s = dailyDayStart($now, $tz); if ($mode === 'yesterday') { $from = $s - 86400000; $end = $s; } else { $from = $s; $end = $s + 86400000; }
  $d = dailyBuild($from, $end, $tz); $day = gmdate('l, j F Y', (int)(($from + $tz * 60000) / 1000)); $dt = gmdate('d-m-Y', (int)(($from + $tz * 60000) / 1000));
  $pdf = dailyPdf($d, $day); $fn = 'Trinetri-daily-report-' . gmdate('Y-m-d', (int)(($from + $tz * 60000) / 1000)) . '.pdf'; file_put_contents(dailyPdfDir() . '/' . $fn, $pdf);
  foreach (glob(dailyPdfDir() . '/*.pdf') ?: [] as $f) if (filemtime($f) < time() - 30 * 86400) @unlink($f);
  $n = function ($v) { return number_format(round((float)$v)); }; $sent = 0; $err = '';
  foreach ($to as $r) {
    $payload = ['apiKey' => $c['aisensy_key'], 'campaignName' => $camp, 'destination' => '91' . $r['mobile'], 'userName' => $c['aisensy_name'],
      'templateParams' => [waText($r['name'], 40), $dt, $n($d['cur']['paid']), (string)$d['dept_totals']['tests'], $n($d['ref']['share']), $n($d['l2l'])], 'source' => 'trinetri-lab',
      'media' => ['url' => dailyPdfLink($fn), 'filename' => $fn]];
    list($st, $res) = httpPost(rtrim($c['aisensy_base'], '/') . '/campaign/t1/api/v2', ['Content-Type: application/json'], json_encode($payload));
    if ($st >= 200 && $st < 300) $sent++; else { error_log('[trinetri-portal] aisensy daily ' . $st . ' ' . substr($res, 0, 300)); $j = json_decode($res, true); $err = 'WhatsApp refused (' . $st . ')' . (is_array($j) && !empty($j['message']) ? ': ' . substr((string)$j['message'], 0, 140) : '. Check the campaign name and that it is live.'); }
  }
  crmSet('daily_wa_last', gmdate('Y-m-d H:i', (int)(($now + $tz * 60000) / 1000)) . ' ' . $sent . '/' . count($to) . ' sent');
  return ['sent' => $sent, 'total' => count($to), 'error' => $err];
}
