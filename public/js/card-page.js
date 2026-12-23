// Behaviour for the public card page: share, QR, copy link, exchange-contact form.
import { renderCardPng, cardText, cardFileName } from './card-image.js';

const body = document.body;
const { slug, url, name, lang } = body.dataset;
const T = lang === 'ar'
  ? { copied: 'تم نسخ الرابط', drawing: 'جارٍ تجهيز الصورة…', imgFail: 'تعذّر إنشاء الصورة.', pasteHint: 'إن وصلت الصورة دون البيانات فالصقها، فقد نُسخت.', dlCopied: 'نُزّلت الصورة ونُسخت البيانات. أرفق الصورة والصق البيانات في رسالتك.', dlOnly: 'نُزّلت الصورة. أرفقها في رسالتك.', sent: 'تم إرسال بياناتك، شكراً لك', sending: 'جارٍ الإرسال…', send: 'إرسال',
      name_required: 'اكتب اسمك', phone_or_email: 'أضف رقم الجوال أو البريد الإلكتروني', phone_invalid: 'رقم الجوال غير صحيح', email_invalid: 'البريد الإلكتروني غير صحيح', rate_limited: 'محاولات كثيرة، حاول لاحقاً', fail: 'تعذّر الإرسال، حاول مرة أخرى' }
  : { copied: 'Link copied', drawing: 'Preparing the image…', imgFail: 'Could not create the image.', pasteHint: 'If the image arrives without the details, paste them: they were copied.', dlCopied: 'Image downloaded and details copied. Attach the image and paste the details in your message.', dlOnly: 'Image downloaded. Attach it to your message.', sent: 'Your details were sent. Thank you', sending: 'Sending…', send: 'Send',
      name_required: 'Enter your name', phone_or_email: 'Add a mobile number or an email', phone_invalid: 'That mobile number looks wrong', email_invalid: 'That email looks wrong', rate_limited: 'Too many attempts, try again later', fail: 'Could not send, please try again' };

const $ = (s) => document.querySelector(s);
const toastEl = $('#toast');
let toastTimer;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = url;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch { /* nothing else to try */ }
    ta.remove();
  }
  toast(T.copied);
}

const card = JSON.parse($('#card-data').textContent);
const msgEl = $('.bc-msg');
const say = (m) => { msgEl.textContent = m || ''; };

// Phones open the share sheet only straight after a tap, so the image is drawn beforehand.
let imageFile = null;
let imageJob = null;
function prepareImage() {
  if (!imageJob) {
    imageJob = renderCardPng(card.data, card.lang, card.slug)
      .then((blob) => { imageFile = new File([blob], cardFileName(card.data, card.lang), { type: 'image/png' }); return imageFile; })
      .catch((e) => { imageJob = null; throw e; });
  }
  return imageJob;
}
(window.requestIdleCallback || ((fn) => setTimeout(fn, 600)))(() => { prepareImage().catch(() => {}); });

function downloadFile(file) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function downloadImage(btn) {
  const label = btn.lastElementChild;
  const old = label.textContent;
  btn.disabled = true;
  label.textContent = T.drawing;
  say('');
  try { downloadFile(await prepareImage()); } catch { say(T.imgFail); } finally { btn.disabled = false; label.textContent = old; }
}

async function shareCard() {
  say('');
  const text = cardText(card.data, card.lang, url);
  // Some apps drop the text when an image is attached; a copy is then one paste away.
  const copied = navigator.clipboard ? navigator.clipboard.writeText(text).then(() => true, () => false) : Promise.resolve(false);
  const file = imageFile;
  if (file && navigator.canShare && navigator.canShare({ files: [file], text })) {
    try {
      await navigator.share({ files: [file], text });
      if (await copied) say(T.pasteHint);
      return;
    } catch (e) { if (e && e.name === 'AbortError') return; }
  }
  try {
    downloadFile(await prepareImage());
    say((await copied) ? T.dlCopied : T.dlOnly);
  } catch { say(T.imgFail); }
}

function openDlg(id) {
  const d = $(id);
  if (d.showModal) d.showModal(); else d.setAttribute('open', '');
}

document.addEventListener('click', async (e) => {
  const closer = e.target.closest('[data-close]');
  if (closer) return closer.closest('dialog').close();
  if (e.target instanceof HTMLDialogElement) return e.target.close(); // click on the backdrop
  const el = e.target.closest('[data-act]');
  if (!el) return;
  const act = el.dataset.act;
  if (act === 'qr') openDlg('#qr-dlg');
  else if (act === 'copy') copyLink();
  else if (act === 'png') downloadImage(el);
  else if (act === 'share-card') shareCard();
  else if (act === 'exchange') { openDlg('#ex-dlg'); $('#ex-name').focus(); }
  else if (act === 'share') {
    if (navigator.share) {
      try { await navigator.share({ title: name, text: name, url }); return; } catch (err) { if (err && err.name === 'AbortError') return; }
    }
    copyLink();
  }
});

const form = $('#ex-form');
const errEl = $('#ex-err');
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const v = Object.fromEntries(new FormData(form).entries());
  for (const k in v) v[k] = String(v[k]).trim();
  const fail = (code) => { errEl.textContent = T[code] || T.fail; errEl.hidden = false; };
  errEl.hidden = true;
  if (v.name.length < 2) return fail('name_required');
  if (!v.phone && !v.email) return fail('phone_or_email');
  const btn = form.querySelector('button[type=submit]');
  btn.disabled = true;
  btn.textContent = T.sending;
  try {
    const r = await fetch(`/api/public/${slug}/contact`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) });
    if (r.ok) {
      form.reset();
      $('#ex-dlg').close();
      toast(T.sent);
    } else {
      const j = await r.json().catch(() => ({}));
      fail(j.error);
    }
  } catch {
    fail('fail');
  } finally {
    btn.disabled = false;
    btn.textContent = T.send;
  }
});
