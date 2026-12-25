import { DurableObject } from 'cloudflare:workers';
import qrcode from 'qrcode-generator';
import { sanitizeCard, validateCard, renderCard, emptyCard, hasLang, tr, esc, normUrl, socialUrl, THEMES, SOCIALS } from '../public/js/card-core.js';
import { buildVCard } from './vcard.js';

const SESSION_DAYS = 30;
const MAX_CARDS = 10;
const MAX_CONTACTS = 1000;
const MAX_IMAGE_BYTES = 400 * 1024;
const PBKDF2_ITER = 100000;
const RESERVED = new Set(['app', 'api', 'img', 'css', 'js', 'login', 'signup', 'logout', 'admin', 'card', 'cards', 'assets', 'static', 'www', 'about', 'help', 'support', 'pricing', 'terms', 'privacy', 'contact', 'contacts', 'index', 'home', 'dashboard', 'settings', 'new', 'edit', 'null', 'undefined', 'bcard', 'vcard', 'qr', 'root', 'test', 'demo']);
const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/;
const FREE_MIN_LEN = 4; // shorter links are premium
const PREMIUM_CATS = ['short1', 'short2', 'short3', 'numeric', 'name', 'job', 'place', 'generic', 'brand'];
const EMAIL_RE = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/;
const CSP = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

class HttpError extends Error {
  constructor(status, code, extra) {
    super(code);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

const now = () => Math.floor(Date.now() / 1000);
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const randHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

function secure(headers = {}) {
  return {
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'strict-origin-when-cross-origin',
    'x-frame-options': 'DENY',
    'strict-transport-security': 'max-age=31536000; includeSubDomains',
    ...headers,
  };
}

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: secure({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers }) });
}

function html(body, status = 200, headers = {}) {
  return new Response(body, { status, headers: secure({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': CSP, ...headers }) });
}

async function readJson(request, maxBytes = 64 * 1024) {
  if (!(request.headers.get('content-type') || '').toLowerCase().includes('application/json')) throw new HttpError(415, 'json_required');
  const buf = await request.arrayBuffer();
  if (buf.byteLength > maxBytes) throw new HttpError(413, 'too_large');
  try {
    const v = JSON.parse(new TextDecoder().decode(buf));
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('not object');
    return v;
  } catch {
    throw new HttpError(400, 'bad_json');
  }
}

async function sha256Hex(s) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

async function hashPassword(password, saltHex) {
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PBKDF2_ITER }, key, 256));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

function getCookie(request, name) {
  const m = (request.headers.get('cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : '';
}

function sessionCookie(value, maxAge) {
  return `sid=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

async function getUser(request, env) {
  const sid = getCookie(request, 'sid');
  if (!/^[a-f0-9]{64}$/.test(sid)) return null;
  const id = await sha256Hex(sid);
  const u = await env.DB.prepare('SELECT u.id, u.email, u.name, u.lang, u.is_admin, u.pass_hash, u.pass_salt, s.id AS sid FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ?').bind(id, now()).first();
  return u || null;
}

async function createSession(env, userId) {
  const sid = randHex(32);
  await env.DB.prepare('INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').bind(await sha256Hex(sid), userId, now() + SESSION_DAYS * 86400, now()).run();
  return sessionCookie(sid, SESSION_DAYS * 86400);
}

// Fixed-window counter. Returns true while the caller is within the limit.
async function allow(env, key, max, windowSec) {
  const t = now();
  const row = await env.DB.prepare('INSERT INTO rate (k, n, reset_at) VALUES (?, 1, ?) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN reset_at < ? THEN 1 ELSE n + 1 END, reset_at = CASE WHEN reset_at < ? THEN ? ELSE reset_at END RETURNING n')
    .bind(key, t + windowSec, t, t, t + windowSec).first();
  return row.n <= max;
}

const clientIp = (request) => request.headers.get('cf-connecting-ip') || 'local';
const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, lang: u.lang, isAdmin: !!u.is_admin });

function slugify(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24).replace(/-+$/, '');
}

// Premium links are reserved for sale: 1-3 characters, 4-digit numbers, and listed names.
// Returns null when the link is ordinary or was granted to this user.
async function premiumInfo(env, slug, userId) {
  const row = await env.DB.prepare('SELECT category, price FROM premium_names WHERE slug = ?').bind(slug).first();
  const category = row ? row.category : slug.length < FREE_MIN_LEN ? 'short' + slug.length : /^\d{4}$/.test(slug) ? 'numeric' : '';
  if (!category) return null;
  if (userId) {
    const g = await env.DB.prepare('SELECT 1 AS x FROM name_grants WHERE slug = ? AND user_id = ?').bind(slug, userId).first();
    if (g) return null;
  }
  let price = row ? row.price : null;
  if (price == null) {
    const p = await env.DB.prepare('SELECT price FROM premium_prices WHERE category = ?').bind(category).first();
    price = p ? p.price : null;
  }
  return { category, price, forSale: category !== 'brand' };
}

async function slugFree(env, s) {
  if (!SLUG_RE.test(s) || s.length < FREE_MIN_LEN || RESERVED.has(s)) return false;
  if (await premiumInfo(env, s)) return false;
  return !(await env.DB.prepare('SELECT 1 AS x FROM cards WHERE slug = ?').bind(s).first());
}

async function suggestSlug(env, slug) {
  for (const s of [slug + '-sa', slug + '-pro', 'the-' + slug, slug + '-card']) {
    if (s.length <= 30 && (await slugFree(env, s))) return s;
  }
  return '';
}

async function freeSlug(env, ...candidates) {
  for (const c of candidates) {
    const s = slugify(c);
    if (await slugFree(env, s)) return s;
  }
  const base = candidates.map(slugify).find((s) => s.length >= 2 && !RESERVED.has(s)) || 'card';
  for (let i = 0; i < 6; i++) {
    const s = base.slice(0, 22) + '-' + randHex(2);
    if (await slugFree(env, s)) return s;
  }
  return 'card-' + randHex(6);
}

function cardOut(row) {
  let data;
  try {
    data = sanitizeCard(JSON.parse(row.data));
  } catch {
    data = emptyCard();
  }
  return { id: row.id, slug: row.slug, data, views: row.views, saves: row.saves, contacts: row.contacts || 0, createdAt: row.created_at, updatedAt: row.updated_at };
}

function isLatin(s) {
  return !/[\u0600-\u06FF]/.test(s);
}

async function createCard(env, user, seed) {
  const count = await env.DB.prepare('SELECT COUNT(*) AS n FROM cards WHERE user_id = ?').bind(user.id).first();
  if (count.n >= MAX_CARDS) throw new HttpError(409, 'card_limit');
  const data = emptyCard();
  const name = String(user.name || '').trim();
  if (isLatin(name)) data.name.en = name; else data.name.ar = name;
  data.defLang = user.lang === 'en' ? 'en' : 'ar';
  data.emails = [{ v: user.email, type: 'work' }];
  const clean = sanitizeCard({ ...data, ...(seed || {}) });
  const id = crypto.randomUUID();
  const t = now();
  for (let attempt = 0; attempt < 3; attempt++) {
    const slug = await freeSlug(env, clean.name.en, user.email.split('@')[0]);
    try {
      await env.DB.prepare('INSERT INTO cards (id, user_id, slug, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, user.id, slug, JSON.stringify(clean), t, t).run();
      return { id, slug, data: clean, views: 0, saves: 0, contacts: 0, createdAt: t, updatedAt: t };
    } catch (e) {
      if (!/UNIQUE/i.test(String(e && e.message))) throw e;
    }
  }
  throw new HttpError(500, 'slug_failed');
}

function sniffImage(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp';
  return '';
}

/* ------------------------------ mobile apps ------------------------------ */

// Days are counted in Riyadh time (UTC+3).
const dayOf = (ts) => new Date((ts + 3 * 3600) * 1000).toISOString().slice(0, 10);

async function appSettings(env) {
  const row = await env.DB.prepare("SELECT v FROM settings WHERE k = 'app'").first();
  let s = {};
  try { s = row ? JSON.parse(row.v) || {} : {}; } catch { s = {}; }
  const plat = (p) => ({ on: !!(p && p.on), build: p && Number.isInteger(p.build) ? p.build : 0, url: p && typeof p.url === 'string' ? p.url : '' });
  return { ios: plat(s.ios), android: plat(s.android), siteUrl: typeof s.siteUrl === 'string' ? s.siteUrl : '' };
}

const bump = (env, metric, k = '', day = dayOf(now())) =>
  env.DB.prepare('INSERT INTO stats (day, metric, k, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, metric, k) DO UPDATE SET n = n + 1').bind(day, metric, k);

// '' stays ''. Anything else must be an https address; originOnly keeps just scheme and host.
function httpsUrl(v, originOnly = false) {
  const str = typeof v === 'string' ? v.trim() : '';
  if (!str) return '';
  let u;
  try { u = new URL(str); } catch { throw new HttpError(400, 'url_invalid'); }
  if (u.protocol !== 'https:' || str.length > 300 || u.username || u.password) throw new HttpError(400, 'url_invalid');
  if (originOnly && (u.pathname !== '/' || u.search || u.hash)) throw new HttpError(400, 'url_invalid');
  return originOnly ? u.origin : u.href;
}

const messageOut = (m) => ({ id: m.id, title: { ar: m.title_ar, en: m.title_en }, body: { ar: m.body_ar, en: m.body_en }, link: m.link });

// One row per installed app; the first contact of a day counts the device as active.
async function touchDevice(request, env, d) {
  if (!(await allow(env, 'ac:' + clientIp(request), 300, 3600))) return;
  const t = now();
  const today = dayOf(t);
  const cc = (request.cf && request.cf.country) || '';
  const country = /^[A-Z]{2}$/.test(cc) ? cc : 'ZZ';
  const row = await env.DB.prepare('SELECT last_seen FROM devices WHERE id = ?').bind(d.id).first();
  const stmts = [env.DB.prepare('INSERT INTO devices (id, platform, version, build, lang, country, first_seen, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET platform = excluded.platform, version = excluded.version, build = excluded.build, lang = excluded.lang, country = excluded.country, last_seen = excluded.last_seen')
    .bind(d.id, d.platform, d.version, d.build, d.lang, country, t, t)];
  if (!row) stmts.push(bump(env, 'new', d.platform, today));
  if (!row || dayOf(row.last_seen) !== today) stmts.push(bump(env, 'active', d.platform, today), bump(env, 'country', country, today));
  await env.DB.batch(stmts);
}

const liveHub = (env) => env.LIVE.get(env.LIVE.idFromName('all'));

/* Tells every open app that settings or messages changed. A failure here never fails the save. */
function nudge(env, ctx) {
  ctx.waitUntil(liveHub(env).fetch('https://live/poke', { method: 'POST' }).catch((e) => console.error('live', e && e.message)));
}

async function adminStats(env, range) {
  const days = [7, 30, 90].includes(range) ? range : 30;
  const t = now();
  const list = [];
  for (let i = days - 1; i >= 0; i--) list.push(dayOf(t - i * 86400));
  const fromTs = Date.parse(list[0] + 'T00:00:00Z') / 1000 - 3 * 3600;
  const perDay = (table) => env.DB.prepare(`SELECT strftime('%Y-%m-%d', created_at + 10800, 'unixepoch') AS d, COUNT(*) AS n FROM ${table} WHERE created_at >= ? GROUP BY d`).bind(fromTs).all();
  const [totals, users, cards, contacts, counters, platforms, versions, countries, langs, top] = await Promise.all([
    env.DB.prepare("SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM cards) AS cards, (SELECT COALESCE(SUM(views), 0) FROM cards) AS views, (SELECT COALESCE(SUM(saves), 0) FROM cards) AS saves, (SELECT COUNT(*) FROM contacts) AS contacts, (SELECT COUNT(*) FROM devices) AS devices, (SELECT COUNT(*) FROM devices WHERE last_seen >= ?) AS active7, (SELECT COUNT(*) FROM name_requests WHERE status = 'new') AS requests").bind(t - 7 * 86400).first(),
    perDay('users'), perDay('cards'), perDay('contacts'),
    env.DB.prepare("SELECT day, metric, k, n FROM stats WHERE day >= ? AND metric IN ('active', 'new', 'views', 'saves')").bind(list[0]).all(),
    env.DB.prepare('SELECT platform AS k, COUNT(*) AS n, SUM(CASE WHEN last_seen >= ? THEN 1 ELSE 0 END) AS active FROM devices GROUP BY platform').bind(t - 7 * 86400).all(),
    env.DB.prepare('SELECT platform, version, build, COUNT(*) AS n FROM devices GROUP BY platform, version, build ORDER BY n DESC LIMIT 20').all(),
    env.DB.prepare('SELECT country AS k, COUNT(*) AS n FROM devices GROUP BY country ORDER BY n DESC LIMIT 30').all(),
    env.DB.prepare('SELECT lang AS k, COUNT(*) AS n FROM devices GROUP BY lang ORDER BY n DESC').all(),
    env.DB.prepare('SELECT slug, views, saves FROM cards ORDER BY views DESC, saves DESC LIMIT 10').all(),
  ]);
  const byDay = Object.fromEntries(list.map((d) => [d, { day: d, users: 0, cards: 0, contacts: 0, active: 0, newDevices: 0, views: 0, saves: 0 }]));
  for (const [key, rs] of [['users', users], ['cards', cards], ['contacts', contacts]]) for (const r of rs.results) if (byDay[r.d]) byDay[r.d][key] = r.n;
  const field = { active: 'active', new: 'newDevices', views: 'views', saves: 'saves' };
  for (const r of counters.results) if (byDay[r.day]) byDay[r.day][field[r.metric]] += r.n;
  return { range: days, totals, days: list.map((d) => byDay[d]), platforms: platforms.results, versions: versions.results, countries: countries.results, langs: langs.results, topCards: top.results };
}

/* ---------------------------------- API ---------------------------------- */

async function handleApi(request, env, ctx, url) {
  const method = request.method;
  const p = url.pathname.split('/').filter(Boolean).slice(1); // after "api"
  const route = method + ' /' + p.join('/');

  if (method !== 'GET' && method !== 'HEAD') {
    if (request.headers.get('origin') !== url.origin) throw new HttpError(403, 'bad_origin');
  }

  /* Public: visitor leaves their details for the card owner. */
  if (method === 'POST' && p[0] === 'public' && p[2] === 'contact' && p.length === 3) {
    const card = await env.DB.prepare('SELECT id, user_id FROM cards WHERE slug = ?').bind(p[1]).first();
    if (!card) throw new HttpError(404, 'not_found');
    const b = await readJson(request, 8 * 1024);
    const s = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, max) : '');
    const c = { name: s(b.name, 80), phone: s(b.phone, 30), email: s(b.email, 120).toLowerCase(), company: s(b.company, 100), note: s(b.note, 300) };
    if (c.name.length < 2) throw new HttpError(400, 'name_required');
    if (!c.phone && !c.email) throw new HttpError(400, 'phone_or_email');
    if (c.phone && (!/^\+?[\d\s().-]+$/.test(c.phone) || c.phone.replace(/\D/g, '').length < 5)) throw new HttpError(400, 'phone_invalid');
    if (c.email && !EMAIL_RE.test(c.email)) throw new HttpError(400, 'email_invalid');
    if (!(await allow(env, `ex:${clientIp(request)}:${card.id}`, 5, 3600))) throw new HttpError(429, 'rate_limited');
    const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM contacts WHERE user_id = ?').bind(card.user_id).first();
    if (total.n >= MAX_CONTACTS) throw new HttpError(429, 'rate_limited');
    await env.DB.prepare('INSERT INTO contacts (id, card_id, user_id, name, phone, email, company, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(crypto.randomUUID(), card.id, card.user_id, c.name, c.phone, c.email, c.company, c.note, now()).run();
    return json({ ok: true }, 201);
  }

  /* Public: what the mobile apps read at launch (forced update, site address, messages). */
  if (route === 'GET /app/config') {
    const q = url.searchParams;
    const platform = q.get('p') === 'ios' || q.get('p') === 'android' ? q.get('p') : '';
    const s = await appSettings(env);
    const t = now();
    const msgs = platform
      ? (await env.DB.prepare("SELECT * FROM messages WHERE active = 1 AND starts_at <= ? AND (ends_at = 0 OR ends_at > ?) AND platform IN ('all', ?) ORDER BY created_at DESC LIMIT 5").bind(t, t, platform).all()).results
      : [];
    const id = q.get('d') || '';
    if (platform && /^[A-Za-z0-9-]{16,40}$/.test(id)) {
      const version = (q.get('v') || '').slice(0, 20);
      const build = Math.max(0, Math.min(parseInt(q.get('b') || '0', 10) || 0, 100000000));
      ctx.waitUntil(touchDevice(request, env, { id, platform, build, version: /^[\w.+-]*$/.test(version) ? version : '', lang: q.get('l') === 'en' ? 'en' : 'ar' }).catch((e) => console.error('device', e && e.message)));
    }
    const p = platform ? s[platform] : null;
    return json({ minBuild: p && p.on ? p.build : 0, storeUrl: p ? p.url : '', siteUrl: s.siteUrl || url.origin, messages: msgs.map(messageOut) });
  }

  /* Public: the live channel. An open app keeps a WebSocket here and is told at once when settings or messages change.
     It carries no data, only the signal; the app then reads /app/config as usual. Native clients send no Origin. */
  if (route === 'GET /app/live') {
    if ((request.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return new Response('WebSocket required', { status: 426, headers: secure() });
    if (!(await allow(env, 'lv:' + clientIp(request), 240, 3600))) throw new HttpError(429, 'rate_limited');
    return liveHub(env).fetch(request);
  }

  /* Public: an app reports that a message was shown or its link opened. */
  if (route === 'POST /app/event') {
    const b = await readJson(request, 1024);
    const type = b.type === 'seen' || b.type === 'click' ? b.type : '';
    if (!type || typeof b.id !== 'string' || !/^[a-f0-9-]{36}$/.test(b.id)) throw new HttpError(400, 'bad_request');
    if ((await allow(env, 'ae:' + clientIp(request), 120, 3600)) && (await env.DB.prepare('SELECT 1 AS x FROM messages WHERE id = ?').bind(b.id).first())) {
      await bump(env, 'msg_' + type, b.id).run();
    }
    return json({ ok: true });
  }

  if (route === 'POST /auth/signup') {
    const b = await readJson(request);
    const name = typeof b.name === 'string' ? b.name.replace(/\s+/g, ' ').trim() : '';
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    const password = typeof b.password === 'string' ? b.password : '';
    const lang = b.lang === 'en' ? 'en' : 'ar';
    if (name.length < 2 || name.length > 80) throw new HttpError(400, 'name_invalid');
    if (!EMAIL_RE.test(email) || email.length > 120) throw new HttpError(400, 'email_invalid');
    if (password.length < 8 || password.length > 200) throw new HttpError(400, 'password_short');
    if (!(await allow(env, 'su:' + clientIp(request), 10, 3600))) throw new HttpError(429, 'rate_limited');
    const exists = await env.DB.prepare('SELECT 1 AS x FROM users WHERE email = ?').bind(email).first();
    if (exists) throw new HttpError(409, 'email_taken');
    const salt = randHex(16);
    const user = { id: crypto.randomUUID(), email, name, lang };
    try {
      await env.DB.prepare('INSERT INTO users (id, email, name, pass_hash, pass_salt, lang, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(user.id, email, name, await hashPassword(password, salt), salt, lang, now()).run();
    } catch (e) {
      if (/UNIQUE/i.test(String(e && e.message))) throw new HttpError(409, 'email_taken');
      throw e;
    }
    const card = await createCard(env, user);
    return json({ user, card }, 201, { 'set-cookie': await createSession(env, user.id) });
  }

  if (route === 'POST /auth/login') {
    const b = await readJson(request);
    const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
    const password = typeof b.password === 'string' ? b.password : '';
    if (!email || !password) throw new HttpError(400, 'bad_credentials');
    const okIp = await allow(env, 'li:' + clientIp(request), 40, 600);
    const okEmail = await allow(env, 'le:' + email.slice(0, 120), 10, 600);
    if (!okIp || !okEmail) throw new HttpError(429, 'rate_limited');
    const u = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
    // Hash even when the user is unknown so timing does not reveal which emails exist.
    const hash = await hashPassword(password.slice(0, 200), u ? u.pass_salt : '00000000000000000000000000000000');
    if (!u || !safeEqual(hash, u.pass_hash)) throw new HttpError(401, 'bad_credentials');
    await env.DB.prepare('DELETE FROM rate WHERE k = ?').bind('le:' + email.slice(0, 120)).run();
    return json({ user: publicUser(u) }, 200, { 'set-cookie': await createSession(env, u.id) });
  }

  if (route === 'POST /auth/logout') {
    const sid = getCookie(request, 'sid');
    if (/^[a-f0-9]{64}$/.test(sid)) await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(await sha256Hex(sid)).run();
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) });
  }

  /* Everything below needs a signed-in user. */
  const user = await getUser(request, env);
  if (!user) throw new HttpError(401, 'unauthorized');

  if (route === 'GET /me') return json({ user: publicUser(user) });

  if (route === 'PATCH /me') {
    const b = await readJson(request);
    const name = typeof b.name === 'string' ? b.name.replace(/\s+/g, ' ').trim() : user.name;
    const lang = b.lang === 'en' || b.lang === 'ar' ? b.lang : user.lang;
    if (name.length < 2 || name.length > 80) throw new HttpError(400, 'name_invalid');
    await env.DB.prepare('UPDATE users SET name = ?, lang = ? WHERE id = ?').bind(name, lang, user.id).run();
    return json({ user: { ...publicUser(user), name, lang } });
  }

  if (route === 'POST /me/password') {
    const b = await readJson(request);
    const current = typeof b.current === 'string' ? b.current : '';
    const next = typeof b.next === 'string' ? b.next : '';
    if (!(await allow(env, 'pw:' + user.id, 10, 600))) throw new HttpError(429, 'rate_limited');
    if (!safeEqual(await hashPassword(current.slice(0, 200), user.pass_salt), user.pass_hash)) throw new HttpError(403, 'wrong_password');
    if (next.length < 8 || next.length > 200) throw new HttpError(400, 'password_short');
    const salt = randHex(16);
    await env.DB.batch([
      env.DB.prepare('UPDATE users SET pass_hash = ?, pass_salt = ? WHERE id = ?').bind(await hashPassword(next, salt), salt, user.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').bind(user.id, user.sid),
    ]);
    return json({ ok: true });
  }

  if (route === 'DELETE /me') {
    const b = await readJson(request);
    if (!(await allow(env, 'pw:' + user.id, 10, 600))) throw new HttpError(429, 'rate_limited');
    if (!safeEqual(await hashPassword(String(b.password || '').slice(0, 200), user.pass_salt), user.pass_hash)) throw new HttpError(403, 'wrong_password');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM images WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM contacts WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM name_requests WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM name_grants WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM cards WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
      env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id),
    ]);
    return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) });
  }

  if (route === 'GET /cards') {
    const rs = await env.DB.prepare('SELECT c.*, (SELECT COUNT(*) FROM contacts x WHERE x.card_id = c.id) AS contacts FROM cards c WHERE c.user_id = ? ORDER BY c.created_at ASC').bind(user.id).all();
    return json({ cards: rs.results.map(cardOut), max: MAX_CARDS });
  }

  if (route === 'POST /cards') {
    return json({ card: await createCard(env, user) }, 201);
  }

  if (route === 'GET /slug-check') {
    const slug = (url.searchParams.get('slug') || '').toLowerCase();
    if (!SLUG_RE.test(slug)) return json({ ok: false, reason: 'slug_invalid' });
    if (RESERVED.has(slug)) return json({ ok: false, reason: 'slug_taken' });
    const hit = await env.DB.prepare('SELECT id, user_id FROM cards WHERE slug = ?').bind(slug).first();
    if (hit) return json(hit.id === url.searchParams.get('id') && hit.user_id === user.id ? { ok: true } : { ok: false, reason: 'slug_taken' });
    const prem = await premiumInfo(env, slug, user.id);
    if (prem) return json({ ok: false, reason: prem.forSale ? 'slug_premium' : 'slug_blocked', price: prem.price, category: prem.category, suggest: await suggestSlug(env, slug) });
    return json({ ok: true });
  }

  if (p[0] === 'cards' && p[1]) {
    const row = await env.DB.prepare('SELECT * FROM cards WHERE id = ? AND user_id = ?').bind(p[1], user.id).first();
    if (!row) throw new HttpError(404, 'not_found');

    if (method === 'GET' && p.length === 2) return json({ card: cardOut(row) });

    if (method === 'PUT' && p.length === 2) {
      const b = await readJson(request, 64 * 1024);
      const data = sanitizeCard(b.data);
      const errors = validateCard(data);
      if (errors.length) throw new HttpError(400, 'invalid_card', { errors });
      const slug = typeof b.slug === 'string' ? b.slug.trim().toLowerCase() : row.slug;
      if (!SLUG_RE.test(slug)) throw new HttpError(400, 'slug_invalid');
      if (slug !== row.slug) {
        if (RESERVED.has(slug)) throw new HttpError(409, 'slug_taken');
        const prem = await premiumInfo(env, slug, user.id);
        if (prem) throw new HttpError(409, prem.forSale ? 'slug_premium' : 'slug_blocked', { price: prem.price });
      }
      const t = now();
      try {
        await env.DB.prepare('UPDATE cards SET slug = ?, data = ?, updated_at = ? WHERE id = ? AND user_id = ?').bind(slug, JSON.stringify(data), t, row.id, user.id).run();
      } catch (e) {
        if (/UNIQUE/i.test(String(e && e.message))) throw new HttpError(409, 'slug_taken');
        throw e;
      }
      const keep = [data.photo, data.logo].filter(Boolean).map((s) => s.slice(5));
      ctx.waitUntil(env.DB.prepare(`DELETE FROM images WHERE card_id = ? AND id NOT IN (${keep.map(() => '?').join(',') || "''"})`).bind(row.id, ...keep).run());
      return json({ card: cardOut({ ...row, slug, data: JSON.stringify(data), updated_at: t }) });
    }

    if (method === 'DELETE' && p.length === 2) {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM images WHERE card_id = ?').bind(row.id),
        env.DB.prepare('DELETE FROM contacts WHERE card_id = ?').bind(row.id),
        env.DB.prepare('DELETE FROM cards WHERE id = ? AND user_id = ?').bind(row.id, user.id),
      ]);
      return json({ ok: true });
    }

    if (method === 'POST' && p[2] === 'image' && p.length === 3) {
      const b = await readJson(request, 700 * 1024);
      const kind = b.kind === 'logo' ? 'logo' : b.kind === 'photo' ? 'photo' : '';
      const m = typeof b.dataUrl === 'string' ? b.dataUrl.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+=*)$/) : null;
      if (!kind || !m) throw new HttpError(400, 'image_invalid');
      let bytes;
      try {
        bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0));
      } catch {
        throw new HttpError(400, 'image_invalid');
      }
      if (bytes.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'image_too_large');
      const mime = sniffImage(bytes);
      if (!mime || mime !== m[1]) throw new HttpError(400, 'image_invalid');
      if (!(await allow(env, 'im:' + user.id, 60, 3600))) throw new HttpError(429, 'rate_limited');
      const saved = cardOut(row).data;
      const keep = [saved.photo, saved.logo].filter(Boolean).map((s) => s.slice(5));
      const id = randHex(16);
      await env.DB.batch([
        env.DB.prepare(`DELETE FROM images WHERE card_id = ? AND kind = ? AND id NOT IN (${keep.map(() => '?').join(',') || "''"})`).bind(row.id, kind, ...keep),
        env.DB.prepare('INSERT INTO images (id, user_id, card_id, kind, mime, data, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, user.id, row.id, kind, mime, bytes.buffer, now()),
      ]);
      return json({ url: '/img/' + id }, 201);
    }
  }

  /* A user asks to buy a premium link. */
  if (route === 'POST /name-requests') {
    const b = await readJson(request, 4 * 1024);
    const slug = typeof b.slug === 'string' ? b.slug.trim().toLowerCase() : '';
    const phone = typeof b.phone === 'string' ? b.phone.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 30) : '';
    const note = typeof b.note === 'string' ? b.note.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 300) : '';
    if (!SLUG_RE.test(slug) || RESERVED.has(slug)) throw new HttpError(400, 'slug_invalid');
    if (phone && (!/^\+?[\d\s().-]+$/.test(phone) || phone.replace(/\D/g, '').length < 5)) throw new HttpError(400, 'phone_invalid');
    const prem = await premiumInfo(env, slug, user.id);
    if (!prem) throw new HttpError(400, 'not_premium');
    if (!prem.forSale) throw new HttpError(409, 'slug_blocked');
    if (await env.DB.prepare('SELECT 1 AS x FROM cards WHERE slug = ?').bind(slug).first()) throw new HttpError(409, 'slug_taken');
    const dup = await env.DB.prepare("SELECT 1 AS x FROM name_requests WHERE user_id = ? AND slug = ? AND status = 'new'").bind(user.id, slug).first();
    if (dup) throw new HttpError(409, 'request_exists');
    const open = await env.DB.prepare("SELECT COUNT(*) AS n FROM name_requests WHERE user_id = ? AND status = 'new'").bind(user.id).first();
    if (open.n >= 5) throw new HttpError(429, 'rate_limited');
    await env.DB.prepare('INSERT INTO name_requests (id, slug, user_id, phone, note, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(crypto.randomUUID(), slug, user.id, phone, note, now()).run();
    return json({ ok: true, price: prem.price }, 201);
  }

  if (p[0] === 'admin') {
    if (!user.is_admin) throw new HttpError(403, 'forbidden');

    if (route === 'GET /admin/overview') {
      const [reqs, prices, grants, counts, sold] = await Promise.all([
        env.DB.prepare('SELECT r.id, r.slug, r.phone, r.note, r.status, r.created_at AS createdAt, u.email, u.name, (SELECT 1 FROM cards c WHERE c.slug = r.slug) AS taken FROM name_requests r LEFT JOIN users u ON u.id = r.user_id ORDER BY (r.status = \'new\') DESC, r.created_at DESC LIMIT 300').all(),
        env.DB.prepare('SELECT category, price FROM premium_prices').all(),
        env.DB.prepare('SELECT g.slug, g.created_at AS createdAt, u.email, (SELECT 1 FROM cards c WHERE c.slug = g.slug AND c.user_id = g.user_id) AS used FROM name_grants g LEFT JOIN users u ON u.id = g.user_id ORDER BY g.created_at DESC LIMIT 300').all(),
        env.DB.prepare('SELECT category, COUNT(*) AS n FROM premium_names GROUP BY category').all(),
        env.DB.prepare('SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM cards) AS cards').first(),
      ]);
      const priceMap = Object.fromEntries(prices.results.map((r) => [r.category, r.price]));
      const countMap = Object.fromEntries(counts.results.map((r) => [r.category, r.n]));
      return json({ requests: reqs.results, grants: grants.results, categories: PREMIUM_CATS.map((c) => ({ category: c, price: priceMap[c] ?? null, listed: countMap[c] ?? null })), totals: sold });
    }

    if (route === 'GET /admin/app') {
      const [s, msgs, devices] = await Promise.all([
        appSettings(env),
        env.DB.prepare("SELECT m.*, (SELECT COALESCE(SUM(n), 0) FROM stats WHERE metric = 'msg_seen' AND k = m.id) AS seen, (SELECT COALESCE(SUM(n), 0) FROM stats WHERE metric = 'msg_click' AND k = m.id) AS clicks FROM messages m ORDER BY m.created_at DESC LIMIT 100").all(),
        env.DB.prepare('SELECT platform, COUNT(*) AS n, MAX(build) AS maxBuild, MIN(build) AS minBuild FROM devices GROUP BY platform').all(),
      ]);
      return json({
        settings: s, origin: url.origin, now: now(), devices: devices.results,
        messages: msgs.results.map((m) => ({ ...messageOut(m), platform: m.platform, startsAt: m.starts_at, endsAt: m.ends_at, active: !!m.active, createdAt: m.created_at, seen: m.seen, clicks: m.clicks })),
      });
    }

    if (route === 'GET /admin/stats') return json(await adminStats(env, Number(url.searchParams.get('range'))));

    if (route === 'GET /admin/name') {
      const slug = (url.searchParams.get('slug') || '').trim().toLowerCase();
      if (!SLUG_RE.test(slug)) throw new HttpError(400, 'slug_invalid');
      const [card, prem, listed, grant] = await Promise.all([
        env.DB.prepare('SELECT u.email FROM cards c JOIN users u ON u.id = c.user_id WHERE c.slug = ?').bind(slug).first(),
        premiumInfo(env, slug),
        env.DB.prepare('SELECT category, price FROM premium_names WHERE slug = ?').bind(slug).first(),
        env.DB.prepare('SELECT u.email FROM name_grants g LEFT JOIN users u ON u.id = g.user_id WHERE g.slug = ?').bind(slug).first(),
      ]);
      return json({ slug, system: RESERVED.has(slug), usedBy: card ? card.email : null, premium: prem, listed: listed || null, grantedTo: grant ? grant.email : null });
    }

    if (method === 'POST') {
      const b = await readJson(request, 8 * 1024);
      const priceOf = (v) => {
        if (v === null || v === '' || v === undefined) return null;
        const n = Number(v);
        if (!Number.isInteger(n) || n < 0 || n > 100000000) throw new HttpError(400, 'price_invalid');
        return n;
      };

      if (route === 'POST /admin/price') {
        if (!PREMIUM_CATS.includes(b.category) || b.category === 'brand') throw new HttpError(400, 'category_invalid');
        const price = priceOf(b.price);
        if (price === null) await env.DB.prepare('DELETE FROM premium_prices WHERE category = ?').bind(b.category).run();
        else await env.DB.prepare('INSERT INTO premium_prices (category, price) VALUES (?, ?) ON CONFLICT(category) DO UPDATE SET price = excluded.price').bind(b.category, price).run();
        return json({ ok: true });
      }

      if (route === 'POST /admin/app') {
        const plat = (v) => {
          const build = v && v.build !== '' && v.build != null ? Number(v.build) : 0;
          if (!Number.isInteger(build) || build < 0 || build > 100000000) throw new HttpError(400, 'build_invalid');
          const on = !!(v && v.on);
          if (on && build < 1) throw new HttpError(400, 'build_invalid');
          return { on, build, url: httpsUrl(v && v.url) };
        };
        const next = { ios: plat(b.ios), android: plat(b.android), siteUrl: httpsUrl(b.siteUrl, true) };
        await env.DB.prepare("INSERT INTO settings (k, v) VALUES ('app', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(JSON.stringify(next)).run();
        nudge(env, ctx);
        return json({ ok: true, settings: next });
      }

      if (route === 'POST /admin/message') {
        const id = typeof b.id === 'string' && /^[a-f0-9-]{36}$/.test(b.id) ? b.id : '';
        if (b.remove) {
          if (!id) throw new HttpError(400, 'bad_request');
          await env.DB.batch([
            env.DB.prepare('DELETE FROM messages WHERE id = ?').bind(id),
            env.DB.prepare("DELETE FROM stats WHERE metric IN ('msg_seen', 'msg_click') AND k = ?").bind(id),
          ]);
          nudge(env, ctx);
          return json({ ok: true });
        }
        const text = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ').trim().slice(0, max) : '');
        const time = (v) => {
          const n = v === '' || v == null ? 0 : Number(v);
          if (!Number.isInteger(n) || n < 0 || n > 4102444800) throw new HttpError(400, 'message_invalid');
          return n;
        };
        const m = {
          titleAr: text(b.titleAr, 80), titleEn: text(b.titleEn, 80), bodyAr: text(b.bodyAr, 600), bodyEn: text(b.bodyEn, 600),
          link: httpsUrl(b.link), platform: ['all', 'ios', 'android'].includes(b.platform) ? b.platform : 'all',
          startsAt: time(b.startsAt), endsAt: time(b.endsAt), active: b.active === false ? 0 : 1,
        };
        if (!(m.titleAr || m.titleEn) || !(m.bodyAr || m.bodyEn)) throw new HttpError(400, 'message_invalid');
        if (m.endsAt && m.endsAt <= m.startsAt) throw new HttpError(400, 'message_invalid');
        if (id) {
          const r = await env.DB.prepare('UPDATE messages SET title_ar = ?, title_en = ?, body_ar = ?, body_en = ?, link = ?, platform = ?, starts_at = ?, ends_at = ?, active = ? WHERE id = ?')
            .bind(m.titleAr, m.titleEn, m.bodyAr, m.bodyEn, m.link, m.platform, m.startsAt, m.endsAt, m.active, id).run();
          if (!r.meta.changes) throw new HttpError(404, 'not_found');
          nudge(env, ctx);
          return json({ ok: true, id });
        }
        const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM messages').first();
        if (total.n >= 100) throw new HttpError(409, 'message_limit');
        const newId = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO messages (id, title_ar, title_en, body_ar, body_en, link, platform, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(newId, m.titleAr, m.titleEn, m.bodyAr, m.bodyEn, m.link, m.platform, m.startsAt, m.endsAt, m.active, now()).run();
        nudge(env, ctx);
        return json({ ok: true, id: newId }, 201);
      }

      const slug = typeof b.slug === 'string' ? b.slug.trim().toLowerCase() : '';

      if (route === 'POST /admin/name') {
        if (!SLUG_RE.test(slug) || RESERVED.has(slug)) throw new HttpError(400, 'slug_invalid');
        if (b.remove) {
          await env.DB.prepare('DELETE FROM premium_names WHERE slug = ?').bind(slug).run();
          return json({ ok: true });
        }
        const category = ['name', 'job', 'place', 'generic', 'brand'].includes(b.category) ? b.category : 'generic';
        const price = priceOf(b.price);
        await env.DB.prepare('INSERT INTO premium_names (slug, category, price) VALUES (?, ?, ?) ON CONFLICT(slug) DO UPDATE SET category = excluded.category, price = excluded.price').bind(slug, category, price).run();
        return json({ ok: true });
      }

      if (route === 'POST /admin/grant') {
        if (!SLUG_RE.test(slug) || RESERVED.has(slug)) throw new HttpError(400, 'slug_invalid');
        if (b.remove) {
          await env.DB.prepare('DELETE FROM name_grants WHERE slug = ?').bind(slug).run();
          return json({ ok: true });
        }
        const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
        const target = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
        if (!target) throw new HttpError(404, 'user_not_found');
        const owner = await env.DB.prepare('SELECT user_id FROM cards WHERE slug = ?').bind(slug).first();
        if (owner && owner.user_id !== target.id) throw new HttpError(409, 'slug_taken');
        await env.DB.prepare('INSERT INTO name_grants (slug, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT(slug) DO UPDATE SET user_id = excluded.user_id, created_at = excluded.created_at').bind(slug, target.id, now()).run();
        return json({ ok: true });
      }

      if (p[1] === 'requests' && p[2] && p.length === 3) {
        const r = await env.DB.prepare('SELECT * FROM name_requests WHERE id = ?').bind(p[2]).first();
        if (!r) throw new HttpError(404, 'not_found');
        if (b.action === 'grant') {
          const owner = await env.DB.prepare('SELECT user_id FROM cards WHERE slug = ?').bind(r.slug).first();
          if (owner && owner.user_id !== r.user_id) throw new HttpError(409, 'slug_taken');
          await env.DB.batch([
            env.DB.prepare('INSERT INTO name_grants (slug, user_id, created_at) VALUES (?, ?, ?) ON CONFLICT(slug) DO UPDATE SET user_id = excluded.user_id, created_at = excluded.created_at').bind(r.slug, r.user_id, now()),
            env.DB.prepare("UPDATE name_requests SET status = 'granted' WHERE id = ?").bind(r.id),
            env.DB.prepare("UPDATE name_requests SET status = 'rejected' WHERE slug = ? AND id != ? AND status = 'new'").bind(r.slug, r.id),
          ]);
        } else if (b.action === 'reject') {
          await env.DB.prepare("UPDATE name_requests SET status = 'rejected' WHERE id = ?").bind(r.id).run();
        } else if (b.action === 'delete') {
          await env.DB.prepare('DELETE FROM name_requests WHERE id = ?').bind(r.id).run();
        } else throw new HttpError(400, 'action_invalid');
        return json({ ok: true });
      }
    }
    throw new HttpError(404, 'not_found');
  }

  /* A user's own premium-name requests and grants, shown in the editor. */
  if (route === 'GET /my-names') {
    const [reqs, grants] = await Promise.all([
      env.DB.prepare('SELECT slug, status, created_at AS createdAt FROM name_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').bind(user.id).all(),
      env.DB.prepare('SELECT g.slug, (SELECT 1 FROM cards c WHERE c.slug = g.slug) AS used FROM name_grants g WHERE g.user_id = ?').bind(user.id).all(),
    ]);
    return json({ requests: reqs.results, grants: grants.results });
  }

  if (route === 'GET /contacts') {
    const rs = await env.DB.prepare('SELECT x.id, x.card_id AS cardId, x.name, x.phone, x.email, x.company, x.note, x.created_at AS createdAt, c.slug FROM contacts x LEFT JOIN cards c ON c.id = x.card_id WHERE x.user_id = ? ORDER BY x.created_at DESC LIMIT 1000').bind(user.id).all();
    return json({ contacts: rs.results });
  }

  if (method === 'DELETE' && p[0] === 'contacts' && p[1] && p.length === 2) {
    const r = await env.DB.prepare('DELETE FROM contacts WHERE id = ? AND user_id = ?').bind(p[1], user.id).run();
    if (!r.meta.changes) throw new HttpError(404, 'not_found');
    return json({ ok: true });
  }

  throw new HttpError(404, 'not_found');
}

/* ------------------------------ Public pages ------------------------------ */

const PAGE_TEXT = {
  ar: {
    make: 'أنشئ بطاقتك الرقمية مجاناً', qrTitle: 'امسح الرمز لفتح البطاقة', copy: 'نسخ الرابط', dlQr: 'تنزيل الرمز', close: 'إغلاق',
    exTitle: 'شارك بياناتك مع', exHint: 'ستصل بياناتك إلى صاحب البطاقة مباشرة.', fName: 'الاسم', fPhone: 'الجوال', fEmail: 'البريد الإلكتروني', fCompany: 'الشركة', fNote: 'ملاحظة', send: 'إرسال',
    nfTitle: 'البطاقة غير موجودة', nfBody: 'قد يكون الرابط خاطئاً أو أن صاحب البطاقة حذفها.', nfCta: 'الصفحة الرئيسية', card: 'بطاقة أعمال رقمية',
  },
  en: {
    make: 'Create your free digital card', qrTitle: 'Scan to open this card', copy: 'Copy link', dlQr: 'Download QR', close: 'Close',
    exTitle: 'Share your details with', exHint: 'Your details go straight to the card owner.', fName: 'Name', fPhone: 'Mobile', fEmail: 'Email', fCompany: 'Company', fNote: 'Note', send: 'Send',
    nfTitle: 'Card not found', nfBody: 'The link may be wrong, or the owner removed this card.', nfCta: 'Go to homepage', card: 'Digital business card',
  },
};

const FONT_LINKS = '<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Tajawal:wght@400;500;700;800&display=swap" rel="stylesheet">';

function pickLang(request, url, data) {
  const q = url.searchParams.get('lang');
  if (q === 'ar' || q === 'en') return q;
  const first = (request.headers.get('accept-language') || '').split(',')[0].trim().slice(0, 2).toLowerCase();
  if ((first === 'ar' || first === 'en') && hasLang(data, first)) return first;
  if (hasLang(data, data.defLang)) return data.defLang;
  return hasLang(data, 'en') ? 'en' : 'ar';
}

function notFoundPage(request) {
  const lang = /^ar/i.test(request.headers.get('accept-language') || 'ar') ? 'ar' : 'en';
  const T = PAGE_TEXT[lang];
  return html(`<!doctype html><html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${T.nfTitle} · bcard</title>${FONT_LINKS}<link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="stylesheet" href="/css/card.css"></head><body class="bc-page"><main class="bc-nf"><div class="bc-nf-code">404</div><h1>${T.nfTitle}</h1><p>${T.nfBody}</p><a class="bc-btn bc-btn-primary" href="/">${T.nfCta}</a></main></body></html>`, 404);
}

function cardPage(request, url, row, data, lang) {
  const T = PAGE_TEXT[lang];
  const origin = url.origin;
  const cardUrl = `${origin}/${row.slug}`;
  const name = tr(data, 'name', lang);
  const title = tr(data, 'title', lang);
  const company = tr(data, 'company', lang);
  const desc = [title, company].filter(Boolean).join(' · ') || T.card;
  const [c1, c2] = THEMES[data.theme] || THEMES.emerald;
  const ogImage = origin + (data.photo || '/og.png');
  const both = hasLang(data, 'ar') && hasLang(data, 'en');
  const sameAs = Object.keys(SOCIALS).map((k) => socialUrl(k, data.socials[k])).concat(data.links.map((l) => normUrl(l.v))).filter(Boolean);
  const ld = { '@context': 'https://schema.org', '@type': 'Person', name, jobTitle: title || undefined, worksFor: company ? { '@type': 'Organization', name: company } : undefined, url: cardUrl, image: data.photo ? origin + data.photo : undefined, sameAs: sameAs.length ? sameAs : undefined };
  const field = (id, label, type, extra = '') => `<label class="bc-f"><span>${label}</span><input id="ex-${id}" name="${id}" type="${type}" ${extra}></label>`;
  return html(`<!doctype html>
<html lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(name)}${desc ? ' — ' + esc(desc) : ''}</title>
<meta name="description" content="${esc(name)} — ${esc(desc)}">
<meta name="theme-color" content="${c1}">
<link rel="canonical" href="${esc(cardUrl)}">
${both ? `<link rel="alternate" hreflang="ar" href="${esc(cardUrl)}?lang=ar"><link rel="alternate" hreflang="en" href="${esc(cardUrl)}?lang=en">` : ''}
<meta property="og:type" content="profile">
<meta property="og:site_name" content="bcard">
<meta property="og:title" content="${esc(name)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${esc(cardUrl)}">
<meta property="og:image" content="${esc(ogImage)}">
<meta property="og:locale" content="${lang === 'ar' ? 'ar_SA' : 'en_US'}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${esc(name)}">
<meta name="twitter:description" content="${esc(desc)}">
<meta name="twitter:image" content="${esc(ogImage)}">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
${FONT_LINKS}
<link rel="stylesheet" href="/css/card.css">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
</head>
<body class="bc-page" style="--c1:${c1};--c2:${c2}" data-slug="${esc(row.slug)}" data-url="${esc(cardUrl)}" data-name="${esc(name)}" data-lang="${lang}">
<main class="bc-wrap">
${renderCard(data, lang, { slug: row.slug })}
<a class="bc-foot" href="/?ref=card">${T.make} · <b>bcard</b></a>
</main>
<dialog class="bc-dlg" id="qr-dlg" aria-labelledby="qr-h">
<button type="button" class="bc-x" data-close aria-label="${T.close}">&times;</button>
<h2 id="qr-h">${T.qrTitle}</h2>
<img class="bc-qr" src="/${esc(row.slug)}/qr.svg" alt="QR" width="240" height="240" loading="lazy">
<p class="bc-link" dir="ltr">${esc(cardUrl.replace(/^https?:\/\//, ''))}</p>
<div class="bc-dlg-actions">
<button type="button" class="bc-btn bc-btn-primary" data-act="copy">${T.copy}</button>
<a class="bc-btn bc-btn-ghost" href="/${esc(row.slug)}/qr.svg?download=1" download="${esc(row.slug)}-qr.svg">${T.dlQr}</a>
</div>
</dialog>
<div class="bc-toast" id="toast" role="status" aria-live="polite"></div>
<script type="application/json" id="card-data">${JSON.stringify({ data, lang, slug: row.slug }).replace(/</g, '\\u003c')}</script>
<script type="module" src="/js/card-page.js"></script>
</body>
</html>`);
}

function qrSvg(textValue) {
  const qr = qrcode(0, 'M');
  qr.addData(textValue);
  qr.make();
  const n = qr.getModuleCount();
  const q = 4; // quiet zone
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + q} ${r + q}h1v1h-1z`;
  const size = n + q * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size * 10}" height="${size * 10}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#0b0f14"/></svg>`;
}

async function handlePublic(request, env, ctx, url) {
  const parts = url.pathname.split('/').filter(Boolean);
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: secure({ allow: 'GET, HEAD' }) });

  if (parts[0] === 'img' && parts.length === 2 && /^[a-f0-9]{32}$/.test(parts[1])) {
    const img = await env.DB.prepare('SELECT mime, data FROM images WHERE id = ?').bind(parts[1]).first();
    if (!img) return new Response('Not found', { status: 404, headers: secure() });
    return new Response(new Uint8Array(img.data), { headers: secure({ 'content-type': img.mime, 'cache-control': 'public, max-age=31536000, immutable' }) });
  }

  if (parts.length === 1 && (parts[0] === 'login' || parts[0] === 'signup')) {
    return Response.redirect(url.origin + '/app#' + parts[0], 302);
  }

  const slug = (parts[0] || '').toLowerCase();
  if (!SLUG_RE.test(slug) || parts.length > 2) return notFoundPage(request);
  const row = await env.DB.prepare('SELECT * FROM cards WHERE slug = ?').bind(slug).first();
  if (!row) return notFoundPage(request);
  const data = cardOut(row).data;
  const lang = pickLang(request, url, data);

  if (parts.length === 1) {
    if (parts[0] !== slug) return Response.redirect(url.origin + '/' + slug + url.search, 301);
    const ua = request.headers.get('user-agent') || '';
    if (request.method === 'GET' && !/bot|crawl|spider|preview|facebookexternalhit|whatsapp|slurp|curl|wget/i.test(ua)) {
      ctx.waitUntil((async () => {
        const viewer = await getUser(request, env);
        if (!viewer || viewer.id !== row.user_id) await env.DB.batch([env.DB.prepare('UPDATE cards SET views = views + 1 WHERE id = ?').bind(row.id), bump(env, 'views')]);
      })());
    }
    return cardPage(request, url, row, data, lang);
  }

  if (parts[1] === 'vcard.vcf') {
    let photo = null;
    if (data.photo) {
      const img = await env.DB.prepare('SELECT mime, data FROM images WHERE id = ?').bind(data.photo.slice(5)).first();
      if (img && img.mime === 'image/jpeg') photo = new Uint8Array(img.data);
    }
    const vcf = buildVCard(data, lang, `${url.origin}/${slug}`, photo);
    if (request.method === 'GET') ctx.waitUntil(env.DB.batch([env.DB.prepare('UPDATE cards SET saves = saves + 1 WHERE id = ?').bind(row.id), bump(env, 'saves')]));
    return new Response(vcf, { headers: secure({ 'content-type': 'text/vcard; charset=utf-8', 'content-disposition': `attachment; filename="${slug}.vcf"`, 'cache-control': 'no-store' }) });
  }

  if (parts[1] === 'qr.svg') {
    const headers = { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'public, max-age=3600', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" };
    if (url.searchParams.get('download')) headers['content-disposition'] = `attachment; filename="${slug}-qr.svg"`;
    return new Response(qrSvg(`${url.origin}/${slug}`), { headers: secure(headers) });
  }

  return notFoundPage(request);
}

/* One hub for all open apps. Hibernating WebSockets: an idle connection costs nothing, and "ping" is answered without waking the object. */
export class Live extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(request) {
    const sockets = this.ctx.getWebSockets();
    if (new URL(request.url).pathname === '/poke') {
      let sent = 0;
      for (const ws of sockets) {
        try { ws.send('{"t":"changed"}'); sent++; } catch {}
      }
      return new Response(String(sent));
    }
    if (sockets.length >= 20000) return new Response('busy', { status: 503 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  webSocketMessage() {}

  webSocketClose(ws) { try { ws.close(1000, 'bye'); } catch {} }

  webSocketError(ws) { try { ws.close(1011, 'error'); } catch {} }
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const isApi = url.pathname === '/api' || url.pathname.startsWith('/api/');
    try {
      if (Math.random() < 0.02) {
        ctx.waitUntil(env.DB.batch([
          env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(now()),
          env.DB.prepare('DELETE FROM rate WHERE reset_at < ?').bind(now()),
        ]));
      }
      return isApi ? await handleApi(request, env, ctx, url) : await handlePublic(request, env, ctx, url);
    } catch (e) {
      if (e instanceof HttpError) {
        return isApi ? json({ error: e.code, ...(e.extra || {}) }, e.status) : new Response(e.code, { status: e.status, headers: secure() });
      }
      console.error('unhandled', url.pathname, e && e.stack ? e.stack : e);
      return isApi ? json({ error: 'server_error' }, 500) : new Response('Server error', { status: 500, headers: secure() });
    }
  },
};
