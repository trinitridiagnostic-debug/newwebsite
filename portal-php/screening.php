<?php
/* Pre-screening test for people applying to join as a phlebotomist.
   The questions and the right answers live here on the server; the page only gets the questions. */
const SCR_PASS = 70, SCR_MINUTES = 20;
function scrBank() {
  return [
    ['Which tube cap colour is used for a serum sample (clot activator)?', ['Purple', 'Yellow', 'Grey', 'Green'], 1],
    ['A CBC (complete blood count) sample is collected in which tube?', ['Purple (EDTA)', 'Yellow (serum)', 'Black (ESR)', 'Grey (fluoride)'], 0],
    ['Blood sugar (glucose) samples are best collected in which tube?', ['Purple', 'Green', 'Grey / ash (fluoride)', 'Yellow'], 2],
    ['How long can a tourniquet stay on the arm before it must be released?', ['Up to 5 minutes', 'Not more than 1 minute', 'Until the sample is collected', '10 minutes'], 1],
    ['Before collecting a sample, how should the patient be identified?', ['By the address only', 'By asking "Are you Mr. Kumar?"', 'By name plus a second detail such as age, mobile or order ID', 'By the order of arrival'], 2],
    ['Which vein is usually preferred for a routine blood draw?', ['Median cubital vein', 'Vein on the wrist', 'Vein on the back of the foot', 'Jugular vein'], 0],
    ['At what angle is the needle usually inserted into the vein?', ['90 degrees', '45 to 60 degrees', '15 to 30 degrees', '0 degrees'], 2],
    ['What should you do first if you have an accidental needle-stick injury?', ['Ignore it and continue', 'Wash the area well with soap and water and report it to the lab', 'Put the needle back in the cover and carry on', 'Wait to see if it bleeds'], 1],
    ['Where should used needles be thrown?', ['In a puncture-proof sharps container', 'In a normal dustbin', 'In a plastic bag', 'Down the drain'], 0],
    ['How long should a patient fast before a fasting blood sugar (FBS) test?', ['No fasting is needed', '8 to 12 hours', '2 hours', '24 hours'], 1],
    ['What is used to clean the skin before a venipuncture, and what must you do after?', ['Dry cotton; start at once', 'Water; wipe with a cloth', '70% alcohol swab; let it dry before the needle goes in', 'Perfume; wait one hour'], 2],
    ['What can cause haemolysis (broken red cells) in a sample?', ['Gently mixing the tube', 'Shaking the tube hard or pulling the plunger too fast', 'Labelling the tube', 'Storing it upright'], 1],
    ['When should you label the sample tubes?', ['After you reach the lab', 'At the time of collection, in front of the patient', 'The next morning', 'Never, the lab will label them'], 1],
    ['A patient feels faint during the draw. What should you do?', ['Continue and finish quickly', 'Remove the needle and tourniquet, make the patient lie down and call for help', 'Give the patient water to drink while the needle is in', 'Ask the patient to stand up'], 1],
    ['The patient has an IV drip running on one arm. Where should you draw blood from?', ['From the same arm above the drip', 'From the same arm below the drip', 'From the other arm', 'From the drip tube'], 2],
    ['After withdrawing the needle, what should you do?', ['Ask the patient to bend the arm tightly', 'Apply gentle pressure with cotton with the arm straight', 'Rub the site hard', 'Leave it open'], 1],
    ['Used cotton and gloves with blood on them should go into which bag?', ['Yellow bag (bio-medical waste)', 'Black bag (normal waste)', 'Blue bag (glass)', 'Any bag'], 0],
    ['The patient says no to the test just before you start. What do you do?', ['Convince them to continue at any cost', 'Respect the decision, do not force, and inform the lab', 'Collect the sample quietly', 'Shout at them'], 1],
    ['When should you wash or sanitise your hands and change gloves?', ['Only at the start of the day', 'Before and after every patient', 'Only when gloves look dirty', 'Once a week'], 1],
    ['You are going to be late for a home visit. What is the right thing to do?', ['Say nothing and arrive late', 'Inform the lab and the patient early with the new time', 'Skip the visit without telling anyone', 'Send someone else without telling'], 1],
  ];
}
function scrPublic($m) {
  $bank = scrBank();
  if ($m === 'GET') {
    $qs = []; foreach ($bank as $i => $b) { $o = []; foreach ($b[1] as $k => $t) $o[] = ['i' => $k, 't' => $t]; $qs[] = ['id' => $i, 'q' => $b[0], 'o' => $o]; }
    out(['questions' => $qs, 'pass' => SCR_PASS, 'minutes' => SCR_MINUTES]);
  }
  $b = body(); $ip = isset($_SERVER['REMOTE_ADDR']) ? $_SERVER['REMOTE_ADDR'] : 'x';
  $k = 'sc:' . substr(hash('sha256', $ip), 0, 20); $a = attempt($k); $now = nowms();
  if ($now - $a['t'] > 3600000) { $a['t'] = $now; $a['n'] = 0; } $a['n']++;
  if ($a['n'] > 15) throw new HttpErr(429, 'Too many attempts. Please try again later.');
  saveAttempt($k, $a);
  $name = clean(field($b, 'name'), 60); $mob = preg_replace('/\D/', '', (string)field($b, 'mobile')); $mob = strlen($mob) >= 10 ? substr($mob, -10) : $mob;
  if (mb_strlen($name) < 2) throw bad('Please enter your name.'); if (!preg_match('/^[6-9]\d{9}$/', $mob)) throw bad('Enter a valid 10-digit mobile number.');
  $ans = isset($b['answers']) && is_array($b['answers']) ? $b['answers'] : []; $score = 0; $clean = [];
  foreach ($bank as $i => $q) { $v = $ans[$i] ?? ($ans[(string)$i] ?? null); $v = is_numeric($v) ? (int)$v : -1; $clean[$i] = $v; if ($v === $q[2]) $score++; }
  $total = count($bank); $pct = (int)round($score * 100 / $total); $passed = $pct >= SCR_PASS ? 1 : 0;
  q('INSERT INTO screening (name, mobile, district, experience, score, total, passed, answers, created) VALUES (?,?,?,?,?,?,?,?,?)',
    [$name, $mob, clean(field($b, 'district'), 40), clean(field($b, 'experience'), 40), $score, $total, $passed, json_encode($clean), $now]);
  out(['score' => $score, 'total' => $total, 'pct' => $pct, 'passed' => $passed === 1, 'pass' => SCR_PASS]);
}
function scrStaff($s) {
  need($s, 'assign');
  out(['results' => array_map(function ($x) { return ['id' => (int)$x['id'], 'name' => $x['name'], 'mobile' => $x['mobile'], 'district' => (string)$x['district'], 'experience' => (string)$x['experience'], 'score' => (int)$x['score'], 'total' => (int)$x['total'], 'passed' => (int)$x['passed'] === 1, 'created' => (int)$x['created']]; },
    all('SELECT * FROM screening ORDER BY created DESC LIMIT 200')), 'pass' => SCR_PASS]);
}
function scrDetail($s, $id) {
  need($s, 'assign'); $x = one('SELECT * FROM screening WHERE id=?', [(int)$id]); if (!$x) throw new HttpErr(404, 'Result not found.');
  $ans = json_decode((string)$x['answers'], true) ?: []; $qs = [];
  foreach (scrBank() as $i => $q) { $c = isset($ans[$i]) ? (int)$ans[$i] : -1; $qs[] = ['q' => $q[0], 'chosen' => $c >= 0 && isset($q[1][$c]) ? $q[1][$c] : '(not answered)', 'right' => $q[1][$q[2]], 'ok' => $c === $q[2]]; }
  out(['name' => $x['name'], 'score' => (int)$x['score'], 'total' => (int)$x['total'], 'questions' => $qs]);
}
