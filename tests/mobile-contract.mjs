// Proves the API works for a native client (no browser): Origin header + sid cookie kept by hand.
// Also records real responses as fixtures for the Android and iOS unit tests.
// Usage: BASE=https://bcard.alshaye.ai node tests/mobile-contract.mjs
import fs from 'node:fs';
const BASE = (process.env.BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');
const ORIGIN = process.env.ORIGIN || BASE;
let sid = '', pass = 0, fail = 0;
const ok = (c, n, i = '') => { if (c) { pass++; console.log('  ok  ' + n); } else { fail++; console.log('  FAIL ' + n + (i ? ' -> ' + i : '')); } };
async function call(method, path, body) {
  const headers = { 'user-agent': 'bcard-android/1.0 (contract-test) Mozilla/5.0' };
  if (sid) headers.cookie = 'sid=' + sid;
  if (method !== 'GET') headers.origin = ORIGIN;
  if (body !== undefined) headers['content-type'] = 'application/json';
  const r = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
  const sc = r.headers.get('set-cookie');
  if (sc) { const m = sc.match(/sid=([^;]*)/); sid = m ? m[1] : ''; }
  const text = await r.text(); let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}
const save = (name, json) => fs.writeFileSync(`tests/fixtures/${name}.json`, JSON.stringify(json, null, 2) + '\n');
const scrub = (o) => JSON.parse(JSON.stringify(o).replaceAll(email, 'sample@example.com'));
const rnd = Math.random().toString(36).slice(2, 8);
const email = `mobile-${rnd}@example.com`, pw = 'Passw0rd-' + rnd;

let r = await call('POST', '/api/auth/signup', { name: 'Sample Person', email, password: pw, lang: 'ar' });
ok(r.status === 201 && /^[a-f0-9]{64}$/.test(sid), 'signup returns a sid cookie a native client can keep', r.text.slice(0, 120));
save('signup', scrub(r.json));
const card = r.json.card;
r = await call('GET', '/api/me'); ok(r.status === 200, 'cookie header authenticates'); save('me', scrub(r.json));
const data = { ...card.data,
  name: { ar: 'نموذج تجريبي', en: 'Sample Person' }, title: { ar: 'مدير المنتجات', en: 'Product Manager' }, company: { ar: 'شركة التجربة', en: 'Sample Co' },
  dept: { ar: '', en: 'Growth' }, bio: { ar: 'سطر أول\nسطر ثانٍ', en: 'Line one\nLine two' }, address: { ar: 'الرياض', en: 'Riyadh' }, map: 'https://maps.google.com/?q=Riyadh',
  phones: [{ v: '+966 50 000 0001', type: 'mobile', wa: true }, { v: '011 000 0002', type: 'work', wa: false }], emails: [{ v: 'sample@example.com', type: 'work' }],
  links: [{ v: 'example.com/me', label: 'Portfolio' }], socials: { linkedin: 'sample', x: '@sample' }, theme: 'ocean', defLang: 'ar' };
r = await call('PUT', '/api/cards/' + card.id, { data, slug: 'sample-' + rnd }); ok(r.status === 200, 'PUT card from native client', r.text.slice(0, 120));
save('card', JSON.parse(JSON.stringify(scrub(r.json)).replaceAll('sample-' + rnd, 'sample-card')));
r = await call('GET', '/api/cards'); ok(r.status === 200 && r.json.cards.length === 1, 'list cards');
save('cards', JSON.parse(JSON.stringify(scrub(r.json)).replaceAll('sample-' + rnd, 'sample-card')));
r = await call('PUT', '/api/cards/' + card.id, { data: { ...data, phones: [{ v: 'abc', type: 'mobile' }], links: [{ v: 'javascript:x' }], name: { ar: '', en: '' } }, slug: 'sample-' + rnd });
ok(r.status === 400 && r.json.error === 'invalid_card', 'invalid card errors'); save('invalid_card', r.json);
for (const [name, slug] of [['slug_ok', 'free-name-' + rnd], ['slug_premium', 'ahmed'], ['slug_blocked', 'google'], ['slug_taken', 'shaye'], ['slug_invalid', 'Bad Slug!']]) {
  r = await call('GET', `/api/slug-check?slug=${encodeURIComponent(slug)}&id=${card.id}`); ok(r.status === 200, 'slug-check ' + name, r.text); save(name, r.json);
}
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
r = await call('POST', `/api/cards/${card.id}/image`, { kind: 'logo', dataUrl: 'data:image/png;base64,' + png }); ok(r.status === 201 && r.json.url.startsWith('/img/'), 'image upload as JSON dataUrl', r.text);
save('image', { url: '/img/0123456789abcdef0123456789abcdef' });
r = await call('POST', '/api/auth/login', { email, password: 'wrong-password' }); save('error', r.json); ok(r.status === 401, 'wrong password 401');
r = await call('POST', '/api/auth/login', { email, password: pw }); ok(r.status === 200 && sid, 'login'); save('login', scrub(r.json));
const noOrigin = await fetch(BASE + '/api/cards', { method: 'POST', headers: { cookie: 'sid=' + sid } }); ok(noOrigin.status === 403, 'write without Origin is refused (apps must send it)');
r = await call('POST', '/api/cards'); ok(r.status === 201, 'create second card');
r = await call('DELETE', '/api/cards/' + r.json.card.id); ok(r.status === 200, 'delete card');
r = await call('DELETE', '/api/me', { password: pw }); ok(r.status === 200, 'delete account');
r = await call('GET', '/api/me'); ok(r.status === 401, 'session gone');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
