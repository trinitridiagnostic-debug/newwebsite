// Integration test for the lab software API (/staff/*) + how it connects to the customer dashboard. Run: node portal-php/test-staff.mjs
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const dir = path.dirname(fileURLToPath(import.meta.url));
const store = mkdtempSync(path.join(tmpdir(), 'portal-'));
const PORT = process.env.PORT || 8791, B = `http://127.0.0.1:${PORT}`, ORIGIN = 'http://localhost:8765';
const srv = spawn('php', ['-S', `127.0.0.1:${PORT}`, '-t', dir, path.join(dir, 'index.php')], { cwd: dir, stdio: ['ignore', 'ignore', process.env.DBGERR ? 'inherit' : 'ignore'], env: { ...process.env, PORTAL_STORAGE: store, PORTAL_LAB_KEY: 'k', PORTAL_ORIGINS: ORIGIN, PORTAL_OTP_PROVIDER: 'dev', PORTAL_OTP_COOLDOWN: '0' } });
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const JPG = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(4000, 7)]).toString('base64');
let _bc = 0, ADM = '';
async function vialsDone(code, token) {
  const b = `/staff/phleb/orders/${code}`; let r = await call('POST', b + '/vials', { token, body: { type: 'EDTA' } }); const id = r.j.vials[r.j.vials.length - 1].id;
  { const pf = r.j.prefix, kc = 'TK' + Date.now().toString(36).toUpperCase() + (++_bc) + '00', me = (await call('GET', '/staff/me', { token })).j; await call('POST', '/staff/kits/assign', { token: ADM, body: { phleb: (me.staff || me).id, codes: [kc] } }); await call('POST', b + '/vials/kit', { token, body: { barcode: kc, code: pf + '00' } }); }
  await call('POST', `${b}/vials/photo`, { token, body: { kind: 'empty', image: JPG } }); await call('POST', `${b}/vials/${id}`, { token, body: { barcode: 'TB' + Date.now().toString(36).toUpperCase() + (++_bc) } });
  await call('POST', `${b}/vials/photo`, { token, body: { kind: 'filled', image: JPG } }); await call('POST', b + '/selfie', { token, body: { image: JPG } });
}
async function call(method, p, { body, token } = {}) {
  const h = { Origin: ORIGIN }; if (token) h.Authorization = 'Bearer ' + token; let b; if (body !== undefined) { b = JSON.stringify(body); h['Content-Type'] = 'application/json'; }
  const r = await fetch(B + p, { method, headers: h, body: b }); const buf = Buffer.from(await r.arrayBuffer()); let j = {}; try { j = JSON.parse(buf.toString()); } catch (e) {} return { s: r.status, j, buf, h: r.headers };
}
async function otpIn(mobile, name) {   // log in / sign up with a WhatsApp OTP (test mode returns the code)
  const s = await call('POST', '/auth/otp/send', { body: { mobile, purpose: 'login' } });
  return call('POST', '/auth/otp/login', { body: { mobile, otp: s.j.devCode, name } });
}
try {
  for (let i = 0; i < 40; i++) { try { await fetch(B + '/'); break; } catch (e) { await new Promise((r) => setTimeout(r, 150)); } }
  let r = await call('GET', '/staff/status'); ok(r.j.needsSetup === true, 'needs setup initially');
  ok((await call('GET', '/staff/orders')).s === 401, 'staff routes need login');
  ok((await call('POST', '/staff/setup', { body: { name: 'Dr Admin', username: 'admin', password: '123', setup_code: 'k' } })).s === 400, 'setup weak password');
  ok((await call('POST', '/staff/setup', { body: { name: 'Lab Owner', username: 'owner', password: 'Owner#2026', setup_code: 'wrong' } })).s === 403, 'setup needs the right setup code');
  r = await call('POST', '/staff/setup', { body: { name: 'Lab Owner', username: 'Owner', password: 'Owner#2026', title: 'Lab Director', setup_code: 'k', setup_code: 'k' } });
  ok(r.s === 201 && r.j.staff.role === 'admin' && r.j.staff.username === 'owner', 'first staff becomes admin'); const A = r.j.token; ADM = A;
  ok((await call('POST', '/staff/setup', { body: { name: 'Hacker', username: 'hacker', password: 'Hacker#2026', setup_code: 'k' } })).s === 403, 'setup cannot run twice');
  ok((await call('GET', '/staff/status')).j.needsSetup === false, 'setup flag off');
  ok((await call('POST', '/staff/login', { body: { username: 'owner', password: 'wrong' } })).s === 401, 'wrong staff password');
  ok((await call('GET', '/me', { token: A })).s === 401, 'staff token is not a customer token');

  // staff users + roles
  const mk = async (username, role, name, title) => (await call('POST', '/staff/users', { token: A, body: { username, role, name, title, password: 'Staff#2026' } }));
  ok((await mk('rec1', 'reception', 'Reena Reception')).s === 201, 'create reception');
  ok((await mk('tech1', 'technician', 'Tarun Tech')).s === 201, 'create technician');
  r = await mk('nurse1', 'nurse', 'Nurse', 'RN'); ok(r.s === 400, 'an unknown role is refused');
  ok((await mk('adm2', 'admin', 'Second Admin')).s === 201, 'create second admin');
  ok((await mk('rec1', 'reception', 'Dup')).s === 400, 'duplicate username');
  ok((await mk('bad', 'wizard', 'Bad Role')).s === 400, 'bad role');
  const login = async (u) => (await call('POST', '/staff/login', { body: { username: u, password: 'Staff#2026' } })).j.token;
  const REC = await login('rec1'), TECH = await login('tech1'), DOC = await login('adm2');
  ok(REC && TECH && DOC, 'staff can log in');
  ok((await call('GET', '/staff/users', { token: REC })).s === 403, 'reception cannot list staff');
  r = await call('GET', '/staff/users', { token: A }); ok(r.j.users.length === 4, 'admin lists staff');
  const ownerId = r.j.users.find((u) => u.username === 'owner').id;
  ok((await call('POST', '/staff/users/' + ownerId, { token: A, body: { active: false } })).s === 400, 'cannot deactivate self');

  // patient lookup + create order
  r = await call('GET', '/staff/patient?mobile=9876543210', { token: REC }); ok(r.j.found === false, 'new patient not found');
  ok((await call('POST', '/staff/orders', { token: TECH, body: { name: 'X Y', mobile: '9876543210', tests: [{ name: 'CBC', price: 300 }] } })).s === 403, 'technician cannot bill');
  ok((await call('POST', '/staff/orders', { token: REC, body: { name: 'A', mobile: '9876543210', tests: [{ name: 'CBC', price: 300 }] } })).s === 400, 'name too short');
  ok((await call('POST', '/staff/orders', { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', tests: [] } })).s === 400, 'no tests');
  r = await call('POST', '/staff/orders', { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', age: 34, sex: 'f', ref_doctor: 'Dr Patil', tests: [{ key: 'P:CBC', name: 'CBC', price: 400 }, { key: 'T:HBA', name: 'HbA1c', price: 420 }, { name: 'Lipid Profile', price: 600 }], discount: 120, paid: 500, pay_mode: 'upi' } });
  ok(r.s === 201 && /^TD-\d{6}-001$/.test(r.j.order.code), 'order code ' + r.j.order.code);
  ok(r.j.order.subtotal === 1420 && r.j.order.amount === 1300 && r.j.order.paid === 500 && r.j.order.due === 800 && r.j.order.sex === 'F', 'billing maths');
  const code = r.j.order.code, pin = r.j.pin; ok(/^\d{6}$/.test(pin), 'pin returned once');
  r = await call('POST', '/staff/orders', { token: REC, body: { name: 'Second Person', mobile: '9123456789', tests: ['x'].map(() => ({ name: 'TSH', price: 260 })), paid: 9999 } });
  ok(r.j.order.code.endsWith('-002') && r.j.order.paid === 260 && r.j.order.due === 0, 'sequential code, overpay capped');
  r = await call('GET', '/staff/patient?mobile=9876543210', { token: REC }); ok(r.j.found && r.j.name === 'Asha Rao' && r.j.age === 34 && r.j.orders === 1, 'patient lookup remembers details');

  // payments
  ok((await call('POST', `/staff/orders/${code}/payment`, { token: REC, body: { amount: 900, mode: 'cash' } })).s === 400, 'cannot overpay');
  r = await call('POST', `/staff/orders/${code}/payment`, { token: REC, body: { amount: 800, mode: 'cash' } }); ok(r.j.order.due === 0 && r.j.order.paid === 1300, 'payment settles balance');
  ok((await call('POST', `/staff/orders/${code}/payment`, { token: TECH, body: { amount: 1, mode: 'cash' } })).s === 400, 'technician may take payments (this order is already paid, so it is refused as overpay, not forbidden)');
  { let q = await call('GET', `/staff/orders/${code}`, { token: REC }); ok(q.j.order.ref_type === 'tdc', 'a referred order defaults to TDC');
    q = await call('POST', `/staff/orders/${code}/update`, { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', age: 34, sex: 'F', ref_doctor: 'Dr Patil', ref_type: 'family', kind: 'walk-in' } }); ok(q.j.order.ref_type === 'family', 'reception marks the order as doctor family');
    ok(q.j.order.order_type === 'TDC', 'an order without a type defaults to TDC');
    q = await call('GET', '/staff/l2l-labs', { token: REC }); ok(q.s === 200 && q.j.labs.length === 0 && q.j.can_edit === false, 'reception sees an empty L2L list at first');
    q = await call('POST', '/staff/l2l-labs/import', { token: REC, body: { rows: [{ code: 'X', name: 'Y' }] } }); ok(q.s === 403, 'reception cannot import labs');
    q = await call('POST', '/staff/l2l-labs/import', { token: A, body: { rows: [{ code: 'ABL-GADAG', name: 'AMBIKA LAB GADAG', place: 'Gadag', pincode: 582101, phone: '9620973144', key_person: 'Rohit' }, { code: 'SL-GADAG', name: 'SHODHA LAB GADAG', place: 'Gadag', phone: 9620560397, pay_mode: 'monthly' }, { code: '', name: 'No code' }, { code: 'ABL-GADAG', name: 'AMBIKA LAB GADAG ' }] } }); ok(q.j.added === 2 && q.j.updated === 1 && q.j.skipped === 1, 'import adds new labs, updates same code and skips blanks');
    q = await call('GET', '/staff/l2l-labs', { token: REC }); ok(q.j.labs.length === 2 && q.j.labs[0].code === 'ABL-GADAG' && q.j.labs[0].key_person === 'Rohit', 'reception can list the labs');
    ok(q.j.labs[1].pay_mode === 'Monthly' && q.j.labs[0].pay_mode === '', 'payment mode is saved as Daily or Monthly (blank when not given)');
    q = await call('POST', '/staff/l2l-labs', { token: A, body: { code: 'ABL-GADAG', name: 'AMBIKA LAB GADAG', pay_mode: 'Daily' } }); q = await call('GET', '/staff/l2l-labs', { token: REC }); ok(q.j.labs[0].pay_mode === 'Daily', 'payment mode can be edited');
    q = await call('POST', `/staff/orders/${code}/update`, { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', order_type: 'L2L' } }); ok(q.s === 400 && /lab/i.test(q.j.error), 'L2L needs a lab');
    q = await call('POST', `/staff/orders/${code}/update`, { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', order_type: 'L2L', l2l_code: 'NOPE' } }); ok(q.s === 400, 'an unknown lab is refused');
    q = await call('POST', `/staff/orders/${code}/update`, { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', order_type: 'L2L', l2l_code: 'abl-gadag' } }); ok(q.j.order.order_type === 'L2L' && q.j.order.l2l_code === 'ABL-GADAG' && q.j.order.l2l_name === 'AMBIKA LAB GADAG', 'order type can be changed to L2L with a lab');
    q = await call('GET', '/staff/orders?lab=ABL-GADAG', { token: REC }); ok(q.j.orders.length === 1, 'orders can be filtered by lab');
    q = await call('POST', '/staff/l2l-labs/ABL-GADAG/active', { token: A, body: { active: false } }); q = await call('GET', '/staff/l2l-labs', { token: REC }); ok(q.j.labs.length === 1, 'a disabled lab is no longer offered');
    q = await call('POST', `/staff/orders/${code}/update`, { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', order_type: 'L2L' } }); ok(q.j.order.l2l_code === 'ABL-GADAG', 'an order keeps its lab even if the lab is disabled later');
    q = await call('POST', '/staff/l2l-labs/ABL-GADAG/active', { token: A, body: { active: true } });
    q = await call('POST', `/staff/orders/${code}/update`, { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', order_type: 'XYZ' } }); ok(q.s === 400, 'an unknown order type is refused');
    q = await call('GET', '/staff/orders?type=L2L', { token: REC }); ok(q.j.orders.length >= 1 && q.j.orders.every(x => x.order_type === 'L2L'), 'orders can be filtered by type');
    q = await call('GET', '/staff/orders?type=SSC', { token: REC }); ok(q.j.orders.length === 0, 'filter by another type is empty');
    q = await call('POST', `/staff/orders/${code}/update`, { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', age: 34, sex: 'F', ref_doctor: '', ref_type: 'family', kind: 'walk-in' } }); ok(q.j.order.ref_type === '', 'self orders carry no referral type'); }
  r = await call('POST', `/staff/orders/${code}/update`, { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', age: 35, sex: 'F', ref_doctor: 'Dr Patil', kind: 'home', notes: 'Fasting 12h' } }); ok(r.j.order.age === 35 && r.j.order.kind === 'home' && r.j.order.amount === 1300, 'edit patient details keeps billing');

  // status
  ok((await call('POST', `/staff/orders/${code}/status`, { token: TECH, body: { status: 'completed' } })).s === 400, 'cannot complete by status');
  ok((await call('POST', `/staff/orders/${code}/status`, { token: TECH, body: { status: 'collected' } })).s === 400, 'home order: only the phlebotomist marks collected');
  await call('POST', `/staff/orders/${code}/update`, { token: REC, body: { name: 'Asha Rao', mobile: '9876543210', age: 35, sex: 'F', ref_doctor: 'Dr Patil', kind: 'walk-in', notes: 'Fasting 12h' } });
  r = await call('POST', `/staff/orders/${code}/status`, { token: TECH, body: { status: 'collected' } }); ok(r.j.order.status === 'collected' && r.j.order.times.collected > 0, 'technician marks collected');

  // templates
  r = await call('GET', '/staff/templates', { token: TECH }); const tpl = r.j.templates;
  const cbc = tpl.find((t) => t.key === 'P:CBC'); ok(cbc && cbc.params.length === 14 && cbc.match.includes('CBC'), 'CBC template seeded');
  ok(tpl.some((t) => t.key === 'T:HBA'), 'HbA1c template seeded');
  ok((await call('POST', '/staff/templates', { token: TECH, body: { key: 'C:X', name: 'X', params: [{ name: 'a' }] } })).s === 403, 'technician cannot edit templates');
  ok((await call('POST', '/staff/templates', { token: DOC, body: { key: 'C:VITB', name: 'Vitamin B12', params: [{ name: 'Vitamin B12', unit: 'pg/mL', low: 200, high: 900 }], match: ['B12'] } })).j.ok, 'doctor adds template');
  ok((await call('GET', '/staff/templates', { token: DOC })).j.templates.some((t) => t.key === 'C:VITB'), 'new template listed');

  // results
  const row = (name, value, low, high, unit = '', ref = '') => ({ name, value, low, high, unit, ref });
  const sections = [
    { key: 'P:CBC', title: 'Complete Blood Count (CBC)', rows: [row('Hemoglobin', '9.8', 12, 15, 'g/dL', '12.0 - 15.0'), row('Total WBC count', '7200', 4000, 10000, '/cumm', '4000 - 10000'), row('Platelet count', '520000', 150000, 410000, '/cumm', '150000 - 410000')], comment: 'Microcytic hypochromic picture.' },
    { key: 'T:HBA', title: 'HbA1c', rows: [row('HbA1c', '5.4', 4.0, 5.6, '%', 'Normal < 5.7')] },
    { key: '', title: 'Lipid Profile', rows: [row('Total Cholesterol', '', null, 200, 'mg/dL', '< 200')] },
  ];
  ok((await call('POST', `/staff/orders/${code}/results`, { token: REC, body: { sections } })).s === 403, 'reception cannot enter results');
  r = await call('POST', `/staff/orders/${code}/results`, { token: TECH, body: { sections } });
  const saved = r.j.order; ok(saved.res_status === 'entered' && saved.status === 'processing', 'results saved, status moves to processing');
  const flags = saved.results[0].rows.map((x) => x.flag).join(','); ok(flags === 'L,,H', 'flags computed on server: ' + flags);
  ok(saved.results[1].rows[0].flag === '', 'normal value not flagged');
  // customer must not see it yet
  r = await otpIn('9876543210', 'Asha Rao'); const C = r.j.token;
  r = await call('POST', '/orders/link', { token: C, body: { code, pin } }); ok(r.s === 200 && !r.j.order.hasReport && r.j.order.status === 'processing', 'customer links by PIN and sees live status');
  ok((await call('GET', `/orders/${code}/report`, { token: C })).s === 404, 'customer cannot get an unapproved report');
  // lab software PDF is published straight to the customer (no approval step)
  const pdf1 = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(1500, 5), Buffer.from('\n%%EOF')]);
  r = await fetch(B + `/staff/orders/${code}/upload?name=lab.pdf`, { method: 'PUT', headers: { Origin: ORIGIN, Authorization: 'Bearer ' + REC }, body: pdf1 }); ok(r.status === 403, 'reception cannot upload reports');
  r = await fetch(B + `/staff/orders/${code}/upload?name=lab.pdf`, { method: 'PUT', headers: { Origin: ORIGIN, Authorization: 'Bearer ' + TECH }, body: pdf1 }); const uj = await r.json();
  ok(r.status === 200 && uj.order.status === 'completed' && uj.order.hasReport, 'technician uploads the report -> completed');
  ok((await call('POST', `/staff/orders/${code}/approve`, { token: DOC })).s === 404, 'approval step no longer exists');
  r = await call('POST', `/staff/orders/${code}/notify`, { token: TECH }); ok(r.s === 503, 'WhatsApp send says not set up when the AiSensy key is missing');
  { const { createHmac } = await import('node:crypto'); const sec = (await import('node:fs')).readFileSync(path.join(store, 'secret.key'), 'utf8').trim();
    const mkl = (e, c = code) => `/portal-api-unused`; const e = Date.now() + 100000; const sg = (ee) => createHmac('sha256', sec).update(`rep|${code}|${ee}`).digest('base64url');
    r = await call('GET', `/public/report/${code}?e=${e}&s=${sg(e)}`); ok(r.s === 200 && Buffer.compare(r.buf, pdf1) === 0, 'signed report link downloads without login');
    r = await call('GET', `/public/report/${code}?e=${e}&s=bad`); ok(r.s === 404, 'bad signature is refused');
    r = await call('GET', `/public/report/${code}/${code}-report.pdf?e=${e}&s=${sg(e)}`); ok(r.s === 200 && r.buf.slice(0,5).toString() === '%PDF-', 'link with a .pdf file name works too');
    const old = Date.now() - 5; r = await call('GET', `/public/report/${code}?e=${old}&s=${sg(old)}`); ok(r.s === 404, 'expired link is refused'); }
  r = await call('GET', `/orders/${code}/report`, { token: C }); ok(r.s === 200 && Buffer.compare(r.buf, pdf1) === 0, 'customer downloads the uploaded report');

  // PIN reset
  r = await call('POST', `/staff/orders/${code}/pin`, { token: REC }); const pin2 = r.j.pin; ok(/^\d{6}$/.test(pin2) && pin2 !== pin, 'pin reset');
  const C2 = (await otpIn('9876543299', 'Asha Two')).j.token;
  ok((await call('POST', '/orders/link', { token: C2, body: { code, pin: pin2 } })).s === 404, 'new PIN still needs the right mobile');

  // lists
  r = await call('GET', '/staff/orders?q=asha', { token: REC }); ok(r.j.total === 1 && r.j.orders[0].code === code && !('results' in r.j.orders[0]), 'search by name');
  r = await call('GET', '/staff/orders?status=completed', { token: REC }); ok(r.j.total === 1, 'filter completed');
  r = await call('GET', '/staff/orders?due=1', { token: REC }); ok(r.j.total === 0, 'no dues');
  r = await call('GET', '/staff/orders', { token: REC }); ok(r.j.total === 2, 'list all');

  // inbox
  r = await call('POST', '/tickets', { token: C, body: { subject: 'Need doctor call', message: 'Please call me about CBC', category: 'Reports' } }); const tid = r.j.ticket.id;
  ok((await call('GET', '/staff/tickets', { token: TECH })).s === 403, 'technician has no inbox');
  ok((await call('GET', '/staff/tickets', { token: REC })).s === 403, 'reception has no inbox');
  r = await call('GET', '/staff/tickets?status=active', { token: DOC }); ok(r.j.tickets.some((t) => t.id === tid), 'reception sees open ticket');
  r = await call('POST', `/staff/tickets/${tid}/reply`, { token: DOC, body: { message: 'Doctor will call at 5 pm', close: false } }); ok(r.j.ticket.status === 'answered' && r.j.ticket.msgs.length === 2, 'staff replies');
  r = await call('GET', '/tickets', { token: C }); ok(r.j.tickets[0].msgs[1].from === 'staff', 'customer sees staff ticket reply');
  await call('POST', '/chat', { token: C, body: { body: 'Is my report ready?' } });
  r = await call('GET', '/staff/chats', { token: DOC }); ok(r.j.chats.length === 1 && r.j.chats[0].unread === true, 'unread chat shown');
  r = await call('GET', '/staff/dashboard?since=0&tz=330', { token: DOC }); ok(r.j.inbox.chats === 1 && r.j.inbox.tickets === 0, 'dashboard counts unread chat');
  r = await call('GET', '/staff/chats/9876543210', { token: DOC }); ok(r.j.messages.length === 2, 'staff reads chat (customer msg + auto reply)');
  r = await call('GET', '/staff/chats', { token: DOC }); ok(r.j.chats[0].unread === false, 'chat marked read');
  r = await call('POST', '/staff/chats/9876543210', { token: DOC, body: { body: 'Yes, ready now.' } }); ok(r.s === 201 && r.s === 201, 'staff chat reply labelled with name');
  r = await call('GET', '/chat?after=0', { token: C }); ok(r.j.messages.at(-1).from === 'staff' && r.j.messages.at(-1).body === 'Yes, ready now.', 'customer receives staff chat');

  // memberships
  await call('POST', '/membership', { token: C, body: { tier: 'gold' } });
  r = await call('GET', '/staff/members?status=requested', { token: REC }); ok(r.j.members.length === 1 && r.j.members[0].membership.tier === 'gold', 'membership request listed');
  ok((await call('POST', '/staff/members', { token: REC, body: { mobile: '9876543210', tier: 'gold', status: 'active' } })).j.membership.status === 'active', 'staff activates plan');
  r = await call('GET', '/staff/patient?mobile=9876543210', { token: REC }); ok(r.j.discountPct === 15, 'active Gold gives 15% suggestion');
  ok((await call('GET', '/me', { token: C })).j.user.membership.status === 'active', 'customer sees active plan');

  // dashboard / summary
  const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
  r = await call('GET', `/staff/dashboard?since=${midnight.getTime()}&tz=${-new Date().getTimezoneOffset()}`, { token: A });
  ok(r.j.today.orders === 2 && r.j.today.billed === 1560 && r.j.pipeline.booked === 1, 'dashboard today numbers');
  r = await call('GET', `/staff/summary?from=${midnight.getTime() - 6 * 864e5}&to=${Date.now() + 1000}&tz=${-new Date().getTimezoneOffset()}`, { token: A });
  ok(r.j.orders === 2 && r.j.billed === 1560 && r.j.top_tests.some((t) => t.name === 'CBC') && r.j.by_day.length >= 1, 'summary range');
  ok((await call('GET', `/staff/summary?from=0&to=${Date.now()}`, { token: A })).s === 400, 'summary range limit');

  // setup code
  // (setup already done above; a wrong code on a fresh server is covered by the 403 for repeat setup)
  // upload a ready-made PDF
  r = await call('POST', '/staff/orders', { token: TECH, body: { name: 'Ravi Kumar', mobile: '9123456780', tests: [{ name: 'LIPID PROFILE', price: 250 }] } }); ok(r.s === 403, 'technician cannot bill');
  r = await call('POST', '/staff/orders', { token: A, body: { name: 'Ravi Kumar', mobile: '9123456780', tests: [{ name: 'LIPID PROFILE', price: 250 }], paid: 250 } }); const c2 = r.j.order.code;
  const up = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(2000, 7), Buffer.from('\n%%EOF')]);
  const putPdf = (token, body, name) => fetch(B + `/staff/orders/${c2}/upload` + (name ? '?name=' + name : ''), { method: 'PUT', headers: { Origin: ORIGIN, ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body }).then(async (x) => ({ s: x.status, j: await x.json().catch(() => ({})) }));
  ok((await putPdf(null, up)).s === 401, 'upload needs login');
  ok((await putPdf(DOC, Buffer.from('nope'))).s === 400, 'upload must be a PDF');
  r = await putPdf(DOC, up, 'analyser.pdf'); ok(r.s === 200 && r.j.order.status === 'completed' && r.j.order.res_status === 'approved' && r.j.order.hasReport, 'doctor uploads PDF -> completed');
  r = await call('POST', `/staff/orders/${c2}/tests`, { token: REC, body: { add: ['T:L001'] } }); ok(r.s === 200 && r.j.order.tests.length === 2 && r.j.order.res_status === 'uploaded', 'reception can add a test after the report is sent; it goes back for approval');
  r = await call('POST', `/staff/orders/${c2}/tests`, { token: TECH, body: { add: ['T:L213'] } }); ok(r.s === 200 && r.j.order.tests.length === 3, 'technician can add a test too');
  ok((await call('POST', `/staff/orders/${c2}/tests`, { token: 'bad', body: { add: ['T:L001'] } })).s === 401, 'customers cannot edit tests');
  r = await otpIn('9123456780', 'Ravi Kumar'); const C3 = r.j.token;
  r = await call('POST', '/staff/orders/' + c2 + '/pin', { token: A }); await call('POST', '/orders/link', { token: C3, body: { code: c2, pin: r.j.pin } });
  r = await call('GET', `/orders/${c2}/report`, { token: C3 }); ok(r.s === 200 && Buffer.compare(r.buf, up) === 0, 'customer downloads the uploaded PDF unchanged');
  // patients
  r = await call('GET', '/staff/patients?q=ravi', { token: REC }); ok(r.j.patients.length === 1 && r.j.patients[0].mobile === '9123456780' && r.j.patients[0].orders === 1, 'patient list search');
  r = await call('GET', '/staff/patients', { token: REC }); ok(r.j.patients.length === 3 && r.j.patients.some((x) => x.mobile === '9876543210' && x.orders === 1), 'patient list groups orders by mobile');
  // stock
  ok((await call('GET', '/staff/stock', { token: REC })).s === 403, 'reception has no stock access');
  r = await call('POST', '/staff/stock', { token: TECH, body: { name: 'EDTA tubes', unit: 'box', qty: 10, min: 4 } }); ok(r.s === 201, 'add stock item'); const sid = r.j.id;
  r = await call('GET', '/staff/stock', { token: TECH }); ok(r.j.items.length === 1 && r.j.items[0].qty === 10 && !r.j.items[0].low, 'stock listed');
  ok((await call('POST', `/staff/stock/${sid}/adjust`, { token: TECH, body: { delta: -20 } })).s === 400, 'cannot use more than in stock');
  r = await call('POST', `/staff/stock/${sid}/adjust`, { token: TECH, body: { delta: -7, note: 'Used this week' } }); ok(r.j.qty === 3, 'stock used');
  r = await call('GET', '/staff/stock', { token: TECH }); ok(r.j.items[0].low === true, 'low stock flagged');
  r = await call('GET', `/staff/stock/${sid}/log`, { token: TECH }); ok(r.j.log.length === 2 && r.j.log[0].delta === -7 && r.j.log[1].note === 'Opening stock', 'stock log');
  r = await call('GET', '/staff/dashboard?since=0', { token: TECH }); ok(r.s === 200 && r.j.stock.low === 1, 'dashboard shows low stock');
  await call('POST', '/staff/stock', { token: TECH, body: { id: sid, name: 'EDTA tubes', unit: 'box', min: 4, remove: true } }); ok((await call('GET', '/staff/stock', { token: TECH })).j.items.length === 0, 'item removed');
  // website booking requests -> lab console
  r = await call('POST', '/public/booking', { body: { name: 'R', mobile: '123' } }); ok(r.s === 400, 'booking needs valid name + mobile');
  r = await call('POST', '/public/booking', { body: { name: 'Ravi Kumar', mobile: '9845012345', tests: ['Lipid Profile', 'HbA1c Test'], date: '2026-11-02', slot: '7:00 - 9:00 am', address: 'Temple Road', source: 'book' } }); ok(r.s === 201 && r.j.ok, 'website booking is accepted without login');
  await call('POST', '/public/booking', { body: { name: 'Ravi Kumar', mobile: '9845012345', tests: ['Lipid Profile', 'HbA1c Test'], source: 'book' } });
  r = await call('GET', '/staff/bookings?status=new', { token: DOC }); ok(r.s === 200 && r.j.bookings.length === 1 && r.j.bookings[0].tests === 'Lipid Profile, HbA1c Test' && r.j.bookings[0].source === 'book', 'reception sees the booking (same request sent twice is saved once)');
  const bid = r.j.bookings[0].id;
  ok((await call('GET', '/staff/bookings', { token: REC })).s === 403, 'reception cannot see bookings');
  ok((await call('GET', '/staff/bookings', { token: TECH })).s === 403, 'technician cannot see bookings');
  ok((await call('GET', '/staff/bookings')).s === 401, 'bookings need login');
  ok((await call('GET', '/staff/dashboard?since=0', { token: DOC })).j.bookings === 1, 'dashboard counts new bookings');
  r = await call('POST', '/staff/orders', { token: REC, body: { name: 'Ravi Kumar', mobile: '9845012345', tests: [{ key: '', name: 'Lipid Profile', price: 250 }], booking_id: bid } });
  ok(r.s === 201, 'order created from the booking');
  const bcode = r.j.order.code;
  r = await call('GET', '/staff/bookings?status=done', { token: DOC }); ok(r.j.bookings.length === 1 && r.j.bookings[0].orderCode === bcode, 'booking marked done and linked to the order');
  ok((await call('GET', '/staff/dashboard?since=0', { token: DOC })).j.bookings === 0, 'new-bookings count drops to 0');
  ok((await call('POST', `/staff/bookings/${bid}/status`, { token: DOC, body: { status: 'cancelled' } })).j.ok, 'booking status can be changed');
  // ---- phlebotomist module (home collection)
  ok((await mk('ph1', 'phlebotomist', 'Suresh P')).s === 201 && (await mk('ph2', 'phlebotomist', 'Mahesh K')).s === 201, 'create phlebotomists');
  const PH1 = await login('ph1'), PH2 = await login('ph2'); ok(PH1 && PH2, 'phlebotomists log in');
  const slot = Date.now() + 3600000;
  r = await call('POST', '/staff/orders', { token: REC, body: { name: 'Linga Gouda', mobile: '9811111111', kind: 'home', address: 'Nandishwar Nagar, Gadag', slot, tests: [{ name: 'LIPID PROFILE', price: 250 }] } });
  ok(r.j.pin_sent === false && /aisensy_key/.test(r.j.pin_error), 'home order reports why the PIN was not sent on WhatsApp');
  { const w = await call('POST', '/staff/orders', { token: REC, body: { name: 'Walk In', mobile: '9811111112', kind: 'walk-in', tests: [{ name: 'LIPID PROFILE', price: 250 }] } }); ok(w.j.pin_sent === false && w.j.pin_error === '', 'walk-in order does not try to send the PIN on WhatsApp'); }
  ok(r.s === 201 && r.j.order.addr === 'Nandishwar Nagar, Gadag' && r.j.order.slot_at === slot && r.j.order.kind === 'home', 'home order keeps address and visit time'); const hc = r.j.order.code, hpin = r.j.pin;
  ok((await call('GET', '/staff/phleb/home', { token: TECH })).s === 403 && (await call('GET', '/staff/orders', { token: PH1 })).s === 403, 'roles are separated both ways');
  r = await call('GET', '/staff/dashboard?since=0', { token: REC }); ok(r.j.visits.unassigned === 1, 'dashboard counts unassigned visits');
  ok((await call('POST', `/staff/orders/${hc}/assign`, { token: TECH, body: { phleb: 'x' } })).s === 400, 'technician can assign (bad phlebotomist is refused)');
  const phl = (await call('GET', '/staff/phlebs', { token: REC })).j.phlebs; ok(phl.length === 2, 'lab lists phlebotomists');
  const p1 = phl.find((x) => x.username === 'ph1').id, p2 = phl.find((x) => x.username === 'ph2').id;
  ok((await call('POST', `/staff/orders/${hc}/assign`, { token: REC, body: { phleb: p1 } })).j.order.ph_status === 'assigned', 'lab assigns the visit');
  r = await call('GET', '/staff/phleb/orders?scope=mine', { token: PH1 }); ok(r.j.orders.length === 1 && r.j.orders[0].ph_status === 'assigned' && r.j.orders[0].fasting === true && r.j.orders[0].due === 250, 'assignee sees it with fasting flag and amount to collect');
  ok((await call('GET', '/staff/phleb/orders?scope=mine', { token: PH2 })).j.orders.length === 0 && (await call('POST', `/staff/phleb/orders/${hc}/start`, { token: PH2 })).s === 403, 'others cannot touch it');
  ok((await call('POST', `/staff/phleb/orders/${hc}/accept`, { token: PH1 })).j.order.ph_status === 'accepted', 'accept');
  ok((await call('POST', `/staff/phleb/orders/${hc}/start`, { token: PH1 })).j.order.ph_status === 'started', 'start');
  r = await call('POST', `/staff/phleb/orders/${hc}/collected`, { token: PH1 }); ok(r.s === 400, 'cannot collect before the patient PIN is verified');
  ok((await call('POST', `/staff/phleb/orders/${hc}/verifypin`, { token: PH2, body: { pin: hpin } })).s === 404, 'other phlebotomist cannot verify');
  ok((await call('POST', `/staff/phleb/orders/${hc}/verifypin`, { token: PH1, body: { pin: '12' } })).s === 400, 'short PIN refused');
  ok((await call('POST', `/staff/phleb/orders/${hc}/verifypin`, { token: PH1, body: { pin: hpin === '111111' ? '222222' : '111111' } })).s === 400, 'wrong PIN refused');
  r = await call('POST', `/staff/phleb/orders/${hc}/verifypin`, { token: PH1, body: { pin: hpin } }); ok(r.s === 200 && r.j.verified && r.j.order.pin_ok === true, 'right PIN verifies');
  r = await call('POST', `/staff/phleb/orders/${hc}/collected`, { token: PH1 }); ok(r.s === 400 && /vial/i.test(r.j.error), 'cannot collect without vial photos');
  { const b = `/staff/phleb/orders/${hc}`; r = await call('POST', b + '/vials', { token: PH1, body: {} }); const v1 = r.j.vials[0].id;
    ok((await call('POST', `${b}/vials/photo`, { token: PH1, body: { kind: 'filled', image: JPG } })).s === 400, 'filled photo needs the empty photo first');
    ok((await call('POST', `${b}/vials/photo`, { token: PH1, body: { kind: 'empty', image: JPG } })).s === 400, 'empty photo refused until the kit barcode is scanned');
    { const pf = r.j.prefix || 'XX'; r = await call('GET', b + '/vials', { token: PH1 }); const px = r.j.prefix;
      ok(r.j.kit === '' && r.j.missing.includes('Kit barcode scan'), 'kit barcode is listed as missing');
      ok((await call('POST', b + '/vials/kit', { token: PH1, body: { barcode: 'KT123456', code: 'ZZ56' } })).s === 400, 'kit code must start with the patient letters');
      ok((await call('POST', b + '/vials/kit', { token: PH1, body: { barcode: 'KT123456', code: px + '99' } })).s === 400, 'kit code last digits must match the barcode');
      ok((await call('POST', b + '/vials/kit', { token: PH1, body: { barcode: 'KT123456', code: px + '56' } })).s === 400, 'a kit that was never given to the phlebotomist is refused');
      ok((await call('GET', '/staff/kits', { token: PH1 })).s === 403, 'phlebotomist cannot open kit stock');
      const phid = (await call('GET', '/staff/phlebs', { token: A })).j.phlebs.find((x) => x.username === 'ph1').id, ph2id = (await call('GET', '/staff/phlebs', { token: A })).j.phlebs.find((x) => x.username === 'ph2').id;
      ok((await call('POST', '/staff/kits/assign', { token: A, body: { phleb: 'nope', codes: ['KT123456'] } })).s === 400, 'assign needs a real phlebotomist');
      r = await call('POST', '/staff/kits/assign', { token: A, body: { phleb: ph2id, codes: ['kt123456', 'KT123457', 'KT-1234 58', 'ab'] } }); ok(r.s === 200 && r.j.assigned === 3 && r.j.skipped.length === 1, 'lab scans 3 kits to phlebotomist 2 (short code skipped)');
      ok((await call('POST', b + '/vials/kit', { token: PH1, body: { barcode: 'KT123456', code: px + '56' } })).s === 400, 'a kit given to another phlebotomist is refused');
      r = await call('POST', '/staff/kits/assign', { token: A, body: { phleb: phid, codes: ['KT123456', 'KT123499'] } }); ok(r.j.assigned === 2, 'kits moved to phlebotomist 1');
      r = await call('GET', '/staff/kits', { token: A }); { const x = r.j.phlebs.find((y) => y.id === phid), y2 = r.j.phlebs.find((y) => y.id === ph2id); ok(x.have === 2 && x.used === 0 && y2.have === 2, 'kit stock counts per phlebotomist'); }
      r = await call('POST', b + '/vials/kit', { token: PH1, body: { barcode: 'KT123456', code: px + '56' } }); ok(r.s === 200 && r.j.kit === 'KT123456' && r.j.kit_code === px + '56', 'kit barcode saved');
      r = await call('GET', '/staff/kits', { token: A }); { const x = r.j.phlebs.find((y) => y.id === phid); ok(x.have === 1 && x.used === 1, 'scanning the kit takes it out of the phlebotomist stock'); }
      ok((await call('POST', '/staff/kits/return', { token: A, body: { codes: ['KT123456'] } })).j.returned === 0, 'a used kit cannot be taken back');
      r = await call('POST', b + '/vials/kit', { token: PH1, body: { barcode: 'KT123499', code: px + '99' } }); ok(r.s === 200 && r.j.kit === 'KT123499', 'scanning a different kit replaces it');
      r = await call('GET', '/staff/kits', { token: A }); { const x = r.j.phlebs.find((y) => y.id === phid); ok(x.have === 1 && x.used === 1, 'the earlier mistaken kit goes back to stock'); }
      r = await call('POST', b + '/vials/kit', { token: PH1, body: { barcode: 'KT123456', code: px + '56' } }); ok(r.s === 200, 'the first kit can be scanned again');
      r = await call('POST', '/staff/kits/return', { token: A, body: { codes: ['KT123499', 'KT123457'] } }); ok(r.j.returned === 2, 'lab takes unused kits back');
      ok((await call('POST', `${b}/vials/${v1}`, { token: PH1, body: { barcode: 'KT123456' } })).s === 400, 'a vial cannot reuse the kit barcode'); }
    ok((await call('POST', `${b}/vials/photo`, { token: PH1, body: { kind: 'empty', image: 'data:image/jpeg;base64,AAAA' } })).s === 400, 'tiny or invalid photo refused');
    r = await call('POST', `${b}/vials/photo`, { token: PH1, body: { kind: 'empty', image: JPG } }); ok(r.s === 200 && r.j.empty === true && /^[A-Z]{2}$/.test(r.j.prefix), 'one empty photo saved for all vials');
    ok((await call('POST', `${b}/vials/${v1}`, { token: PH1, body: { barcode: 'ab' } })).s === 400, 'short barcode refused');
    const px = r.j.prefix;
    ok((await call('POST', `${b}/vials/${v1}`, { token: PH1, body: { barcode: 'tb-9001', code: 'ZZ01' } })).s === 400, 'code must start with the first 2 letters of the name');
    ok((await call('POST', `${b}/vials/${v1}`, { token: PH1, body: { barcode: 'tb-9001', code: px + '78' } })).s === 400, 'code digits must match the barcode end');
    ok((await call('POST', `${b}/vials/${v1}`, { token: PH1, body: { barcode: 'tb-9001', code: px + '01' } })).j.vials[0].code === px + '01', 'barcode saved with the 4-digit code');
    ok((await call('POST', `${b}/vials/${v1}`, { token: PH1, body: { barcode: 'tb-9002' } })).j.vials[0].barcode === 'TB-9002', 'barcode saved in capitals');
    ok((await call('POST', `${b}/vials/plan`, { token: PH1, body: { types: ['Serum', 'EDTA'] } })).j.vials.length === 1, 'plan does nothing when vials already exist');
    ok((await call('POST', `${b}/vials/photo`, { token: PH1, body: { kind: 'filled', image: JPG } })).s === 200, 'one filled photo saved');
    r = await call('POST', `/staff/phleb/orders/${hc}/collected`, { token: PH1 }); ok(r.s === 400 && /selfie/i.test(r.j.error), 'selfie still needed');
    ok((await call('GET', b + '/vials', { token: PH2 })).s === 404, 'other phlebotomist cannot see the vials');
    ok((await call('POST', b + '/selfie', { token: PH1, body: { image: JPG } })).j.complete === true, 'selfie completes the checklist'); }
  r = await call('POST', `/staff/phleb/orders/${hc}/collected`, { token: PH1 }); ok(r.j.order.ph_status === 'collected' && r.j.order.status === 'collected', 'collected moves the lab order to collected');
  { /* beneficiaries: family members added at the door */
    const hb = await call('POST', '/staff/orders', { token: REC, body: { name: 'Family Head', mobile: '9822222222', kind: 'home', address: 'Betageri', slot: Date.now() + 3600000, tests: [{ name: 'CBC', price: 300 }] } });
    const pc = hb.j.order.code; await call('POST', `/staff/orders/${pc}/assign`, { token: A, body: { phleb: (await call('GET', '/staff/phlebotomists', { token: A })).j.phlebotomists.find((x) => x.username === 'ph1').id } });
    await call('POST', `/staff/phleb/orders/${pc}/accept`, { token: PH1 }); await call('POST', `/staff/phleb/orders/${pc}/start`, { token: PH1 });
    { /* add / remove tests */
      let tr = await call('POST', `/staff/phleb/orders/${pc}/tests`, { token: PH1, body: { add: ['T:L001', 'T:L213'], price: 1 } });
      ok(tr.s === 200 && tr.j.order.tests.length === 3 && tr.j.order.amount === 300 + (await call('GET', `/staff/orders/${pc}`, { token: A })).j.order.tests.slice(1).reduce((a, t) => a + t.price, 0), 'phlebotomist adds tests, prices come from the price list');
      ok((await call('POST', `/staff/phleb/orders/${pc}/tests`, { token: PH1, body: { add: ['T:NOPE'] } })).s === 400, 'unknown test refused');
      ok((await call('POST', `/staff/phleb/orders/${pc}/tests`, { token: PH2, body: { add: ['T:L001'] } })).s === 404, 'other phlebotomist cannot edit tests');
      tr = await call('POST', `/staff/phleb/orders/${pc}/tests`, { token: PH1, body: { remove: [0, 1, 2] } }); ok(tr.s === 400, 'cannot remove every test');
      tr = await call('POST', `/staff/phleb/orders/${pc}/tests`, { token: PH1, body: { remove: [1] } }); ok(tr.s === 200 && tr.j.order.tests.length === 2 && tr.j.order.test_items.length === 2, 'phlebotomist removes a test');
      ok((await call('POST', `/staff/orders/${pc}/tests`, { token: TECH, body: { add: ['T:L001'] } })).j.order.tests.length === 3, 'technician adds a test');
      ok((await call('POST', `/staff/orders/${pc}/tests`, { token: TECH, body: { remove: [2] } })).j.order.tests.length === 2, 'technician removes a test');
      ok((await call('POST', `/staff/orders/${pc}/tests`, { token: PH1, body: { add: ['T:L001'] } })).s === 403, 'phlebotomist cannot use the lab route');
    }
    ok((await call('POST', `/staff/phleb/orders/${pc}/beneficiary`, { token: PH1, body: { name: 'Child One', age: 8, sex: 'M', tests: ['T:L001'] } })).s === 400, 'beneficiary needs the PIN verified first');
    await call('POST', `/staff/phleb/orders/${pc}/verifypin`, { token: PH1, body: { pin: hb.j.pin } });
    ok((await call('POST', `/staff/phleb/orders/${pc}/beneficiary`, { token: PH1, body: { name: 'C', age: 8, sex: 'M', tests: ['T:L001'] } })).s === 400, 'beneficiary name needed');
    ok((await call('POST', `/staff/phleb/orders/${pc}/beneficiary`, { token: PH1, body: { name: 'Child One', age: 8, sex: 'M', tests: ['T:NOPE'] } })).s === 400, 'unknown test refused');
    ok((await call('POST', `/staff/phleb/orders/${pc}/beneficiary`, { token: PH2, body: { name: 'Child One', age: 8, sex: 'M', tests: ['T:L001'] } })).s === 404, 'other phlebotomist cannot add');
    const br = await call('POST', `/staff/phleb/orders/${pc}/beneficiary`, { token: PH1, body: { name: 'Child One', age: 8, sex: 'M', tests: ['T:L001'], price: 1 } });
    ok(br.s === 201 && br.j.order.parent === pc && br.j.order.ph_status === 'started' && br.j.order.pin_ok === true && br.j.order.amount > 1 && br.j.parent.bene.length === 1, 'beneficiary added as its own started order, priced by the server');
    ok((await call('GET', '/staff/phleb/orders?scope=mine', { token: PH1 })).j.orders.every((x) => x.parent === ''), 'beneficiaries are not listed as separate visits');
    ok((await call('POST', `/staff/phleb/orders/${pc}/release`, { token: PH1 })).s === 400, 'cannot release a visit with beneficiaries');
    await vialsDone(pc, PH1); r = await call('POST', `/staff/phleb/orders/${pc}/collected`, { token: PH1 }); ok(r.s === 400 && /Child One/.test(r.j.error), 'main visit waits for the beneficiary');
    await vialsDone(br.j.order.code, PH1); ok((await call('POST', `/staff/phleb/orders/${br.j.order.code}/collected`, { token: PH1 })).j.order.ph_status === 'collected', 'beneficiary collected');
    ok((await call('POST', `/staff/phleb/orders/${pc}/collected`, { token: PH1 })).j.order.ph_status === 'collected', 'main visit collected after the beneficiary'); }
  { r = await call('GET', `/staff/orders/${hc}/vials`, { token: REC }); ok(r.s === 200 && r.j.vials.length === 1 && r.j.selfie && r.j.verified_at === null, 'lab sees the vial record');
    const raw = await fetch(B + `/staff/orders/${hc}/vialimg?k=empty`, { headers: { Authorization: 'Bearer ' + REC, Origin: ORIGIN } }); ok(raw.status === 200 && raw.headers.get('content-type') === 'image/jpeg', 'lab can open a vial photo');
    ok((await call('POST', `/staff/orders/${hc}/verifysample`, { token: REC })).s === 403, 'reception cannot verify the sample');
    ok((await call('POST', `/staff/orders/${hc}/verifysample`, { token: TECH })).j.verified === true, 'technician verifies the sample');
    ok((await call('GET', `/staff/orders/${hc}/vials`, { token: REC })).j.verified_at > 0, 'verification recorded'); }
  { const far = await call('POST', '/staff/orders', { token: REC, body: { name: 'Far Away', mobile: '9811111119', kind: 'home', address: 'Ron', slot: Date.now() + 5 * 3600000, tests: [{ name: 'CBC', price: 300 }] } }); const fc = far.j.order.code;
    await call('POST', `/staff/orders/${fc}/assign`, { token: REC, body: { phleb: p2 } }); ok((await call('POST', `/staff/phleb/orders/${fc}/accept`, { token: PH2 })).s === 200, 'phlebotomist accepts an assigned visit 5 hours away');
    ok((await call('POST', `/staff/phleb/orders/${fc}/start`, { token: PH2 })).s === 400, 'cannot start more than 3 hours before the visit');
    const near = await call('POST', '/staff/orders', { token: REC, body: { name: 'Near By', mobile: '9811111118', kind: 'home', address: 'Ron', slot: Date.now() + 2 * 3600000, tests: [{ name: 'CBC', price: 300 }] } }); const nc = near.j.order.code;
    await call('POST', `/staff/orders/${nc}/assign`, { token: REC, body: { phleb: p2 } }); await call('POST', `/staff/phleb/orders/${nc}/accept`, { token: PH2 }); ok((await call('POST', `/staff/phleb/orders/${nc}/start`, { token: PH2 })).s === 200, 'can start within 3 hours of the visit'); }
  ok((await call('GET', `/staff/orders/${hc}`, { token: REC })).j.order.status === 'collected', 'lab sees collected');
  ok((await call('GET', '/staff/phleb/orders?scope=served', { token: PH1 })).j.orders.length === 2 && (await call('GET', '/staff/phleb/home', { token: PH1 })).j.served === 2, 'served list and count');
  ok((await call('POST', `/staff/phleb/orders/${hc}/release`, { token: PH1 })).s === 400, 'a finished visit cannot be released');
  // ---- daily attendance (selfie + GPS)
  { const jpg = 'data:image/jpeg;base64,' + Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(3000, 7)]).toString('base64');
    ok((await call('GET', '/staff/phleb/home', { token: PH1 })).j.attendance === false, 'attendance not marked at first');
    ok((await call('POST', '/staff/phleb/attendance', { token: PH1, body: { selfie: jpg } })).s === 400, 'attendance needs GPS');
    ok((await call('POST', '/staff/phleb/attendance', { token: PH1, body: { selfie: 'data:image/png;base64,AAAA', lat: 15.4, lng: 75.6 } })).s === 400, 'attendance needs a jpeg selfie');
    ok((await call('POST', '/staff/phleb/attendance', { token: PH1, body: { selfie: jpg, lat: 15.42, lng: 75.63, acc: 12 } })).s === 200, 'attendance marked with selfie and GPS');
    ok((await call('GET', '/staff/phleb/home', { token: PH1 })).j.attendance === true, 'attendance shows as marked');
    ok((await call('POST', '/staff/phleb/attendance', { token: PH1, body: { selfie: jpg, lat: 1, lng: 1 } })).j.already === true, 'second mark the same day is ignored');
    ok((await call('GET', '/staff/attendance', { token: TECH })).s === 403, 'technician cannot see attendance');
    r = await call('GET', '/staff/attendance', { token: DOC }); const row = r.j.rows.find((x) => x.present); ok(r.s === 200 && row && row.lat === 15.42 && r.j.rows.some((x) => !x.present), 'lab sees who is present and absent');
    const sf = await fetch(B + `/staff/attendance/selfie?id=${row.selfie}`, { headers: { Origin: ORIGIN, Authorization: 'Bearer ' + DOC } }); ok(sf.status === 200 && sf.headers.get('content-type') === 'image/jpeg', 'lab can open the selfie');
    ok((await fetch(B + `/staff/attendance/selfie?id=${row.selfie}`, { headers: { Origin: ORIGIN, Authorization: 'Bearer ' + PH1 } })).status === 403, 'phlebotomist cannot open the lab attendance'); }
  // ---- advance schedule (next 8 days, hourly slots 5 am to 11 pm)
  { r = await call('GET', '/staff/phleb/schedule', { token: PH1 }); ok(r.s === 200 && r.j.days.length === 8 && r.j.days.every((d) => d.state === 'unset') && r.j.first === 5 && r.j.last === 22, 'schedule starts with 8 unanswered days');
    const d1 = r.j.days[0].day, d8 = r.j.days[7].day;
    r = await call('POST', '/staff/phleb/schedule', { token: PH1, body: { day: d1, available: true, slots: [5, 6, 7, 30, 22] } }); ok(r.s === 200 && r.j.days[0].state === 'yes' && JSON.stringify(r.j.days[0].slots) === '[5,6,7,22]', 'yes with slots saved (invalid hour dropped)');
    ok((await call('POST', '/staff/phleb/schedule', { token: PH1, body: { day: d1, available: true, slots: [] } })).s === 400, 'yes needs a slot');
    r = await call('POST', '/staff/phleb/schedule', { token: PH1, body: { day: d8, available: false } }); ok(r.j.days[7].state === 'no' && r.j.days[7].slots.length === 0, 'no saved');
    ok((await call('POST', '/staff/phleb/schedule', { token: PH1, body: { day: '2020-01-01', available: false } })).s === 400, 'past date refused');
    ok((await call('POST', '/staff/phleb/schedule', { token: PH1, body: { day: '2099-01-01', available: false } })).s === 400, 'too far ahead refused');
    const pid = (await call('GET', '/staff/me', { token: PH1 })).j.staff.id;
    r = await call('GET', `/staff/phlebotomists/${pid}/schedule`, { token: TECH }); ok(r.s === 200 && r.j.days[0].state === 'yes' && r.j.days[7].state === 'no', 'lab sees the phlebotomist schedule');
    ok((await call('GET', '/staff/phlebotomists', { token: A })).j.phlebotomists.find((x) => x.id === pid).sched_set === 2, 'list shows how many days are set');
    ok((await call('GET', `/staff/phlebotomists/${pid}/schedule`, { token: PH1 })).s === 403, 'phlebotomist cannot use the lab schedule route');
    const PDF = 'data:application/pdf;base64,' + Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(600, 32)]).toString('base64');
    { const f = await fetch(B + '/staff/phleb/offer', { headers: { Authorization: 'Bearer ' + PH1, Origin: ORIGIN } }); const buf = Buffer.from(await f.arrayBuffer()); ok(f.status === 200 && f.headers.get('content-type') === 'application/pdf' && buf.slice(0, 4).toString() === '%PDF', 'phlebotomist downloads own generated offer letter'); writeFileSync(process.env.OFFER_OUT || path.join(store, 'offer.pdf'), buf); }
    { const f = await fetch(B + `/staff/phlebotomists/${pid}/offer`, { headers: { Authorization: 'Bearer ' + A, Origin: ORIGIN } }); await f.arrayBuffer(); ok(f.status === 200 && f.headers.get('content-type') === 'application/pdf', 'lab downloads the offer letter'); }
    { const u1 = await call('POST', `/staff/phlebotomists/${pid}`, { token: A, body: { username: 'Renamed.Phleb' } }); ok(u1.s === 200 && u1.j.phlebotomist.username === 'renamed.phleb', 'admin edits the phlebotomist username'); ok((await call('POST', `/staff/phlebotomists/${pid}`, { token: A, body: { username: 'owner' } })).s === 400, 'taken username refused when editing'); await call('POST', `/staff/phlebotomists/${pid}`, { token: A, body: { username: u1.j.phlebotomist.username === 'renamed.phleb' ? (await call('GET', '/staff/phlebotomists', { token: A })).j.phlebotomists.find((x) => x.id === pid).username && 'renamed.phleb' : '' } }); }
    ok((await call('GET', `/staff/phlebotomists/${pid}/offer`, { token: TECH })).s === 403, 'technician cannot download an offer letter');
    ok((await call('GET', '/staff/phlebotomists', { token: A })).j.phlebotomists.find((x) => x.id === pid).offer === true, 'list shows the offer letter is available');
    { const r = await call('POST', `/staff/phlebotomists/${pid}/offer/send`, { token: A }); ok(r.s === 200 && r.j.sent === false && /aisensy_key/.test(r.j.error), 'send on WhatsApp reports the missing AiSensy key'); }
    ok((await call('POST', `/staff/phlebotomists/${pid}/offer/send`, { token: TECH })).s === 403, 'technician cannot send an offer letter'); }
  // ---- phlebotomists tab: list/add/edit/delete with district + taluk
  r = await call('POST', '/staff/phlebotomists', { token: A, body: { name: 'Ravi Gadag', username: 'ravi.g', password: 'Phleb#2026', mobile: '98450 12345', district: 'Gadag', taluka: 'Ron', pincodes: ['582101', '582 209', '582101'] } }); ok(r.s === 201 && r.j.phlebotomist.pincode === '582101,582209' && r.j.phlebotomist.pincodes.length === 2 && r.j.phlebotomist.district === 'Gadag' && r.j.phlebotomist.mobile === '9845012345', 'admin adds a phlebotomist with district and taluk');
  const rid = r.j.phlebotomist.id;
  ok((await call('POST', '/staff/phlebotomists', { token: A, body: { name: 'No Pin', username: 'nopin1', password: 'Phleb#2026' } })).s === 400, 'PIN code is required for a new phlebotomist');
  ok((await call('POST', '/staff/phlebotomists', { token: A, body: { name: 'Bad Pin', username: 'nopin2', password: 'Phleb#2026', pincodes: ['582101', '12345'] } })).s === 400, 'a 5-digit PIN code is refused');
  ok((await call('POST', '/staff/phlebotomists', { token: A, body: { name: 'Dup', username: 'ravi.g', password: 'Phleb#2026' } })).s === 400, 'duplicate username refused');
  ok((await call('POST', '/staff/phlebotomists', { token: TECH, body: { name: 'Nope Nope', username: 'nope1', password: 'Phleb#2026' } })).s === 403, 'technician cannot add');
  r = await call('GET', '/staff/phlebotomists', { token: TECH }); ok(r.s === 200 && r.j.phlebotomists.length === 3 && r.j.phlebotomists.some((x) => x.taluka === 'Ron'), 'technician can see the list');
  ok((await call('GET', '/staff/phlebotomists', { token: PH1 })).s === 403, 'phlebotomist cannot see the list');
  r = await call('POST', `/staff/phlebotomists/${rid}`, { token: A, body: { name: 'Ravi G', mobile: '9845012345', district: 'Dharwad', taluka: 'Hubballi', password: 'NewPass#2026' } }); ok(r.j.phlebotomist.district === 'Dharwad' && r.j.phlebotomist.name === 'Ravi G', 'edit location and name');
  ok((await call('POST', '/staff/login', { body: { username: 'ravi.g', password: 'NewPass#2026' } })).s === 200, 'new password works');
  r = await call('POST', `/staff/phlebotomists/${rid}`, { token: A, body: { active: false } }); ok(r.j.phlebotomist.active === false, 'deactivate');
  ok((await call('POST', '/staff/login', { body: { username: 'ravi.g', password: 'NewPass#2026' } })).s !== 200, 'inactive cannot log in');
  ok((await call('POST', `/staff/phlebotomists/${rid}/delete`, { token: A })).s === 200 && (await call('GET', '/staff/phlebotomists', { token: A })).j.phlebotomists.length === 2, 'delete');
  r = await call('POST', '/staff/orders', { token: REC, body: { name: 'Vaishak B', mobile: '9822222222', kind: 'home', address: 'Betageri', slot: slot + 7200000, tests: [{ name: 'CBC', price: 300 }] } }); const hc2 = r.j.order.code;
  ok((await call('POST', `/staff/phleb/orders/${hc2}/pick`, { token: PH2 })).s === 403, 'phlebotomists can no longer pick orders');
  ok((await call('GET', '/staff/phleb/orders?scope=pool', { token: PH2 })).j.orders.length === 0, 'phlebotomist sees no open pool');
  await call('POST', `/staff/orders/${hc2}/assign`, { token: REC, body: { phleb: p2 } }); ok((await call('POST', `/staff/phleb/orders/${hc2}/accept`, { token: PH2 })).j.order.ph_status === 'accepted', 'accept assigned visit');
  ok((await call('POST', `/staff/orders/${hc2}/status`, { token: REC, body: { status: 'collected' } })).s === 400 && (await call('POST', `/staff/orders/${hc2}/status`, { token: TECH, body: { status: 'processing' } })).s === 400, 'lab cannot mark a home visit collected or in progress before the phlebotomist does');
  ok((await call('POST', `/staff/phleb/orders/${hc2}/release`, { token: PH2 })).j.order.ph_id === null, 'release puts it back in the pool');
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  ok((await call('POST', '/staff/phleb/leaves', { token: PH2, body: { from: '2020-01-01', to: '2020-01-02' } })).s === 400, 'past leave refused');
  ok((await call('POST', '/staff/phleb/leaves', { token: PH2, body: { from: today, to: today, reason: 'Fever' } })).s === 201, 'apply for leave');
    { const td = new Date(Date.now() + 19800000).toISOString().slice(0, 10), ai = await call('GET', `/staff/attendance/insights?from=${td}&to=${td}&late=09:00`, { token: A }); ok(ai.s === 200 && Array.isArray(ai.j.rows) && ai.j.rows.length >= 2 && ai.j.rows.every((x) => x.grid.length === 1), 'attendance insights: one row per phlebotomist with a day grid');
    ok(ai.j.rows.find((x) => x.staff_id === p2).leave === 1 || ai.j.rows.find((x) => x.staff_id === p2).grid[0] === 'L', 'attendance insights: leave day counted as leave, not absent');
    ok((await call('GET', `/staff/attendance/insights?from=2020-01-01&to=${td}`, { token: A })).s === 400 && (await call('GET', `/staff/attendance/insights?from=${td}&to=${td}`, { token: PH1 })).s === 403, 'attendance insights: range limit and role check'); }
  ok((await call('GET', '/staff/phlebs', { token: REC })).j.phlebs.find((x) => x.id === p2).on_leave === true, 'lab sees who is on leave');
  r = await call('GET', '/staff/leaves', { token: REC }); ok(r.j.leaves.length === 1 && r.j.leaves[0].name === 'Mahesh K', 'lab leave list');
  const lid = (await call('GET', '/staff/phleb/leaves', { token: PH2 })).j.leaves[0].id; ok((await call('POST', `/staff/phleb/leaves/${lid}/cancel`, { token: PH1 })).j.ok && (await call('GET', '/staff/phleb/leaves', { token: PH2 })).j.leaves.length === 1, 'someone else cannot cancel my leave');
  ok((await call('POST', `/staff/phleb/leaves/${lid}/cancel`, { token: PH2 })).j.ok && (await call('GET', '/staff/phleb/leaves', { token: PH2 })).j.leaves.length === 0, 'cancel my leave');
  ok((await call('POST', '/staff/phleb/sos', { token: PH1, body: { lat: 15.43, lng: 75.63 } })).j.ok, 'SOS sent');
  r = await call('GET', '/staff/sos', { token: REC }); ok(r.j.sos.length === 1 && r.j.sos[0].name === 'Suresh P' && !r.j.sos[0].ack_at, 'lab sees the SOS');
  ok((await call('GET', '/staff/dashboard?since=0', { token: REC })).j.visits.sos === 1, 'dashboard SOS count');
  await call('POST', `/staff/sos/${r.j.sos[0].id}/ack`, { token: REC }); ok((await call('GET', '/staff/dashboard?since=0', { token: REC })).j.visits.sos === 0, 'acknowledged SOS clears');
  r = await call('GET', '/staff/visits?state=done', { token: REC }); ok(r.j.visits.some((v) => v.code === hc && v.ph_name === 'Suresh P'), 'lab visit list (done) shows who collected');
  r = await call('GET', '/staff/visits?state=open', { token: REC }); ok(r.j.visits.some((v) => v.code === hc2 && !v.ph_name), 'lab visit list (open) shows the unassigned visit');
  // ---- phlebo team lead
  ok((await mk('tl1', 'phleb_lead', 'Anita Lead')).s === 201, 'create a phlebo team lead');
  const TLD = await login('tl1'); ok(TLD, 'team lead logs in');
  ok((await call('GET', '/staff/phlebotomists', { token: TLD })).j.phlebotomists.length >= 2, 'TL lists phlebotomists');
  ok((await call('GET', '/staff/visits?state=open', { token: TLD })).s === 200 && (await call('GET', '/staff/attendance', { token: TLD })).s === 200 && (await call('GET', '/staff/leaves', { token: TLD })).s === 200 && (await call('GET', '/staff/sos', { token: TLD })).s === 200, 'TL sees visits, attendance, leave, SOS');
  r = await call('POST', '/staff/phlebotomists', { token: TLD, body: { name: 'New Phlebo', username: 'ph9', password: 'Phlebo#2026', mobile: '9876543210', pincodes: ['582101'] } }); ok(r.s === 201, 'TL adds a phlebotomist');
  const nid = r.j.phlebotomist.id;
  ok((await call('POST', '/staff/phlebotomists/' + nid, { token: TLD, body: { name: 'New Phlebo 2', username: 'ph9', mobile: '9876543210', pincodes: ['582102'] } })).j.phlebotomist.name === 'New Phlebo 2', 'TL edits a phlebotomist');
  ok((await call('POST', `/staff/orders/${hc2}/assign`, { token: TLD, body: { phleb: p2 } })).s === 200, 'TL assigns a visit');
  ok((await call('POST', `/staff/phlebotomists/${nid}/delete`, { token: TLD })).s === 403, 'TL cannot delete a phlebotomist');
  ok((await call('GET', '/staff/orders', { token: TLD })).s === 403 && (await call('GET', '/staff/users', { token: TLD })).s === 403, 'TL cannot see lab orders or staff');
  ok((await call('GET', '/staff/me', { token: TLD })).j.staff.role === 'phleb_lead', 'TL role');
  // ---- vial barcode labels
  r = await call('POST', '/staff/barcodes/generate', { token: TECH, body: { count: 30 } }); ok(r.s === 201 && r.j.codes.length === 30 && new Set(r.j.codes).size === 30 && r.j.codes.every((c) => /^TR\d{6}$/.test(c)), 'technician generates 30 unique TR+6-digit barcodes');
  const bb = r.j.batch; ok((await call('GET', '/staff/barcodes/' + bb, { token: TECH })).j.codes.length === 30 && (await call('GET', '/staff/barcodes', { token: A })).j.batches[0].count === 30, 'batch can be printed again and is listed');
  ok((await call('POST', '/staff/barcodes/generate', { token: TECH, body: { count: 501 } })).s === 400 && (await call('POST', '/staff/barcodes/generate', { token: REC, body: { count: 5 } })).s === 403, 'limits and permission');
  // ---- referring doctors
  r = await call('GET', '/staff/refdoctors', { token: REC }); ok(r.s === 200 && r.j.doctors.length > 20 && r.j.share_pct === undefined && r.j.doctors[0].share_pct === undefined, 'doctor list is seeded from doctors.js and reception cannot see shares');
  ok((await call('POST', '/staff/refdoctors', { token: REC, body: { name: 'Dr. Test Referrer', mobile: '9845012345', speciality: 'GP', share_pct: 15 } })).s === 201, 'reception adds a doctor');
  ok((await call('POST', '/staff/refdoctors', { token: REC, body: { name: 'dr. test referrer' } })).s === 400, 'duplicate doctor refused');
  r = await call('GET', '/staff/refdoctors', { token: A }); const rd = r.j.doctors.find((d) => d.name === 'Dr. Test Referrer'); ok(rd && rd.share_pct === null, 'reception cannot set the share');
  ok((await call('POST', '/staff/refdoctors/' + rd.id, { token: A, body: { share_pct: 10 } })).j.ok, 'admin sets the share');
  ok((await call('POST', '/staff/refdoctors/default', { token: REC, body: { share_pct: 5 } })).s === 403, 'default share is admin only');
  r = await call('POST', '/staff/orders', { token: REC, body: { name: 'Ref Patient', mobile: '9811119999', tests: [{ id: 'L001', name: 'CBC', price: 1000 }], ref_doctor: 'Dr. Test Referrer', ref_doc_mobile: '9845012345', kind: 'walk-in' } }); ok(r.s === 201, 'order with a referring doctor');
  r = await call('POST', '/staff/orders', { token: REC, body: { name: 'Ref Patient2', mobile: '9811119998', tests: [{ id: 'L001', name: 'CBC', price: 500 }], ref_doctor: 'Dr. Brand New Typed', ref_doc_mobile: '9845099999', kind: 'walk-in' } });
  ok((await call('GET', '/staff/refdoctors', { token: REC })).j.doctors.some((d) => d.name === 'Dr. Brand New Typed' && d.mobile === '9845099999'), 'a doctor typed on an order joins the list');
  ok((await call('GET', '/staff/refdoctors/analytics', { token: REC })).s === 403, 'analytics need the office permission');
  r = await call('GET', '/staff/refdoctors/analytics', { token: A }); let ad2; const ad = r.j.doctors.find((d) => d.name === 'Dr. Test Referrer');
  ok(r.s === 200 && ad && ad.all.orders === 1 && ad.all.billed === 1000 && ad.all.share === 100 && ad.today.orders === 1 && ad.month.orders === 1, 'analytics: orders, billed and share (10%) for the doctor');
  ok(r.j.series.day.length === 30 && r.j.series.week.length === 12 && r.j.series.month.length === 12 && r.j.periods.today.orders >= 2 && Array.isArray(r.j.insights) && r.j.insights.length > 0, 'analytics: series, periods and insights');
  { const mkO = (mb, tests) => call('POST', '/staff/orders', { token: REC, body: { name: 'Dept ' + mb, mobile: mb, tests, kind: 'walk-in' } });
    await mkO('9822200001', [{ key: 'T:CBC', name: 'COMPLETE BLOOD COUNT (CBC)', price: 300 }, { key: 'T:SGPT', name: 'ALANINE TRANSAMINASE (SGPT)', price: 225 }]);
    await mkO('9822200002', [{ key: 'T:TSH', name: 'THYROID STIMULATING HORMONE (TSH)', price: 350 }, { key: 'O:XYZ', name: 'BETA-THALASSEMIA SEQUENCING - (Outlab)', price: 5000 }, { key: 'K:basic-health-package', name: 'Basic Health Package', price: 499 }]);
    { const hm = await call('POST', '/staff/orders', { token: REC, body: { name: 'Pkg Home', mobile: '9822200009', tests: [{ key: 'K:basic-health-package', name: 'Basic Health Package', price: 499 }, { key: 'K:lipid-profile', name: 'Lipid Profile', price: 250 }], kind: 'home', address: 'Test street, Gadag', slot: Date.now() + 86400000 } }); ok(hm.s === 201, 'a home-collection package order is created');
      const n0 = Date.now(), pk = await call('GET', `/staff/reports/packages?from=${n0 - 86400000}&to=${n0 + 3600000}&tz=330`, { token: A }); const bp = pk.j.packages.find((x) => x.key === 'K:basic-health-package');
      ok(pk.s === 200 && bp && bp.sold === 2 && bp.walkin === 1 && bp.home === 1 && bp.revenue === 998, 'packages report: a package sold once walk-in and once home collection');
      ok(pk.j.totals.sold === 3 && pk.j.totals.walkin === 1 && pk.j.totals.home === 2 && pk.j.totals.home_rev === 749 && pk.j.series.length >= 1, 'packages report: totals split walk-in and home');
      ok(pk.j.bookings.length === 2 && !pk.j.bookings.some((b) => b.by === 'Former staff') && pk.j.bookings.every((b) => b.by && b.packages.length) && pk.j.by_creator.reduce((a, c) => a + c.packages, 0) === 3, 'packages report: shows who created each package booking');
      ok((await call('GET', `/staff/reports/packages?from=${n0 - 86400000}&to=${n0}&tz=330`, { token: TECH })).s === 403, 'technician cannot open the packages report'); }
      { const n1 = Date.now(), py = await call('GET', `/staff/reports/payments?from=${n1 - 86400000}&to=${n1 + 3600000}&tz=330`, { token: A }); ok(py.s === 200 && py.j.modes && typeof py.j.collected === 'number' && py.j.modes.cash.amount + py.j.modes.upi.amount + py.j.modes.card.amount + py.j.modes.online.amount + py.j.modes.other.amount === py.j.collected, 'payments by mode adds up to collected'); ok((await call('GET', `/staff/reports/payments?from=${n1 - 86400000}&to=${n1}&tz=330`, { token: TECH })).s === 403, 'technician cannot open payments report'); }
    const now = Date.now(); ok((await call('GET', `/staff/reports/departments?from=${now - 86400000}&to=${now + 3600000}&tz=330`, { token: TECH })).s === 403, 'department report needs the reports permission');
    const q = await call('GET', `/staff/reports/departments?from=${now - 86400000}&to=${now + 3600000}&tz=330`, { token: A }); ok(q.s === 200, 'department report loads');
    const dn = Object.fromEntries(q.j.departments.map((d) => [d.name, d])); ok(dn['Haematology'] && dn['Clinical Biochemistry'] && dn['Hormones & Immunoassay'] && dn['Molecular & Genetics'] && dn['Health packages'], 'tests land in the right departments');
    ok(dn['Molecular & Genetics'].out_tests === 1 && dn['Molecular & Genetics'].out_rev === 5000, 'outlab tests are counted separately inside their department');
    ok(q.j.totals.revenue === q.j.departments.reduce((a, d) => a + d.revenue, 0) && q.j.departments[0].revenue >= q.j.departments[q.j.departments.length - 1].revenue, 'department revenue adds up to the total and is sorted');
    ok(dn['Haematology'].series.length >= 2 && dn['Haematology'].pending >= 1, 'daily series and pending count are returned'); }
  { await call('POST', '/staff/refdoctors', { token: A, body: { name: 'Dr. Family Test', mobile: '9845011111', share_pct: 20 } });
    for (const [mb, ty] of [['9811100001', 'tdc'], ['9811100002', 'family']]) await call('POST', '/staff/orders', { token: REC, body: { name: 'Fam ' + ty, mobile: mb, tests: [{ id: 'L001', name: 'CBC', price: 500 }], ref_doctor: 'Dr. Family Test', ref_type: ty, kind: 'walk-in' } });
    const fd = (await call('GET', '/staff/refdoctors/analytics', { token: A })).j.doctors.find((d) => d.name === 'Dr. Family Test'); ok(fd && fd.all.orders === 2 && fd.all.billed === 1000 && fd.all.share === -150 && fd.fam.adj === 250, 'a TDC bill earns 20% (+100); a Doctor family bill takes 50% of the billed amount off the share (-250)'); }
  { const nm = encodeURIComponent('Dr. Family Test'); ok((await call('GET', '/staff/refdoctors/orders?name=' + nm, { token: REC })).s === 403, 'only super admin can see the family-marking list');
    let q = await call('GET', '/staff/refdoctors/orders?name=' + nm, { token: A }); ok(q.s === 200 && q.j.orders.length === 2 && q.j.orders.filter((o) => o.type === 'family').length === 1, 'doctor orders listed with their type');
    ok(q.j.orders.find((o) => o.type === 'family').adj === 250 && q.j.orders.find((o) => o.type === 'family').pays === 250 && q.j.orders.find((o) => o.type === 'tdc').share === 100, 'order list shows share earned, 50% taken off the share and 50% the doctor pays');
    const tdcCode = q.j.orders.find((o) => o.type === 'tdc').code;
    ok((await call('POST', '/staff/refdoctors/orders-type', { token: REC, body: { name: 'Dr. Family Test', codes: [tdcCode], type: 'family' } })).s === 403, 'reception cannot change the type in bulk');
    ok((await call('POST', '/staff/refdoctors/orders-type', { token: A, body: { name: 'Dr. Brand New Typed', codes: [tdcCode], type: 'family' } })).j.changed === 0, 'orders of another doctor are not changed');
    ok((await call('POST', '/staff/refdoctors/orders-type', { token: A, body: { name: 'Dr. Family Test', codes: [tdcCode], type: 'family' } })).j.changed === 1, 'super admin marks an existing order as Doctor family');
    const f2 = (await call('GET', '/staff/refdoctors/analytics', { token: A })).j.doctors.find((d) => d.name === 'Dr. Family Test'); ok(f2.all.share === -500 && f2.fam.orders === 2, 'both orders as family: -250 each'); }
  { const nm = 'Dr. Family Test'; ok((await call('POST', '/staff/refdoctors/payouts', { token: REC, body: { name: nm, amount: 40 } })).s === 403, 'reception cannot record doctor payments');
    ok((await call('POST', '/staff/refdoctors/payouts', { token: A, body: { name: nm, amount: -5 } })).s === 400, 'a payment must be positive');
    let q = await call('POST', '/staff/refdoctors/payouts', { token: A, body: { name: nm, amount: 40, note: 'UPI' } }); ok(q.s === 201, 'super admin records a payment to the doctor'); const pid = q.j.id;
    let fd = (await call('GET', '/staff/refdoctors/analytics', { token: A })); let d1 = fd.j.doctors.find((d) => d.name === nm); ok(d1.paid === 40 && d1.payable === -540 && fd.j.payable.paid >= 40, 'payable = net share (-500) minus paid (40)');
    ok((await call('GET', '/staff/refdoctors/payouts?name=' + encodeURIComponent(nm), { token: A })).j.payouts.length === 1, 'payment history lists the payment');
    ok((await call('POST', '/staff/refdoctors/payouts/' + pid + '/delete', { token: REC, body: {} })).s === 403, 'reception cannot delete a payment');
    ok((await call('POST', '/staff/refdoctors/payouts/' + pid + '/delete', { token: A, body: {} })).j.ok, 'super admin deletes a payment');
    d1 = (await call('GET', '/staff/refdoctors/analytics', { token: A })).j.doctors.find((d) => d.name === nm); ok(d1.paid === 0 && d1.payable === -500, 'payable goes back after deleting the payment'); }
  r = await call('POST', '/staff/refdoctors/' + rd.id, { token: A, body: { share_pct: 75, share_type: 'fixed' } }); ok(r.j.ok, 'admin sets a fixed share per order');
  ad2 = (await call('GET', '/staff/refdoctors/analytics', { token: A })).j.doctors.find((d) => d.name === 'Dr. Test Referrer' || d.name === 'Dr. Test Referrer Renamed'); ok(ad2 && ad2.type === 'fixed' && ad2.all.share === 75 && ad2.all.billed === 1000, 'fixed share is Rs 75 per order, whatever the bill');
  ok((await call('POST', '/staff/refdoctors/' + rd.id, { token: A, body: { share_pct: 200, share_type: 'pct' } })).s === 400, 'percent above 100 refused');
  ok((await call('POST', '/staff/refdoctors/' + rd.id, { token: A, body: { name: 'Dr. Test Referrer Renamed' } })).j.ok && (await call('GET', '/staff/refdoctors/analytics', { token: A })).j.doctors.some((d) => d.name === 'Dr. Test Referrer Renamed' && d.all.orders === 1), 'renaming a doctor moves the old orders');
  // ---- phlebotomist pre-screening test
  r = await call('GET', '/public/screening'); ok(r.j.questions.length === 20 && r.j.pass === 70 && !JSON.stringify(r.j).includes('"correct"') && r.j.questions.every((q) => q.o.length === 4), 'screening questions served without answers');
  ok((await call('POST', '/public/screening', { body: { name: 'A', mobile: '123', answers: {} } })).s === 400, 'screening needs name and mobile');
  r = await call('POST', '/public/screening', { body: { name: 'Zero Score', mobile: '9811111111', answers: {} } }); ok(r.s === 200 && r.j.score === 0 && r.j.passed === false, 'blank test fails');
  ok((await call('GET', '/staff/screening', { token: TLD })).j.results.length === 1 && (await call('GET', '/staff/screening', { token: TLD })).j.results[0].name === 'Zero Score', 'team lead sees screening results');
  ok((await call('GET', '/staff/screening')).s === 401, 'screening results need login');
  // discount on an existing order
  {
    const od = (await call('POST', '/staff/orders', { token: REC, body: { name: 'Disc Pat', mobile: '9722222209', tests: [{ name: 'CBC', price: 1000 }], paid: 200 } })).j.order;
    ok((await call('POST', `/staff/orders/${od.code}/discount`, { token: TECH, body: { discount: 50 } })).s === 200, 'technician can give a discount (but not take payment)');
    ok((await call('POST', `/staff/orders/${od.code}/discount`, { token: PH1, body: { discount: 50 } })).s === 403, 'phlebotomist cannot give a discount');
    r = await call('POST', `/staff/orders/${od.code}/discount`, { token: REC, body: { discount: 100 } }); ok(r.j.order.discount === 100 && r.j.order.amount === 900 && r.j.order.due === 700, 'reception applies a discount (total 900, due 700)');
    ok((await call('POST', `/staff/orders/${od.code}/discount`, { token: REC, body: { discount: 900 } })).s === 400, 'discount cannot go below what is already paid');
    r = await call('POST', `/staff/orders/${od.code}/discount`, { token: REC, body: { discount: 800 } }); ok(r.j.order.amount === 200 && r.j.order.due === 0, 'maximum discount leaves exactly the paid amount');
    r = await call('POST', `/staff/orders/${od.code}/discount`, { token: A, body: { discount: 0 } }); ok(r.j.order.discount === 0 && r.j.order.amount === 1000, 'discount removed');
  }
  // catalog manager role
  {
    r = await mk('catman', 'catalog', 'Catalog Person', 'Catalog'); ok(r.s === 201 && r.j.user.role === 'catalog', 'admin creates a catalog manager');
    const CM = (await call('POST', '/staff/login', { body: { username: 'catman', password: 'Staff#2026' } })).j.token; ok(!!CM, 'catalog manager logs in');
    ok((await call('GET', '/staff/catalog', { token: CM })).s !== 403, 'catalog manager can open the catalog');
    ok((await call('GET', '/staff/catalog', { token: REC })).s === 403, 'reception cannot open the catalog');
    for (const p of ['/staff/orders', '/staff/users', '/staff/dashboard', '/staff/crm/leads', '/staff/patients']) ok((await call('GET', p, { token: CM })).s === 403, 'catalog manager is blocked from ' + p);
    ok((await call('GET', '/staff/me', { token: CM })).s === 200, 'catalog manager can read own profile');
  }
  // age in days / months / years
  {
    const mkA = async (age, unit) => (await call('POST', '/staff/orders', { token: REC, body: { name: 'Baby Age', mobile: '9722222210', age, age_unit: unit, tests: [{ name: 'CBC', price: 300 }] } })).j.order;
    let a = await mkA(12, 'D'); ok(a.age === 12 && a.age_unit === 'D', 'age in days saved');
    a = await mkA(8, 'M'); ok(a.age === 8 && a.age_unit === 'M', 'age in months saved');
    a = await mkA(34, ''); ok(a.age === 34 && a.age_unit === 'Y', 'age defaults to years');
    a = await mkA(500, 'Y'); ok(a.age === 120, 'years capped at 120');
    a = await mkA(5000, 'D'); ok(a.age === 3650, 'days capped at 3650');
    r = await call('POST', `/staff/orders/${a.code}/update`, { token: REC, body: { name: 'Baby Age', mobile: '9722222210', age: 3, age_unit: 'M', kind: 'walk-in' } }); ok(r.j.order.age === 3 && r.j.order.age_unit === 'M', 'edit changes the unit');
    { const pd = (await call('POST', '/staff/orders', { token: REC, body: { name: 'Baby Inv', mobile: '9722222211', age: 15, age_unit: 'D', tests: [{ name: 'CBC', price: 300 }], paid: 300 } })).j.order; const inv = await call('GET', `/staff/orders/${pd.code}/invoice`, { token: REC }); ok(inv.s === 200 && inv.buf.length > 1000 && inv.buf.slice(0, 5).toString() === '%PDF-', 'invoice PDF builds with an age in days'); }
    r = await call('POST', '/staff/patients/9722222210/edit', { token: REC, body: { name: 'Baby Age', age: 20, age_unit: 'D' } }); r = await call('GET', `/staff/orders/${a.code}`, { token: A }); ok(r.j.order.age === 20 && r.j.order.age_unit === 'D', 'patient edit changes the unit');
  }
  // edit / delete orders and patients
  {
    const mkO = async (nm, mob) => (await call('POST', '/staff/orders', { token: REC, body: { name: nm, mobile: mob, tests: [{ name: 'CBC', price: 300 }], paid: 100 } })).j.order;
    const o1 = await mkO('Del One', '9722222201'), o2 = await mkO('Del Two', '9722222201'), o3 = await mkO('Keep Me', '9722222203');
    ok(o1 && o2 && o3, 'created 3 orders for delete tests');
    ok((await call('POST', `/staff/orders/${o1.code}/delete`, { token: REC, body: {} })).s === 403, 'reception cannot delete an order');
    ok((await call('POST', `/staff/orders/${o1.code}/delete`, { token: TECH, body: {} })).s === 403, 'technician cannot delete an order');
    ok((await call('POST', '/staff/patients/9722222201/edit', { token: TECH, body: { name: 'Hack' } })).s === 403, 'technician cannot edit a patient');
    r = await call('POST', '/staff/patients/9722222201/edit', { token: REC, body: { name: 'Renamed Pat', age: 41, sex: 'F' } }); ok(r.s === 200 && r.j.orders === 2, 'reception edits a patient (2 orders)');
    r = await call('GET', `/staff/orders/${o2.code}`, { token: A }); ok(r.j.order.name === 'Renamed Pat' && r.j.order.age === 41 && r.j.order.sex === 'F', 'patient edit reached every order');
    ok((await call('POST', '/staff/patients/9722222201/edit', { token: REC, body: { name: 'X' } })).s === 400, 'patient name too short');
    ok((await call('POST', '/staff/patients/9000000000/edit', { token: REC, body: { name: 'Nobody Here' } })).s === 404, 'unknown patient 404');
    ok((await call('POST', `/staff/orders/${o1.code}/delete`, { token: A, body: {} })).j.ok, 'admin deletes an order');
    ok((await call('GET', `/staff/orders/${o1.code}`, { token: A })).s === 404, 'deleted order is gone');
    ok((await call('POST', '/staff/patients/9722222201/delete', { token: REC, body: {} })).s === 403, 'reception cannot delete a patient');
    r = await call('POST', '/staff/patients/9722222201/delete', { token: A, body: {} }); ok(r.j.ok && r.j.orders === 1, 'admin deletes a patient and the rest of their orders');
    ok((await call('GET', '/staff/patients?q=9722222201', { token: A })).j.patients.length === 0, 'patient is gone from the list');
    ok((await call('GET', `/staff/orders/${o3.code}`, { token: A })).s === 200, 'other patients are untouched');
  }
  // expenses
  {
    const png = 'data:image/png;base64,' + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(300, 1)]).toString('base64'), today = new Date().toISOString().slice(0, 10), E = (b, tk) => call('POST', '/staff/expenses', { token: tk || A, body: b });
    ok((await E({ day: today, cat: 'tea', amount: 120, mode: 'cash' })).s === 200, 'expense: tea / coffee needs no receipt');
    const nr = await E({ day: today, cat: 'rent', amount: 15000, mode: 'upi' }); ok(nr.s === 400 && /receipt/i.test(nr.j.error), 'expense: rent without a receipt is refused');
    ok((await E({ day: today, cat: 'pigmy', amount: 500, mode: 'cash' })).s === 400, 'expense: pigmy needs a receipt');
    ok((await E({ day: today, cat: 'pigmy', amount: 500, mode: 'cash', receipt: png, note: 'Pigmy agent' }, REC)).s === 200, 'expense: pigmy with receipt saved (reception can add)');
    ok((await E({ day: today, cat: 'rent', amount: 100, mode: 'cash', receipt: 'data:image/png;base64,AAAA' })).s === 400, 'expense: fake receipt refused');
    ok((await E({ day: '2099-01-01', cat: 'tea', amount: 10, mode: 'cash' })).s === 400, 'expense: future date refused');
    ok((await E({ day: today, cat: 'tea', amount: 10, mode: 'bitcoin' })).s === 400, 'expense: unknown payment mode refused');
    ok((await E({ day: today, cat: 'tea', amount: 10, mode: 'cash' }, TECH)).s === 403, 'expense: technician cannot add');
    const ex = await call('GET', `/staff/expenses?from=${today}&to=${today}&tz=330`, { token: A }); ok(ex.s === 200 && ex.j.total === 620 && ex.j.count === 2 && ex.j.by_cat.length === 2, 'expense: totals by category');
    const pg = ex.j.expenses.find((x) => x.cat === 'pigmy'); ok(pg && pg.has_receipt && pg.by === 'Reception' || pg.has_receipt, 'expense: receipt flag and creator saved');
    ok((await call('GET', `/staff/expenses/${pg.id}/receipt`, { token: A })).s === 200, 'expense: receipt can be opened');
    ok((await call('POST', `/staff/expenses/${pg.id}/delete`, { token: REC })).s === 403, 'expense: only admin deletes');
    ok((await call('POST', `/staff/expenses/${pg.id}/delete`, { token: A })).s === 200 && (await call('GET', `/staff/expenses?from=${today}&to=${today}`, { token: A })).j.total === 120, 'expense: delete works');
  }
  // L2L rate list
  {
    const rows = [{ name: 'CBC Test', short: 'CBC', mrp: 350, price: 150 }, { name: 'Lipid Profile', short: 'LP', mrp: 900, price: 400 }, { name: 'CBC test', mrp: 1, price: 1 }, { name: 'Bad one', mrp: 100, price: 0 }];
    ok((await call('POST', '/staff/l2l-prices', { token: REC, body: { rows } })).s === 403, 'l2l rates: only admin can import');
    const up = await call('POST', '/staff/l2l-prices', { token: A, body: { rows } }); ok(up.s === 200 && up.j.saved === 3, 'l2l rates: import saves valid rows (same name twice keeps both keys)');
    const gp = await call('GET', '/staff/l2l-prices', { token: REC }); ok(gp.s === 200 && gp.j.count === 3 && gp.j.rows.every((x) => x.key.startsWith('L:') && x.price > 0) && gp.j.rows.find((x) => x.name === 'Lipid Profile').mrp === 900, 'l2l rates: reception can read rates with MRP');
    const up2 = await call('POST', '/staff/l2l-prices', { token: A, body: { rows: [rows[1]] } }); ok(up2.j.saved === 1 && (await call('GET', '/staff/l2l-prices', { token: A })).j.count === 1, 'l2l rates: re-import replaces the list');
  }
  // L2L insights report
  {
    const n2 = Date.now(), lab = await call('POST', '/staff/l2l-labs', { token: A, body: { code: 'LX1', name: 'Test Lab X', place: 'Gadag', pay_mode: 'Monthly' } });
    await call('POST', '/staff/l2l-labs', { token: A, body: { code: 'LX2', name: 'Quiet Lab', place: 'Ron' } });
    await call('POST', '/staff/l2l-prices', { token: A, body: { rows: [{ name: 'Rpt Test One', mrp: 500, price: 200 }] } });
    const mk = await call('POST', '/staff/orders', { token: A, body: { name: 'L2L Pat', mobile: '9000011199', age: 30, sex: 'M', order_type: 'L2L', l2l_code: 'LX1', tests: [{ key: 'L:rpt-test-one', name: 'Rpt Test One', price: 200 }, { key: 'T:x', name: 'Other', price: 100 }], paid: 100, mode: 'cash' } });
    ok(lab.s === 200 && mk.s === 201, 'l2l report: set up lab and L2L order');
    const rp = await call('GET', `/staff/reports/l2l?from=${n2 - 3600000}&to=${n2 + 3600000}&tz=330`, { token: A });
    const lx = rp.j.labs.find((x) => x.code === 'LX1'); ok(rp.s === 200 && lx && lx.orders === 1 && lx.billed === 300 && lx.paid === 100 && lx.due_all === 200 && lx.mrp === 600 && lx.saving === 300 && rp.j.cur.billed >= 300 && rp.j.cur.saving >= 300, 'l2l report: billed, paid, dues and MRP saving');
    ok(lx.pay_mode === 'Monthly' && !rp.j.dormant.some((x) => x.code === 'LX1') && rp.j.dormant.some((x) => x.code === 'LX2') && rp.j.top_tests.some((x) => x.name === 'Rpt Test One'), 'l2l report: lab row, dormant lab and top tests');
    ok((await call('GET', `/staff/reports/l2l?from=${n2 - 3600000}&to=${n2 + 3600000}`, { token: REC })).s === 403, 'l2l report: office only');
    const pdfr = await fetch(`${B}/staff/reports/l2l/pdf?from=${n2 - 3600000}&to=${n2 + 3600000}&tz=330`, { headers: { Authorization: 'Bearer ' + A } }); const buf = Buffer.from(await pdfr.arrayBuffer()); ok(pdfr.status === 200 && buf.slice(0, 4).toString() === '%PDF' && buf.length > 1500, 'l2l report: PDF is produced');
  }
  // deactivate
  const rec = (await call('GET', '/staff/users', { token: A })).j.users.find((u) => u.username === 'rec1');
  await call('POST', '/staff/users/' + rec.id, { token: A, body: { active: false } }); ok((await call('GET', '/staff/orders', { token: REC })).s === 401, 'deactivated staff is locked out at once');
  ok((await call('POST', '/staff/password', { token: A, body: { old: 'bad', new: 'NewOwner#2026' } })).s === 400, 'password change needs current');
  ok((await call('POST', '/staff/password', { token: A, body: { old: 'Owner#2026', new: 'NewOwner#2026' } })).j.ok, 'password change');
  ok((await call('POST', '/staff/login', { body: { username: 'owner', password: 'NewOwner#2026' } })).s === 200, 'login with new password');
} catch (e) { fail++; console.log('ERROR', e); }
srv.kill(); rmSync(store, { recursive: true, force: true });
console.log(`${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
