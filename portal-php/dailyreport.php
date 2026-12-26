<?php
/* Daily email: revenue, department-wise tests and referring-doctor sharing. Sent by cron (cron-daily.php) or on demand from Reports. */
require_once __DIR__ . '/crm.php';
require_once __DIR__ . '/deptreport.php';
require_once __DIR__ . '/refdoc.php';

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
  $open = one("SELECT COUNT(*) AS n FROM orders WHERE res_status IS NULL OR res_status<>'approved'"); 
  return ['from' => $from, 'to' => $to, 'tz' => $tz, 'cur' => $cur, 'prev' => $prev, 'week' => $wk, 'mtd' => $mtd, 'pmtd' => $pmtd, 'dept' => $dep, 'dept_totals' => ['tests' => $tT, 'revenue' => $tR, 'prev_tests' => $pT, 'prev_revenue' => $pR],
    'docs' => $docs, 'ref' => $R['range']['referred'], 'self_orders' => $R['range']['self_orders'], 'self_billed' => $R['range']['self_billed'], 'all_orders' => $R['range']['all_orders'], 'mix' => $R['mix'], 'month' => $R['periods']['month'], 'lmonth' => $R['periods']['lmonth'], 'payable' => $R['payable'], 'open_reports' => (int)$open['n']];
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
  if ($path === '/staff/reports/daily-email' && $m === 'GET') { need($s, 'office'); out(['to' => crmSetting('daily_email_to', ''), 'on' => dailyOn(), 'last' => crmSetting('daily_email_last', ''), 'from' => cfg()['report_email_from'] ?? '']); }
  if ($path === '/staff/reports/daily-email' && $m === 'POST') {
    need($s, 'office'); $b = body(); $list = trim((string)($b['to'] ?? ''));
    $ok = array_values(array_filter(array_map('trim', preg_split('/[,;\s]+/', $list)), function ($x) { return $x !== ''; }));
    foreach ($ok as $a) if (!filter_var($a, FILTER_VALIDATE_EMAIL)) throw bad('"' . $a . '" is not a valid email address.');
    $str = implode(', ', $ok); if (strlen($str) > 190) throw bad('Too many addresses. Keep it to a few.');
    crmSet('daily_email_to', $str); crmSet('daily_email_on', !empty($b['on']) && $ok ? '1' : '0');
    out(['to' => $str, 'on' => dailyOn()]);
  }
  if ($path === '/staff/reports/daily-email/send' && $m === 'POST') { need($s, 'office'); $b = body(); $ok = dailySend(($b['when'] ?? '') === 'yesterday' ? 'yesterday' : 'today'); out(['ok' => $ok, 'sent_to' => dailyEmails(), 'error' => $ok ? '' : 'The server could not send the email. Check the From address in config.php or ask BigRock support to enable mail().']); }
}
