// Push notifications, local only. Apple and Firebase are replaced by a stub server in this process, with throwaway keys.
// Usage:  node tests/push.local.mjs --setup   (writes .dev.vars with test keys, once; then restart `npm run dev`)
//         node tests/push.local.mjs           (with `npm run dev` running)
import { execSync } from 'node:child_process';
import { createServer } from 'node:http';
import { generateKeyPairSync, createPublicKey, verify } from 'node:crypto';
import fs from 'node:fs';

const BASE = 'http://127.0.0.1:8787', STUB = 8799, KEYS = 'tests/.push-test-keys.json';
if (process.argv.includes('--setup')) {
  const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = (k) => k.export({ type: 'pkcs8', format: 'pem' });
  const account = { project_id: 'bcard-test', client_email: 'push@bcard-test.example', private_key: pem(rsa.privateKey) };
  fs.writeFileSync(KEYS, JSON.stringify({ apns: ec.publicKey.export({ type: 'spki', format: 'pem' }), fcm: rsa.publicKey.export({ type: 'spki', format: 'pem' }) }));
  fs.writeFileSync('.dev.vars', [
    `APNS_KEY=${pem(ec.privateKey).replace(/-----[^-]+-----|\s/g, '')}`, 'APNS_KEY_ID=TESTKEY123', 'APNS_TEAM_ID=TESTTEAM12',
    `APNS_URL=http://127.0.0.1:${STUB}`, `FCM_URL=http://127.0.0.1:${STUB}`, `FCM_SERVICE_ACCOUNT=${Buffer.from(JSON.stringify(account)).toString('base64')}`, '',
  ].join('\n'));
  console.log('wrote .dev.vars and ' + KEYS + ' (both git-ignored). Restart the dev server.');
  process.exit(0);
}

let pass = 0, fail = 0;
const ok = (c, n, i = '') => { if (c) { pass++; console.log('  ok  ' + n); } else { fail++; console.log('  FAIL ' + n + (i ? ' -> ' + i : '')); } };
const mk = () => { let cookie = ''; return async (method, path, body) => {
  const headers = { origin: BASE }; if (cookie) headers.cookie = cookie; if (body !== undefined) headers['content-type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie'); if (sc) { const m = sc.match(/sid=([^;]*)/); cookie = m && m[1] ? 'sid=' + m[1] : ''; }
  let json = null; try { json = await r.json(); } catch {} return { status: r.status, json };
}; };
const sql = (q) => execSync(`npx wrangler d1 execute bcard-db --local --command "${q}"`, { stdio: 'ignore', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const keys = JSON.parse(fs.readFileSync(KEYS, 'utf8'));
const jwtOk = (jwt, pem, alg) => {
  const [h, p, s] = jwt.split('.');
  return verify('sha256', Buffer.from(h + '.' + p), alg === 'ES256' ? { key: createPublicKey(pem), dsaEncoding: 'ieee-p1363' } : createPublicKey(pem), Buffer.from(s, 'base64url'));
};

// the stub: what Apple and Firebase would receive
const apns = [], fcm = []; let oauth = 0, oauthOk = false, apnsJwtOk = false;
const stub = createServer((req, res) => {
  let raw = ''; req.on('data', (c) => (raw += c)); req.on('end', () => {
    const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
    if (req.url.startsWith('/3/device/')) {
      const token = req.url.slice(10);
      apnsJwtOk = jwtOk((req.headers.authorization || '').replace(/^bearer /, ''), keys.apns, 'ES256');
      apns.push({ token, topic: req.headers['apns-topic'], type: req.headers['apns-push-type'], body: JSON.parse(raw) });
      return token.startsWith('dead') ? send(410, { reason: 'Unregistered' }) : token.startsWith('bad0') ? send(500, { reason: 'InternalServerError' }) : send(200, {});
    }
    if (req.url === '/token') { oauth++; oauthOk = jwtOk(new URLSearchParams(raw).get('assertion') || '', keys.fcm, 'RS256'); return send(200, { access_token: 'stub-access' }); }
    if (req.url === '/v1/projects/bcard-test/messages:send') {
      const m = JSON.parse(raw).message; fcm.push({ auth: req.headers.authorization, m });
      return m.token.includes('dead') ? send(404, { error: { status: 'UNREGISTERED' } }) : send(200, { name: 'x' });
    }
    send(404, {});
  });
});
await new Promise((r) => stub.listen(STUB, '127.0.0.1', r));

const rnd = Math.random().toString(36).slice(2, 8);
const admin = mk(), user = mk(), anon = mk();
const pw = 'Passw0rd-' + rnd, aEmail = `adm-${rnd}@example.com`;
const dev = (n) => `1111${rnd}-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hex = (p, n) => (p + String(n).padStart(4, '0')).padEnd(64, 'a');
const andTok = (p, n) => `${p}-${rnd}-${n}`.padEnd(140, 'A');
const reg = (b) => anon('POST', '/api/app/push', b);
sql(`DELETE FROM rate`); sql(`DELETE FROM push_tokens`);

let r = await reg({ d: dev(1), p: 'ios', token: 'xyz' }); ok(r.status === 400, 'a malformed iPhone token is refused');
r = await reg({ d: 'short', p: 'ios', token: hex('aa', 1) }); ok(r.status === 400, 'a malformed device id is refused');
r = await reg({ d: dev(1), p: 'web', token: hex('aa', 1) }); ok(r.status === 400, 'an unknown platform is refused');
r = await reg({ d: dev(1), p: 'ios', token: hex('aa', 1), lang: 'ar' }); ok(r.status === 200, 'an iPhone registers its token without sign-in');
r = await reg({ d: dev(2), p: 'ios', token: hex('bb', 2), lang: 'en', sandbox: true }); ok(r.status === 200, 'a second iPhone, English');
r = await reg({ d: dev(3), p: 'ios', token: hex('dead', 3) }); ok(r.status === 200, 'an iPhone whose token Apple will reject');
r = await reg({ d: dev(4), p: 'android', token: andTok('live', 4), lang: 'ar' }); ok(r.status === 200, 'an Android phone registers its token');
r = await reg({ d: dev(5), p: 'android', token: andTok('dead', 5) }); ok(r.status === 200, 'an Android phone whose token Firebase will reject');
r = await reg({ d: dev(6), p: 'ios', token: hex('cc', 6) }); r = await reg({ d: dev(6), p: 'ios', token: '' }); ok(r.status === 200, 'an iPhone opts out');
r = await reg({ d: dev(7), p: 'ios', token: hex('aa', 1), lang: 'ar' }); ok(r.status === 200, 'a reinstalled app takes over its old token');
r = await reg({ d: dev(8), p: 'ios', token: hex('bad0', 8) }); ok(r.status === 200, 'an iPhone Apple fails temporarily');

await admin('POST', '/api/auth/signup', { name: 'Admin Tester', email: aEmail, password: pw });
await user('POST', '/api/auth/signup', { name: 'Plain Tester', email: `usr-${rnd}@example.com`, password: pw });
sql(`UPDATE users SET is_admin = 1 WHERE email = '${aEmail}'`);
r = await admin('GET', '/api/admin/app');
ok(r.json.push.ios.ready && r.json.push.android.ready, 'admin sees both services configured');
ok(r.json.push.ios.devices === 4 && r.json.push.android.devices === 2, 'admin sees how many devices opted in', JSON.stringify(r.json.push));

r = await admin('POST', '/api/admin/message', { titleAr: 'عرض خاص', titleEn: 'Offer', bodyAr: 'خصم على الأسماء المميزة', bodyEn: 'Discount on premium names', link: 'https://bcard.alshaye.ai/' });
const id = r.json.id;
ok(r.status === 201 && r.json.pushed === true, 'publishing a message sends its notification', JSON.stringify(r.json));
r = await user('POST', '/api/admin/push', { id }); ok(r.status === 403, 'an ordinary user cannot send notifications');
r = await admin('POST', '/api/admin/push', { id: '00000000-0000-4000-8000-000000000000' }); ok(r.status === 404, 'unknown message');
const [one, two] = await Promise.all([admin('POST', '/api/admin/push', { id }), admin('POST', '/api/admin/push', { id })]);
ok([one.status, two.status].join() === '409,409', 'pressing send on a published message sends nothing more', one.status + ',' + two.status);
for (let i = 0; i < 40 && apns.length + fcm.length < 6; i++) await wait(250);
await wait(800);
ok(apns.length === 4 && fcm.length === 2, 'every opted-in device is sent to exactly once', `${apns.length} apns, ${fcm.length} fcm`);
ok(apnsJwtOk, 'Apple receives a correctly signed provider token');
ok(oauthOk && oauth === 1 && fcm.every((x) => x.auth === 'Bearer stub-access'), 'Firebase access token is obtained once with a correctly signed assertion');
const a1 = apns.find((x) => x.token === hex('aa', 1)), a2 = apns.find((x) => x.token === hex('bb', 2));
ok(a1 && a1.body.aps.alert.title === 'عرض خاص' && a1.body.mid === id && a1.body.link === 'https://bcard.alshaye.ai/' && a1.topic === 'ai.alshaye.bcard' && a1.type === 'alert', 'Arabic device gets the Arabic text, the message id and the link');
ok(a2 && a2.body.aps.alert.title === 'Offer' && a2.body.aps.alert.body === 'Discount on premium names', 'English device gets the English text');
ok(!apns.some((x) => x.token === hex('cc', 6)), 'the device that opted out is not sent to');
const f4 = fcm.find((x) => x.m.token === andTok('live', 4));
ok(f4 && f4.m.notification.title === 'عرض خاص' && f4.m.data.mid === id && f4.m.android.notification.channel_id === 'messages', 'Android gets a notification with the message id');
r = await admin('GET', '/api/admin/app'); let m = r.json.messages.find((x) => x.id === id);
ok(m.pushedAt > 0 && m.pushSent === 3 && m.pushFailed === 3, 'admin sees how many were delivered and how many failed', JSON.stringify([m.pushSent, m.pushFailed]));
ok(r.json.push.ios.devices === 3 && r.json.push.android.devices === 1, 'dead tokens are removed, a temporary failure keeps its token', JSON.stringify(r.json.push));
r = await admin('POST', '/api/admin/push', { id }); ok(r.status === 409 && r.json.error === 'push_done', 'a message cannot be sent twice');
const sentBefore = apns.length + fcm.length;
await admin('POST', '/api/admin/message', { id, titleAr: 'عرض خاص ٢', bodyAr: 'نص', link: '' }); await wait(1200);
ok(apns.length + fcm.length === sentBefore, 'editing a sent message sends nothing');

// a paused or scheduled message is not sent; a platform-only message reaches that platform only
r = await admin('POST', '/api/admin/message', { titleAr: 'لاحقًا', bodyAr: 'نص', startsAt: Math.floor(Date.now() / 1000) + 3600 }); const later = r.json.id;
ok(r.json.pushed === false, 'a scheduled message is not sent when it is saved');
r = await admin('POST', '/api/admin/push', { id: later }); ok(r.status === 409 && r.json.error === 'push_not_live', 'a scheduled message is not sent before its time');
// a message scheduled a few seconds ahead is sent by itself when its time comes, once
const s0 = apns.length + fcm.length;
r = await admin('POST', '/api/admin/message', { titleAr: 'بعد قليل', bodyAr: 'نص', startsAt: Math.floor(Date.now() / 1000) + 4 }); const soon = r.json.id;
await wait(2000); ok(apns.length + fcm.length === s0, 'nothing is sent before the start time');
for (let i = 0; i < 40 && apns.length + fcm.length < s0 + 4; i++) await wait(250);
await wait(1500);
ok(apns.length + fcm.length === s0 + 4 && apns.slice(-10).some((x) => x.body.mid === soon), 'a scheduled message is sent by itself at its start time, once', String(apns.length + fcm.length - s0));
r = await admin('POST', '/api/admin/message', { id: soon, titleAr: 'بعد قليل', bodyAr: 'نص', active: false }); await admin('POST', '/api/admin/message', { id: soon, titleAr: 'بعد قليل', bodyAr: 'نص', active: true }); await wait(1500);
ok(apns.length + fcm.length === s0 + 4, 'pausing and resuming a sent message sends nothing');
const a0 = apns.length, f0 = fcm.length;
r = await admin('POST', '/api/admin/message', { titleAr: 'أندرويد فقط', bodyAr: 'نص', platform: 'android' }); const andOnly = r.json.id;
ok(r.json.pushed === true, 'an Android-only message is sent when published');
for (let i = 0; i < 20 && fcm.length === f0; i++) await wait(250);
await wait(800);
ok(apns.length === a0 && fcm.length === f0 + 1, 'an Android-only message reaches Android only', `${apns.length - a0} apns, ${fcm.length - f0} fcm`);

// more devices than one batch: all are reached, once each
const many = 75; const rows = [];
for (let i = 100; i < 100 + many; i++) rows.push(`('${dev(i)}','ios','${hex('ee', i)}',0,'ar',1)`);
for (let i = 0; i < rows.length; i += 15) sql(`INSERT INTO push_tokens (device, platform, token, sandbox, lang, updated_at) VALUES ${rows.slice(i, i + 15).join(',')}`);
const a3 = apns.length;
r = await admin('POST', '/api/admin/message', { titleAr: 'للجميع', bodyAr: 'نص', platform: 'ios' }); const big = r.json.id;
for (let i = 0; i < 60 && apns.length - a3 < many + 3; i++) await wait(250);
await wait(1000);
const got = apns.slice(a3).map((x) => x.token);
ok(got.length === many + 3 && new Set(got).size === got.length, 'a send larger than one batch reaches every device once', `${got.length} sent, ${new Set(got).size} distinct`);

for (const x of [id, later, soon, andOnly, big]) await admin('POST', '/api/admin/message', { id: x, remove: true });
sql(`DELETE FROM push_tokens`);
for (const c of [user, admin]) await c('DELETE', '/api/me', { password: pw });
stub.close();
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
