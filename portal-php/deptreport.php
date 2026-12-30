<?php
/* Department-wise reports. Tests have no department field in the catalogue, so each test is placed in a department by its name (first matching rule wins). */
const DEPT_RULES = [
  ['Coagulation', '#\b(PT|INR|APTT|PTT|PROTHROMBIN|D-?DIMER|FIBRINOGEN|COAGULATION|FACTOR (II|V|VII|VIII|IX|X|XI|XII|XIII)|CLOTTING|BLEEDING TIME|LUPUS|ANTITHROMBIN|PROTEIN [CS]\b|PLATELET AGG)#iu'],
  ['Histopathology & Cytology', '#BIOPSY|HISTOPATH|CYTOLOG|FNAC|PAP SMEAR|IMMUNOHISTO|\bIHC\b|SPECIMEN|TISSUE|FROZEN SECTION|BLOCK|SLIDE REVIEW|MARROW#iu'],
  ['Molecular & Genetics', '#\bPCR\b|\bDNA\b|\bRNA\b|GENOTYP|GENETIC|KARYO|\bFISH\b|MUTATION|\bNGS\b|\bHLA\b|CHROMOSOM|PHARMACOGEN|VIRAL LOAD|QUANTITATIVE|BRCA|MICROARRAY|EXOME|GENOME|NIPT|THALASSEMIA MUTATION|TRANSLOCATION|REARRANGEMENT|FLOW CYTOMETRY|LEUKEMIA|LYMPHOMA|MYELOMA|MRD|\bBCR\b|\bJAK|GENEMAP|SEQUENCING|MULTIPLEX|\bETO\b|CARDIOMAP|\bAML|\bC MYC|\bMAP\b#iu'],
  ['Allergy', '#ALLERG#iu'],
  ['Microbiology', '#CULTURE|SENSITIVITY|\bAFB\b|GRAM|\bKOH\b|STAIN|MYCO|\bTB\b|FUNGAL|FUNGUS|\bZN\b|BACTER|\bMGIT\b|PARASIT|OVA|CYST|MICROFILARIA|SMEAR FOR|BIOFIRE|GALACTOMANNAN#iu'],
  ['Toxicology & Drug levels', '#DRUG|TOXIC|ALCOHOL|HEAVY METAL|\bLEAD\b|MERCURY|ARSENIC|AMPHET|OPIATE|CANNAB|COCAINE|BENZODIAZ|PHENYTOIN|LITHIUM|VALPROIC|CARBAMAZEPINE|DIGOXIN|CYCLOSPORIN|TACROLIMUS|METHOTREX|VANCOMYCIN|GENTAMICIN|NICOTINE|COTININE|ALUMINIUM|ANTIMONY|BARIUM|BERYLLIUM|BISMUTH|CADMIUM|CAESIUM|CHROMIUM|COBALT|MANGANESE|MOLYBDENUM|NICKEL|SILVER|STRONTIUM|THALLIUM|\bTIN\b|URANIUM|VANADIUM|BARBITUR|ETHANOL|KETAMINE|MDMA|METHADONE|METHAQUALONE|MORPHINE|PHENCYCLIDINE|PROPOXYPHENE|PHENOBARBITAL#iu'],
  ['Serology & Immunology', '#\bHIV\b|HBSAG|HBEAG|\bHCV\b|\bHBV\b|HEPATITIS|VDRL|\bRPR\b|WIDAL|DENGUE|TYPHI|TYPHOID|\bANA\b|ANTI[ -]|ANTIBOD|AUTO|RHEUMATOID|\bRA FACTOR|\bASO\b|\bCRP\b|C-?REACTIVE|\bIG[GMAED]\b|IMMUNOGLOBULIN|COMPLEMENT|\bC[34]\b|TOXOPLASMA|RUBELLA|\bCMV\b|HERPES|\bEBV\b|CHIKUNGUNYA|LEPTO|BRUCELLA|\bENA\b|DSDNA|\bANCA\b|\bTTG\b|CELIAC|CARDIOLIPIN|TORCH|MALARIA|\bFILARIA|SYPHILIS|\bH\.? ?PYLORI|CHLAMYDIA|MYCOPLASMA|SCRUB|\bIGRA\b|QUANTIFERON|MANTOUX|ELISA|TREPONEMA#iu'],
  ['Hormones & Immunoassay', '#\bTSH\b|\bT[34]\b|FT[34]|THYROID|THYROXINE|\bFSH\b|\bLH\b|PROLACTIN|ESTRADIOL|PROGESTERONE|TESTOSTERONE|CORTISOL|ACTH|\bPTH\b|PARATHYROID|INSULIN|C-?PEPTIDE|GROWTH HORMONE|\bIGF|VITAMIN D|VITAMIN B ?12|\bB12\b|FOLATE|FOLIC|FERRITIN|ALDOSTERONE|RENIN|DHEA|\bAMH\b|MULLERIAN|\bHCG\b|\bPSA\b|\bCEA\b|\bCA ?\d|CA-\d|\bAFP\b|ALPHA FETO|TUMOU?R|MARKER|CALCITONIN|TROPONIN|PRO-?BNP|\bBNP\b|CK-?MB|HOMOCYST|PROCALCITONIN|THYROGLOBULIN|\bSHBG\b|OSTEOCALCIN|GASTRIN|CATECHOL|METANEPH|SEROTONIN|ERYTHROPOIETIN|17 ?OH|DOUBLE MARKER|TRIPLE MARKER|QUAD MARKER|HORMONE|ADRENO|VASOPRESSIN|OXYTOCIN|LEPTIN|ADIPONECTIN|CORTICOSTERONE|PEPTIDE|ANDROSTENEDIONE|INHIBIN|CHROMOGRANIN|INTERLEUKIN|PLACENTAL|TYROSINE KINASE|ESTRIOL|LP-PLA2#iu'],
  ['Haematology', '#\bCBC\b|HEMOGRAM|HAEMOGRAM|HEMOGLOBIN|HAEMOGLOBIN|\bHB\b|\bESR\b|PERIPHERAL|\bSMEAR\b|RETIC|\bPCV\b|HEMATOCRIT|HAEMATOCRIT|PLATELET|\bTLC\b|\bDLC\b|WBC|\bRBC\b|BLOOD GROUP|\bABO\b|COOMBS|SICKL|ELECTROPHORESIS|G6PD|EOSINOPHIL|\bMCV\b|LEUKOCYTE|LEUCOCYTE|NEUTROPHIL|LYMPHOCYTE|\bAEC\b|BLOOD COUNT|OSMOTIC FRAGILITY|HAPTOGLOBIN|\bRH\b TYPING|CROSS ?MATCH|\bLE CELL#iu'],
  ['Clinical Pathology', '#URINE|URINARY|\bSTOOL|FAECES|FAECAL|FECAL|SEMEN|SPUTUM|\bFLUID\b|\bCSF\b|PLEURAL|ASCITIC|SYNOVIAL|OCCULT|CALCULUS|CALCULI|STONE|PREGNANCY TEST|\bUPT\b|BENCE|REDUCING SUBSTANCE|SPERM#iu'],
  ['Clinical Biochemistry', '#GLUCOSE|SUGAR|HBA1C|GLYCOSYLATED|GLYCATED|LIPID|CHOLESTEROL|TRIGLYC|\bHDL\b|\bLDL\b|\bVLDL\b|CREATININE|UREA|\bBUN\b|URIC|BILIRUBIN|SGOT|SGPT|\bAST\b|\bALT\b|ALKALINE|\bGGT\b|PROTEIN|ALBUMIN|GLOBULIN|CALCIUM|PHOSPH|MAGNES|SODIUM|POTASSIUM|CHLORIDE|ELECTROLYTE|\bIRON\b|\bTIBC\b|TRANSFERRIN|AMYLASE|LIPASE|\bLDH\b|\bCPK\b|\bCK\b|ACID PHOSPHATASE|\bADA\b|ZINC|COPPER|VITAMIN|\bLFT\b|\bKFT\b|\bRFT\b|BICARB|AMMONIA|LACTATE|OSMOLALITY|HOMA|FRUCTOSAMINE|CHOLINESTERASE|\bANION|\bGTT\b|TOLERANCE|\bBLOOD SUGAR|\bFBS\b|\bPPBS\b|\bRBS\b|MICROALBUMIN|\bACR\b|SELENIUM|CARNITINE|BILE ACID|ENZYME|LIVER|KIDNEY|RENAL|CARDIAC|PANCREA|ALDOLASE|DEHYDROGENASE|ANTITRYPSIN|CERULOPLASMIN|KETONE|PYRUVATE|SIALIC|MYOGLOBIN|DEAMINASE|GLUCOSAMINIDASE|ANHYDROGLUCITOL|LIGHT CHAIN#iu'],
];

function deptOf($key, $name) {
  if (strpos((string)$key, 'K:') === 0) return 'Health packages';
  foreach (DEPT_RULES as $r) if (preg_match($r[1], (string)$name)) return $r[0];
  return 'Other';
}
function deptOut($key, $name) { return strpos((string)$key, 'O:') === 0 || stripos((string)$name, '(outlab)') !== false; }
function deptMedian($a) { if (!$a) return null; sort($a); $n = count($a); return $n % 2 ? $a[intdiv($n, 2)] : ($a[$n / 2 - 1] + $a[$n / 2]) / 2; }
/* one pass over orders in [from, to): per department tests, revenue, orders, turnaround, referral and visit split, top tests, daily series */
function deptCollect($from, $to, $tz) {
  $D = []; $days = [];
  foreach (all('SELECT code, tests, amount, created, kind, ref_doctor, status, res_status, approved_at FROM orders WHERE created>=? AND created<?', [$from, $to]) as $o) {
    $di = (int)floor(((int)$o['created'] + $tz * 60000) / 86400000); $seen = [];
    foreach (json_decode($o['tests'], true) ?: [] as $t) {
      $nm = (string)($t['name'] ?? ''); $k = (string)($t['key'] ?? ''); $d = deptOf($k, $nm); $pr = (int)($t['price'] ?? 0);
      if (!isset($D[$d])) $D[$d] = ['name' => $d, 'tests' => 0, 'revenue' => 0, 'orders' => 0, 'out_tests' => 0, 'out_rev' => 0, 'tat' => [], 'ref' => 0, 'home' => 0, 'pending' => 0, 'top' => [], 'daily' => []];
      $x =& $D[$d]; $x['tests']++; $x['revenue'] += $pr; if (deptOut($k, $nm)) { $x['out_tests']++; $x['out_rev'] += $pr; }
      if (!isset($x['top'][$nm])) $x['top'][$nm] = ['name' => $nm, 'n' => 0, 'rev' => 0]; $x['top'][$nm]['n']++; $x['top'][$nm]['rev'] += $pr;
      if (!isset($x['daily'][$di])) $x['daily'][$di] = ['tests' => 0, 'revenue' => 0]; $x['daily'][$di]['tests']++; $x['daily'][$di]['revenue'] += $pr;
      if (!isset($seen[$d])) { $seen[$d] = 1; $x['orders']++; if ($o['ref_doctor'] !== null && trim((string)$o['ref_doctor']) !== '') $x['ref']++; if ($o['kind'] === 'home') $x['home']++;
        if ($o['res_status'] === 'approved' && $o['approved_at']) $x['tat'][] = max(0, ((int)$o['approved_at'] - (int)$o['created']) / 3600000); else $x['pending']++; }
      unset($x);
    }
  }
  return $D;
}
/* packages sold in [from, to): per package how many, revenue, and how many were walk-in or home collection orders */
function pkgCollect($from, $to, $tz) {
  $P = []; $days = []; $orders = 0;
  foreach (all("SELECT tests, created, kind FROM orders WHERE created>=? AND created<? AND tests LIKE '%\"K:%'", [$from, $to]) as $o) {
    $home = $o['kind'] === 'home'; $di = (int)floor(((int)$o['created'] + $tz * 60000) / 86400000); $has = false;
    foreach (json_decode($o['tests'], true) ?: [] as $t) {
      $k = (string)($t['key'] ?? ''); if (strpos($k, 'K:') !== 0) continue; $has = true; $pr = (int)($t['price'] ?? 0); $nm = (string)($t['name'] ?? $k);
      if (!isset($P[$k])) $P[$k] = ['key' => $k, 'name' => $nm, 'sold' => 0, 'revenue' => 0, 'walkin' => 0, 'home' => 0, 'walkin_rev' => 0, 'home_rev' => 0];
      $P[$k]['sold']++; $P[$k]['revenue'] += $pr; if ($home) { $P[$k]['home']++; $P[$k]['home_rev'] += $pr; } else { $P[$k]['walkin']++; $P[$k]['walkin_rev'] += $pr; }
      if (!isset($days[$di])) $days[$di] = ['walkin' => 0, 'home' => 0]; $days[$di][$home ? 'home' : 'walkin']++;
    }
    if ($has) $orders++;
  }
  return [$P, $days, $orders];
}
function pkgTotals($P) { $t = ['sold' => 0, 'revenue' => 0, 'walkin' => 0, 'home' => 0, 'walkin_rev' => 0, 'home_rev' => 0]; foreach ($P as $p) foreach ($t as $k => $_) $t[$k] += $p[$k]; return $t; }
function deptRoutes($path, $m, $s) {
  if ($path === '/staff/reports/packages' && $m === 'GET') {
    need($s, 'office');
    $from = (int)($_GET['from'] ?? 0); $to = (int)($_GET['to'] ?? nowms()); $tz = (int)($_GET['tz'] ?? 330);
    if ($to <= $from || $to - $from > 366 * 86400000) throw bad('Choose a range of up to one year.');
    $len = $to - $from; list($cur, $days, $ord) = pkgCollect($from, $to, $tz); list($prev) = pkgCollect($from - $len, $from, $tz);
    $rows = array_values($cur); usort($rows, function ($a, $b) { return $b['sold'] <=> $a['sold'] ?: $b['revenue'] <=> $a['revenue']; });
    foreach ($rows as &$r) { $p = $prev[$r['key']] ?? null; $r['prev_sold'] = $p ? $p['sold'] : 0; $r['prev_revenue'] = $p ? $p['revenue'] : 0; $r['avg_price'] = $r['sold'] ? round($r['revenue'] / $r['sold']) : 0; } unset($r);
    $dayFrom = (int)floor(($from + $tz * 60000) / 86400000); $dayTo = (int)floor(($to - 1 + $tz * 60000) / 86400000); $series = [];
    for ($i = $dayFrom; $i <= $dayTo; $i++) $series[] = ['day' => $i, 'walkin' => $days[$i]['walkin'] ?? 0, 'home' => $days[$i]['home'] ?? 0];
    $bk = []; $cr = [];
    foreach (all("SELECT code, name, tests, kind, created, created_by FROM orders WHERE created>=? AND created<? AND tests LIKE '%\"K:%' ORDER BY created DESC", [$from, $to]) as $o) {
      $by = trim((string)$o['created_by']) !== '' ? (string)$o['created_by'] : 'Online booking (customer)'; $pk = []; $rev = 0;
      foreach (json_decode($o['tests'], true) ?: [] as $t) { if (strpos((string)($t['key'] ?? ''), 'K:') === 0) { $pk[] = (string)($t['name'] ?? ''); $rev += (int)($t['price'] ?? 0); } }
      if (!isset($cr[$by])) $cr[$by] = ['name' => $by, 'orders' => 0, 'packages' => 0, 'revenue' => 0]; $cr[$by]['orders']++; $cr[$by]['packages'] += count($pk); $cr[$by]['revenue'] += $rev;
      if (count($bk) < 1000) $bk[] = ['code' => $o['code'], 'patient' => $o['name'], 'packages' => $pk, 'revenue' => $rev, 'kind' => $o['kind'], 'created' => (int)$o['created'], 'by' => $by];
    }
    $cr = array_values($cr); usort($cr, function ($a, $b) { return $b['packages'] <=> $a['packages']; });
    out(['bookings' => $bk, 'by_creator' => $cr, 'packages' => $rows, 'totals' => pkgTotals($cur), 'prev' => pkgTotals($prev), 'orders' => $ord, 'series' => $series, 'from' => $from, 'to' => $to]);
  }
  if ($path === '/staff/reports/payments' && $m === 'GET') {
    need($s, 'office');
    $from = (int)($_GET['from'] ?? 0); $to = (int)($_GET['to'] ?? nowms()); $tz = (int)($_GET['tz'] ?? 330);
    if ($to <= $from || $to - $from > 366 * 86400000) throw bad('Choose a range of up to one year.');
    $modes = ['cash' => ['n' => 0, 'amount' => 0], 'upi' => ['n' => 0, 'amount' => 0], 'card' => ['n' => 0, 'amount' => 0], 'online' => ['n' => 0, 'amount' => 0], 'other' => ['n' => 0, 'amount' => 0]];
    $days = []; $list = []; $billed = 0; $paidT = 0; $unpaid = 0; $nOrd = 0;
    foreach (all('SELECT code, name, amount, paid, pay_mode, created FROM orders WHERE created>=? AND created<? ORDER BY created DESC', [$from, $to]) as $r) {
      $nOrd++; $billed += (int)$r['amount']; $pd = (int)$r['paid']; $paidT += $pd; $unpaid += max(0, (int)$r['amount'] - $pd);
      if ($pd < 1) continue;
      $mk = strtolower((string)$r['pay_mode']); if (!isset($modes[$mk])) $mk = 'other';
      $modes[$mk]['n']++; $modes[$mk]['amount'] += $pd; $di = (int)floor(((int)$r['created'] + $tz * 60000) / 86400000);
      if (!isset($days[$di])) $days[$di] = ['day' => $di, 'cash' => 0, 'upi' => 0, 'card' => 0, 'online' => 0, 'other' => 0]; $days[$di][$mk] += $pd;
      if (count($list) < 1000) $list[] = ['code' => $r['code'], 'name' => $r['name'], 'paid' => $pd, 'mode' => $mk, 'created' => (int)$r['created']];
    }
    ksort($days);
    out(['modes' => $modes, 'days' => array_values($days), 'orders' => $list, 'billed' => $billed, 'collected' => $paidT, 'due' => $unpaid, 'order_count' => $nOrd, 'from' => $from, 'to' => $to]);
  }
  if ($path !== '/staff/reports/departments' || $m !== 'GET') return;
  need($s, 'office');
  $from = (int)($_GET['from'] ?? 0); $to = (int)($_GET['to'] ?? nowms()); $tz = (int)($_GET['tz'] ?? 330);
  if ($to <= $from || $to - $from > 366 * 86400000) throw bad('Choose a range of up to one year.');
  $len = $to - $from; $cur = deptCollect($from, $to, $tz); $prev = deptCollect($from - $len, $from, $tz);
  $totR = 0; $totT = 0; foreach ($cur as $d) { $totR += $d['revenue']; $totT += $d['tests']; }
  $dayFrom = (int)floor(($from + $tz * 60000) / 86400000); $dayTo = (int)floor(($to - 1 + $tz * 60000) / 86400000);
  $rows = [];
  foreach ($cur as $nm => $d) {
    $p = $prev[$nm] ?? null; $tat = $d['tat']; $top = array_values($d['top']); usort($top, function ($a, $b) { return $b['n'] <=> $a['n'] ?: $b['rev'] <=> $a['rev']; });
    $series = []; for ($i = $dayFrom; $i <= $dayTo; $i++) $series[] = ['day' => $i, 'tests' => $d['daily'][$i]['tests'] ?? 0, 'revenue' => $d['daily'][$i]['revenue'] ?? 0];
    $rows[] = ['name' => $nm, 'tests' => $d['tests'], 'revenue' => $d['revenue'], 'orders' => $d['orders'], 'share' => $totR ? round($d['revenue'] * 100 / $totR, 1) : 0, 'avg_price' => $d['tests'] ? round($d['revenue'] / $d['tests']) : 0,
      'prev_tests' => $p ? $p['tests'] : 0, 'prev_revenue' => $p ? $p['revenue'] : 0, 'out_tests' => $d['out_tests'], 'out_rev' => $d['out_rev'],
      'tat_med' => ($md = deptMedian($tat)) === null ? null : round($md, 1), 'tat_avg' => $tat ? round(array_sum($tat) / count($tat), 1) : null, 'reported' => count($tat), 'pending' => $d['pending'],
      'ref_pct' => $d['orders'] ? round($d['ref'] * 100 / $d['orders']) : 0, 'home_pct' => $d['orders'] ? round($d['home'] * 100 / $d['orders']) : 0, 'top' => array_slice($top, 0, 8), 'series' => $series];
  }
  usort($rows, function ($a, $b) { return $b['revenue'] <=> $a['revenue']; });
  $prevR = 0; $prevT = 0; foreach ($prev as $d) { $prevR += $d['revenue']; $prevT += $d['tests']; }
  /* pending work right now (all open orders, not only this period) */
  $open = []; foreach (all("SELECT tests FROM orders WHERE res_status<>'approved' AND created>=?", [nowms() - 60 * 86400000]) as $o) foreach (json_decode($o['tests'], true) ?: [] as $t) { $d = deptOf($t['key'] ?? '', $t['name'] ?? ''); $open[$d] = ($open[$d] ?? 0) + 1; }
  out(['from' => $from, 'to' => $to, 'tz' => $tz, 'day_from' => $dayFrom, 'totals' => ['tests' => $totT, 'revenue' => $totR, 'prev_tests' => $prevT, 'prev_revenue' => $prevR], 'departments' => $rows, 'open' => $open, 'note' => 'Departments are assigned from the test name. Revenue is the list price of each test before any bill discount.']);
}
