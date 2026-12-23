import { t, getLang, setLang, applyI18n, onLang } from './i18n.js';
import { renderCard, sanitizeCard, esc } from './card-core.js';
import { icon } from './icons.js';

const demo = sanitizeCard({
  name: { ar: 'نورة القحطاني', en: 'Noura Alqahtani' },
  title: { ar: 'مديرة تطوير الأعمال', en: 'Business Development Director' },
  company: { ar: 'شركة أفق التقنية', en: 'Ofoq Technology' },
  bio: { ar: 'أساعد الشركات على بناء شراكات تقنية ناجحة في المنطقة.', en: 'I help companies build successful technology partnerships across the region.' },
  phones: [{ v: '+966 50 000 0000', type: 'mobile', wa: true }, { v: '+966 11 000 0000', type: 'work' }],
  emails: [{ v: 'noura@example.com', type: 'work' }],
  links: [{ v: 'example.com' }],
  address: { ar: 'الرياض، المملكة العربية السعودية', en: 'Riyadh, Saudi Arabia' },
  socials: { linkedin: 'noura', x: 'noura', instagram: 'noura' },
  theme: 'emerald',
});

const FEATS = [['languages', 'f1'], ['user-plus', 'f2'], ['qr-code', 'f3'], ['contact', 'f4'], ['smartphone', 'f5'], ['chart-column', 'f6']];

function render() {
  applyI18n();
  document.getElementById('demo').innerHTML = renderCard(demo, getLang(), { preview: true });
  document.getElementById('feat-grid').innerHTML = FEATS.map(([ic, k]) => `<div class="feat"><div class="feat-ic">${icon(ic, 22)}</div><h3>${esc(t(k + '.t'))}</h3><p>${esc(t(k + '.d'))}</p></div>`).join('');
  document.getElementById('float-1').innerHTML = icon('qr-code', 20) + '<span>' + esc(t('f3.t')) + '</span>';
  document.getElementById('float-2').innerHTML = icon('user-plus', 20) + '<span>' + esc(t('f2.t')) + '</span>';
}

document.getElementById('lang-btn').addEventListener('click', () => setLang(getLang() === 'ar' ? 'en' : 'ar'));
onLang(render);
render();
document.getElementById('year').textContent = String(new Date().getFullYear());

const nav = document.getElementById('nav');
const onScroll = () => nav.classList.toggle('scrolled', window.scrollY > 8);
window.addEventListener('scroll', onScroll, { passive: true });
onScroll();

// Signed-in visitors go straight to their dashboard.
fetch('/api/me').then((r) => {
  if (!r.ok) return;
  const start = document.getElementById('start-link');
  start.href = '/app';
  start.dataset.i18n = 'nav.dashboard';
  start.textContent = t('nav.dashboard');
  document.getElementById('login-link').hidden = true;
}).catch(() => {});
