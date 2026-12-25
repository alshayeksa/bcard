// Mobile-app endpoints and their admin pages. Local only: it promotes its own test user with `wrangler d1 execute --local`.
// Usage: node tests/app.local.mjs   (with `npm run dev` running)
import { execSync } from 'node:child_process';
const BASE = 'http://127.0.0.1:8787';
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
const rnd = Math.random().toString(36).slice(2, 8);
const admin = mk(), user = mk(), anon = mk();
const pw = 'Passw0rd-' + rnd, aEmail = `adm-${rnd}@example.com`;
const dev = (n) => `0000${rnd}-0000-4000-8000-00000000000${n}`;
const cfg = (p, b, d) => anon('GET', `/api/app/config?p=${p}&b=${b}&v=1.0&l=en&d=${d}`);

let r = await anon('GET', '/api/app/config');
ok(r.status === 200 && r.json.minBuild === 0 && Array.isArray(r.json.messages) && typeof r.json.siteUrl === 'string', 'config answers without sign-in', JSON.stringify(r.json));
const before = await cfg('ios', 17, dev(1));
ok(before.status === 200 && before.json.minBuild === 0, 'no forced update by default');

await admin('POST', '/api/auth/signup', { name: 'Admin Tester', email: aEmail, password: pw });
await user('POST', '/api/auth/signup', { name: 'Plain Tester', email: `usr-${rnd}@example.com`, password: pw });
r = await user('GET', '/api/admin/app'); ok(r.status === 403, 'ordinary user cannot read app settings');
r = await user('POST', '/api/admin/app', { ios: {}, android: {}, siteUrl: '' }); ok(r.status === 403, 'ordinary user cannot change app settings');
r = await user('GET', '/api/admin/stats'); ok(r.status === 403, 'ordinary user cannot read statistics');
r = await user('POST', '/api/admin/message', { titleAr: 'x', bodyAr: 'y' }); ok(r.status === 403, 'ordinary user cannot send messages');
sql(`UPDATE users SET is_admin = 1 WHERE email = '${aEmail}'`);
const saved = (await admin('GET', '/api/admin/app')).json.settings;

r = await admin('POST', '/api/admin/app', { ios: { on: true, build: 20, url: 'https://apps.apple.com/app/id1' }, android: { on: false, build: 0, url: '' }, siteUrl: '' });
ok(r.status === 200, 'admin turns on forced update for iPhone', JSON.stringify(r.json));
r = await cfg('ios', 17, dev(1)); ok(r.json.minBuild === 20 && r.json.storeUrl === 'https://apps.apple.com/app/id1', 'iPhone gets the minimum build and store link', JSON.stringify(r.json));
r = await cfg('android', 3, dev(2)); ok(r.json.minBuild === 0, 'Android is independent');
r = await admin('POST', '/api/admin/app', { ios: { on: true, build: 0, url: '' }, android: {}, siteUrl: '' }); ok(r.status === 400 && r.json.error === 'build_invalid', 'forced update needs a build number');
r = await admin('POST', '/api/admin/app', { ios: { on: false, build: 5, url: 'http://x.example' }, android: {}, siteUrl: '' }); ok(r.status === 400 && r.json.error === 'url_invalid', 'store link must be https');
r = await admin('POST', '/api/admin/app', { ios: {}, android: {}, siteUrl: 'https://cards.example.com/path' }); ok(r.status === 400, 'site address must not carry a path');
r = await admin('POST', '/api/admin/app', { ios: {}, android: {}, siteUrl: 'https://cards.example.com/' }); ok(r.status === 200 && r.json.settings.siteUrl === 'https://cards.example.com', 'site address saved as an origin');
r = await cfg('ios', 17, dev(1)); ok(r.json.siteUrl === 'https://cards.example.com' && r.json.minBuild === 0, 'apps receive the new site address');

r = await admin('POST', '/api/admin/message', { titleAr: '', bodyAr: 'نص' }); ok(r.status === 400 && r.json.error === 'message_invalid', 'message needs a title');
r = await admin('POST', '/api/admin/message', { titleAr: 'عرض', bodyAr: 'نص', link: 'javascript:alert(1)' }); ok(r.status === 400 && r.json.error === 'url_invalid', 'message link must be https');
r = await admin('POST', '/api/admin/message', { titleAr: 'عرض خاص', titleEn: 'Offer', bodyAr: 'خصم على الأسماء المميزة', bodyEn: 'Discount on premium names', link: 'https://bcard.alshaye.ai/', platform: 'ios' });
const id = r.json && r.json.id; ok(r.status === 201 && !!id, 'admin publishes a message for iPhone');
r = await cfg('ios', 17, dev(1)); const got = r.json.messages.find((m) => m.id === id);
ok(!!got && got.title.ar === 'عرض خاص' && got.body.en === 'Discount on premium names' && got.link === 'https://bcard.alshaye.ai/', 'iPhone receives it in both languages', JSON.stringify(r.json.messages));
r = await cfg('android', 3, dev(2)); ok(!r.json.messages.some((m) => m.id === id), 'Android does not receive an iPhone message');
r = await anon('POST', '/api/app/event', { id, type: 'seen' }); ok(r.status === 200, 'app reports the message as seen');
await anon('POST', '/api/app/event', { id, type: 'click' });
r = await anon('POST', '/api/app/event', { id: 'nope', type: 'seen' }); ok(r.status === 400, 'bad event rejected');
r = await admin('GET', '/api/admin/app'); let m = r.json.messages.find((x) => x.id === id);
ok(m && m.seen === 1 && m.clicks === 1 && m.platform === 'ios' && m.active === true, 'admin sees views and taps', JSON.stringify(m));
const t = Math.floor(Date.now() / 1000);
r = await admin('POST', '/api/admin/message', { id, titleAr: 'عرض خاص', bodyAr: 'نص', platform: 'all', startsAt: t + 3600 }); ok(r.status === 200, 'admin schedules it for later');
r = await cfg('ios', 17, dev(1)); ok(!r.json.messages.some((x) => x.id === id), 'scheduled message is not shown yet');
r = await admin('POST', '/api/admin/message', { id, titleAr: 'عرض خاص', bodyAr: 'نص', startsAt: t - 7200, endsAt: t - 3600 }); r = await cfg('ios', 17, dev(1)); ok(!r.json.messages.some((x) => x.id === id), 'ended message is not shown');
r = await admin('POST', '/api/admin/message', { id, titleAr: 'عرض خاص', bodyAr: 'نص', active: false }); r = await cfg('android', 3, dev(2)); ok(!r.json.messages.some((x) => x.id === id), 'paused message is not shown');
r = await admin('POST', '/api/admin/message', { id, titleAr: 'عرض خاص', bodyAr: 'نص', endsAt: 5, startsAt: 9 }); ok(r.status === 400, 'end before start rejected');

await wait(600);
r = await admin('GET', '/api/admin/stats?range=7');
const today = r.json.days[r.json.days.length - 1];
const ios = r.json.platforms.find((p) => p.k === 'ios');
ok(r.status === 200 && r.json.days.length === 7 && r.json.totals.users >= 2 && r.json.totals.devices >= 2, 'statistics totals', JSON.stringify(r.json.totals));
ok(today.active >= 2 && today.newDevices >= 2 && today.users >= 2, 'today counts devices and new accounts', JSON.stringify(today));
ok(ios && ios.n >= 1 && r.json.versions.some((v) => v.platform === 'ios' && v.build === 17 && v.version === '1.0'), 'statistics by platform and version', JSON.stringify(r.json.versions));
ok(r.json.langs.some((l) => l.k === 'en') && r.json.countries.length >= 1, 'statistics by language and country');
const activeBefore = today.active;
await cfg('ios', 17, dev(1)); await wait(400);
r = await admin('GET', '/api/admin/stats?range=7'); ok(r.json.days[6].active === activeBefore, 'the same device counts once a day');

r = await admin('POST', '/api/admin/message', { id, remove: true }); r = await admin('GET', '/api/admin/app'); ok(!r.json.messages.some((x) => x.id === id), 'admin deletes the message');
// القناة الحيّة: التطبيق المفتوح يُبلَّغ فور تغيّر الرسائل أو الإعدادات
r = await anon('GET', '/api/app/live'); ok(r.status === 426, 'live channel needs a WebSocket');
{
  const ws = new WebSocket(BASE.replace('http', 'ws') + '/api/app/live');
  const got = []; let waiter = null;
  ws.onmessage = (e) => { got.push(String(e.data)); if (waiter) waiter(); };
  const next = (ms) => new Promise((res) => { if (got.length) return res(got.shift()); const t = setTimeout(() => { waiter = null; res(null); }, ms); waiter = () => { clearTimeout(t); waiter = null; res(got.shift()); }; });
  const opened = await new Promise((res) => { ws.onopen = () => res(true); ws.onerror = () => res(false); });
  ok(opened, 'app opens the live channel without sign-in');
  ws.send('ping'); ok((await next(3000)) === 'pong', 'live channel answers ping');
  let m = await admin('POST', '/api/admin/message', { titleAr: 'حي', bodyAr: 'نص' }); const liveId = m.json.id;
  ok((await next(3000)) === '{"t":"changed"}', 'a new message reaches the open app at once');
  await admin('POST', '/api/admin/message', { id: liveId, titleAr: 'حي ٢', bodyAr: 'نص' }); ok((await next(3000)) === '{"t":"changed"}', 'an edited message is signalled');
  await admin('POST', '/api/admin/message', { id: liveId, remove: true }); ok((await next(3000)) === '{"t":"changed"}', 'a deleted message is signalled');
  await admin('POST', '/api/admin/app', saved); ok((await next(3000)) === '{"t":"changed"}', 'changed settings are signalled');
  await user('POST', '/api/admin/message', { titleAr: 'x', bodyAr: 'y' }); ok((await next(1500)) === null, 'a refused save signals nothing');
  ws.close();
}
r = await admin('POST', '/api/admin/app', saved); ok(r.status === 200, 'settings restored');
sql(`DELETE FROM devices WHERE id LIKE '0000${rnd}-%'`);
for (const c of [user, admin]) await c('DELETE', '/api/me', { password: pw });
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
