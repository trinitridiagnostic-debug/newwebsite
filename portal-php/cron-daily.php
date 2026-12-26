<?php
/* Run by cPanel cron once a day, for example at 9:30 PM:  php /home/USERNAME/public_html/portal-api/cron-daily.php
   Add the word  yesterday  at the end to report the previous day instead (for a morning run). */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('PORTAL_CLI', 1);
require __DIR__ . '/index.php';
require __DIR__ . '/dailyreport.php';
try {
  $when = ($argv[1] ?? '') === 'yesterday' ? 'yesterday' : 'today'; $fail = false; $any = false;
  if (dailyOn()) { $any = true; $ok = dailySend($when); echo $ok ? "Email sent.\n" : "Email could not be sent.\n"; if (!$ok) $fail = true; }
  if (dailyWaOn()) { $any = true; try { $r = dailySendWa($when); echo 'WhatsApp: ' . $r['sent'] . ' of ' . $r['total'] . " sent.\n" . ($r['error'] !== '' ? $r['error'] . "\n" : ''); if ($r['sent'] < $r['total']) $fail = true; } catch (Throwable $e) { echo 'WhatsApp error: ' . $e->getMessage() . "\n"; $fail = true; } }
  if (!$any) echo "The daily email and WhatsApp report are both switched off in Reports > Daily email.\n";
  exit($fail ? 1 : 0);
} catch (Throwable $e) { error_log('[trinetri-portal] daily email: ' . $e->getMessage()); echo 'Error: ' . $e->getMessage() . "\n"; exit(1); }
