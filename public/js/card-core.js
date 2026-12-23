// Shared by the Worker (server rendering, validation) and the browser (live preview).
import { icon } from './icons.js';

export const THEMES = {
  emerald: ['#0A5C4C', '#14A085'],
  ocean: ['#0B3C7A', '#2E86DE'],
  midnight: ['#0F172A', '#3B4A63'],
  violet: ['#4C1D95', '#8B5CF6'],
  rose: ['#9F1239', '#F43F5E'],
  sunset: ['#B45309', '#F59E0B'],
  teal: ['#115E59', '#2DD4BF'],
  gold: ['#6B4E16', '#C9A24B'],
  graphite: ['#18181B', '#5B5B66'],
};

export const SOCIALS = {
  linkedin: { label: 'LinkedIn', base: 'https://www.linkedin.com/in/' },
  x: { label: 'X', base: 'https://x.com/' },
  instagram: { label: 'Instagram', base: 'https://www.instagram.com/' },
  snapchat: { label: 'Snapchat', base: 'https://www.snapchat.com/add/' },
  tiktok: { label: 'TikTok', base: 'https://www.tiktok.com/@' },
  youtube: { label: 'YouTube', base: 'https://www.youtube.com/@' },
  telegram: { label: 'Telegram', base: 'https://t.me/' },
  facebook: { label: 'Facebook', base: 'https://www.facebook.com/' },
  github: { label: 'GitHub', base: 'https://github.com/' },
};

export const PHONE_TYPES = ['mobile', 'work', 'home', 'fax'];
export const EMAIL_TYPES = ['work', 'personal'];
export const LIMITS = { phones: 6, emails: 4, links: 6 };

export const CARD_TEXT = {
  ar: {
    save: 'حفظ جهة الاتصال', exchange: 'تبادل جهات الاتصال', call: 'اتصال', whatsapp: 'واتساب', email: 'بريد', website: 'الموقع',
    mobile: 'جوال', work: 'عمل', home: 'منزل', fax: 'فاكس', personal: 'شخصي', address: 'العنوان', share: 'مشاركة', qr: 'رمز QR',
    lang: 'English', langCode: 'en', yourName: 'اسمك هنا', sendWa: 'مراسلة عبر واتساب',
    saveOther: 'Save contact in English', shareCard: 'مشاركة البطاقة', png: 'تنزيل البطاقة صورة', shareLink: 'مشاركة الرابط',
  },
  en: {
    save: 'Save contact', exchange: 'Exchange contact', call: 'Call', whatsapp: 'WhatsApp', email: 'Email', website: 'Website',
    mobile: 'Mobile', work: 'Work', home: 'Home', fax: 'Fax', personal: 'Personal', address: 'Address', share: 'Share', qr: 'QR code',
    lang: 'العربية', langCode: 'ar', yourName: 'Your name', sendWa: 'Message on WhatsApp',
    saveOther: 'حفظ جهة الاتصال بالعربية', shareCard: 'Share card', png: 'Download card as image', shareLink: 'Share link',
  },
};

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function safeUrl(u) {
  try {
    const x = new URL(String(u));
    return x.protocol === 'http:' || x.protocol === 'https:' ? x.href : '';
  } catch {
    return '';
  }
}

export function normUrl(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  return safeUrl(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : 'https://' + s);
}

export function socialUrl(key, val) {
  const s = String(val || '').trim();
  const def = SOCIALS[key];
  if (!s || !def) return '';
  if (/^https?:\/\//i.test(s)) return safeUrl(s);
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+\//i.test(s)) return safeUrl('https://' + s);
  const handle = s.replace(/^@+/, '');
  if (!/^[\w.\-]{1,100}$/.test(handle)) return '';
  return def.base + encodeURIComponent(handle);
}

export function telHref(v) {
  return 'tel:' + String(v).replace(/[^\d+]/g, '');
}

export function waHref(v) {
  return 'https://wa.me/' + String(v).replace(/\D/g, '').replace(/^00/, '');
}

export function emptyCard() {
  return {
    name: { ar: '', en: '' }, title: { ar: '', en: '' }, company: { ar: '', en: '' }, dept: { ar: '', en: '' },
    bio: { ar: '', en: '' }, address: { ar: '', en: '' }, map: '',
    phones: [], emails: [], links: [], socials: {},
    theme: 'emerald', defLang: 'ar', photo: '', logo: '',
  };
}

const CTRL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200B\u202A-\u202E\u2066-\u2069]/g;
const toLatinDigits = (s) => s.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
const text = (v, max) => (typeof v === 'string' ? v.replace(CTRL, '').replace(/\r\n?/g, '\n').trim().slice(0, max) : '');
const line = (v, max) => text(v, max * 2).replace(/\s+/g, ' ').trim().slice(0, max);
const bi = (o, max, fn = line) => ({ ar: fn(o && o.ar, max), en: fn(o && o.en, max) });

// Returns a clean card object containing only known fields. Never throws.
export function sanitizeCard(input) {
  const d = input && typeof input === 'object' ? input : {};
  const out = emptyCard();
  out.name = bi(d.name, 80);
  out.title = bi(d.title, 100);
  out.company = bi(d.company, 100);
  out.dept = bi(d.dept, 100);
  out.bio = bi(d.bio, 500, text);
  out.address = bi(d.address, 200);
  out.map = line(d.map, 500);
  out.phones = (Array.isArray(d.phones) ? d.phones : []).slice(0, 20)
    .map((p) => ({ v: toLatinDigits(line(p && p.v, 30)), type: PHONE_TYPES.includes(p && p.type) ? p.type : 'mobile', wa: !!(p && p.wa) }))
    .filter((p) => p.v);
  out.emails = (Array.isArray(d.emails) ? d.emails : []).slice(0, 20)
    .map((e) => ({ v: line(e && e.v, 120).toLowerCase(), type: EMAIL_TYPES.includes(e && e.type) ? e.type : 'work' }))
    .filter((e) => e.v);
  out.links = (Array.isArray(d.links) ? d.links : []).slice(0, 20)
    .map((l) => ({ v: line(l && l.v, 500), label: line(l && l.label, 40) }))
    .filter((l) => l.v);
  const soc = d.socials && typeof d.socials === 'object' ? d.socials : {};
  for (const k of Object.keys(SOCIALS)) {
    const v = line(soc[k], 200);
    if (v) out.socials[k] = v;
  }
  out.theme = Object.prototype.hasOwnProperty.call(THEMES, d.theme) ? d.theme : 'emerald';
  out.defLang = d.defLang === 'en' ? 'en' : 'ar';
  out.photo = /^\/img\/[a-f0-9]{32}$/.test(d.photo) ? d.photo : '';
  out.logo = /^\/img\/[a-f0-9]{32}$/.test(d.logo) ? d.logo : '';
  return out;
}

// Returns a list of { field, code } problems for an already sanitized card.
export function validateCard(d) {
  const errs = [];
  if (!d.name.ar && !d.name.en) errs.push({ field: 'name', code: 'name_required' });
  if (d.phones.length > LIMITS.phones) errs.push({ field: 'phones', code: 'too_many' });
  if (d.emails.length > LIMITS.emails) errs.push({ field: 'emails', code: 'too_many' });
  if (d.links.length > LIMITS.links) errs.push({ field: 'links', code: 'too_many' });
  d.phones.forEach((p, i) => {
    const digits = p.v.replace(/\D/g, '');
    if (!/^\+?[\d\s().-]+$/.test(p.v) || digits.length < 5 || digits.length > 15) errs.push({ field: 'phones.' + i, code: 'phone_invalid' });
  });
  d.emails.forEach((e, i) => {
    if (!/^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]{2,}$/.test(e.v)) errs.push({ field: 'emails.' + i, code: 'email_invalid' });
  });
  d.links.forEach((l, i) => {
    if (!normUrl(l.v)) errs.push({ field: 'links.' + i, code: 'url_invalid' });
  });
  if (d.map && !normUrl(d.map)) errs.push({ field: 'map', code: 'url_invalid' });
  for (const k of Object.keys(d.socials)) {
    if (!socialUrl(k, d.socials[k])) errs.push({ field: 'socials.' + k, code: 'social_invalid' });
  }
  return errs;
}

export function hasLang(d, lang) {
  return !!(d.name && d.name[lang]);
}

// Language-aware field with fallback to the other language.
export function tr(d, field, lang) {
  const o = d[field] || {};
  return o[lang] || o[lang === 'ar' ? 'en' : 'ar'] || '';
}

export function initials(name) {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '';
  const a = Array.from(parts[0])[0] || '';
  const b = parts.length > 1 ? Array.from(parts[parts.length - 1])[0] || '' : '';
  return /[\u0600-\u06FF]/.test(a) ? a : (a + b).toUpperCase();
}

export function prettyUrl(u) {
  try {
    const x = new URL(u);
    return (x.host.replace(/^www\./, '') + (x.pathname === '/' ? '' : x.pathname)).slice(0, 60);
  } catch {
    return u;
  }
}

// Renders the card as an HTML string. opts: { slug, preview }
export function renderCard(d, lang, opts = {}) {
  lang = lang === 'en' ? 'en' : 'ar';
  const T = CARD_TEXT[lang];
  const [c1, c2] = THEMES[d.theme] || THEMES.emerald;
  const base = opts.slug ? '/' + opts.slug : '';
  const name = tr(d, 'name', lang);
  const title = tr(d, 'title', lang);
  const company = tr(d, 'company', lang);
  const dept = tr(d, 'dept', lang);
  const bio = tr(d, 'bio', lang);
  const address = tr(d, 'address', lang);
  const both = hasLang(d, 'ar') && hasLang(d, 'en');
  const ext = ' target="_blank" rel="noopener noreferrer"';

  const tools = [];
  if (both || opts.preview) {
    tools.push(`<a class="bc-tool bc-tool-lang" data-act="lang" href="${base || '.'}?lang=${T.langCode}" hreflang="${T.langCode}">${icon('languages', 16)}<span>${T.lang}</span></a>`);
  }
  tools.push(`<button type="button" class="bc-tool" data-act="qr" aria-label="${T.qr}" title="${T.qr}">${icon('qr-code', 18)}</button>`);

  const avatar = d.photo
    ? `<img class="bc-avatar" src="${esc(d.photo)}" alt="${esc(name)}" width="112" height="112">`
    : `<div class="bc-avatar bc-avatar-txt" aria-hidden="true">${esc(initials(name)) || icon('contact', 40)}</div>`;

  const firstPhone = d.phones[0];
  const waPhone = d.phones.find((p) => p.wa);
  const firstEmail = d.emails[0];
  const firstLink = d.links.map((l) => normUrl(l.v)).find(Boolean);
  const quick = [];
  if (firstPhone) quick.push(`<a class="bc-q" href="${esc(telHref(firstPhone.v))}">${icon('phone', 20)}<span>${T.call}</span></a>`);
  if (waPhone) quick.push(`<a class="bc-q" href="${esc(waHref(waPhone.v))}"${ext}>${icon('whatsapp', 20)}<span>${T.whatsapp}</span></a>`);
  if (firstEmail) quick.push(`<a class="bc-q" href="mailto:${esc(firstEmail.v)}">${icon('mail', 20)}<span>${T.email}</span></a>`);
  if (firstLink) quick.push(`<a class="bc-q" href="${esc(firstLink)}"${ext}>${icon('globe', 20)}<span>${T.website}</span></a>`);

  const rows = [];
  const row = (ic, href, value, label, extra = '', attrs = '', ltr = false) =>
    `<li class="bc-row"><a class="bc-row-main" href="${esc(href)}"${attrs}><span class="bc-chip">${icon(ic, 18)}</span><span class="bc-row-txt"><span class="bc-row-val"${ltr ? ' dir="ltr"' : ''}>${esc(value)}</span><span class="bc-row-lbl">${esc(label)}</span></span></a>${extra}</li>`;
  for (const p of d.phones) {
    const wa = p.wa ? `<a class="bc-row-wa" href="${esc(waHref(p.v))}"${ext} aria-label="${T.sendWa}" title="${T.sendWa}">${icon('whatsapp', 18)}</a>` : '';
    rows.push(row('phone', telHref(p.v), p.v, T[p.type] || T.mobile, wa, '', true));
  }
  for (const e of d.emails) rows.push(row('mail', 'mailto:' + e.v, e.v, T.email + ' · ' + (T[e.type] || T.work), '', '', true));
  for (const l of d.links) {
    const u = normUrl(l.v);
    if (u) rows.push(row('globe', u, prettyUrl(u), l.label || T.website, '', ext, true));
  }
  if (address || d.map) {
    const mapUrl = normUrl(d.map) || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address);
    rows.push(row('map-pin', mapUrl, address || prettyUrl(mapUrl), T.address, '', ext, !address));
  }

  const socials = [];
  for (const k of Object.keys(SOCIALS)) {
    const u = socialUrl(k, d.socials && d.socials[k]);
    if (u) socials.push(`<a class="bc-soc" href="${esc(u)}"${ext} aria-label="${SOCIALS[k].label}" title="${SOCIALS[k].label}">${icon(k, 20)}</a>`);
  }

  const sub = [company, dept].filter(Boolean).map(esc).join(' <span class="bc-dot">·</span> ');

  return `<article class="bc" lang="${lang}" dir="${lang === 'ar' ? 'rtl' : 'ltr'}" style="--c1:${c1};--c2:${c2}">
<header class="bc-head">
<div class="bc-tools">${tools.join('')}</div>
${d.logo ? `<div class="bc-logo"><img src="${esc(d.logo)}" alt="${esc(company)}"></div>` : ''}
</header>
<div class="bc-body">
<div class="bc-id">${avatar}
<h1 class="bc-name${name ? '' : ' bc-ph'}">${esc(name) || T.yourName}</h1>
${title ? `<p class="bc-title">${esc(title)}</p>` : ''}
${sub ? `<p class="bc-org">${icon('building-2', 15)}<span>${sub}</span></p>` : ''}
</div>
${bio ? `<p class="bc-bio">${esc(bio).replace(/\n/g, '<br>')}</p>` : ''}
${quick.length ? `<nav class="bc-quick">${quick.join('')}</nav>` : ''}
${rows.length ? `<ul class="bc-list">${rows.join('')}</ul>` : ''}
${socials.length ? `<div class="bc-socials">${socials.join('')}</div>` : ''}
<div class="bc-cta">
<a class="bc-btn bc-btn-primary" data-act="save" href="${base}/vcard.vcf?lang=${lang}">${icon('user-plus', 19)}<span>${T.save}</span></a>
${both ? `<a class="bc-btn bc-btn-ghost" data-act="save" href="${base}/vcard.vcf?lang=${T.langCode}" lang="${T.langCode}" dir="${T.langCode === 'ar' ? 'rtl' : 'ltr'}">${icon('user-plus', 19)}<span>${T.saveOther}</span></a>` : ''}
<button type="button" class="bc-btn bc-btn-ghost" data-act="share-card">${icon('share-2', 19)}<span>${T.shareCard}</span></button>
<button type="button" class="bc-btn bc-btn-ghost" data-act="png">${icon('image', 19)}<span>${T.png}</span></button>
<button type="button" class="bc-btn bc-btn-ghost" data-act="share">${icon('link', 19)}<span>${T.shareLink}</span></button>
<button type="button" class="bc-btn bc-btn-ghost" data-act="exchange">${icon('contact', 19)}<span>${T.exchange}</span></button>
</div>
<p class="bc-msg" role="status"></p>
</div>
</div>
</article>`;
}
