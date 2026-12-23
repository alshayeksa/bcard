// Behaviour for the public card page: share, QR, copy link, exchange-contact form.
const body = document.body;
const { slug, url, name, lang } = body.dataset;
const T = lang === 'ar'
  ? { copied: 'تم نسخ الرابط', sent: 'تم إرسال بياناتك، شكراً لك', sending: 'جارٍ الإرسال…', send: 'إرسال',
      name_required: 'اكتب اسمك', phone_or_email: 'أضف رقم الجوال أو البريد الإلكتروني', phone_invalid: 'رقم الجوال غير صحيح', email_invalid: 'البريد الإلكتروني غير صحيح', rate_limited: 'محاولات كثيرة، حاول لاحقاً', fail: 'تعذّر الإرسال، حاول مرة أخرى' }
  : { copied: 'Link copied', sent: 'Your details were sent. Thank you', sending: 'Sending…', send: 'Send',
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
  else if (act === 'exchange') { openDlg('#ex-dlg'); $('#ex-name').focus(); }
  else if (act === 'share') {
    if (navigator.share) {
      try { await navigator.share({ title: name, text: name, url }); } catch { /* the visitor cancelled */ }
    } else copyLink();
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
