// End-to-end API test. Usage: BASE=http://127.0.0.1:8787 node tests/api.test.mjs
import zlib from 'node:zlib';
import jsQR from 'jsqr';

const BASE = (process.env.BASE || 'http://127.0.0.1:8787').replace(/\/$/, '');
const UA = 'Mozilla/5.0 (bcard-test) Chrome/130';
let pass = 0, fail = 0;
const ok = (cond, name, info = '') => { if (cond) { pass++; console.log('  ok  ' + name); } else { fail++; console.log('  FAIL ' + name + (info ? ' -> ' + info : '')); } };

class Client {
  cookie = '';
  async req(method, path, body, opts = {}) {
    const headers = { 'user-agent': UA, ...(opts.headers || {}) };
    if (this.cookie) headers.cookie = this.cookie;
    if (method !== 'GET' && !opts.noOrigin) headers.origin = opts.origin || BASE;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
    const sc = r.headers.get('set-cookie');
    if (sc) { const m = sc.match(/sid=([^;]*)/); this.cookie = m && m[1] ? 'sid=' + m[1] : ''; }
    const buf = Buffer.from(await r.arrayBuffer());
    let j = null;
    try { j = JSON.parse(buf.toString('utf8')); } catch {}
    return { status: r.status, headers: r.headers, text: buf.toString('utf8'), buf, json: j };
  }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rnd = Math.random().toString(36).slice(2, 8);
const A = new Client(), B = new Client(), anon = new Client();
const emailA = `test-a-${rnd}@example.com`, emailB = `test-b-${rnd}@example.com`;
const passA = 'Passw0rd-' + rnd, passA2 = 'NewPassw0rd-' + rnd, passB = 'Passw0rd-B-' + rnd;

function pngBytes() {
  const crc = (b) => zlib.crc32(b) >>> 0;
  const chunk = (t, d) => { const len = Buffer.alloc(4); len.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(2, 0); ihdr.writeUInt32BE(2, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.from([0, 255, 0, 0, 0, 255, 0, 0, 0, 0, 255, 255, 255, 255]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const jpegish = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(600, 7), Buffer.from([0xff, 0xd9])]);
const dataUrl = (mime, buf) => `data:${mime};base64,${buf.toString('base64')}`;

function decodeQr(svg) {
  const size = Number(svg.match(/viewBox="0 0 (\d+)/)[1]);
  const scale = 6, W = size * scale;
  const px = new Uint8ClampedArray(W * W * 4).fill(255);
  for (const m of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
    const cx = Number(m[1]), cy = Number(m[2]);
    for (let y = cy * scale; y < (cy + 1) * scale; y++) for (let x = cx * scale; x < (cx + 1) * scale; x++) { const i = (y * W + x) * 4; px[i] = px[i + 1] = px[i + 2] = 0; }
  }
  const r = jsQR(px, W, W);
  return r ? r.data : null;
}

const fullCard = (extra = {}) => ({
  name: { ar: 'سارة العتيبي', en: 'Sara Al-Otaibi' }, title: { ar: 'مديرة التسويق', en: 'Marketing Director' },
  company: { ar: 'شركة الأفق', en: 'Horizon; Co, Ltd' }, dept: { ar: '', en: 'Growth' }, bio: { ar: 'سطر أول\nسطر ثانٍ', en: 'Line one\nLine two' },
  address: { ar: 'الرياض، حي العليا', en: 'Olaya, Riyadh' }, map: 'maps.google.com/?q=Riyadh',
  phones: [{ v: '+966 50 111 2222', type: 'mobile', wa: true }, { v: '٠١١٤٤٤٥٥٥٥', type: 'work', wa: false }],
  emails: [{ v: 'Sara@Example.com', type: 'work' }], links: [{ v: 'example.com/sara', label: 'Portfolio' }],
  socials: { linkedin: 'sara-otaibi', x: '@sara', instagram: 'https://www.instagram.com/sara/' }, theme: 'violet', defLang: 'ar', ...extra,
});

async function main() {
  console.log('Testing', BASE);
  let r;

  console.log('\n# static pages');
  r = await anon.req('GET', '/'); ok(r.status === 200 && /<html/i.test(r.text), 'landing page 200', String(r.status));
  r = await anon.req('GET', '/app'); ok(r.status === 200 && /<html/i.test(r.text), 'app page 200', String(r.status));
  for (const f of ['/css/card.css', '/css/site.css', '/js/app.js', '/js/card-core.js', '/js/icons.js', '/js/card-page.js', '/js/i18n.js', '/favicon.svg', '/og.png']) { r = await anon.req('GET', f); ok(r.status === 200, 'asset ' + f, String(r.status)); }
  r = await anon.req('GET', '/login'); ok(r.status === 302 && /\/app#login$/.test(r.headers.get('location') || ''), 'login redirect');

  console.log('\n# auth');
  r = await A.req('POST', '/api/auth/signup', { name: 'Sara Al-Otaibi', email: 'bad', password: passA }); ok(r.status === 400 && r.json.error === 'email_invalid', 'signup rejects bad email');
  r = await A.req('POST', '/api/auth/signup', { name: 'Sara Al-Otaibi', email: emailA, password: 'short' }); ok(r.status === 400 && r.json.error === 'password_short', 'signup rejects short password');
  r = await A.req('POST', '/api/auth/signup', { name: 'Sara Al-Otaibi', email: emailA, password: passA }, { noOrigin: true }); ok(r.status === 403, 'POST without Origin rejected');
  r = await A.req('POST', '/api/auth/signup', { name: 'Sara Al-Otaibi', email: emailA, password: passA }, { origin: 'https://evil.example' }); ok(r.status === 403, 'POST with foreign Origin rejected');
  r = await A.req('POST', '/api/auth/signup', { name: 'Sara Al-Otaibi', email: emailA.toUpperCase(), password: passA, lang: 'ar' });
  ok(r.status === 201 && r.json.card && r.json.user.email === emailA, 'signup creates user and first card', r.text.slice(0, 200));
  const sc = r.headers.get('set-cookie') || '';
  ok(/HttpOnly/i.test(sc) && /Secure/i.test(sc) && /SameSite=Lax/i.test(sc), 'session cookie flags');
  ok(!/pass_hash|pass_salt/.test(r.text), 'no password material in response');
  const cardA = r.json.card;
  ok(/^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(cardA.slug) && cardA.data.name.en === 'Sara Al-Otaibi' && cardA.data.emails[0].v === emailA, 'first card prefilled', cardA.slug);
  r = await B.req('POST', '/api/auth/signup', { name: 'Sara Al-Otaibi', email: emailA, password: passB }); ok(r.status === 409 && r.json.error === 'email_taken', 'duplicate email rejected');
  r = await B.req('POST', '/api/auth/signup', { name: 'خالد', email: emailB, password: passB, lang: 'ar' }); ok(r.status === 201 && r.json.card.data.name.ar === 'خالد', 'second user signup (Arabic name)');
  const cardB = r.json.card;
  r = await A.req('GET', '/api/me'); ok(r.status === 200 && r.json.user.email === emailA, 'GET /me');
  r = await anon.req('GET', '/api/me'); ok(r.status === 401, 'GET /me unauthenticated 401');
  r = await anon.req('GET', '/api/cards'); ok(r.status === 401, 'GET /cards unauthenticated 401');

  console.log('\n# card editing');
  const slug = 'sara-' + rnd;
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard(), slug });
  ok(r.status === 200 && r.json.card.slug === slug, 'update card + slug', r.text.slice(0, 200));
  ok(r.json.card.data.phones[1].v === '0114445555', 'Arabic digits normalised');
  ok(r.json.card.data.emails[0].v === 'sara@example.com', 'email lowercased');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard({ phones: [{ v: 'abc', type: 'mobile' }] }), slug });
  ok(r.status === 400 && r.json.errors.some((e) => e.code === 'phone_invalid'), 'invalid phone rejected');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard({ links: [{ v: 'javascript:alert(1)' }] }), slug });
  ok(r.status === 400 && r.json.errors.some((e) => e.code === 'url_invalid'), 'javascript: link rejected');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard({ name: { ar: '', en: '' } }), slug });
  ok(r.status === 400 && r.json.errors.some((e) => e.code === 'name_required'), 'name required');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard(), slug: 'api' }); ok(r.status === 409, 'reserved slug rejected');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard(), slug: 'Bad Slug!' }); ok(r.status === 400 && r.json.error === 'slug_invalid', 'malformed slug rejected');
  r = await A.req('GET', '/api/slug-check?slug=' + slug + '&id=' + cardA.id); ok(r.json.ok === true, 'slug-check own slug ok');
  r = await B.req('GET', '/api/slug-check?slug=' + slug + '&id=' + cardB.id); ok(r.json.ok === false, 'slug-check taken slug');

  console.log('\n# premium names');
  r = await A.req('GET', '/api/slug-check?slug=ahmed&id=' + cardA.id); ok(r.json.ok === false && r.json.reason === 'slug_premium' && r.json.category === 'name', 'common name is premium', r.text);
  ok(typeof r.json.suggest === 'string' && r.json.suggest.startsWith('ahmed'), 'premium check suggests an alternative', r.json.suggest);
  r = await A.req('GET', '/api/slug-check?slug=ab&id=' + cardA.id); ok(r.json.reason === 'slug_premium' && r.json.category === 'short2', 'two characters are premium');
  r = await A.req('GET', '/api/slug-check?slug=xqz&id=' + cardA.id); ok(r.json.reason === 'slug_premium' && r.json.category === 'short3', 'three characters are premium');
  r = await A.req('GET', '/api/slug-check?slug=2030&id=' + cardA.id); ok(r.json.reason === 'slug_premium' && r.json.category === 'numeric', '4-digit number is premium');
  r = await A.req('GET', '/api/slug-check?slug=google&id=' + cardA.id); ok(r.json.reason === 'slug_blocked', 'brand is blocked');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard(), slug: 'ahmed' }); ok(r.status === 409 && r.json.error === 'slug_premium', 'cannot save a premium link');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard(), slug: 'xy' }); ok(r.status === 409 && r.json.error === 'slug_premium', 'cannot save a short link');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard(), slug: 'google' }); ok(r.status === 409 && r.json.error === 'slug_blocked', 'cannot save a brand link');
  r = await A.req('POST', '/api/name-requests', { slug: 'ahmed', phone: '+966500000001', note: 'for my card' }); ok(r.status === 201, 'request a premium name', r.text);
  r = await A.req('POST', '/api/name-requests', { slug: 'ahmed', phone: '' }); ok(r.status === 409 && r.json.error === 'request_exists', 'duplicate request rejected');
  r = await A.req('POST', '/api/name-requests', { slug: 'google' }); ok(r.status === 409 && r.json.error === 'slug_blocked', 'cannot request a brand');
  r = await A.req('POST', '/api/name-requests', { slug: 'plain-name-' + rnd }); ok(r.status === 400 && r.json.error === 'not_premium', 'cannot request an ordinary name');
  r = await anon.req('POST', '/api/name-requests', { slug: 'ahmed' }); ok(r.status === 401, 'request needs sign-in');
  r = await A.req('GET', '/api/my-names'); ok(r.json.requests.length === 1 && r.json.requests[0].slug === 'ahmed' && r.json.grants.length === 0, 'my requests listed');
  r = await A.req('GET', '/api/admin/overview'); ok(r.status === 403, 'admin API closed to normal users');
  r = await A.req('POST', '/api/admin/grant', { slug: 'ahmed', email: emailA }); ok(r.status === 403, 'normal user cannot grant');
  r = await A.req('POST', '/api/admin/price', { category: 'name', price: 1 }); ok(r.status === 403, 'normal user cannot set prices');
  r = await A.req('GET', '/api/me'); ok(r.json.user.isAdmin === false, 'isAdmin false for normal user');

  console.log('\n# ownership');
  r = await B.req('GET', '/api/cards/' + cardA.id); ok(r.status === 404, "B cannot read A's card");
  r = await B.req('PUT', '/api/cards/' + cardA.id, { data: fullCard(), slug }); ok(r.status === 404, "B cannot edit A's card");
  r = await B.req('DELETE', '/api/cards/' + cardA.id); ok(r.status === 404, "B cannot delete A's card");
  r = await B.req('PUT', '/api/cards/' + cardB.id, { data: fullCard(), slug }); ok(r.status === 409 && r.json.error === 'slug_taken', "B cannot take A's slug");
  r = await B.req('POST', '/api/cards/' + cardA.id + '/image', { kind: 'photo', dataUrl: dataUrl('image/jpeg', jpegish) }); ok(r.status === 404, "B cannot upload to A's card");

  console.log('\n# images');
  r = await A.req('POST', '/api/cards/' + cardA.id + '/image', { kind: 'photo', dataUrl: dataUrl('image/jpeg', jpegish) });
  ok(r.status === 201 && /^\/img\/[a-f0-9]{32}$/.test(r.json.url), 'photo upload', r.text.slice(0, 120));
  const photo = r.json.url;
  r = await A.req('POST', '/api/cards/' + cardA.id + '/image', { kind: 'logo', dataUrl: dataUrl('image/png', pngBytes()) }); ok(r.status === 201, 'logo upload');
  const logo = r.json.url;
  r = await A.req('POST', '/api/cards/' + cardA.id + '/image', { kind: 'logo', dataUrl: dataUrl('image/png', jpegish) }); ok(r.status === 400, 'mime/content mismatch rejected');
  r = await A.req('POST', '/api/cards/' + cardA.id + '/image', { kind: 'logo', dataUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=' }); ok(r.status === 400, 'SVG upload rejected');
  r = await A.req('POST', '/api/cards/' + cardA.id + '/image', { kind: 'photo', dataUrl: dataUrl('image/jpeg', Buffer.concat([jpegish, Buffer.alloc(420 * 1024, 1)])) }); ok(r.status === 413, 'oversized image rejected', String(r.status));
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard({ photo, logo }), slug }); ok(r.status === 200 && r.json.card.data.photo === photo, 'card saved with images');
  r = await anon.req('GET', photo); ok(r.status === 200 && r.headers.get('content-type') === 'image/jpeg' && r.buf.equals(jpegish) && /immutable/.test(r.headers.get('cache-control')), 'image served byte-exact');
  r = await anon.req('GET', logo); ok(r.status === 200 && r.headers.get('content-type') === 'image/png', 'logo served');

  console.log('\n# public card page');
  r = await anon.req('GET', '/' + slug, undefined, { headers: { 'accept-language': 'ar' } });
  ok(r.status === 200 && r.text.includes('سارة العتيبي') && /<html lang="ar" dir="rtl">/.test(r.text), 'Arabic page');
  const PUB = (r.text.match(/rel="canonical" href="([^"]+)"/) || [])[1].replace('/' + slug, '');
  if (PUB !== BASE) console.log('  note: public origin is', PUB);
  ok(/property="og:title" content="سارة العتيبي"/.test(r.text) && r.text.includes(`property="og:image" content="${PUB}${photo}"`), 'OG tags');
  ok(/content-security-policy/i.test([...r.headers.keys()].join(',')) && r.headers.get('x-frame-options') === 'DENY', 'security headers');
  ok(r.text.includes('href="tel:+966501112222"') && r.text.includes('https://wa.me/966501112222') && r.text.includes('mailto:sara@example.com'), 'tel / whatsapp / mailto links');
  ok(r.text.includes('https://www.linkedin.com/in/sara-otaibi') && r.text.includes('https://x.com/sara'), 'social links built');
  r = await anon.req('GET', '/' + slug + '?lang=en');
  ok(/<html lang="en" dir="ltr">/.test(r.text) && r.text.includes('Marketing Director') && r.text.includes('Horizon; Co, Ltd'), 'English page');
  r = await anon.req('GET', '/' + slug, undefined, { headers: { 'accept-language': 'en-US,en;q=0.9' } }); ok(/<html lang="en"/.test(r.text), 'Accept-Language picks English');
  r = await anon.req('GET', '/' + slug.toUpperCase()); ok(r.status === 301, 'uppercase slug redirects');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard({ photo, logo, name: { ar: '', en: '<script>alert(1)</script>"><img src=x onerror=1>' }, bio: { ar: '', en: '</script><script>alert(2)</script>' } }), slug });
  r = await anon.req('GET', '/' + slug + '?lang=en');
  ok(!r.text.includes('<script>alert') && !r.text.includes('<img src=x') && r.text.includes('&lt;script&gt;alert(1)'), 'HTML escaped (XSS)');
  r = await A.req('PUT', '/api/cards/' + cardA.id, { data: fullCard({ photo, logo }), slug });
  r = await anon.req('GET', '/no-such-card-' + rnd); ok(r.status === 404 && /<html/.test(r.text), 'unknown slug 404 page');
  r = await anon.req('POST', '/' + slug, {}); ok(r.status === 405, 'POST to card page 405');

  console.log('\n# vCard');
  r = await anon.req('GET', `/${slug}/vcard.vcf?lang=en`);
  ok(r.status === 200 && /^text\/vcard/.test(r.headers.get('content-type')) && /attachment; filename=".+\.vcf"/.test(r.headers.get('content-disposition')), 'vcf headers');
  const rawV = r.buf.toString('utf8');
  ok(!/[^\r]\n/.test(rawV) && rawV.endsWith('END:VCARD\r\n') && rawV.startsWith('BEGIN:VCARD\r\nVERSION:3.0\r\n'), 'CRLF line endings');
  ok(rawV.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), 'lines folded to 75 octets');
  const lines = rawV.replace(/\r\n /g, '').split('\r\n');
  const get = (p) => lines.filter((l) => l.startsWith(p));
  ok(get('FN:')[0] === 'FN:Sara Al-Otaibi' && get('N:')[0] === 'N:Al-Otaibi;Sara;;;', 'FN / N', get('N:')[0]);
  ok(get('ORG:')[0] === 'ORG:Horizon\\; Co\\, Ltd;Growth', 'ORG escaped', get('ORG:')[0]);
  ok(get('TEL;').length === 2 && get('TEL;')[0] === 'TEL;TYPE=CELL,VOICE,PREF:+966501112222' && get('TEL;')[1] === 'TEL;TYPE=WORK,VOICE:0114445555', 'two TEL lines', get('TEL;').join(' | '));
  ok(get('EMAIL;')[0].endsWith(':sara@example.com') && get('URL:').includes('URL:https://example.com/sara') && get('URL:').includes(`URL:${PUB}/${slug}`), 'EMAIL / URL');
  ok(get('NOTE:')[0] === 'NOTE:Line one\\nLine two', 'NOTE newline escaped');
  ok(get('PHOTO;')[0] === 'PHOTO;ENCODING=b;TYPE=JPEG:' + jpegish.toString('base64'), 'PHOTO embedded');
  r = await anon.req('GET', `/${slug}/vcard.vcf?lang=ar`);
  const arV = r.buf.toString('utf8');
  ok(arV.replace(/\r\n /g, '').includes('FN:سارة العتيبي\r\n') && arV.replace(/\r\n /g, '').includes('N:العتيبي;سارة;;;') && arV.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), 'Arabic vCard UTF-8');

  console.log('\n# QR');
  r = await anon.req('GET', `/${slug}/qr.svg`);
  ok(r.status === 200 && /^image\/svg\+xml/.test(r.headers.get('content-type')), 'qr.svg served');
  const decoded = decodeQr(r.text); ok(decoded === `${PUB}/${slug}`, 'QR decodes to card URL', String(decoded));

  console.log('\n# stats');
  await sleep(1500);
  r = await A.req('GET', '/api/cards');
  const mine = r.json.cards.find((c) => c.id === cardA.id);
  ok(mine.views >= 4 && mine.saves === 2, 'views and saves counted', `views=${mine.views} saves=${mine.saves}`);
  const before = mine.views;
  await A.req('GET', '/' + slug); await sleep(1200);
  r = await A.req('GET', '/api/cards'); ok(r.json.cards.find((c) => c.id === cardA.id).views === before, "owner's own view not counted");

  console.log('\n# exchange contact');
  r = await anon.req('POST', `/api/public/${slug}/contact`, { name: 'Visitor One', phone: '+966555000111', email: '', company: 'ACME', note: 'Met at LEAP' }); ok(r.status === 201, 'visitor leaves contact');
  r = await anon.req('POST', `/api/public/${slug}/contact`, { name: 'V', phone: '+966555000111' }); ok(r.status === 400 && r.json.error === 'name_required', 'contact needs name');
  r = await anon.req('POST', `/api/public/${slug}/contact`, { name: 'Visitor', phone: '', email: '' }); ok(r.status === 400 && r.json.error === 'phone_or_email', 'contact needs phone or email');
  r = await anon.req('POST', `/api/public/nope-${rnd}/contact`, { name: 'Visitor', phone: '+966555000111' }); ok(r.status === 404, 'contact on unknown card 404');
  r = await A.req('GET', '/api/contacts'); ok(r.json.contacts.length === 1 && r.json.contacts[0].name === 'Visitor One' && r.json.contacts[0].slug === slug, 'owner sees contact');
  const contactId = r.json.contacts[0].id;
  r = await B.req('GET', '/api/contacts'); ok(r.json.contacts.length === 0, "B does not see A's contacts");
  r = await B.req('DELETE', '/api/contacts/' + contactId); ok(r.status === 404, "B cannot delete A's contact");
  r = await A.req('DELETE', '/api/contacts/' + contactId); ok(r.status === 200, 'owner deletes contact');

  console.log('\n# multiple cards');
  r = await B.req('POST', '/api/cards'); ok(r.status === 201 && r.json.card.slug !== cardB.slug, 'second card gets unique slug', r.json.card && r.json.card.slug);
  let last = r;
  for (let i = 0; i < 9; i++) last = await B.req('POST', '/api/cards');
  ok(last.status === 409 && last.json.error === 'card_limit', 'card limit enforced');
  r = await B.req('GET', '/api/cards'); ok(r.json.cards.length === 10, 'ten cards listed');
  r = await B.req('DELETE', '/api/cards/' + r.json.cards[9].id); ok(r.status === 200, 'delete card');

  console.log('\n# account');
  r = await A.req('PATCH', '/api/me', { name: 'Sara O.', lang: 'en' }); ok(r.status === 200 && r.json.user.lang === 'en', 'update profile');
  r = await A.req('POST', '/api/me/password', { current: 'wrong-password', next: passA2 }); ok(r.status === 403, 'password change needs current password');
  r = await A.req('POST', '/api/me/password', { current: passA, next: passA2 }); ok(r.status === 200, 'password changed');
  r = await A.req('GET', '/api/me'); ok(r.status === 200, 'current session survives password change');
  const A2 = new Client();
  r = await A2.req('POST', '/api/auth/login', { email: emailA, password: passA }); ok(r.status === 401, 'old password rejected');
  r = await A2.req('POST', '/api/auth/login', { email: emailA, password: passA2 }); ok(r.status === 200 && A2.cookie, 'login with new password');
  r = await A2.req('POST', '/api/auth/logout', {}); ok(r.status === 200, 'logout');
  r = await A2.req('GET', '/api/me'); ok(r.status === 401, 'session gone after logout');
  let st = [];
  for (let i = 0; i < 12; i++) st.push((await anon.req('POST', '/api/auth/login', { email: `nobody-${rnd}@example.com`, password: 'x'.repeat(10) })).status);
  ok(st.slice(0, 10).every((s) => s === 401) && st[11] === 429, 'login rate limit', st.join(','));

  console.log('\n# cleanup');
  r = await A.req('DELETE', '/api/me', { password: 'nope' }); ok(r.status === 403, 'delete account needs password');
  r = await A.req('DELETE', '/api/me', { password: passA2 }); ok(r.status === 200, 'account A deleted');
  r = await anon.req('GET', '/' + slug); ok(r.status === 404, 'card gone after account deletion');
  r = await anon.req('GET', photo); ok(r.status === 404, 'image gone after account deletion');
  r = await B.req('DELETE', '/api/me', { password: passB }); ok(r.status === 200, 'account B deleted');
  r = await B.req('GET', '/api/me'); ok(r.status === 401, 'deleted account session invalid');

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
