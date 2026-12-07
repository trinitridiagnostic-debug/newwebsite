<?php
/* Phlebotomist offer letter: generated automatically from the phlebotomist's record (name, district, joining date) and
   sent on WhatsApp through the approved template (aisensy_offer_campaign, default "phlebo_offer_letter"):
   {{1}} = the phlebotomist's name, with the offer letter PDF as the header file. The PDF is built on the fly, nothing is stored. */
require_once __DIR__ . '/pdf.php';

function offerOrd($d) { $n = (int)$d->format('j'); $s = ($n % 100 >= 11 && $n % 100 <= 13) ? 'th' : [1 => 'st', 2 => 'nd', 3 => 'rd'][$n % 10] ?? 'th'; return $n . $s . ' ' . $d->format('F Y'); }
function offerDay($v) { $tz = new DateTimeZone('Asia/Kolkata'); $d = $v ? DateTime::createFromFormat('Y-m-d', (string)$v, $tz) : false; return $d ?: new DateTime('now', $tz); }

function buildOfferPdf($ph) {
  $c = cfg(); $teal = [0.247, 0.482, 0.510]; $ink = [0.1, 0.12, 0.14]; $gray = [0.4, 0.45, 0.46]; $white = [1, 1, 1];
  $L = 50; $R = MiniPdf::W - 50; $W = $R - $L; $FS = 10.5;
  $tz = new DateTimeZone('Asia/Kolkata'); $today = new DateTime('now', $tz);
  $from = offerDay($ph['joined'] ?? ''); $by = (clone $today)->modify('+2 day'); if ($by > $from) $by = clone $from; if ($by < $today) $by = clone $today;
  $name = trim((string)$ph['name']); $dist = trim((string)($ph['district'] ?? '')); $loc = $dist !== '' ? $dist . ', Karnataka' : 'Karnataka';
  $rO = (int)$c['offer_rate_order']; $rB = (int)$c['offer_rate_beneficiary']; $rR = (int)$c['offer_rate_recollect'];
  $pdf = new MiniPdf(''); $pdf->setBackground(__DIR__ . '/letterhead.jpg'); $pdf->setStamp(__DIR__ . '/stamp.jpg');
  $y = 122;
  /* a paragraph made of [text, bold] pieces, wrapped to the page width */
  $rich = function ($segs, $gap = 8, $x0 = null, $w0 = null) use ($pdf, &$y, $L, $W, $FS, $ink) {
    $x0 = $x0 ?? $L; $w0 = $w0 ?? $W; $words = [];
    $prev = null;
    foreach ($segs as $sg) { $t = (string)$sg[0]; $first = true;
      foreach (preg_split('/\s+/u', trim($t)) as $w) { if ($w === '') continue; $glue = $first && $prev !== null && !preg_match('/\s$/u', $prev) && !preg_match('/^\s/u', $t); $words[] = [$w, !empty($sg[1]), $glue]; $first = false; }
      $prev = $t; }
    $line = []; $lw = 0; $sp = MiniPdf::width(' ', $FS);
    $flush = function () use (&$line, &$lw, $pdf, &$y, $x0, $FS, $ink) { $x = $x0; foreach ($line as $i => $wd) { $pdf->text($x, $y, $wd[0], $FS, $wd[1], $ink); $x += MiniPdf::width($wd[0], $FS, $wd[1]) + (isset($line[$i + 1]) && $line[$i + 1][2] ? 0 : MiniPdf::width(' ', $FS)); } $y += 14.5; $line = []; $lw = 0; };
    foreach ($words as $wd) { $ww = MiniPdf::width($wd[0], $FS, $wd[1]); if ($line && $lw + ($wd[2] ? 0 : $sp) + $ww > $w0) $flush(); $lw += ($line && !$wd[2] ? $sp : 0) + $ww; $line[] = $wd; }
    if ($line) $flush(); $y += $gap;
  };
  $head = function ($t) use ($pdf, &$y, $L, $teal, $FS) { $pdf->text($L, $y, $t, $FS, true, $teal); $y += 20; };
  $bul = function ($t) use ($pdf, &$y, $L, $W, $FS, $ink, $rich) { $pdf->text($L + 8, $y, "\u{2022}", $FS, false, $ink); $rich([[$t]], 1, $L + 24, $W - 24); };
  $date = offerOrd($today);
  $pdf->textRight($R, $y - 12, $date, $FS, false, $ink); $pdf->textRight($R - MiniPdf::width($date, $FS) - 4, $y - 12, 'Date:', $FS, true, $teal);
  $pdf->text($L, $y + 10, 'To,', $FS, true, $ink); $pdf->text($L, $y + 25, $name, $FS, true, $ink); $y += 52;
  $pdf->text($L, $y, 'Subject:', $FS, true, $teal); $pdf->text($L + MiniPdf::width('Subject:', $FS, true) + 5, $y, "Offer of Engagement \u{2013} Phlebotomist (Part-Time)", $FS, true, $ink); $y += 24;
  $rich([['Dear ' . $name . ',']], 8);
  $rich([['We are pleased to offer you the position of '], ['Phlebotomist (Part-Time)', 1], [' with '], [LAB_NAME, 1], [', effective '], [offerOrd($from), 1], ['. Your designated work location will be '], [$loc, 1], ['. We are confident that your skills and professionalism will make a valuable contribution to our diagnostic services.']], 8);
  $head('1. Reimbursement Details');
  $c1 = $L + $W * 0.43; $rh = 21;
  $pdf->rect($L, $y - 14, $W, $rh, $teal); $pdf->text($L + 8, $y, 'Service Category', $FS, true, $white); $pdf->text($c1 + 8, $y, 'Reimbursement Rate', $FS, true, $white); $y += $rh - 1;
  foreach ([['Standard Order Collection', 'Rs. ' . $rO . ' per order  +  Rs. ' . $rB . ' per beneficiary', [0.94, 0.97, 0.97]], ['Recollection or PPBS', 'Rs. ' . $rR . ' per order  +  Rs. ' . $rB . ' per beneficiary', [1, 1, 1]]] as $r) {
    $pdf->rect($L, $y - 13, $W, $rh, $r[2]); $pdf->line($L, $y + 8, $R, $y + 8, [0.75, 0.84, 0.84], 0.6); $pdf->line($c1, $y - 13, $c1, $y + 8, [0.75, 0.84, 0.84], 0.6);
    $pdf->text($L + 8, $y, $r[0], $FS, true, $ink); $pdf->text($c1 + 8, $y, $r[1], $FS, false, $ink); $y += $rh;
  }
  $y += 12; $head('2. Engagement Terms & Working Hours');
  $rich([['Your contract with '], [LAB_NAME, 1], [' is effective from '], [offerOrd($from), 1], ['. This is a '], ['part-time', 1], [' engagement, and your operational work hours will be '], ['6:00 AM to 11:00 PM, Monday to Sunday', 1], ['.']], 8);
  $head('3. Key Duties & Responsibilities');
  $rich([['As a Phlebotomist with our team, your primary responsibilities will include:']], 2);
  foreach (['Conducting blood draws and specimen collections safely, hygienically, and efficiently.', 'Ensuring accurate labeling, handling, and documentation of all collected specimens.', 'Adhering strictly to all clinical safety protocols, quality standards, and operational procedures.', 'Delivering courteous, reliable patient care and high-quality customer service.'] as $d) $bul($d);
  $y += 5;
  $rich([['Please review this offer letter carefully and let us know if you have any questions. To formally confirm your acceptance, kindly sign and return a copy of this letter on or before '], [offerOrd($by), 1], ['.']], 8);
  $rich([['Once again, congratulations on your new role. We look forward to welcoming you to ' . LAB_NAME . ' and building a successful collaboration.']], 14);
  $xr = $L + 290;
  $pdf->text($L, $y, 'Sincerely,', $FS, false, $ink); $pdf->text($xr, $y, 'Agreed & Accepted,', $FS, false, $ink);
  $pdf->stamp($L + 4, $y + 8, 56); $y += 84;
  $pdf->line($L, $y - 6, $L + 160, $y - 6, $ink, 0.6); $pdf->line($xr, $y - 6, $xr + 160, $y - 6, $ink, 0.6);
  $pdf->text($L, $y + 8, (string)$c['offer_signer'], $FS, true, $ink); $pdf->text($L, $y + 23, (string)$c['offer_signer_title'], $FS, false, $ink); $pdf->text($L, $y + 38, (string)$c['offer_signer_dept'], $FS, false, $teal);
  $pdf->text($xr, $y + 8, $name, $FS, true, $ink); $pdf->text($xr, $y + 23, 'Date: ______________________', $FS, false, $ink);
  return $pdf->output();
}
function offerFileName($ph) { return 'Offer-letter-' . trim(preg_replace('/[^A-Za-z0-9]+/', '-', (string)$ph['name']), '-') . '.pdf'; }
/* Download from the lab console or the phlebotomist's own app */
function offerSend($id) {
  $ph = one("SELECT * FROM staff WHERE id=? AND role='phlebotomist'", [$id]); if (!$ph) throw new HttpErr(404, 'Phlebotomist not found.');
  $b = buildOfferPdf($ph); header('Content-Type: application/pdf'); header('Content-Disposition: attachment; filename="' . offerFileName($ph) . '"'); header('Cache-Control: private, no-store'); header('Content-Length: ' . strlen($b)); echo $b; exit;
}
/* Signed link for AiSensy to fetch the PDF (no login, expires in 3 days) */
function offerLink($ph) {
  $e = nowms() + 3 * 86400000; $sg = b64u(hash_hmac('sha256', 'off|' . $ph['id'] . '|' . $e, secret(), true));
  return rtrim(cfg()['public_url'], '/') . '/portal-api/public/offer/' . rawurlencode($ph['id']) . '/' . offerFileName($ph) . '?e=' . $e . '&s=' . $sg;
}
function publicOffer($id) {
  $e = (int)($_GET['e'] ?? 0); $sg = (string)($_GET['s'] ?? '');
  $ok = $e > nowms() && hash_equals(b64u(hash_hmac('sha256', 'off|' . $id . '|' . $e, secret(), true)), $sg);
  $ph = $ok ? one("SELECT * FROM staff WHERE id=? AND role='phlebotomist'", [$id]) : null;
  if (!$ph) throw new HttpErr(404, 'This link has expired or is not valid.');
  $b = buildOfferPdf($ph); http_response_code(200); header('Content-Type: application/pdf'); header('Content-Disposition: inline; filename="' . offerFileName($ph) . '"'); header('Content-Length: ' . strlen($b)); echo $b; exit;
}
/* Sends the offer letter on WhatsApp. Never throws: returns '' when AiSensy accepted it, otherwise the reason. */
function sendOfferWhatsApp($ph) {
  try {
    $c = cfg(); if ($c['aisensy_key'] === '') return 'aisensy_key is empty in config.php.';
    if (($c['aisensy_offer_campaign'] ?? '') === '') return 'aisensy_offer_campaign is empty in config.php.';
    if (!preg_match('/^[6-9]\d{9}$/', (string)($ph['mobile'] ?? ''))) return 'This phlebotomist has no valid mobile number. Edit the phlebotomist and add it.';
    if (empty($c['public_url'])) return 'public_url is empty in config.php.';
    $payload = ['apiKey' => $c['aisensy_key'], 'campaignName' => $c['aisensy_offer_campaign'], 'destination' => '91' . $ph['mobile'], 'userName' => $c['aisensy_name'],
      'templateParams' => [waText($ph['name'], 60)], 'source' => 'trinetri-offer', 'media' => ['url' => offerLink($ph), 'filename' => offerFileName($ph)]];
    list($st, $res) = httpPost(rtrim($c['aisensy_base'], '/') . '/campaign/t1/api/v2', ['Content-Type: application/json'], json_encode($payload));
    if ($st < 200 || $st >= 300) { $w = waAiSensyError($st, $res); error_log('[trinetri-portal] offer ' . $w); return $w; }
    return '';
  } catch (Throwable $e) { error_log('[trinetri-portal] offer: ' . $e->getMessage()); return 'Could not reach AiSensy: ' . $e->getMessage(); }
}
