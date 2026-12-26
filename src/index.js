import { DurableObject } from 'cloudflare:workers';
import qrcode from 'qrcode-generator';
import { sanitizeCard, validateCard, renderCard, emptyCard, hasLang, tr, esc, normUrl, socialUrl, THEMES, SOCIALS } from '../public/js/card-core.js';
import { buildVCard } from './vcard.js';

const SESSION_DAYS = 30;
const MAX_CARDS = 10;
const MAX_CONTACTS = 1000;
const MAX_IMAGE_BYTES = 400 * 1024;
const PBKDF2_ITER = 100000;
const RESERVED = new Set(['app', 'api', 'img', 'css', 'js', 'login', 'signup', 'logout', 'admin', 'card', 'cards', 'assets', 'static', 'www', 'about', 'help', 'support', 'pricing', 'terms', 'privacy', 'delete-account', 'contact', 'contacts', 'index', 'home', 'dashboard', 'settings', 'new', 'edit', 'null', 'undefined', 'bcard', 'vcard', 'qr', 'root', 'test', 'demo']);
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

/* ------------------------------ push notifications ------------------------------ */
// The Worker talks to Apple (APNs) and Firebase (FCM) directly. Without the secrets nothing is sent and the rest works.
// Secrets: APNS_KEY (.p8 text), APNS_KEY_ID, APNS_TEAM_ID; FCM_SERVICE_ACCOUNT (service-account JSON, raw or base64).
const APNS_TOPIC = 'ai.alshaye.bcard';
const PUSH_TTL = 3 * 86400;
const pushReady = (env) => ({ ios: !!(env.APNS_KEY && env.APNS_KEY_ID && env.APNS_TEAM_ID), android: !!env.FCM_SERVICE_ACCOUNT });
const b64url = (data) => btoa(typeof data === 'string' ? data : String.fromCharCode(...new Uint8Array(data))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const pemBytes = (pem) => Uint8Array.from(atob(pem.replace(/-----(BEGIN|END) PRIVATE KEY-----|\s/g, '')), (c) => c.charCodeAt(0));

let apnsAuth = { at: 0, token: '' };
async function apnsToken(env) {
  if (apnsAuth.token && Date.now() - apnsAuth.at < 40 * 60000) return apnsAuth.token; // Apple accepts a token for an hour
  const key = await crypto.subtle.importKey('pkcs8', pemBytes(env.APNS_KEY), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const unsigned = `${b64url(JSON.stringify({ alg: 'ES256', kid: env.APNS_KEY_ID }))}.${b64url(JSON.stringify({ iss: env.APNS_TEAM_ID, iat: Math.floor(Date.now() / 1000) }))}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, new TextEncoder().encode(unsigned));
  apnsAuth = { at: Date.now(), token: `${unsigned}.${b64url(signature)}` };
  return apnsAuth.token;
}

/* Each sender returns 'sent', 'gone' (the token is dead and is removed) or 'failed'. */
async function apnsSend(env, row, note) {
  const host = env.APNS_URL || (row.sandbox ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com');
  try {
    const response = await fetch(`${host}/3/device/${row.token}`, {
      method: 'POST',
      headers: {
        authorization: `bearer ${await apnsToken(env)}`, 'apns-topic': env.APNS_BUNDLE_ID || APNS_TOPIC, 'apns-push-type': 'alert', 'apns-priority': '10',
        'apns-expiration': String(Math.floor(Date.now() / 1000) + PUSH_TTL), 'apns-collapse-id': note.id,
      },
      body: JSON.stringify({ aps: { alert: { title: note.title, body: note.body }, sound: 'default' }, mid: note.id, link: note.link }),
    });
    if (response.ok) return 'sent';
    const reason = (await response.json().catch(() => ({}))).reason || '';
    if (response.status === 410 || reason === 'BadDeviceToken' || reason === 'Unregistered' || reason === 'DeviceTokenNotForTopic') return 'gone';
    if (reason === 'ExpiredProviderToken' || reason === 'InvalidProviderToken') apnsAuth = { at: 0, token: '' };
    console.error('apns', response.status, reason);
    return 'failed';
  } catch (e) {
    console.error('apns', e && e.message);
    return 'failed';
  }
}

let fcmAuth = { at: 0, token: '', project: '' };
let fcmPending = null;
/* Sends run in parallel: they share one request for the access token. */
function fcmAccess(env) {
  if (fcmAuth.token && Date.now() - fcmAuth.at < 45 * 60000) return Promise.resolve(fcmAuth); // Google accepts a token for an hour
  if (!fcmPending) fcmPending = fcmLogin(env).finally(() => { fcmPending = null; });
  return fcmPending;
}
async function fcmLogin(env) {
  const raw = env.FCM_SERVICE_ACCOUNT.trim();
  const account = JSON.parse(raw.startsWith('{') ? raw : new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))));
  const key = await crypto.subtle.importKey('pkcs8', pemBytes(account.private_key), { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign']);
  const t = Math.floor(Date.now() / 1000);
  const claims = { iss: account.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: 'https://oauth2.googleapis.com/token', iat: t, exp: t + 3600 };
  const unsigned = `${b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64url(JSON.stringify(claims))}`;
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const response = await fetch(env.FCM_URL ? `${env.FCM_URL}/token` : 'https://oauth2.googleapis.com/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${b64url(signature)}` }),
  });
  const token = (await response.json()).access_token;
  if (!token) throw new Error('no access token');
  fcmAuth = { at: Date.now(), token, project: account.project_id };
  return fcmAuth;
}

async function fcmSend(env, row, note) {
  try {
    const auth = await fcmAccess(env);
    const response = await fetch(`${env.FCM_URL || 'https://fcm.googleapis.com'}/v1/projects/${auth.project}/messages:send`, {
      method: 'POST',
      headers: { authorization: `Bearer ${auth.token}`, 'content-type': 'application/json' },
      // a notification payload: Android shows it itself while the app is closed. Data values are strings only.
      body: JSON.stringify({ message: { token: row.token, notification: { title: note.title, body: note.body }, data: { mid: note.id, link: note.link },
        android: { priority: 'HIGH', ttl: PUSH_TTL + 's', collapse_key: note.id, notification: { channel_id: 'messages', tag: note.id } } } }),
    });
    if (response.ok) return 'sent';
    const status = ((await response.json().catch(() => ({}))).error || {}).status || '';
    if (response.status === 404 || status === 'UNREGISTERED' || status === 'NOT_FOUND') return 'gone';
    if (response.status === 401) fcmAuth = { at: 0, token: '', project: '' };
    console.error('fcm', response.status, status);
    return 'failed';
  } catch (e) {
    console.error('fcm', e && e.message);
    return 'failed';
  }
}

/* One batch of a notification job: the next tokens after `cursor`. Small batches keep each run inside the platform's
   limits on outgoing requests; the Live object calls this again until `done`. */
const PUSH_BATCH = 30;
async function pushBatch(env, id, cursor) {
  const m = await env.DB.prepare('SELECT * FROM messages WHERE id = ?').bind(id).first();
  if (!m || !m.active) return { done: true, cursor };
  const ready = pushReady(env);
  const platforms = ['ios', 'android'].filter((p) => (m.platform === 'all' || m.platform === p) && ready[p]);
  if (!platforms.length) return { done: true, cursor };
  const rows = (await env.DB.prepare(`SELECT rowid AS rid, device, platform, token, sandbox, lang FROM push_tokens WHERE rowid > ? AND platform IN (${platforms.map(() => '?').join(',')}) ORDER BY rowid LIMIT ?`)
    .bind(cursor, ...platforms, PUSH_BATCH).all()).results;
  if (!rows.length) return { done: true, cursor };
  const pick = (ar, en, lang) => (lang === 'en' ? en || ar : ar || en);
  const results = await Promise.all(rows.map((row) => {
    const note = { id: m.id, title: pick(m.title_ar, m.title_en, row.lang), body: pick(m.body_ar, m.body_en, row.lang), link: m.link };
    return row.platform === 'ios' ? apnsSend(env, row, note) : fcmSend(env, row, note);
  }));
  const sent = results.filter((r) => r === 'sent').length;
  const gone = rows.filter((_, i) => results[i] === 'gone');
  const stmts = [env.DB.prepare('UPDATE messages SET push_sent = push_sent + ?, push_failed = push_failed + ? WHERE id = ?').bind(sent, rows.length - sent, id)];
  for (const row of gone) stmts.push(env.DB.prepare('DELETE FROM push_tokens WHERE device = ? AND token = ?').bind(row.device, row.token));
  await env.DB.batch(stmts);
  return { done: rows.length < PUSH_BATCH, cursor: rows[rows.length - 1].rid };
}

const pushWanted = (env, platform) => { const ready = pushReady(env); return ['ios', 'android'].some((p) => (platform === 'all' || platform === p) && ready[p]); };

/* The claim is atomic: a message is sent as a notification once, whoever asks. */
async function claimPush(env, id, t) {
  const claim = await env.DB.prepare('UPDATE messages SET pushed_at = ?, push_sent = 0, push_failed = 0 WHERE id = ? AND pushed_at = 0').bind(t, id).run();
  return !!claim.meta.changes;
}

/* Claims the message and queues its job at the hub. False if it was already sent. */
async function startPush(env, id, t) {
  if (!(await claimPush(env, id, t))) return false;
  try {
    const queued = await liveHub(env).fetch('https://live/push', { method: 'POST', body: JSON.stringify({ id }) });
    if (!queued.ok) throw new Error('hub ' + queued.status);
  } catch (e) {
    // nothing was sent: release the claim so it can be sent again
    await env.DB.prepare('UPDATE messages SET pushed_at = 0 WHERE id = ?').bind(id).run();
    throw e;
  }
  return true;
}

/* Scheduled messages whose time has come and that were not sent yet. Only scheduled ones: a message without a start
   time is sent when it is published, never later by itself. */
async function duePushes(env, t) {
  const rows = (await env.DB.prepare('SELECT id, platform FROM messages WHERE active = 1 AND pushed_at = 0 AND starts_at > 0 AND starts_at <= ? AND (ends_at = 0 OR ends_at > ?) LIMIT 20').bind(t, t).all()).results;
  return rows.filter((m) => pushWanted(env, m.platform));
}

/* Asks the hub to wake at the next scheduled message. */
function planPush(env, ctx) {
  ctx.waitUntil(liveHub(env).fetch('https://live/plan', { method: 'POST' }).catch((e) => console.error('plan', e && e.message)));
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

  /* Public: an app that opted in to notifications registers its push token; an empty token removes it. */
  if (route === 'POST /app/push') {
    const b = await readJson(request, 8192);
    const device = typeof b.d === 'string' && /^[A-Za-z0-9-]{16,40}$/.test(b.d) ? b.d : '';
    const platform = b.p === 'ios' || b.p === 'android' ? b.p : '';
    const token = typeof b.token === 'string' ? b.token : '';
    if (!device || !platform) throw new HttpError(400, 'bad_request');
    if (!(await allow(env, 'pt:' + clientIp(request), 60, 3600))) throw new HttpError(429, 'rate_limited');
    if (!token) {
      await env.DB.prepare('DELETE FROM push_tokens WHERE device = ?').bind(device).run();
      return json({ ok: true });
    }
    if (!(platform === 'ios' ? /^[0-9a-f]{64,200}$/.test(token) : /^[A-Za-z0-9_:.-]{32,600}$/.test(token))) throw new HttpError(400, 'bad_request');
    await env.DB.batch([
      // a token belongs to one install: a reinstalled app gets a new device id but may keep its token
      env.DB.prepare('DELETE FROM push_tokens WHERE token = ? AND device <> ?').bind(token, device),
      env.DB.prepare('INSERT INTO push_tokens (device, platform, token, sandbox, lang, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(device) DO UPDATE SET platform = excluded.platform, token = excluded.token, sandbox = excluded.sandbox, lang = excluded.lang, updated_at = excluded.updated_at')
        .bind(device, platform, token, b.sandbox ? 1 : 0, b.lang === 'en' ? 'en' : 'ar', now()),
    ]);
    return json({ ok: true });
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
      const [s, msgs, devices, tokens] = await Promise.all([
        appSettings(env),
        env.DB.prepare("SELECT m.*, (SELECT COALESCE(SUM(n), 0) FROM stats WHERE metric = 'msg_seen' AND k = m.id) AS seen, (SELECT COALESCE(SUM(n), 0) FROM stats WHERE metric = 'msg_click' AND k = m.id) AS clicks FROM messages m ORDER BY m.created_at DESC LIMIT 100").all(),
        env.DB.prepare('SELECT platform, COUNT(*) AS n, MAX(build) AS maxBuild, MIN(build) AS minBuild FROM devices GROUP BY platform').all(),
        env.DB.prepare('SELECT platform, COUNT(*) AS n FROM push_tokens GROUP BY platform').all(),
      ]);
      const ready = pushReady(env);
      const count = (p) => (tokens.results.find((r) => r.platform === p) || { n: 0 }).n;
      return json({
        settings: s, origin: url.origin, now: now(), devices: devices.results,
        push: { ios: { ready: ready.ios, devices: count('ios') }, android: { ready: ready.android, devices: count('android') } },
        messages: msgs.results.map((m) => ({ ...messageOut(m), platform: m.platform, startsAt: m.starts_at, endsAt: m.ends_at, active: !!m.active, createdAt: m.created_at, seen: m.seen, clicks: m.clicks, pushedAt: m.pushed_at, pushSent: m.push_sent, pushFailed: m.push_failed })),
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

      /* Sends a message as a push notification, once. Editing or saving a message never sends one. */
      if (route === 'POST /admin/push') {
        const id = typeof b.id === 'string' && /^[a-f0-9-]{36}$/.test(b.id) ? b.id : '';
        const m = id ? await env.DB.prepare('SELECT * FROM messages WHERE id = ?').bind(id).first() : null;
        if (!m) throw new HttpError(404, 'not_found');
        const t = now();
        if (!m.active || m.starts_at > t || (m.ends_at && m.ends_at <= t)) throw new HttpError(409, 'push_not_live');
        const ready = pushReady(env);
        const wants = (p) => (m.platform === 'all' || m.platform === p) && ready[p];
        if (!wants('ios') && !wants('android')) throw new HttpError(409, 'push_unconfigured');
        if (!(await startPush(env, id, t))) throw new HttpError(409, 'push_done');
        return json({ ok: true });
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
          planPush(env, ctx);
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
          planPush(env, ctx);
          return json({ ok: true, id });
        }
        const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM messages').first();
        if (total.n >= 100) throw new HttpError(409, 'message_limit');
        const newId = crypto.randomUUID();
        await env.DB.prepare('INSERT INTO messages (id, title_ar, title_en, body_ar, body_en, link, platform, starts_at, ends_at, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
          .bind(newId, m.titleAr, m.titleEn, m.bodyAr, m.bodyEn, m.link, m.platform, m.startsAt, m.endsAt, m.active, now()).run();
        nudge(env, ctx);
        // A message is one thing: it shows inside the app and reaches closed apps as a notification, once.
        // Live now: sent at once. Scheduled: the hub sends it when its time comes.
        let pushed = false;
        const t = now();
        if (m.active && m.startsAt <= t && (!m.endsAt || m.endsAt > t) && pushWanted(env, m.platform)) {
          try { pushed = await startPush(env, newId, t); } catch (e) { console.error('push', e && e.message); }
        }
        planPush(env, ctx);
        return json({ ok: true, id: newId, pushed }, 201);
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
    // سفاري على الآيفون يعرض بطاقة «جهة اتصال جديدة» فقط إذا جاء الملف inline؛ مع attachment ينزّله إلى الملفات ولا يحفظه.
    const apple = /iPhone|iPad|iPod/.test(request.headers.get('user-agent') || '');
    return new Response(vcf, { headers: secure({ 'content-type': 'text/vcard; charset=utf-8', 'content-disposition': `${apple ? 'inline' : 'attachment'}; filename="${slug}.vcf"`, 'cache-control': 'no-store' }) });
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
    if (new URL(request.url).pathname === '/push') {
      const { id } = await request.json();
      await this.ctx.storage.put('job:' + id, 0);
      await this.ctx.storage.setAlarm(Date.now());
      return new Response('queued');
    }
    if (new URL(request.url).pathname === '/plan') {
      await this.plan();
      return new Response('planned');
    }
    if (sockets.length >= 20000) return new Response('busy', { status: 503 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  /* Notification jobs: one small batch per run, then the alarm is set again until every job is finished. */
  /* Sets the alarm: at once while work is waiting, otherwise at the start of the next scheduled message. */
  async plan() {
    const t = now();
    const waiting = (await this.ctx.storage.list({ prefix: 'job:', limit: 1 })).size || (await duePushes(this.env, t)).length;
    if (waiting) return this.ctx.storage.setAlarm(Date.now() + 250);
    const next = await this.env.DB.prepare('SELECT MIN(starts_at) AS s FROM messages WHERE active = 1 AND pushed_at = 0 AND starts_at > ?').bind(t).first();
    if (next && next.s) await this.ctx.storage.setAlarm(next.s * 1000 + 500);
    else await this.ctx.storage.deleteAlarm();
  }

  async alarm() {
    try {
      const t = now();
      for (const m of await duePushes(this.env, t)) {
        if (await claimPush(this.env, m.id, t)) await this.ctx.storage.put('job:' + m.id, 0);
      }
    } catch (e) {
      console.error('due', e && e.message);
    }
    const jobs = await this.ctx.storage.list({ prefix: 'job:', limit: 1 });
    for (const [key, cursor] of jobs) {
      let next = { done: true, cursor };
      try {
        next = await pushBatch(this.env, key.slice(4), cursor);
      } catch (e) {
        console.error('push', e && e.message); // a broken job is dropped, not retried forever
      }
      if (next.done) await this.ctx.storage.delete(key);
      else await this.ctx.storage.put(key, next.cursor);
    }
    await this.plan();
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
