<?php
/* Phlebotomist offer letter: generated automatically from the phlebotomist's record (name, district, joining date) and
   sent on WhatsApp through the approved template (aisensy_offer_campaign, default "phlebo_offer_letter"):
   {{1}} = the phlebotomist's name, with the offer letter PDF as the header file. The PDF is built on the fly, nothing is stored. */
require_once __DIR__ . '/pdf.php';

function offerOrd($d) { $n = (int)$d->format('j'); $s = ($n % 100 >= 11 && $n % 100 <= 13) ? 'th' : [1 => 'st', 2 => 'nd', 3 => 'rd'][$n % 10] ?? 'th'; return $n . $s . ' ' . $d->format('F Y'); }
function offerDay($v) { $tz = new DateTimeZone('Asia/Kolkata'); $d = $v ? DateTime::createFromFormat('Y-m-d', (string)$v, $tz) : false; return $d ?: new DateTime('now', $tz); }

function buildOfferPdf($ph) {
  $c = cfg(); $teal = [0.247, 0.482, 0.510]; $ink = [0.1, 0.15, 0.16]; $gray = [0.4, 0.45, 0.46];
  $L = 48; $R = MiniPdf::W - 48; $W = $R - $L;
  $tz = new DateTimeZone('Asia/Kolkata'); $today = new DateTime('now', $tz);
  $from = offerDay($ph['joined'] ?? ''); $by = (clone $today)->modify('+2 day'); if ($by > $from) $by = clone $from; if ($by < $today) $by = clone $today;
  $name = trim((string)$ph['name']); $loc = trim((string)($ph['district'] ?? '')); $loc = $loc !== '' ? $loc . ' KA' : 'Karnataka';
  $rO = (int)$c['offer_rate_order']; $rB = (int)$c['offer_rate_beneficiary']; $rR = (int)$c['offer_rate_recollect'];
  $pdf = new MiniPdf(__DIR__ . '/logo.jpg');
  $pdf->logo($L, 28, 46); $x = $pdf->hasLogo() ? $L + 56 : $L;
  $pdf->text($x, 50, LAB_NAME, 19, true, $teal); $pdf->text($x, 64, LAB_ADDR, 8.5, false, $gray); $pdf->text($x, 75, LAB_PHONE, 8.5, false, $gray);
  $pdf->textRight($R, 48, 'OFFER LETTER', 11, true, $ink); $pdf->line($L, 90, $R, 90, $teal, 1.4);
  $y = 120;
  $para = function ($t, $bold = false, $gap = 8) use ($pdf, &$y, $L, $W, $ink) { foreach ($pdf->wrap($t, $W, 10.5, $bold) as $ln) { $pdf->text($L, $y, $ln, 10.5, $bold, $ink); $y += 14; } $y += $gap; };
  $bul = function ($t) use ($pdf, &$y, $L, $W, $ink) { $ls = $pdf->wrap($t, $W - 16, 10.5, false); foreach ($ls as $i => $ln) { if ($i === 0) $pdf->text($L + 4, $y, "\u{2022}", 10.5, false, $ink); $pdf->text($L + 16, $y, $ln, 10.5, false, $ink); $y += 14; } $y += 1; };
  $para('Date: ' . $today->format('d-m-Y'), false, 6); $para('To,', false, 0); $para($name, true, 14);
  $para('Dear ' . $name . ',', true, 10);
  $para('We are delighted to offer you the position of Phlebotomist at ' . LAB_NAME . ', with effect from ' . offerOrd($from) . ', and your job location will be ' . $loc . '. We are confident that your skills and experience will make a valuable contribution to our team.');
  $para('Reimbursement Details:', true, 3);
  $bul('Rs. ' . $rO . ' per order & Rs. ' . $rB . ' per Beneficiary'); $bul('Recollection or PPBS - Rs. ' . $rR . ' per order & Rs. ' . $rB . ' per Beneficiary.'); $y += 8;
  $para('Your contract with ' . LAB_NAME . ' is effective from ' . offerOrd($from) . '. This is a part-time position, and your work hours will be 6.00 am to 11.00 pm, Monday to Sunday.', false, 10);
  $para('As part of our team, you will be responsible for the following duties and responsibilities:', false, 3);
  foreach (['Conducting blood draws and specimen collections in a safe and efficient manner.', 'Ensuring accurate labeling and documentation of specimens.', 'Adhering to all relevant safety protocols and procedures.', 'Providing excellent patient care and customer service.'] as $d) $bul($d);
  $y += 8;
  $para('We are excited to welcome you to our team and look forward to your contributions. Please review this offer letter carefully and let us know if you have any questions or concerns. To formally accept this offer, please sign and return a copy of this letter by ' . offerOrd($by) . '.', false, 10);
  $para('Once again, congratulations on your new position, and we look forward to a successful collaboration.', false, 14);
  $pdf->text($L, $y, 'Sincerely,', 10.5, false, $ink); $pdf->text($L + 300, $y, 'Agreed & Accepted', 10.5, false, $ink); $y += 62;
  $pdf->text($L, $y, (string)$c['offer_signer'], 10.5, true, $ink); $pdf->text($L + 300, $y, $name, 10.5, true, $ink);
  $pdf->text($L, $y + 14, (string)$c['offer_signer_title'], 10.5, false, $ink); $pdf->text($L, $y + 28, (string)$c['offer_signer_dept'], 10.5, false, $ink);
  $pdf->text($L + 300, $y + 14, 'Signature & date', 8.5, false, $gray);
  return $pdf->output(function ($p, $n, $t) use ($L, $R, $gray, $teal) {
    $p->line($L, MiniPdf::H - 44, $R, MiniPdf::H - 44, $teal, 0.8);
    $p->textCenter(MiniPdf::W / 2, MiniPdf::H - 31, LAB_NAME . '  |  ' . LAB_ADDR . '  |  ' . LAB_PHONE, 7.5, false, $gray);
    $p->textCenter(MiniPdf::W / 2, MiniPdf::H - 19, 'Accurate Results. Brisk Dispatch.', 8, false, $gray);
  });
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
