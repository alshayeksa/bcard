// Admin flow test. Local only: it promotes its own test user with `wrangler d1 execute --local`.
// Usage: node tests/admin.local.mjs   (with `npm run dev` running)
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
const rnd = Math.random().toString(36).slice(2, 8);
const admin = mk(), user = mk(), other = mk();
const aEmail = `adm-${rnd}@example.com`, uEmail = `usr-${rnd}@example.com`, oEmail = `oth-${rnd}@example.com`, pw = 'Passw0rd-' + rnd;
const name = 'vip' + rnd; // listed below as a premium name
let r = await admin('POST', '/api/auth/signup', { name: 'Admin Tester', email: aEmail, password: pw });
r = await user('POST', '/api/auth/signup', { name: 'Buyer Tester', email: uEmail, password: pw }); const card = r.json.card;
r = await other('POST', '/api/auth/signup', { name: 'Other Tester', email: oEmail, password: pw }); const oCard = r.json.card;
execSync(`npx wrangler d1 execute bcard-db --local --command "UPDATE users SET is_admin = 1 WHERE email = '${aEmail}'"`, { stdio: 'ignore', env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' } });
r = await admin('GET', '/api/me'); ok(r.json.user.isAdmin === true, 'promoted user is admin');
r = await admin('POST', '/api/admin/name', { slug: name, category: 'generic', price: 750 }); ok(r.status === 200, 'admin reserves a name with a price');
r = await user('GET', `/api/slug-check?slug=${name}&id=${card.id}`); ok(r.json.reason === 'slug_premium' && r.json.price === 750, 'user sees premium + own price', JSON.stringify(r.json));
r = await admin('POST', '/api/admin/price', { category: 'short2', price: 5000 }); ok(r.status === 200, 'admin sets a category price');
r = await user('GET', `/api/slug-check?slug=q7&id=${card.id}`); ok(r.json.price === 5000, 'category price shown', JSON.stringify(r.json));
r = await admin('POST', '/api/admin/price', { category: 'short2', price: null }); r = await user('GET', `/api/slug-check?slug=q7&id=${card.id}`); ok(r.json.price === null, 'category price cleared');
r = await admin('POST', '/api/admin/price', { category: 'brand', price: 5 }); ok(r.status === 400, 'brands cannot be priced');
r = await admin('POST', '/api/admin/price', { category: 'name', price: -3 }); ok(r.status === 400, 'negative price rejected');
r = await user('POST', '/api/name-requests', { slug: name, phone: '+966500000002' }); ok(r.status === 201, 'user requests the name');
r = await other('POST', '/api/name-requests', { slug: name }); ok(r.status === 201, 'second user requests the same name');
r = await admin('GET', '/api/admin/overview'); const mine = r.json.requests.find((x) => x.slug === name && x.email === uEmail);
ok(!!mine && mine.status === 'new' && r.json.categories.length === 9, 'admin sees the request', JSON.stringify(r.json.requests.slice(0, 2)));
r = await user('PUT', '/api/cards/' + card.id, { data: card.data, slug: name }); ok(r.status === 409, 'not usable before the grant');
r = await admin('POST', '/api/admin/requests/' + mine.id, { action: 'grant' }); ok(r.status === 200, 'admin grants the request');
r = await admin('GET', '/api/admin/overview'); ok(r.json.requests.filter((x) => x.slug === name).map((x) => x.status).sort().join() === 'granted,rejected', 'other request auto-rejected');
r = await user('GET', '/api/my-names'); ok(r.json.grants.some((g) => g.slug === name && !g.used), 'user sees the grant');
r = await other('PUT', '/api/cards/' + oCard.id, { data: oCard.data, slug: name }); ok(r.status === 409 && r.json.error === 'slug_premium', 'grant does not help another user');
r = await user('GET', `/api/slug-check?slug=${name}&id=${card.id}`); ok(r.json.ok === true, 'granted name checks as available');
r = await user('PUT', '/api/cards/' + card.id, { data: card.data, slug: name }); ok(r.status === 200 && r.json.card.slug === name, 'user takes the granted name');
r = await fetch(`${BASE}/${name}`); ok(r.status === 200, 'premium card is live');
r = await admin('GET', '/api/admin/name?slug=' + name); ok(r.json.usedBy === uEmail && r.json.grantedTo === uEmail, 'lookup shows owner');
r = await admin('POST', '/api/admin/grant', { slug: name, email: oEmail }); ok(r.status === 409, 'cannot grant a name someone else uses');
r = await admin('POST', '/api/admin/grant', { slug: 'zz', email: 'nobody-' + aEmail }); ok(r.status === 404, 'grant to unknown email rejected');
r = await admin('POST', '/api/admin/grant', { slug: 'zz', email: oEmail }); ok(r.status === 200, 'manual grant of a short name');
r = await other('PUT', '/api/cards/' + oCard.id, { data: oCard.data, slug: 'zz' }); ok(r.status === 200, 'granted two-character link works');
r = await fetch(`${BASE}/zz`); ok(r.status === 200, 'two-character card is live');
r = await admin('POST', '/api/admin/name', { slug: name, remove: true }); r = await admin('GET', '/api/admin/name?slug=' + name); ok(r.json.listed === null, 'admin unreserves the name');
for (const c of [user, other, admin]) await c('DELETE', '/api/me', { password: pw });
r = await admin('GET', '/api/me'); ok(r.status === 401, 'cleanup done');
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
