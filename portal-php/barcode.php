<?php
/* Vial barcode labels made by the lab: random unique codes (TR + 6 digits), printed on Trinetri branded stickers. */
function bcRoutes($path, $m, $s) {
  need($s, 'stock');
  if ($path === '/staff/barcodes' && $m === 'GET') {
    $rows = all('SELECT batch, COUNT(*) AS n, MIN(code) AS first, MAX(code) AS last, MIN(created) AS created, MIN(created_by) AS by FROM barcodes GROUP BY batch ORDER BY MIN(created) DESC LIMIT 60');
    out(['batches' => array_map(function ($r) { return ['batch' => $r['batch'], 'count' => (int)$r['n'], 'first' => $r['first'], 'last' => $r['last'], 'created' => (int)$r['created'], 'by' => (string)$r['by']]; }, $rows)]);
  }
  if ($path === '/staff/barcodes/generate' && $m === 'POST') {
    $n = (int)field(body(), 'count'); if ($n < 1 || $n > 500) throw bad('Choose between 1 and 500 labels.');
    $batch = rnd(8); $now = nowms(); $codes = []; $tries = 0;
    while (count($codes) < $n) {
      if (++$tries > $n * 20 + 200) throw bad('Could not make enough unique codes. Try a smaller number.');
      $c = 'TR' . str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
      if (isset($codes[$c]) || one('SELECT 1 AS x FROM barcodes WHERE code=?', [$c])) continue;
      q('INSERT INTO barcodes (code, batch, created, created_by) VALUES (?,?,?,?)', [$c, $batch, $now, (string)$s['name']]); $codes[$c] = 1;
    }
    out(['batch' => $batch, 'codes' => array_keys($codes)], 201);
  }
  if ($m === 'GET' && preg_match('#^/staff/barcodes/([A-Za-z0-9_-]+)$#', $path, $r)) {
    $rows = all('SELECT code FROM barcodes WHERE batch=? ORDER BY code', [$r[1]]); if (!$rows) throw new HttpErr(404, 'Batch not found.');
    out(['batch' => $r[1], 'codes' => array_column($rows, 'code')]);
  }
  throw new HttpErr(404, 'Not found.');
}
