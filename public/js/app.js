import { t, getLang, setLang, applyI18n, onLang } from './i18n.js';
import { renderCard, sanitizeCard, validateCard, esc, THEMES, SOCIALS, PHONE_TYPES, EMAIL_TYPES, LIMITS, initials, tr } from './card-core.js';
import { icon } from './icons.js';
import { adminTabs, isAdminPage, renderAdminPage } from './admin.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = $('#root');
const dlg = $('#dlg');
const toastEl = $('#toast');
const fileInput = $('#file');
const state = { user: null, cards: null, max: 10, ed: null, view: '' };
const HOST = location.host;

/* ------------------------------- helpers -------------------------------- */

class ApiError extends Error {
  constructor(code, status, data) { super(code); this.code = code; this.status = status; this.data = data || {}; }
}

async function api(method, path, body) {
  let r;
  try {
    r = await fetch('/api' + path, { method, headers: body !== undefined ? { 'content-type': 'application/json' } : {}, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  } catch {
    throw new ApiError('network', 0);
  }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    if (r.status === 401 && state.user) { state.user = null; state.cards = null; state.ed = null; location.hash = '#login'; }
    throw new ApiError(j.error || 'server_error', r.status, j);
  }
  return j;
}

const errText = (e) => {
  const key = 'e.' + (e && e.code ? e.code : 'server_error');
  const s = t(key);
  return s === key ? t('e.server_error') : s;
};

let toastTimer;
function toast(msg, isErr = false) {
  toastEl.textContent = msg;
  toastEl.className = 'toast show' + (isErr ? ' err' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.className = 'toast'; }, isErr ? 4200 : 2600);
}

function openDialog(html) {
  dlg.innerHTML = `<button type="button" class="dlg-x" data-a="dlg-close" aria-label="${esc(t('common.close'))}">&times;</button>` + html;
  if (!dlg.open) dlg.showModal();
}

function confirmDialog({ title, body, ok, danger = false, password = false }) {
  return new Promise((resolve) => {
    openDialog(`<h2>${esc(title)}</h2><p>${esc(body)}</p>
      ${password ? `<div class="field" style="margin-top:14px"><input class="input" type="password" id="dlg-pass" autocomplete="current-password" placeholder="${esc(t('set.confirmPass'))}" aria-label="${esc(t('set.confirmPass'))}"></div>` : ''}
      <div class="dlg-actions"><button type="button" class="btn btn-ghost" data-a="dlg-close">${esc(t('common.cancel'))}</button><button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="dlg-ok">${esc(ok)}</button></div>`);
    let done = false;
    const finish = (v) => { if (done) return; done = true; dlg.removeEventListener('close', onClose); if (dlg.open) dlg.close(); resolve(v); };
    const onClose = () => finish(false);
    dlg.addEventListener('close', onClose);
    $('#dlg-ok').addEventListener('click', () => finish(password ? $('#dlg-pass').value || false : true));
    if (password) $('#dlg-pass').focus();
  });
}

function download(filename, blob) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    (dlg.open ? dlg : document.body).appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* nothing else to try */ }
    ta.remove();
  }
}

const fmtDate = (ts) => new Date(ts * 1000).toLocaleDateString(getLang() === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { year: 'numeric', month: 'short', day: 'numeric' });
const cardUrl = (slug) => `${location.origin}/${slug}`;
const themeStyle = (name) => { const [c1, c2] = THEMES[name] || THEMES.emerald; return `--c1:${c1};--c2:${c2}`; };
const logoHtml = '<a class="logo" href="/" aria-label="bcard"><span class="logo-mark"></span><span><b>b</b>card</span></a>';
const langBtn = () => `<button type="button" class="nav-link" data-a="lang">${icon('languages', 17)}<span>${esc(t('nav.lang'))}</span></button>`;

/* --------------------------------- auth --------------------------------- */

const DEMO = sanitizeCard({
  name: { ar: 'شايع الشايع', en: 'Shaye Alshaye' }, title: { ar: 'مستشار ذكاء اصطناعي', en: 'AI Consultant' },
   phones: [{ v: '+966 50 000 0000', type: 'mobile', wa: true }],
  emails: [{ v: 'hello@alshaye.ai', type: 'work' }], links: [{ v: 'alshaye.ai' }], theme: 'emerald',
});

function renderAuth(mode) {
  state.view = 'auth:' + mode;
  document.body.classList.remove('has-tabbar');
  const signup = mode === 'signup';
  root.innerHTML = `<div class="auth">
    <div class="auth-form">
      <div class="auth-top">${logoHtml}${langBtn()}</div>
      <div class="auth-box">
        <h1>${esc(t(signup ? 'auth.signupT' : 'auth.loginT'))}</h1>
        <p>${esc(t(signup ? 'auth.signupS' : 'auth.loginS'))}</p>
        <form id="auth-form" novalidate>
          ${signup ? `<label class="field"><span class="label">${esc(t('auth.name'))}</span><input class="input" name="name" autocomplete="name" maxlength="80" required></label>` : ''}
          <label class="field"><span class="label">${esc(t('auth.email'))}</span><input class="input" name="email" type="email" dir="ltr" autocomplete="email" inputmode="email" maxlength="120" required></label>
          <div class="field"><label class="label" for="auth-pass">${esc(t('auth.password'))}${signup ? ` <small>${esc(t('auth.passHint'))}</small>` : ''}</label>
            <div class="pass-wrap"><input class="input" id="auth-pass" name="password" type="password" dir="ltr" autocomplete="${signup ? 'new-password' : 'current-password'}" maxlength="200" required>
            <button type="button" class="pass-toggle" data-a="pass-toggle">${esc(t('auth.show'))}</button></div></div>
          <div class="form-err" id="auth-err" role="alert" hidden></div>
          <button class="btn btn-primary btn-lg" type="submit">${esc(t(signup ? 'auth.signup' : 'auth.login'))}</button>
        </form>
        <p class="auth-alt">${esc(t(signup ? 'auth.toLogin' : 'auth.toSignup'))} <a href="#${signup ? 'login' : 'signup'}">${esc(t(signup ? 'auth.toLoginL' : 'auth.toSignupL'))}</a></p>
      </div>
    </div>
    <div class="auth-side" aria-hidden="true"><p>${esc(t('auth.side'))}</p><div class="phone"><div class="phone-screen">${renderCard(DEMO, getLang(), { preview: true })}</div></div></div>
  </div>`;
  const form = $('#auth-form');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(form).entries());
    const err = $('#auth-err');
    const show = (code) => { err.textContent = errText({ code }); err.hidden = false; };
    err.hidden = true;
    if (signup && String(v.name).trim().length < 2) return show('name_invalid');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v.email).trim())) return show('email_invalid');
    if (signup && v.password.length < 8) return show('password_short');
    if (!signup && !v.password) return show('bad_credentials');
    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    try {
      const res = await api('POST', signup ? '/auth/signup' : '/auth/login', { ...v, lang: getLang() });
      state.user = res.user;
      state.cards = null;
      if (signup && res.card) {
        location.hash = '#edit/' + res.card.id;
        toast(t('auth.welcome'));
      } else {
        if (res.user.lang !== getLang()) setLang(res.user.lang);
        location.hash = '#cards';
      }
    } catch (ex) {
      show(ex.code);
      btn.disabled = false;
    }
  });
  (signup ? form.elements.name : form.elements.email).focus();
}

/* --------------------------------- shell -------------------------------- */

function shell(active, inner, extraBar = '') {
  document.body.classList.add('has-tabbar');
  const link = (id, ic, key) => `<a class="nav-link${active === id ? ' on' : ''}" href="#${id}">${icon(ic, 18)}<span>${esc(t(key))}</span></a>`;
  root.innerHTML = `<header class="nav solid"><div class="wrap nav-in">${logoHtml}
      <nav class="nav-links app-links">${link('cards', 'contact', 'app.cards')}${link('settings', 'settings', 'app.settings')}${state.user && state.user.isAdmin ? link('admin', 'sparkles', 'ad.nav') : ''}</nav>
      <span class="nav-sp"></span>${langBtn()}
      <button type="button" class="nav-link" data-a="logout" title="${esc(t('app.logout'))}">${icon('log-out', 18)}<span class="hide-sm">${esc(t('app.logout'))}</span></button>
    </div></header>${extraBar}<main class="wrap page">${inner}</main>`;
}

const loadingHtml = () => `<div class="loading"><div class="spinner"></div>${esc(t('common.loading'))}</div>`;

async function loadCards(force = false) {
  if (!state.cards || force) {
    const res = await api('GET', '/cards');
    state.cards = res.cards;
    state.max = res.max;
  }
  return state.cards;
}

/* --------------------------------- cards -------------------------------- */

async function renderCards() {
  state.view = 'cards';
  shell('cards', loadingHtml());
  let cards;
  try { cards = await loadCards(true); } catch (e) { return toast(errText(e), true); }
  if (state.view !== 'cards') return;
  const lang = getLang();
  const tiles = cards.map((c) => {
    const d = c.data;
    const name = tr(d, 'name', lang) || t('cards.untitled');
    const sub = [tr(d, 'title', lang), tr(d, 'company', lang)].filter(Boolean).join(' · ');
    const av = d.photo ? `<img class="tile-av" src="${esc(d.photo)}" alt="">` : `<div class="tile-av">${esc(initials(tr(d, 'name', lang))) || icon('contact', 26)}</div>`;
    return `<article class="tile" style="${themeStyle(d.theme)}">
      <div class="tile-head"></div>${av}
      <div class="tile-body">
        <h2 class="tile-name">${esc(name)}</h2><div class="tile-sub">${esc(sub)}</div>
        <a class="tile-link" href="/${esc(c.slug)}" target="_blank" rel="noopener">${icon('link', 14)}<span>${esc(HOST)}/${esc(c.slug)}</span></a>
        <div class="tile-stats"><div class="stat"><b>${c.views}</b><span>${esc(t('cards.views'))}</span></div><div class="stat"><b>${c.saves}</b><span>${esc(t('cards.saves'))}</span></div></div>
      </div>
      <div class="tile-actions">
        <a class="btn btn-primary btn-sm" href="#edit/${esc(c.id)}">${icon('pencil', 15)}<span>${esc(t('cards.edit'))}</span></a>
        <button type="button" class="btn btn-ghost btn-sm" data-a="share" data-id="${esc(c.id)}">${icon('qr-code', 15)}<span>${esc(t('cards.share'))}</span></button>
        <a class="btn btn-ghost btn-sm btn-icon" href="/${esc(c.slug)}" target="_blank" rel="noopener" title="${esc(t('cards.view'))}" aria-label="${esc(t('cards.view'))}">${icon('external-link', 16)}</a>
        <button type="button" class="btn btn-ghost btn-sm btn-icon" data-a="card-del" data-id="${esc(c.id)}" title="${esc(t('cards.delete'))}" aria-label="${esc(t('cards.delete'))}">${icon('trash-2', 16)}</button>
      </div></article>`;
  }).join('');
  const add = cards.length < state.max ? `<button type="button" class="tile tile-new" data-a="card-new"><span class="plus">${icon('plus', 26)}</span><span>${esc(t('cards.new'))}</span></button>` : '';
  shell('cards', `<div class="page-head"><div><h1>${esc(t('cards.title'))}</h1><p>${esc(t('cards.sub'))}</p></div>
    ${cards.length < state.max ? `<button type="button" class="btn btn-primary" data-a="card-new">${icon('plus', 18)}<span>${esc(t('cards.new'))}</span></button>` : ''}</div>
    <div class="tiles">${tiles}${add}</div>`);
}

function shareDialog(card) {
  const url = cardUrl(card.slug);
  openDialog(`<h2>${esc(t('share.title'))}</h2>
    <img class="share-qr" src="/${esc(card.slug)}/qr.svg" alt="QR" width="220" height="220">
    <div class="share-link">${esc(HOST)}/${esc(card.slug)}</div>
    <div class="share-grid">
      <button type="button" class="btn btn-primary wide" data-a="copy" data-v="${esc(url)}">${icon('copy', 17)}<span>${esc(t('share.copy'))}</span></button>
      <button type="button" class="btn btn-ghost" data-a="qr-png" data-slug="${esc(card.slug)}">${icon('download', 17)}<span>${esc(t('share.png'))}</span></button>
      <a class="btn btn-ghost" href="/${esc(card.slug)}/qr.svg?download=1" download="${esc(card.slug)}-qr.svg">${icon('download', 17)}<span>${esc(t('share.svg'))}</span></a>
      <a class="btn btn-ghost wide" href="/${esc(card.slug)}" target="_blank" rel="noopener">${icon('external-link', 17)}<span>${esc(t('share.open'))}</span></a>
    </div>`);
}

async function qrPng(slug) {
  const svg = await (await fetch(`/${slug}/qr.svg`)).text();
  const img = new Image();
  const src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = src; });
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, 1024, 1024);
  ctx.drawImage(img, 0, 0, 1024, 1024);
  URL.revokeObjectURL(src);
  c.toBlob((b) => download(`${slug}-qr.png`, b), 'image/png');
}

/* -------------------------------- editor -------------------------------- */

const ed = () => state.ed;

function setPath(obj, path, val) {
  const ks = path.split('.');
  let o = obj;
  for (let i = 0; i < ks.length - 1; i++) { o = o[ks[i]]; if (o == null) return; }
  o[ks[ks.length - 1]] = val;
}

function markDirty(v = true) {
  if (!ed()) return;
  ed().dirty = v;
  const s = $('#ed-status');
  if (s) { s.className = 'ed-status' + (v ? ' dirty' : ''); s.lastElementChild.textContent = t(v ? 'ed.dirty' : 'ed.clean'); }
}

function updatePreview() {
  const p = $('#preview');
  if (!p || !ed()) return;
  const top = p.scrollTop;
  p.innerHTML = renderCard(sanitizeCard(ed().data), ed().lang, { slug: ed().slug, preview: true });
  p.scrollTop = top;
  $$('#prev-lang button').forEach((b) => b.classList.toggle('on', b.dataset.v === ed().lang));
}

const opt = (v, label, cur) => `<option value="${v}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;

function repRows(list) {
  const d = ed().data;
  const del = (i) => `<button type="button" class="rep-del" data-a="rep-del" data-list="${list}" data-i="${i}" aria-label="${esc(t('ed.remove'))}" title="${esc(t('ed.remove'))}">${icon('trash-2', 17)}</button>`;
  if (list === 'phones') {
    return d.phones.map((p, i) => `<div class="rep-row rep-phone">
      <select class="select" data-f="phones.${i}.type" aria-label="type">${PHONE_TYPES.map((x) => opt(x, t('t.' + x), p.type)).join('')}</select>
      <input class="input" type="tel" dir="ltr" inputmode="tel" maxlength="30" data-f="phones.${i}.v" value="${esc(p.v)}" placeholder="${esc(t('ed.phonePh'))}" aria-label="${esc(t('ed.sPhones'))} ${i + 1}">
      <label class="chk"><input type="checkbox" data-f="phones.${i}.wa"${p.wa ? ' checked' : ''}>${esc(t('ed.wa'))}</label>${del(i)}</div>`).join('');
  }
  if (list === 'emails') {
    return d.emails.map((e, i) => `<div class="rep-row rep-email">
      <select class="select" data-f="emails.${i}.type" aria-label="type">${EMAIL_TYPES.map((x) => opt(x, t('t.' + x), e.type)).join('')}</select>
      <input class="input" type="email" dir="ltr" inputmode="email" maxlength="120" data-f="emails.${i}.v" value="${esc(e.v)}" placeholder="name@company.com" aria-label="${esc(t('ed.sEmails'))} ${i + 1}">${del(i)}</div>`).join('');
  }
  return d.links.map((l, i) => `<div class="rep-row rep-link">
      <input class="input" type="url" dir="ltr" inputmode="url" maxlength="500" data-f="links.${i}.v" value="${esc(l.v)}" placeholder="www.example.com" aria-label="${esc(t('ed.sLinks'))} ${i + 1}">
      <input class="input lbl" maxlength="40" data-f="links.${i}.label" value="${esc(l.label)}" placeholder="${esc(t('ed.linkLabel'))}" aria-label="${esc(t('ed.linkLabel'))}">${del(i)}</div>`).join('');
}

function uploadsHtml() {
  const d = ed().data;
  const box = (kind, label, ic) => {
    const has = !!d[kind];
    return `<div class="up"><div class="up-thumb${kind === 'logo' ? ' sq' : ''}">${has ? `<img src="${esc(d[kind])}" alt="">` : icon(ic, 26)}</div>
      <div class="up-info"><b>${esc(label)}</b><span class="hint">${esc(t('ed.' + kind + 'Hint'))}</span><div class="up-actions">
        <button type="button" class="btn btn-ghost btn-sm" data-a="upload" data-kind="${kind}">${icon('camera', 15)}<span>${esc(t(has ? 'ed.change' : 'ed.upload'))}</span></button>
        ${has ? `<button type="button" class="btn btn-text btn-sm" data-a="img-remove" data-kind="${kind}">${esc(t('ed.remove'))}</button>` : ''}
      </div></div></div>`;
  };
  return box('photo', t('ed.photo'), 'contact') + box('logo', t('ed.logo'), 'building-2');
}

function renderEditor() {
  state.view = 'edit';
  const e = ed();
  const d = e.data;
  const pair = (label, field, max, tag = 'input') => {
    const mk = (lg) => tag === 'input'
      ? `<input class="input" dir="${lg === 'ar' ? 'rtl' : 'ltr'}" lang="${lg}" maxlength="${max}" data-f="${field}.${lg}" value="${esc(d[field][lg])}" placeholder="${esc(t('ed.' + lg))}" aria-label="${esc(label)} (${lg === 'ar' ? 'عربي' : 'English'})">`
      : `<textarea class="textarea" dir="${lg === 'ar' ? 'rtl' : 'ltr'}" lang="${lg}" maxlength="${max}" data-f="${field}.${lg}" placeholder="${esc(t('ed.' + lg))}" aria-label="${esc(label)} (${lg === 'ar' ? 'عربي' : 'English'})">${esc(d[field][lg])}</textarea>`;
    return `<div class="field"><span class="label">${esc(label)}</span><div class="pair">${mk('ar')}${mk('en')}</div></div>`;
  };
  const panel = (ic, title, body) => `<section class="panel"><div class="panel-h">${icon(ic, 20)}<h2>${esc(title)}</h2></div>${body}</section>`;
  const rep = (list, addKey) => `<div class="rep" id="rep-${list}">${repRows(list)}</div><button type="button" class="btn btn-ghost btn-sm add-btn" style="margin-top:10px" data-a="rep-add" data-list="${list}">${icon('plus', 16)}<span>${esc(t(addKey))}</span></button>`;
  const socials = Object.keys(SOCIALS).map((k) => `<div class="soc-in">${icon(k, 18)}<input class="input" dir="ltr" maxlength="200" data-f="socials.${k}" value="${esc(d.socials[k] || '')}" placeholder="${esc(SOCIALS[k].label)}" aria-label="${esc(SOCIALS[k].label)}" title="${esc(t('ed.socialPh'))}"></div>`).join('');
  const swatches = Object.keys(THEMES).map((k) => `<button type="button" class="swatch${d.theme === k ? ' on' : ''}" style="${themeStyle(k)}" data-a="theme" data-v="${k}" aria-label="${k}" title="${k}"></button>`).join('');

  const bar = `<div class="ed-bar"><div class="wrap ed-bar-in">
      <a class="btn btn-text btn-sm" href="#cards">${icon('arrow-left', 17).replace('class="ic"', 'class="ic flip"')}<span class="hide-sm">${esc(t('ed.back'))}</span></a>
      <span class="ed-status${e.dirty ? ' dirty' : ''}" id="ed-status"><span>${esc(t(e.dirty ? 'ed.dirty' : 'ed.clean'))}</span></span>
      <span class="nav-sp"></span>
      <div class="seg ed-tabs" id="ed-tabs"><button type="button" data-a="tab" data-v="form" class="${e.tab === 'form' ? 'on' : ''}">${esc(t('ed.editing'))}</button><button type="button" data-a="tab" data-v="preview" class="${e.tab === 'preview' ? 'on' : ''}">${esc(t('ed.preview'))}</button></div>
      <a class="btn btn-ghost btn-sm hide-sm" id="ed-view" href="/${esc(e.savedSlug)}" target="_blank" rel="noopener">${icon('external-link', 16)}<span>${esc(t('ed.view'))}</span></a>
      <button type="button" class="btn btn-primary btn-sm" data-a="save" id="ed-save">${icon('check', 17)}<span>${esc(t('ed.save'))}</span></button>
    </div></div>`;

  const form = `<div class="ed-form" id="ed-form">
    ${panel('camera', t('ed.sImages'), `<div class="uploads" id="uploads">${uploadsHtml()}</div>`)}
    ${panel('contact', t('ed.sBasic'), `<div class="rows">${pair(t('ed.name'), 'name', 80)}${pair(t('ed.jobTitle'), 'title', 100)}${pair(t('ed.company'), 'company', 100)}${pair(t('ed.dept'), 'dept', 100)}</div>`)}
    ${panel('phone', t('ed.sPhones'), rep('phones', 'ed.addPhone'))}
    ${panel('mail', t('ed.sEmails'), rep('emails', 'ed.addEmail'))}
    ${panel('globe', t('ed.sLinks'), rep('links', 'ed.addLink'))}
    ${panel('map-pin', t('ed.sAddress'), `<div class="rows">${pair(t('ed.address'), 'address', 200)}<label class="field"><span class="label">${esc(t('ed.map'))}</span><input class="input" dir="ltr" type="url" maxlength="500" data-f="map" value="${esc(d.map)}" placeholder="${esc(t('ed.mapPh'))}"></label></div>`)}
    ${panel('share-2', t('ed.sSocial'), `<div class="soc-grid">${socials}</div><p class="hint" style="margin-top:10px">${esc(t('ed.socialPh'))}</p>`)}
    ${panel('pencil', t('ed.sBio'), pair(t('ed.bio'), 'bio', 500, 'textarea'))}
    ${panel('palette', t('ed.sLook'), `<div class="rows">
      <div class="field"><span class="label">${esc(t('ed.theme'))}</span><div class="swatches" id="swatches">${swatches}</div></div>
      <label class="field"><span class="label">${esc(t('ed.defLang'))}</span><select class="select" data-f="defLang" style="max-width:220px">${opt('ar', 'العربية', d.defLang)}${opt('en', 'English', d.defLang)}</select></label>
      <div class="field"><label class="label" for="slug">${esc(t('ed.slug'))}</label><div class="slug-in"><span>${esc(HOST)}/</span><input id="slug" value="${esc(e.slug)}" maxlength="30" autocapitalize="none" autocomplete="off" spellcheck="false"></div><span class="hint" id="slug-hint">${esc(t('ed.slugHint'))}</span><div id="slug-extra"></div></div>
    </div>`)}
  </div>`;

  const preview = `<aside class="ed-preview"><div class="seg" id="prev-lang"><button type="button" data-a="prev-lang" data-v="ar">العربية</button><button type="button" data-a="prev-lang" data-v="en">English</button></div>
    <div class="phone"><div class="phone-screen" id="preview"></div></div></aside>`;

  shell('cards', `<div class="ed-grid" id="ed-grid" data-tab="${e.tab}">${form}${preview}</div>`, bar);
  updatePreview();
}

async function openEditor(id) {
  state.view = 'edit';
  if (!ed() || ed().id !== id) {
    shell('cards', loadingHtml());
    let card;
    try { card = (await api('GET', '/cards/' + encodeURIComponent(id))).card; } catch (e) { toast(errText(e), true); location.hash = '#cards'; return; }
    state.ed = { id: card.id, slug: card.slug, savedSlug: card.slug, data: card.data, dirty: false, lang: getLang(), tab: 'form' };
  }
  if (state.view === 'edit') { renderEditor(); showGrantedNames(); }
}

const priceText = (price) => (price == null ? t('pr.onRequest') : `${t('pr.price')}: ${Number(price).toLocaleString('en-US')} ${t('pr.sar')}`);

function premiumBox(slug, r) {
  const alt = r.suggest ? `<div class="prem-alt">${esc(t('pr.suggest'))} <b dir="ltr">${esc(r.suggest)}</b> <button type="button" class="btn btn-ghost btn-sm" data-a="slug-use" data-v="${esc(r.suggest)}">${esc(t('pr.use'))}</button></div>` : '';
  if (r.reason === 'slug_blocked') return `<div class="prem blocked"><b>${esc(t('pr.blocked'))}</b>${alt}</div>`;
  return `<div class="prem"><div class="prem-top">${icon('sparkles', 18)}<div><b>${esc(t('pr.premium'))}</b><span>${esc(priceText(r.price))}</span></div>
    <button type="button" class="btn btn-primary btn-sm" data-a="name-request" data-v="${esc(slug)}" data-price="${r.price == null ? '' : esc(r.price)}">${esc(t('pr.request'))}</button></div>${alt}</div>`;
}

function setSlug(v) {
  const input = $('#slug');
  if (!input) return;
  input.value = v;
  onSlugInput(input);
}

function requestNameDialog(slug, price) {
  openDialog(`<h2>${esc(t('pr.reqTitle'))}</h2><p><b dir="ltr">${esc(HOST)}/${esc(slug)}</b> · ${esc(priceText(price === '' ? null : price))}</p><p>${esc(t('pr.reqBody'))}</p>
    <form class="stack" id="req-form" style="margin-top:14px" novalidate>
      <label class="field"><span class="label">${esc(t('pr.phone'))}</span><input class="input" name="phone" type="tel" dir="ltr" inputmode="tel" maxlength="30" autocomplete="tel"></label>
      <label class="field"><span class="label">${esc(t('pr.note'))}</span><input class="input" name="note" maxlength="300"></label>
      <div class="dlg-actions"><button type="button" class="btn btn-ghost" data-a="dlg-close">${esc(t('common.cancel'))}</button><button type="submit" class="btn btn-primary">${esc(t('pr.send'))}</button></div>
    </form>`);
  $('#req-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target).entries());
    const btn = $('button[type=submit]', e.target);
    btn.disabled = true;
    try {
      await api('POST', '/name-requests', { slug, phone: v.phone.trim(), note: v.note.trim() });
      dlg.close();
      toast(t('pr.sent'));
    } catch (ex) { btn.disabled = false; toast(errText(ex), true); }
  });
  $('#req-form input').focus();
}

async function showGrantedNames() {
  try {
    const r = await api('GET', '/my-names');
    const free = r.grants.filter((g) => !g.used);
    const box = $('#slug-extra');
    if (!free.length || !box || box.innerHTML) return;
    box.innerHTML = `<div class="prem ok"><b>${esc(t('pr.granted'))}</b> ${free.map((g) => `<button type="button" class="btn btn-ghost btn-sm" data-a="slug-use" data-v="${esc(g.slug)}" dir="ltr">${esc(g.slug)}</button>`).join(' ')}</div>`;
  } catch { /* optional extra */ }
}

let slugTimer;
function onSlugInput(input) {
  const v = input.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 30);
  if (v !== input.value) input.value = v;
  ed().slug = v;
  markDirty();
  const hint = $('#slug-hint');
  $('#slug-extra').innerHTML = '';
  clearTimeout(slugTimer);
  if (!/^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/.test(v)) { hint.className = 'hint err'; hint.textContent = t('ed.slugBad') + ' — ' + t('ed.slugHint'); return; }
  hint.className = 'hint'; hint.textContent = '…';
  slugTimer = setTimeout(async () => {
    try {
      const r = await api('GET', `/slug-check?slug=${encodeURIComponent(v)}&id=${encodeURIComponent(ed().id)}`);
      if (!ed() || ed().slug !== v) return;
      hint.className = 'hint ' + (r.ok ? 'ok' : 'err');
      const premium = r.reason === 'slug_premium' || r.reason === 'slug_blocked';
      hint.textContent = r.ok ? t('ed.slugOk') : premium ? '' : t(r.reason === 'slug_invalid' ? 'ed.slugBad' : 'ed.slugTaken');
      if (premium) $('#slug-extra').innerHTML = premiumBox(v, r);
    } catch { /* the save call reports real problems */ }
  }, 350);
}

function markErrors(errors) {
  $$('#ed-form .bad').forEach((el) => el.classList.remove('bad'));
  let first = null;
  for (const er of errors) {
    const f = er.field;
    const sel = f === 'name' ? '[data-f="name.ar"],[data-f="name.en"]' : /^(phones|emails|links)\.\d+$/.test(f) ? `[data-f="${f}.v"]` : `[data-f="${f}"]`;
    $$(sel, $('#ed-form')).forEach((el) => { el.classList.add('bad'); first = first || el; });
  }
  if (first) {
    if (ed().tab !== 'form') { ed().tab = 'form'; $('#ed-grid').dataset.tab = 'form'; $$('#ed-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.v === 'form')); }
    first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    first.focus({ preventScroll: true });
  }
}

async function saveCard() {
  const e = ed();
  if (!e || e.saving) return;
  const data = sanitizeCard(e.data);
  const errors = validateCard(data);
  if (errors.length) { markErrors(errors); return toast(t('e.' + errors[0].code), true); }
  if (!/^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$/.test(e.slug)) { $('#slug').focus(); return toast(t('e.slug_invalid'), true); }
  const btn = $('#ed-save');
  e.saving = true;
  btn.disabled = true;
  btn.lastElementChild.textContent = t('ed.saving');
  try {
    const res = await api('PUT', '/cards/' + encodeURIComponent(e.id), { data, slug: e.slug });
    e.data = res.card.data;
    e.slug = e.savedSlug = res.card.slug;
    e.dirty = false;
    state.cards = null;
    const y = window.scrollY;
    if (state.view === 'edit' && ed() === e) { renderEditor(); window.scrollTo(0, y); }
    toast(t('ed.saved'));
  } catch (ex) {
    if (ex.code === 'invalid_card' && ex.data.errors) { markErrors(ex.data.errors); toast(t('e.' + ex.data.errors[0].code), true); }
    else { if (/^slug_/.test(ex.code)) $('#slug') && $('#slug').focus(); toast(errText(ex), true); }
    if ($('#ed-save')) { $('#ed-save').disabled = false; $('#ed-save').lastElementChild.textContent = t('ed.save'); }
  } finally {
    e.saving = false;
  }
}

function loadImage(file) {
  return new Promise((res, rej) => {
    const img = new Image();
    const src = URL.createObjectURL(file);
    img.onload = () => { URL.revokeObjectURL(src); res(img); };
    img.onerror = () => { URL.revokeObjectURL(src); rej(new ApiError('image_invalid', 0)); };
    img.src = src;
  });
}

// Shrinks the picked file in the browser: photos become a 512px square JPEG, logos a PNG that keeps transparency.
async function fileToDataUrl(file, kind) {
  if (!/^image\//.test(file.type) || /svg/.test(file.type)) throw new ApiError('image_invalid', 0);
  const img = await loadImage(file);
  const w = img.naturalWidth, h = img.naturalHeight;
  if (!w || !h) throw new ApiError('image_invalid', 0);
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  if (kind === 'photo') {
    const s = Math.min(w, h);
    c.width = c.height = Math.min(512, s);
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, (w - s) / 2, (h - s) / 2, s, s, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.88);
  }
  const k = Math.min(1, 480 / w, 240 / h);
  c.width = Math.max(1, Math.round(w * k));
  c.height = Math.max(1, Math.round(h * k));
  ctx.drawImage(img, 0, 0, c.width, c.height);
  let out = c.toDataURL('image/png');
  if (out.length > 500000) {
    const c2 = document.createElement('canvas');
    c2.width = c.width; c2.height = c.height;
    const x2 = c2.getContext('2d');
    x2.fillStyle = '#fff'; x2.fillRect(0, 0, c2.width, c2.height); x2.drawImage(c, 0, 0);
    out = c2.toDataURL('image/jpeg', 0.9);
  }
  return out;
}

let uploadKind = 'photo';
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  const e = ed();
  if (!file || !e) return;
  const kind = uploadKind;
  toast(t('ed.uploading'));
  try {
    const dataUrl = await fileToDataUrl(file, kind);
    const res = await api('POST', `/cards/${encodeURIComponent(e.id)}/image`, { kind, dataUrl });
    if (ed() !== e) return;
    e.data[kind] = res.url;
    markDirty();
    if ($('#uploads')) $('#uploads').innerHTML = uploadsHtml();
    updatePreview();
    toastEl.className = 'toast';
  } catch (ex) {
    toast(errText(ex), true);
  }
});

/* ------------------------------- contacts ------------------------------- */

let contactsCache = [];

function contactVcf(c) {
  const e = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const parts = c.name.trim().split(/\s+/);
  const L = ['BEGIN:VCARD', 'VERSION:3.0', `N:${e(parts.slice(1).join(' '))};${e(parts[0])};;;`, `FN:${e(c.name)}`];
  if (c.company) L.push(`ORG:${e(c.company)}`);
  if (c.phone) L.push(`TEL;TYPE=CELL,VOICE:${c.phone.replace(/[^\d+]/g, '')}`);
  if (c.email) L.push(`EMAIL;TYPE=INTERNET:${e(c.email)}`);
  if (c.note) L.push(`NOTE:${e(c.note)}`);
  L.push('END:VCARD');
  return L.join('\r\n') + '\r\n';
}

async function renderContacts() {
  state.view = 'contacts';
  shell('contacts', loadingHtml());
  try { contactsCache = (await api('GET', '/contacts')).contacts; } catch (e) { return toast(errText(e), true); }
  if (state.view !== 'contacts') return;
  const list = contactsCache;
  const head = `<div class="page-head"><div><h1>${esc(t('ct.title'))}</h1><p>${esc(t('ct.sub'))}</p></div>
    ${list.length ? `<button type="button" class="btn btn-ghost" data-a="ct-export">${icon('download', 17)}<span>${esc(t('ct.export'))}</span></button>` : ''}</div>`;
  if (!list.length) {
    return shell('contacts', head + `<div class="empty"><div class="empty-ic">${icon('users', 28)}</div><h2>${esc(t('ct.empty'))}</h2><p>${esc(t('ct.emptyD'))}</p></div>`);
  }
  const rows = list.map((c) => `<div class="ct">
      <div class="ct-av">${esc(initials(c.name))}</div>
      <div><div class="ct-name">${esc(c.name)}${c.company ? ` <span style="font-weight:500;color:var(--muted)">· ${esc(c.company)}</span>` : ''}</div>
        <div class="ct-meta">${c.phone ? `<a href="tel:${esc(c.phone.replace(/[^\d+]/g, ''))}" dir="ltr">${esc(c.phone)}</a>` : ''}${c.email ? `<a href="mailto:${esc(c.email)}" dir="ltr">${esc(c.email)}</a>` : ''}<span>${esc(fmtDate(c.createdAt))}${c.slug ? ` · ${esc(t('ct.from'))} <span dir="ltr">/${esc(c.slug)}</span>` : ''}</span></div>
        ${c.note ? `<div class="ct-note">${esc(c.note)}</div>` : ''}</div>
      <div class="ct-actions"><button type="button" class="btn btn-ghost btn-sm" data-a="ct-save" data-id="${esc(c.id)}">${icon('user-plus', 15)}<span>${esc(t('ct.save'))}</span></button>
        <button type="button" class="btn btn-ghost btn-sm btn-icon" data-a="ct-del" data-id="${esc(c.id)}" aria-label="${esc(t('ct.delete'))}" title="${esc(t('ct.delete'))}">${icon('trash-2', 16)}</button></div>
    </div>`).join('');
  shell('contacts', head + `<div class="ct-list">${rows}</div>`);
}

function exportCsv() {
  const q = (s) => {
    let v = String(s ?? '');
    if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; // stop spreadsheet formula injection
    return '"' + v.replace(/"/g, '""') + '"';
  };
  const head = ['ct.cName', 'ct.cPhone', 'ct.cEmail', 'ct.cCompany', 'ct.cNote', 'ct.cDate', 'ct.cCard'].map((k) => q(t(k))).join(',');
  const lines = contactsCache.map((c) => [c.name, c.phone, c.email, c.company, c.note, new Date(c.createdAt * 1000).toISOString().slice(0, 10), c.slug || ''].map(q).join(','));
  download('bcard-contacts.csv', new Blob(['\ufeff' + [head, ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' }));
}

/* --------------------------------- admin -------------------------------- */

async function renderAdmin() {
  state.view = 'admin';
  if (!state.user.isAdmin) { location.replace('#cards'); return; }
  if (!$('#ad-root')) shell('admin', loadingHtml());
  let d;
  try { d = await api('GET', '/admin/overview'); } catch (e) { return toast(errText(e), true); }
  if (state.view !== 'admin') return;
  const reqs = d.requests.length ? d.requests.map((r) => `<div class="adm-row">
      <div><b class="adm-slug" dir="ltr">/${esc(r.slug)}</b> <span class="chip ${esc(r.status)}">${esc(t('ad.st.' + r.status))}</span>${r.taken && r.status === 'new' ? ` <span class="chip rejected">${esc(t('ad.taken'))}</span>` : ''}
        <div class="ct-meta"><span>${esc(r.name || '')}</span>${r.email ? `<a href="mailto:${esc(r.email)}" dir="ltr">${esc(r.email)}</a>` : ''}${r.phone ? `<a href="tel:${esc(r.phone.replace(/[^\d+]/g, ''))}" dir="ltr">${esc(r.phone)}</a>` : ''}<span>${esc(fmtDate(r.createdAt))}</span></div>
        ${r.note ? `<div class="ct-note">${esc(r.note)}</div>` : ''}</div>
      <div class="ct-actions">${r.status === 'new' ? `<button type="button" class="btn btn-primary btn-sm" data-a="ad-req" data-v="grant" data-id="${esc(r.id)}">${esc(t('ad.grant'))}</button><button type="button" class="btn btn-ghost btn-sm" data-a="ad-req" data-v="reject" data-id="${esc(r.id)}">${esc(t('ad.reject'))}</button>` : ''}
        <button type="button" class="btn btn-ghost btn-sm btn-icon" data-a="ad-req" data-v="delete" data-id="${esc(r.id)}" aria-label="${esc(t('ad.del'))}" title="${esc(t('ad.del'))}">${icon('trash-2', 16)}</button></div>
    </div>`).join('') : `<p class="hint">${esc(t('ad.noReq'))}</p>`;
  const prices = d.categories.map((c) => `<div class="adm-price"><div><b>${esc(t('ad.cat.' + c.category))}</b><span class="hint">${c.listed == null ? esc(t('ad.rule')) : c.listed + ' ' + esc(t('ad.names'))}</span></div>
      ${c.category === 'brand' ? '' : `<input class="input" id="price-${c.category}" type="text" pattern="[0-9]*" maxlength="9" dir="ltr" inputmode="numeric" value="${c.price == null ? '' : esc(c.price)}" placeholder="—" aria-label="${esc(t('ad.cat.' + c.category))}"><button type="button" class="btn btn-ghost btn-sm" data-a="ad-price" data-v="${c.category}">${esc(t('ad.save'))}</button>`}</div>`).join('');
  const grants = d.grants.length ? d.grants.map((g) => `<div class="adm-row"><div><b class="adm-slug" dir="ltr">/${esc(g.slug)}</b> <span class="chip ${g.used ? 'granted' : 'new'}">${esc(t(g.used ? 'ad.used' : 'ad.unused'))}</span><div class="ct-meta"><span dir="ltr">${esc(g.email || '')}</span><span>${esc(fmtDate(g.createdAt))}</span></div></div>
      <div class="ct-actions"><button type="button" class="btn btn-ghost btn-sm" data-a="ad-revoke" data-v="${esc(g.slug)}">${esc(t('ad.revoke'))}</button></div></div>`).join('') : `<p class="hint">${esc(t('ad.noGrants'))}</p>`;
  const cats = ['name', 'job', 'place', 'generic', 'brand'].map((c) => opt(c, t('ad.cat.' + c), 'generic')).join('');
  shell('admin', `<div id="ad-root">${adminTabs('')}<div class="page-head"><div><h1>${esc(t('ad.title'))}</h1><p>${esc(t('ad.sub'))} · ${esc(t('ad.totals'))}: ${d.totals.users} / ${d.totals.cards}</p></div></div>
    <section class="panel"><div class="panel-h">${icon('sparkles', 20)}<h2>${esc(t('ad.requests'))}</h2></div><div class="adm-list">${reqs}</div></section>
    <section class="panel"><div class="panel-h">${icon('chart-column', 20)}<h2>${esc(t('ad.prices'))}</h2></div><div class="adm-prices">${prices}</div><p class="hint" style="margin-top:10px">${esc(t('ad.priceHint'))}</p></section>
    <section class="panel"><div class="panel-h">${icon('link', 20)}<h2>${esc(t('ad.tools'))}</h2></div>
      <form class="adm-form" id="ad-name-form" novalidate>
        <label class="field"><span class="label">${esc(t('ad.slug'))}</span><input class="input" name="slug" dir="ltr" maxlength="30" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
        <label class="field"><span class="label">${esc(t('ad.category'))}</span><select class="select" name="category">${cats}</select></label>
        <label class="field"><span class="label">${esc(t('ad.priceOne'))}</span><input class="input" name="price" type="text" pattern="[0-9]*" maxlength="9" dir="ltr" inputmode="numeric"></label>
      </form>
      <div class="up-actions" style="margin-top:12px"><button type="button" class="btn btn-primary btn-sm" data-a="ad-check">${esc(t('ad.check'))}</button><button type="button" class="btn btn-ghost btn-sm" data-a="ad-reserve">${esc(t('ad.reserve'))}</button><button type="button" class="btn btn-ghost btn-sm" data-a="ad-unreserve">${esc(t('ad.unreserve'))}</button></div>
      <p class="adm-out" id="ad-name-out" role="status"></p></section>
    <section class="panel"><div class="panel-h">${icon('user-plus', 20)}<h2>${esc(t('ad.grantTo'))}</h2></div>
      <form class="adm-form two" id="ad-grant-form" novalidate>
        <label class="field"><span class="label">${esc(t('ad.slug'))}</span><input class="input" name="slug" dir="ltr" maxlength="30" autocapitalize="none" autocomplete="off" spellcheck="false"></label>
        <label class="field"><span class="label">${esc(t('ad.email'))}</span><input class="input" name="email" type="email" dir="ltr" maxlength="120" autocomplete="off"></label>
        <div><button type="submit" class="btn btn-primary btn-sm">${esc(t('ad.grant'))}</button></div>
      </form>
      <h2 style="font-size:15px;margin:18px 0 10px">${esc(t('ad.grants'))}</h2><div class="adm-list">${grants}</div></section></div>`);
  $('#ad-name-form').addEventListener('submit', (e) => e.preventDefault());
  $('#ad-grant-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target).entries());
    try { await api('POST', '/admin/grant', { slug: v.slug.trim().toLowerCase(), email: v.email.trim() }); toast(t('ad.saved')); renderAdmin(); } catch (ex) { toast(errText(ex), true); }
  });
}

// The app pages of the admin area: settings, messages, statistics (public/js/admin.js).
async function renderAdminExtra(name) {
  state.view = 'admin:' + name;
  if (!state.user.isAdmin) { location.replace('#cards'); return; }
  if (!$('#adx-root')) shell('admin', loadingHtml());
  await renderAdminPage(name, {
    api, toast, errText, confirmDialog, fmtDate, download, $,
    shell: (inner) => { if (state.view === 'admin:' + name) shell('admin', `<div id="adx-root">${inner}</div>`); },
    rerender: () => (state.view === 'admin:' + name ? renderAdminExtra(name) : undefined),
  });
}

/* ------------------------------- settings ------------------------------- */

function renderSettings() {
  state.view = 'settings';
  const u = state.user;
  shell('settings', `<div class="narrow"><div class="page-head"><div><h1>${esc(t('set.title'))}</h1><p dir="ltr" style="text-align:start">${esc(u.email)}</p></div></div>
    <section class="panel"><div class="panel-h">${icon('contact', 20)}<h2>${esc(t('set.profile'))}</h2></div>
      <form class="stack" id="profile-form" novalidate>
        <label class="field"><span class="label">${esc(t('auth.name'))}</span><input class="input" name="name" maxlength="80" value="${esc(u.name)}" autocomplete="name"></label>
        <label class="field"><span class="label">${esc(t('set.uiLang'))}</span><select class="select" name="lang" style="max-width:220px">${opt('ar', 'العربية', getLang())}${opt('en', 'English', getLang())}</select></label>
        <div><button class="btn btn-primary" type="submit">${esc(t('set.saveProfile'))}</button></div>
      </form></section>
    <section class="panel"><div class="panel-h">${icon('shield-check', 20)}<h2>${esc(t('set.password'))}</h2></div>
      <form class="stack" id="pass-form" novalidate>
        <input type="text" name="username" autocomplete="username" value="${esc(u.email)}" hidden>
        <label class="field"><span class="label">${esc(t('set.current'))}</span><input class="input" type="password" dir="ltr" name="current" autocomplete="current-password" maxlength="200"></label>
        <label class="field"><span class="label">${esc(t('set.next'))} <small>${esc(t('auth.passHint'))}</small></span><input class="input" type="password" dir="ltr" name="next" autocomplete="new-password" maxlength="200"></label>
        <div><button class="btn btn-primary" type="submit">${esc(t('set.changePass'))}</button></div>
      </form></section>
    <section class="panel danger-zone"><div class="panel-h">${icon('trash-2', 20)}<h2>${esc(t('set.danger'))}</h2></div>
      <p style="color:var(--ink2);margin-bottom:14px">${esc(t('set.dangerD'))}</p>
      <button type="button" class="btn btn-danger-ghost" data-a="account-del">${esc(t('set.delete'))}</button></section></div>`);

  $('#profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target).entries());
    try {
      const res = await api('PATCH', '/me', { name: v.name, lang: v.lang });
      state.user = res.user;
      if (v.lang !== getLang()) setLang(v.lang); else renderSettings();
      toast(t('set.profileSaved'));
    } catch (ex) { toast(errText(ex), true); }
  });
  $('#pass-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.target).entries());
    if (v.next.length < 8) return toast(t('e.password_short'), true);
    try {
      await api('POST', '/me/password', { current: v.current, next: v.next });
      e.target.reset();
      toast(t('set.passChanged'));
    } catch (ex) { toast(errText(ex), true); }
  });
}

/* ------------------------------ interactions ----------------------------- */

document.addEventListener('click', async (ev) => {
  if (ev.target === dlg) return dlg.close(); // click on the backdrop
  const prevLink = ev.target.closest('#preview a, #preview button, .auth-side a');
  if (prevLink) {
    ev.preventDefault();
    if (prevLink.dataset.act === 'lang' && ed()) { ed().lang = ed().lang === 'ar' ? 'en' : 'ar'; updatePreview(); }
    return;
  }
  const el = ev.target.closest('[data-a]');
  if (!el) return;
  const a = el.dataset.a;
  try {
    if (a === 'dlg-close') dlg.close();
    else if (a === 'lang') {
      const next = getLang() === 'ar' ? 'en' : 'ar';
      setLang(next);
      if (state.user) api('PATCH', '/me', { lang: next }).then((r) => { state.user = r.user; }).catch(() => {});
    } else if (a === 'pass-toggle') {
      const inp = $('#auth-pass');
      const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      el.textContent = t(show ? 'auth.hide' : 'auth.show');
    } else if (a === 'logout') {
      if (ed() && ed().dirty && !window.confirm(t('ed.leave'))) return;
      await api('POST', '/auth/logout', {}).catch(() => {});
      state.user = null; state.cards = null; state.ed = null;
      location.href = '/';
    } else if (a === 'card-new') {
      el.disabled = true;
      const res = await api('POST', '/cards');
      state.cards = null;
      location.hash = '#edit/' + res.card.id;
    } else if (a === 'card-del') {
      const ok = await confirmDialog({ title: t('cards.delete'), body: t('cards.confirmDel'), ok: t('cards.delete'), danger: true });
      if (!ok) return;
      await api('DELETE', '/cards/' + encodeURIComponent(el.dataset.id));
      toast(t('cards.deleted'));
      renderCards();
    } else if (a === 'share') {
      const card = (state.cards || []).find((c) => c.id === el.dataset.id);
      if (card) shareDialog(card);
    } else if (a === 'copy') {
      await copyText(el.dataset.v);
      toast(t('share.copied'));
    } else if (a === 'qr-png') {
      await qrPng(el.dataset.slug);
    } else if (a === 'save') {
      await saveCard();
    } else if (a === 'tab') {
      ed().tab = el.dataset.v;
      $('#ed-grid').dataset.tab = el.dataset.v;
      $$('#ed-tabs button').forEach((b) => b.classList.toggle('on', b === el));
      window.scrollTo(0, 0);
    } else if (a === 'prev-lang') {
      ed().lang = el.dataset.v;
      updatePreview();
    } else if (a === 'theme') {
      ed().data.theme = el.dataset.v;
      $$('#swatches .swatch').forEach((b) => b.classList.toggle('on', b === el));
      markDirty(); updatePreview();
    } else if (a === 'rep-add') {
      const list = el.dataset.list;
      const arr = ed().data[list];
      if (arr.length >= LIMITS[list]) return toast(t('e.too_many'), true);
      arr.push(list === 'phones' ? { v: '', type: arr.length ? 'work' : 'mobile', wa: false } : list === 'emails' ? { v: '', type: 'work' } : { v: '', label: '' });
      $('#rep-' + list).innerHTML = repRows(list);
      const inputs = $$(`#rep-${list} [data-f$=".v"]`);
      inputs[inputs.length - 1].focus();
      markDirty();
    } else if (a === 'rep-del') {
      const list = el.dataset.list;
      ed().data[list].splice(Number(el.dataset.i), 1);
      $('#rep-' + list).innerHTML = repRows(list);
      markDirty(); updatePreview();
    } else if (a === 'upload') {
      uploadKind = el.dataset.kind;
      fileInput.click();
    } else if (a === 'img-remove') {
      ed().data[el.dataset.kind] = '';
      $('#uploads').innerHTML = uploadsHtml();
      markDirty(); updatePreview();
    } else if (a === 'slug-use') {
      setSlug(el.dataset.v);
    } else if (a === 'name-request') {
      requestNameDialog(el.dataset.v, el.dataset.price);
    } else if (a === 'ad-req') {
      await api('POST', '/admin/requests/' + encodeURIComponent(el.dataset.id), { action: el.dataset.v });
      renderAdmin();
    } else if (a === 'ad-price') {
      const inp = $(`#price-${el.dataset.v}`);
      await api('POST', '/admin/price', { category: el.dataset.v, price: inp.value.trim() === '' ? null : Number(inp.value) });
      toast(t('ad.saved'));
    } else if (a === 'ad-revoke') {
      await api('POST', '/admin/grant', { slug: el.dataset.v, remove: true });
      renderAdmin();
    } else if (a === 'ad-check' || a === 'ad-reserve' || a === 'ad-unreserve') {
      const f = $('#ad-name-form');
      const slug = f.elements.slug.value.trim().toLowerCase();
      if (a === 'ad-reserve') await api('POST', '/admin/name', { slug, category: f.elements.category.value, price: f.elements.price.value.trim() === '' ? null : Number(f.elements.price.value) });
      if (a === 'ad-unreserve') await api('POST', '/admin/name', { slug, remove: true });
      const r = await api('GET', '/admin/name?slug=' + encodeURIComponent(slug));
      const parts = [];
      if (r.system) parts.push(t('ad.r.system'));
      if (r.usedBy) parts.push(`${t('ad.r.usedBy')} ${r.usedBy}`);
      if (r.premium) parts.push(`${t('ad.r.premium')} · ${t('ad.cat.' + r.premium.category)} · ${priceText(r.premium.price)}`);
      if (r.grantedTo) parts.push(`${t('ad.r.grantedTo')} ${r.grantedTo}`);
      if (!parts.length) parts.push(t('ad.r.free'));
      $('#ad-name-out').textContent = `/${r.slug} — ${parts.join(' · ')}`;
      if (a !== 'ad-check') toast(t('ad.saved'));
    } else if (a === 'ct-export') {
      exportCsv();
    } else if (a === 'ct-save') {
      const c = contactsCache.find((x) => x.id === el.dataset.id);
      if (c) download((c.name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'contact') + '.vcf', new Blob([contactVcf(c)], { type: 'text/vcard;charset=utf-8' }));
    } else if (a === 'ct-del') {
      const ok = await confirmDialog({ title: t('ct.delete'), body: t('ct.confirmDel'), ok: t('ct.delete'), danger: true });
      if (!ok) return;
      await api('DELETE', '/contacts/' + encodeURIComponent(el.dataset.id));
      renderContacts();
    } else if (a === 'account-del') {
      const pass = await confirmDialog({ title: t('set.danger'), body: t('set.dangerD'), ok: t('set.delete'), danger: true, password: true });
      if (!pass) return;
      await api('DELETE', '/me', { password: pass });
      state.user = null; state.cards = null; state.ed = null;
      toast(t('set.deleted'));
      setTimeout(() => { location.href = '/'; }, 900);
    }
  } catch (ex) {
    if (el.disabled) el.disabled = false;
    toast(errText(ex), true);
  }
});

function onFieldEvent(ev) {
  const el = ev.target;
  if (!ed() || !el.closest || !el.closest('#ed-form')) return;
  if (el.id === 'slug') return onSlugInput(el);
  const path = el.dataset.f;
  if (!path) return;
  setPath(ed().data, path, el.type === 'checkbox' ? el.checked : el.value);
  el.classList.remove('bad');
  markDirty();
  updatePreview();
}
document.addEventListener('input', onFieldEvent);
document.addEventListener('change', (ev) => { if (ev.target.matches && ev.target.matches('select[data-f], input[type=checkbox][data-f]')) onFieldEvent(ev); });
document.addEventListener('keydown', (ev) => {
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 's' && state.view === 'edit' && ed()) { ev.preventDefault(); saveCard(); }
});
window.addEventListener('beforeunload', (ev) => { if (ed() && ed().dirty) { ev.preventDefault(); ev.returnValue = ''; } });

/* -------------------------------- routing ------------------------------- */

let lastHash = '';
let skipGuard = false;

function route() {
  const hash = location.hash.replace(/^#/, '');
  const [name, arg] = hash.split('/');
  if (ed() && ed().dirty && !skipGuard && !(name === 'edit' && arg === ed().id)) {
    if (!window.confirm(t('ed.leave'))) { skipGuard = true; location.hash = lastHash; return; }
  }
  skipGuard = false;
  lastHash = location.hash;
  if (dlg.open) dlg.close();
  window.scrollTo(0, 0);
  if (!state.user) {
    if (name !== 'login' && name !== 'signup') { location.replace('#login'); return; }
    return renderAuth(name);
  }
  if (!(name === 'edit' && arg)) state.ed = null;
  if (name === 'edit' && arg) return openEditor(arg);
  if (name === 'settings') return renderSettings();
  if (name === 'admin') return arg && isAdminPage(arg) ? renderAdminExtra(arg) : renderAdmin();
  if (name !== 'cards') { location.replace('#cards'); return; }
  return renderCards();
}

function rerender() {
  if (state.view === 'edit' && ed()) { const y = window.scrollY; renderEditor(); window.scrollTo(0, y); return; }
  if (state.view.startsWith('auth:')) return renderAuth(state.view.slice(5));
  if (state.view === 'cards') return renderCards();
  if (state.view === 'contacts') return renderContacts();
  if (state.view === 'settings') return renderSettings();
  if (state.view === 'admin') return renderAdmin();
  if (state.view.startsWith('admin:')) return renderAdminExtra(state.view.slice(6));
}

window.addEventListener('hashchange', route);
onLang(rerender);

(async function boot() {
  applyI18n();
  root.innerHTML = loadingHtml();
  let hadChoice = false;
  try { hadChoice = !!localStorage.getItem('bcard.lang'); } catch { /* ignore */ }
  try {
    state.user = (await api('GET', '/me')).user;
    if (!hadChoice && state.user.lang !== getLang()) { setLang(state.user.lang); }
  } catch { state.user = null; }
  route();
})();
