<?php
/* Mobile-number OTP: sent ONLY on WhatsApp (Meta WhatsApp Business Cloud API, "authentication" template).
   There is no SMS sending anywhere in this system, by design. Loaded by index.php.
   OTP codes are stored only as keyed hashes, expire in 5 minutes, allow 5 tries, and sending is rate limited. */

const OTP_TTL = 300000;        // 5 minutes
const OTP_TRIES = 5;
function otpCooldown() { $c = cfg()['otp_cooldown']; return max(0, (int)$c) * 1000; }   // seconds between sends to the same number (default 30)

function otpEnabled() { return cfg()['otp_provider'] !== ''; }

function maskMobile($m) { return substr($m, 0, 2) . 'xxxxx' . substr($m, -3); }

/* ---------- delivery ---------- */
function httpPost($url, $headers, $body) {
  if (!function_exists('curl_init')) throw new Exception('PHP curl is not enabled on this host.');
  $ch = curl_init($url);
  curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body, CURLOPT_HTTPHEADER => $headers, CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 12, CURLOPT_CONNECTTIMEOUT => 6]);
  $res = curl_exec($ch); $code = (int)curl_getinfo($ch, CURLINFO_RESPONSE_CODE); $err = curl_error($ch); curl_close($ch);
  if ($res === false) throw new Exception('Network error: ' . $err);
  return [$code, (string)$res];
}
function sendWhatsAppOtp($mobile, $code) {
  $c = cfg();
  if ($c['wa_phone_id'] === '' || $c['wa_token'] === '') throw new Exception('WhatsApp OTP is not set up (wa_phone_id / wa_token).');
  $url = rtrim($c['wa_api_base'], '/') . '/' . rawurlencode($c['wa_phone_id']) . '/messages';
  $payload = ['messaging_product' => 'whatsapp', 'to' => '91' . $mobile, 'type' => 'template', 'template' => ['name' => $c['wa_template'], 'language' => ['code' => $c['wa_lang']],
    'components' => [['type' => 'body', 'parameters' => [['type' => 'text', 'text' => $code]]],
                     ['type' => 'button', 'sub_type' => 'url', 'index' => '0', 'parameters' => [['type' => 'text', 'text' => $code]]]]]];
  list($st, $res) = httpPost($url, ['Authorization: Bearer ' . $c['wa_token'], 'Content-Type: application/json'], json_encode($payload));
  $j = json_decode($res, true);
  if ($st < 200 || $st >= 300 || empty($j['messages'][0]['id'])) throw new Exception('WhatsApp send failed (' . $st . '): ' . substr($res, 0, 200));
}
/* Report-ready message through AiSensy. The link is signed and expires after 14 days. */
function reportLink($o) {
  $e = nowms() + 14 * 86400000;
  $sg = b64u(hash_hmac('sha256', 'rep|' . $o['code'] . '|' . $e, secret(), true));
  $fn = preg_replace('/[^A-Za-z0-9._-]/', '_', $o['code']) . '-report.pdf';
  return rtrim(cfg()['public_url'], '/') . '/portal-api/public/report/' . rawurlencode($o['code']) . '/' . $fn . '?e=' . $e . '&s=' . $sg;
}
function waText($s, $max) { $s = trim(preg_replace('/\s+/', ' ', (string)$s)); return mb_strlen($s) > $max ? mb_substr($s, 0, $max - 1) . '.' : ($s === '' ? '-' : $s); }
/* Sample-collection verification code to the customer, through the approved template (aisensy_pin_campaign): {{1}} patient name, {{2}} 6-digit code.
   Never throws: a failure is logged and the lab still sees the PIN on screen. Returns true when AiSensy accepted it. */
function waFail($why) { $GLOBALS['WA_ERR'] = $why; error_log('[trinetri-portal] whatsapp: ' . $why); return false; }
function waAiSensyError($st, $res) {
  $j = json_decode($res, true); $m = is_array($j) ? (string)($j['message'] ?? $j['error'] ?? '') : ''; if ($m === '') $m = trim(substr(strip_tags($res), 0, 160));
  if ($st === 401 || $st === 403) return 'AiSensy refused the API key (' . $st . '). Check aisensy_key in config.php.';
  return 'AiSensy answered ' . $st . ($m !== '' ? ': ' . $m : '') . '. Check that the campaign name is exact, is live, and has the same number of variables.';
}
/* Which values the PIN template takes, in order: aisensy_pin_params = 'name,code' (default), 'code', 'code,name', 'name,code,order' ... */
function pinParams($o, $pin, $spec) {
  $map = ['name' => waText($o['name'] ?? 'Customer', 60), 'code' => (string)$pin, 'pin' => (string)$pin, 'order' => (string)($o['code'] ?? '-'), 'mobile' => (string)($o['mobile'] ?? '-')]; $out = [];
  foreach (explode(',', $spec) as $k) { $k = strtolower(trim($k)); if (isset($map[$k])) $out[] = $map[$k]; }
  return $out ?: [$map['name'], $map['code']];
}
function sendPinWhatsApp($o, $pin) {
  try {
    $GLOBALS['WA_ERR'] = '';
    $c = cfg(); if ($c['aisensy_key'] === '') return waFail('aisensy_key is empty in config.php.'); if (($c['aisensy_pin_campaign'] ?? '') === '') return waFail('aisensy_pin_campaign is empty in config.php. Set it to trinetri_collection_verification_new_1.');
    $payload = ['apiKey' => $c['aisensy_key'], 'campaignName' => $c['aisensy_pin_campaign'], 'destination' => '91' . $o['mobile'], 'userName' => $c['aisensy_name'],
      'templateParams' => pinParams($o, $pin, (string)($c['aisensy_pin_params'] ?? 'code')), 'source' => 'trinetri-pin'];
    if (!empty($c['aisensy_pin_button'])) $payload['buttons'] = [['type' => 'button', 'sub_type' => 'url', 'index' => 0, 'parameters' => [['type' => 'text', 'text' => (string)$pin]]]];   // the "Copy code" button of authentication templates
    list($st, $res) = httpPost(rtrim($c['aisensy_base'], '/') . '/campaign/t1/api/v2', ['Content-Type: application/json'], json_encode($payload));
    if ($st < 200 || $st >= 300) return waFail(waAiSensyError($st, $res));
    return true;
  } catch (Throwable $e) { return waFail('Could not reach AiSensy: ' . $e->getMessage()); }
}
/* Home-collection booking confirmation (template "booking_confirmation2", campaign in aisensy_booking_campaign):
   {{1}} patient name, {{2}} booking ID, {{3}} date dd-mm-yyyy, {{4}} time slot, {{5}} address. The template's "Download Your App" button is a fixed link. */
function sendBookingWhatsApp($o) {
  try {
    $c = cfg(); if ($c['aisensy_key'] === '' || ($c['aisensy_booking_campaign'] ?? '') === '') return false;
    $tz = new DateTimeZone('Asia/Kolkata'); $date = 'To be confirmed'; $time = 'To be confirmed';
    if (!empty($o['slot_at'])) { $s = (new DateTime('@' . intdiv((int)$o['slot_at'], 1000)))->setTimezone($tz); $e = (clone $s)->modify('+' . (int)($o['slot_mins'] ?: 60) . ' minutes'); $date = $s->format('d-m-Y'); $time = $s->format('h:i A') . ' - ' . $e->format('h:i A'); }
    $payload = ['apiKey' => $c['aisensy_key'], 'campaignName' => $c['aisensy_booking_campaign'], 'destination' => '91' . $o['mobile'], 'userName' => $c['aisensy_name'],
      'templateParams' => [waText($o['name'] ?: 'Customer', 60), waText($o['code'], 30), $date, $time, waText($o['addr'] ?? '', 150)], 'source' => 'trinetri-booking'];
    list($st, $res) = httpPost(rtrim($c['aisensy_base'], '/') . '/campaign/t1/api/v2', ['Content-Type: application/json'], json_encode($payload));
    if ($st < 200 || $st >= 300) { error_log('[trinetri-portal] aisensy booking ' . $st . ' ' . substr($res, 0, 300)); return false; }
    return true;
  } catch (Throwable $e) { error_log('[trinetri-portal] booking message: ' . $e->getMessage()); return false; }
}
function sendReportWhatsApp($o) {
  $c = cfg();
  if ($c['aisensy_key'] === '' || $c['aisensy_campaign'] === '') throw new HttpErr(503, 'WhatsApp sending is not set up yet (aisensy_key and aisensy_campaign in config.php).');
  $names = array_column(json_decode($o['tests'], true) ?: [], 'name');
  $when = $o['approved_at'] ? (int)$o['approved_at'] : nowms();
  $date = (new DateTime('@' . intdiv($when, 1000)))->setTimezone(new DateTimeZone('Asia/Kolkata'))->format('d-m-Y');
  $name = waText($o['name'] ?: 'Customer', 60);
  /* Template "Dear {{1}} ... Patient Name {{2}} / Patient ID {{3}} / Test Name {{4}} / Report Date {{5}}" with the report PDF as the header file */
  $payload = ['apiKey' => $c['aisensy_key'], 'campaignName' => $c['aisensy_campaign'], 'destination' => '91' . $o['mobile'], 'userName' => $c['aisensy_name'],
    'templateParams' => [$name, $name, waText($o['code'], 30), waText(implode(', ', $names), 120), $date], 'source' => 'trinetri-lab',
    'media' => ['url' => reportLink($o), 'filename' => preg_replace('/[^A-Za-z0-9._-]/', '_', $o['code']) . '-report.pdf']];
  list($st, $res) = httpPost(rtrim($c['aisensy_base'], '/') . '/campaign/t1/api/v2', ['Content-Type: application/json'], json_encode($payload));
  if ($st < 200 || $st >= 300) {
    error_log('[trinetri-portal] aisensy ' . $st . ' ' . substr($res, 0, 300));
    $j = json_decode($res, true); $why = is_array($j) ? (string)($j['message'] ?? ($j['error'] ?? '')) : '';
    throw new HttpErr(502, 'WhatsApp could not send the message (' . $st . ')' . ($why !== '' ? ': ' . substr($why, 0, 160) : '. Check the campaign name and that it is live.'));
  }
}
/* Sends the approved report to the referring doctor (own template via aisensy_doctor_campaign, else the patient one). {{1}} = doctor name. */
function sendReportToDoctor($o) {
  $c = cfg();
  $camp = !empty($c['aisensy_doctor_campaign']) ? $c['aisensy_doctor_campaign'] : $c['aisensy_campaign'];
  if ($c['aisensy_key'] === '' || $camp === '') throw new HttpErr(503, 'WhatsApp sending is not set up yet.');
  $mob = preg_replace('/\D/', '', (string)($o['ref_doc_mobile'] ?? '')); $mob = substr($mob, -10);
  if ($mob === '' && !empty($o['ref_doctor'])) { $r = one('SELECT mobile FROM ref_doctors WHERE name=? AND mobile IS NOT NULL AND mobile<>\'\'', [$o['ref_doctor']]); if ($r) $mob = substr(preg_replace('/\D/', '', $r['mobile']), -10); }
  if (strlen($mob) !== 10) throw new HttpErr(400, 'The referring doctor has no mobile number.');
  $names = array_column(json_decode($o['tests'], true) ?: [], 'name');
  $when = $o['approved_at'] ? (int)$o['approved_at'] : nowms();
  $date = (new DateTime('@' . intdiv($when, 1000)))->setTimezone(new DateTimeZone('Asia/Kolkata'))->format('d-m-Y');
  $doc = waText(preg_replace('/^dr\.?\s*/i', '', (string)$o['ref_doctor']) ?: 'Doctor', 60);
  $payload = ['apiKey' => $c['aisensy_key'], 'campaignName' => $camp, 'destination' => '91' . $mob, 'userName' => $c['aisensy_name'],
    'templateParams' => [$doc, waText($o['name'] ?: 'Patient', 60), waText($o['code'], 30), waText(implode(', ', $names), 120), $date], 'source' => 'trinetri-lab',
    'media' => ['url' => reportLink($o), 'filename' => preg_replace('/[^A-Za-z0-9._-]/', '_', $o['code']) . '-report.pdf']];
  list($st, $res) = httpPost(rtrim($c['aisensy_base'], '/') . '/campaign/t1/api/v2', ['Content-Type: application/json'], json_encode($payload));
  if ($st < 200 || $st >= 300) { error_log('[trinetri-portal] aisensy doctor ' . $st . ' ' . substr($res, 0, 300)); throw new HttpErr(502, 'WhatsApp could not send to the doctor (' . $st . ').'); }
  q('UPDATE orders SET doc_sent_at=? WHERE id=?', [nowms(), $o['id']]);
}
/* OTP through the AiSensy account (an approved authentication template as an API campaign, named in aisensy_otp_campaign). */
function sendAisensyOtp($mobile, $code) {
  $c = cfg();
  if ($c['aisensy_key'] === '' || $c['aisensy_otp_campaign'] === '') throw new Exception('AiSensy OTP is not set up (aisensy_key / aisensy_otp_campaign).');
  $payload = ['apiKey' => $c['aisensy_key'], 'campaignName' => $c['aisensy_otp_campaign'], 'destination' => '91' . $mobile, 'userName' => $c['aisensy_name'], 'templateParams' => [$code], 'source' => 'trinetri-otp'];
  if (!empty($c['aisensy_otp_button'])) $payload['buttons'] = [['type' => 'button', 'sub_type' => 'url', 'index' => 0, 'parameters' => [['type' => 'text', 'text' => $code]]]];   // the "copy code" button of authentication templates
  list($st, $res) = httpPost(rtrim($c['aisensy_base'], '/') . '/campaign/t1/api/v2', ['Content-Type: application/json'], json_encode($payload));
  if ($st < 200 || $st >= 300) throw new Exception('AiSensy OTP failed (' . $st . '): ' . substr($res, 0, 250));
}
/* Sends the code on WhatsApp and returns 'whatsapp' ('dev' = local test mode). Any other channel a client asks for is ignored. */
function deliverOtp($mobile, $code, $want) {
  $c = cfg();
  if ($c['otp_provider'] === 'dev') {   // local testing only: refuse on a live server
    $ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : '';
    if (!in_array($ip, ['127.0.0.1', '::1'], true)) throw new HttpErr(503, 'OTP test mode only works on the local machine.');
    @file_put_contents($c['storage_dir'] . '/otp-dev.log', date('c') . " $mobile $code\n", FILE_APPEND | LOCK_EX);
    return 'dev';
  }
  try { if ($c['otp_provider'] === 'aisensy') sendAisensyOtp($mobile, $code); else sendWhatsAppOtp($mobile, $code); return 'whatsapp'; }
  catch (Exception $e) {
    error_log('[trinetri-portal] WhatsApp OTP delivery failed for ' . maskMobile($mobile) . ' | ' . $e->getMessage());
    throw new HttpErr(502, 'We could not send the OTP on WhatsApp. Please check that this number has WhatsApp, then try again in a minute, or call the lab.');
  }
}

/* ---------- issue + check ---------- */
function otpHash($mobile, $purpose, $code) { return hash_hmac('sha256', $mobile . '|' . $purpose . '|' . $code, secret()); }
function sendOtp($mobile, $purpose, $want = '') {
  $want = '';   // WhatsApp is the only channel
  $now = nowms();
  $last = one('SELECT created FROM otps WHERE mobile=? AND purpose=? ORDER BY created DESC LIMIT 1', [$mobile, $purpose]);
  if ($last && $now - (int)$last['created'] < otpCooldown()) throw new HttpErr(429, 'Please wait ' . (int)ceil((otpCooldown() - ($now - (int)$last['created'])) / 1000) . ' seconds before asking for another OTP.');
  foreach (['os:' . $mobile => 5, 'oi:' . substr(hash('sha256', isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : 'x'), 0, 20) => 25] as $k => $max) {   // per number and per visitor, per hour
    $a = attempt($k); if ($now - $a['t'] > 3600000) { $a['t'] = $now; $a['n'] = 0; } $a['n']++;
    if ($a['n'] > $max) throw new HttpErr(429, 'Too many OTP requests. Please try again after an hour, or call the lab.');
    saveAttempt($k, $a);
  }
  $code = (string)random_int(100000, 999999);
  q('UPDATE otps SET used=1 WHERE mobile=? AND purpose=? AND used=0', [$mobile, $purpose]);
  $ch = deliverOtp($mobile, $code, $want);
  q('INSERT INTO otps (mobile, purpose, code_hash, expires, tries, used, channel, created) VALUES (?,?,?,?,0,0,?,?)', [$mobile, $purpose, otpHash($mobile, $purpose, $code), $now + OTP_TTL, $ch, $now]);
  $r = ['sent' => true, 'channel' => $ch, 'to' => maskMobile($mobile), 'expiresIn' => (int)(OTP_TTL / 1000), 'resendIn' => (int)(otpCooldown() / 1000)];
  if ($ch === 'dev') $r['devCode'] = $code;
  return $r;
}
/* True when the code is right (and uses it up). Throws a clear error for wrong / expired / locked. */
function checkOtp($mobile, $purpose, $code) {
  $code = preg_replace('/\D/', '', (string)$code);
  if (strlen($code) !== 6) throw bad('Enter the 6-digit OTP.');
  $o = one('SELECT * FROM otps WHERE mobile=? AND purpose=? AND used=0 ORDER BY created DESC LIMIT 1', [$mobile, $purpose]);
  if (!$o || (int)$o['expires'] < nowms()) throw new HttpErr(400, 'This OTP has expired. Please ask for a new one.');
  if ((int)$o['tries'] >= OTP_TRIES) throw new HttpErr(429, 'Too many wrong tries. Please ask for a new OTP.');
  if (!hash_equals($o['code_hash'], otpHash($mobile, $purpose, $code))) {
    q('UPDATE otps SET tries=tries+1 WHERE id=?', [$o['id']]);
    throw new HttpErr(400, 'That OTP is not correct.');
  }
  q('UPDATE otps SET used=1 WHERE id=?', [$o['id']]);
  return true;
}

/* ---------- remembered devices (skip the login OTP for 30 days on a device that passed it) ---------- */
function deviceMake($uid) {
  $raw = rnd(24);
  q('INSERT INTO devices (uid, token_hash, expires, created) VALUES (?,?,?,?)', [$uid, hash('sha256', $raw), nowms() + 30 * 86400000, nowms()]);
  return $raw;
}
function deviceOk($uid, $raw) {
  if (!$raw || !is_string($raw) || strlen($raw) > 80) return false;
  return (bool)one('SELECT 1 AS x FROM devices WHERE uid=? AND token_hash=? AND expires>?', [$uid, hash('sha256', $raw), nowms()]);
}
function devicesRevoke($uid) { q('DELETE FROM devices WHERE uid=?', [$uid]); }

/* ---------- booking proof: shows the visitor passed the OTP for this mobile ---------- */
function bookingProof($mobile) { return sign(['b' => $mobile, 'e' => nowms() + 30 * 60000]); }
function proofOk($proof, $mobile) { $d = verify((string)$proof); return $d && isset($d['b']) && $d['b'] === $mobile; }

/* ---------- routes: /auth/config, /auth/otp/send, /auth/otp/send, /auth/otp/login, /auth/otp/verify ---------- */
function otpRoute($path, $m) {
  if ($path === '/auth/config' && $m === 'GET') {
    $c = cfg();
    out(['otp' => otpEnabled(), 'channels' => $c['otp_provider'] === 'dev' ? ['dev'] : ['whatsapp'], 'smsAvailable' => false]);
  }
  if ($path === '/auth/otp/send' && $m === 'POST') {
    if (!otpEnabled()) throw new HttpErr(503, 'OTP is not switched on yet.');
    $b = body(); $mobile = normMobile(field($b, 'mobile')); $purpose = (string)field($b, 'purpose');
    if (!preg_match('/^[6-9]\d{9}$/', $mobile)) throw bad('Enter a valid 10-digit mobile number.');
    if (!in_array($purpose, ['login', 'booking'], true)) throw bad('Unknown request.');
    out(sendOtp($mobile, $purpose, (string)field($b, 'channel')));
  }
  if ($path === '/auth/otp/verify' && $m === 'POST') {       // used by the website booking forms
    if (!otpEnabled()) throw new HttpErr(503, 'OTP is not switched on yet.');
    $b = body(); $mobile = normMobile(field($b, 'mobile'));
    if (!preg_match('/^[6-9]\d{9}$/', $mobile)) throw bad('Enter a valid 10-digit mobile number.');
    checkOtp($mobile, 'booking', field($b, 'otp'));
    out(['verified' => true, 'proof' => bookingProof($mobile), 'validFor' => 1800]);
  }
  if ($path === '/auth/otp/login' && $m === 'POST') {       /* log in or sign up: mobile number + WhatsApp OTP only, no password */
    if (!otpEnabled()) throw new HttpErr(503, 'Login by OTP is not switched on yet. Please contact the lab.');
    $b = body(); $mobile = normMobile(field($b, 'mobile'));
    if (!preg_match('/^[6-9]\d{9}$/', $mobile)) throw bad('Enter a valid 10-digit mobile number.');
    checkOtp($mobile, 'login', field($b, 'otp'));
    $u = one('SELECT * FROM users WHERE mobile=?', [$mobile]);
    if (!$u) {
      $name = clean(field($b, 'name'), 60);
      if (mb_strlen($name) < 2) { $o = one('SELECT name FROM orders WHERE mobile=? ORDER BY created DESC LIMIT 1', [$mobile]); $name = $o ? clean($o['name'], 60) : ''; }
      if (mb_strlen($name) < 2) $name = 'Customer';
      $id = rnd(9);
      try { q('INSERT INTO users (id, name, mobile, hash, membership, created) VALUES (?,?,?,?,NULL,?)', [$id, $name, $mobile, password_hash(rnd(24), PASSWORD_DEFAULT), nowms()]); } catch (PDOException $e) { /* raced */ }
      $u = one('SELECT * FROM users WHERE mobile=?', [$mobile]);
    }
    if (empty($u['verified'])) q('UPDATE users SET verified=1 WHERE id=?', [$u['id']]);
    autoLink($u['id'], $mobile);      /* every order the lab or website made for this number appears */
    out(['token' => sign(['u' => $u['id'], 'e' => nowms() + 7 * 864e5]), 'user' => publicUser($u)]);
  }
}
