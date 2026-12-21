<?php
/* Copy this file to config.php (same folder) and fill it in. Never upload config.php to GitHub. */
return [
  // Database. Leave db_dsn empty to use a SQLite file inside the storage folder (works without MySQL).
  // For MySQL (recommended on BigRock cPanel): create a database + user in cPanel > MySQL Databases, then:
  // 'db_dsn'  => 'mysql:host=localhost;dbname=CPANELUSER_trinetri;charset=utf8mb4',
  // 'db_user' => 'CPANELUSER_portal',
  // 'db_pass' => 'the database password',
  'db_dsn' => '',
  'db_user' => '',
  'db_pass' => '',

  // Long random text. The lab software sends it in the X-Lab-Key header to create orders, update status, upload reports, answer chats and tickets.
  'lab_api_key' => '',

  // Mobile-number OTP, sent on WhatsApp only (see SETUP.md). Leave otp_provider empty to keep OTP switched off.
  // Set it to 'live' after filling in the two WhatsApp lines below.
  'otp_provider' => '',
  // WhatsApp Business Cloud API (Meta): needs an approved "authentication" message template
  // 'wa_phone_id' => 'PHONE NUMBER ID FROM META', 'wa_token' => 'PERMANENT ACCESS TOKEN', 'wa_template' => 'otp_code', 'wa_lang' => 'en',
  // 'site_dir' => '/home/CPANELUSER/public_html',   // only if catalog.js is NOT in the folder above portal-api
  // 'wa_verify_token' => 'trinetri-wa-7Kq92xPd4Lm8Vz3Tn6',   // any text you choose; paste the same in Meta's Verify token box

  // OTP login (no passwords). Choose ONE way to send the OTP:
  //  A) Meta WhatsApp Cloud API:  'otp_provider' => 'whatsapp', 'wa_phone_id' => '...', 'wa_token' => '...', 'wa_template' => 'your_otp_template_name', 'wa_lang' => 'en',
  //  B) AiSensy:                  'otp_provider' => 'aisensy', 'aisensy_otp_campaign' => 'your_otp_campaign_name',   (uses aisensy_key below; add 'aisensy_otp_button' => false, if your OTP template has no button)
  // Report-ready WhatsApp message (AiSensy). The key is secret: keep it only in this file, never on GitHub.
  // 'aisensy_key' => 'YOUR NEW AISENSY API KEY', 'aisensy_campaign' => 'report_ready',
  // optional, a separate template for the referring doctor (same fields as the patient one: {{1}} and {{2}} patient name, {{3}} order, {{4}} tests, {{5}} date): 'aisensy_doctor_campaign' => 'report_doctor',

  // Website addresses allowed to call this API (comma separated, no trailing slash).
  'allowed_origins' => 'https://trinetridiagnostics.com,https://www.trinetridiagnostics.com',
];
