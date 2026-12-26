<?php
/* Run by cPanel cron once a day, for example at 9:30 PM:  php /home/USERNAME/public_html/portal-api/cron-daily.php
   Add the word  yesterday  at the end to report the previous day instead (for a morning run). */
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
define('PORTAL_CLI', 1);
require __DIR__ . '/index.php';
require __DIR__ . '/dailyreport.php';
try {
  if (!dailyOn()) { echo "Daily email is switched off in Reports > Daily email.\n"; exit(0); }
  $ok = dailySend(($argv[1] ?? '') === 'yesterday' ? 'yesterday' : 'today');
  echo $ok ? "Sent.\n" : "Could not send.\n"; exit($ok ? 0 : 1);
} catch (Throwable $e) { error_log('[trinetri-portal] daily email: ' . $e->getMessage()); echo 'Error: ' . $e->getMessage() . "\n"; exit(1); }
