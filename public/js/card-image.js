// Draws the card as a landscape image (1440x900) for sharing and download.
import { THEMES, tr, hasLang, normUrl, prettyUrl, initials } from './card-core.js';

const W = 720, H = 450, SCALE = 2, PANEL = 232, PAD = 40;
const INK = '#101623', MUTED = '#5E6778';
const FONT = '"Plus Jakarta Sans", "IBM Plex Sans Arabic", system-ui, sans-serif';
const CAPTION = { ar: 'امسح الرمز لفتح البطاقة', en: 'Scan to open the card' };

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('image'));
    img.src = src;
  });
}

export function cardFileName(data, lang) {
  return (tr(data, 'name', lang).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').trim() || 'card') + '.png';
}

// Plain-text version of the card, sent along with the image.
export function cardText(data, lang, url) {
  const other = lang === 'ar' ? 'en' : 'ar';
  const L = lang === 'ar' ? { phone: 'الجوال', email: 'البريد', card: 'البطاقة الرقمية' } : { phone: 'Mobile', email: 'Email', card: 'Digital card' };
  const lines = [tr(data, 'name', lang)];
  if (hasLang(data, other) && data.name[other] !== lines[0]) lines.push(data.name[other]);
  for (const f of ['title', 'company']) { const v = tr(data, f, lang); if (v) lines.push(v); }
  lines.push('');
  // Without spaces, phones and chat apps turn the number into a link.
  for (const p of data.phones) lines.push(`${L.phone}: ${p.v.replace(/[^\d+]/g, '')}`);
  for (const e of data.emails) lines.push(`${L.email}: ${e.v}`);
  lines.push(`${L.card}: ${url}`);
  return lines.join('\n');
}

export async function renderCardPng(data, lang, slug, origin = location.origin) {
  const rtl = lang === 'ar';
  const other = rtl ? 'en' : 'ar';
  const [c1, c2] = THEMES[data.theme] || THEMES.emerald;
  const name = tr(data, 'name', lang);
  const nameOther = data.name[other] && data.name[other] !== name ? data.name[other] : '';
  const title = tr(data, 'title', lang);
  const titleOther = data.title[other] && data.title[lang] ? data.title[other] : '';
  const company = [tr(data, 'company', lang), tr(data, 'dept', lang)].filter(Boolean).join(' · ');
  const host = origin.replace(/^https?:\/\//, '');

  const [qr, photo, logo] = await Promise.all([
    loadImage(`/${slug}/qr.svg`),
    data.photo ? loadImage(data.photo).catch(() => null) : null,
    data.logo ? loadImage(data.logo).catch(() => null) : null,
    document.fonts.load(`800 36px ${FONT}`, name + nameOther + '0123456789'),
    document.fonts.load(`500 16px ${FONT}`, title + company + CAPTION[lang]),
    document.fonts.load(`700 19px ${FONT}`, title + CAPTION[lang]),
  ]);

  const canvas = document.createElement('canvas');
  canvas.width = W * SCALE;
  canvas.height = H * SCALE;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas');
  ctx.scale(SCALE, SCALE);
  ctx.imageSmoothingQuality = 'high';

  // Text column on the reading side, colour panel on the other.
  const panelX = rtl ? 0 : W - PANEL;
  const textEdge = rtl ? W - PAD : PAD; // the edge the text hangs from
  const textWidth = W - PANEL - PAD * 2;
  const align = rtl ? 'right' : 'left';
  const isArabic = (s) => /[\u0600-\u06FF]/.test(s);

  const setFont = (st) => { ctx.font = `${st.weight} ${st.size}px ${FONT}`; };
  function line(value, x, top, st, al = align) {
    setFont(st);
    ctx.fillStyle = st.color;
    ctx.textAlign = al;
    ctx.direction = isArabic(value) ? 'rtl' : 'ltr';
    const m = ctx.measureText(value);
    const asc = m.fontBoundingBoxAscent || st.size * 0.8, desc = m.fontBoundingBoxDescent || st.size * 0.2;
    ctx.fillText(value, x, top + (st.line - asc - desc) / 2 + asc);
  }
  function wrap(value, st, width, maxLines) {
    setFont(st);
    const out = [];
    for (const word of value.split(/\s+/).filter(Boolean)) {
      const joined = out.length ? out[out.length - 1] + ' ' + word : word;
      if (out.length && ctx.measureText(joined).width <= width) out[out.length - 1] = joined; else out.push(word);
    }
    if (out.length > maxLines) { out.length = maxLines; out[maxLines - 1] += '…'; }
    return out;
  }
  function fit(value, st, width) { // shortens one line so it never crosses into the panel
    setFont(st);
    let v = value;
    while (v.length > 4 && ctx.measureText(v).width > width) v = v.slice(0, -2);
    return v === value ? v : v + '…';
  }
  function block(value, top, st, maxLines = 2) {
    const lines = wrap(value, st, textWidth, maxLines);
    lines.forEach((l, i) => line(fit(l, st, textWidth), textEdge, top + i * st.line, st));
    return top + lines.length * st.line;
  }

  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 16);
  ctx.clip();
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);

  // Name, title and organisation hang from the top edge.
  const nameSize = name.length > 30 ? 26 : name.length > 20 ? 31 : 36;
  let y = block(name, PAD, { size: nameSize, weight: isArabic(name) ? 700 : 800, color: INK, line: nameSize * 1.3 });
  if (nameOther) y = block(nameOther, y + 3, { size: 17, weight: 500, color: MUTED, line: 24 }, 1);
  y += 14;
  ctx.fillStyle = c2;
  ctx.fillRect(rtl ? textEdge - 44 : textEdge, y, 44, 3);
  y += 3;
  if (title) y = block(title, y + 14, { size: 19, weight: 700, color: c1, line: 27 });
  if (titleOther) y = block(titleOther, y + 2, { size: 15, weight: 500, color: MUTED, line: 22 }, 1);
  if (company) block(company, y + 6, { size: 16, weight: 600, color: INK, line: 24 }, 1);

  // Contact details sit on the bottom edge.
  const mail = (p) => { p.roundRect(3, 5, 18, 14, 1.5); p.moveTo(3.5, 7.5); p.lineTo(12, 13); p.lineTo(20.5, 7.5); };
  const phone = (p) => { p.roundRect(7, 2.5, 10, 19, 1.5); p.moveTo(11, 18); p.lineTo(13, 18); };
  const globe = (p) => { p.arc(12, 12, 9, 0, Math.PI * 2); p.moveTo(3, 12); p.lineTo(21, 12); p.moveTo(16, 12); p.ellipse(12, 12, 4, 9, 0, 0, Math.PI * 2); };
  const site = data.links.map((l) => normUrl(l.v)).find(Boolean);
  const contacts = [
    ...data.phones.slice(0, 2).map((p) => ({ v: p.v, draw: phone })),
    ...data.emails.slice(0, 1).map((e) => ({ v: e.v, draw: mail })),
    ...(site ? [{ v: prettyUrl(site), draw: globe }] : []),
  ];
  const row = 24, gap = 9, cst = { size: 16, weight: 500, color: INK, line: row };
  y = H - 34 - contacts.length * row - Math.max(0, contacts.length - 1) * gap;
  for (const c of contacts) {
    ctx.save();
    ctx.translate(rtl ? textEdge - 20 : textEdge, y + 2);
    ctx.scale(20 / 24, 20 / 24);
    ctx.strokeStyle = c1; ctx.lineWidth = 1.7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); c.draw(ctx); ctx.stroke();
    ctx.restore();
    line(fit(c.v, cst, textWidth - 30), rtl ? textEdge - 30 : textEdge + 30, y, cst);
    y += row + gap;
  }

  // Colour panel: photo or logo on top, QR code and its caption at the bottom.
  const grad = ctx.createLinearGradient(panelX, 0, panelX + PANEL, H);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(panelX, 0, PANEL, H);
  ctx.fillStyle = 'rgba(255,255,255,.1)';
  ctx.beginPath(); ctx.arc(panelX + PANEL - 10, -20, 120, 0, Math.PI * 2); ctx.fill();
  const cx = panelX + PANEL / 2;
  if (photo) {
    const r = 46, cy = 36 + r, s = Math.min(photo.naturalWidth, photo.naturalHeight);
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
    ctx.drawImage(photo, (photo.naturalWidth - s) / 2, (photo.naturalHeight - s) / 2, s, s, cx - r, cy - r, r * 2, r * 2);
    ctx.restore();
  } else if (logo) {
    const k = Math.min(132 / logo.naturalWidth, 52 / logo.naturalHeight), lw = logo.naturalWidth * k, lh = logo.naturalHeight * k;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.roundRect(cx - lw / 2 - 12, 40, lw + 24, lh + 16, 10); ctx.fill();
    ctx.drawImage(logo, cx - lw / 2, 48, lw, lh);
  } else {
    const ini = initials(name);
    ctx.fillStyle = 'rgba(255,255,255,.18)';
    ctx.beginPath(); ctx.arc(cx, 82, 44, 0, Math.PI * 2); ctx.fill();
    if (ini) line(ini, cx, 82 - 22, { size: 34, weight: 700, color: '#fff', line: 44 }, 'center');
  }
  const qrSize = 150, capLine = 22, siteLine = 19;
  const qrTop = H - 30 - siteLine - 3 - capLine - 12 - qrSize;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.roundRect(cx - qrSize / 2, qrTop, qrSize, qrSize, 8); ctx.fill();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(qr, cx - qrSize / 2 + 4, qrTop + 4, qrSize - 8, qrSize - 8);
  ctx.imageSmoothingEnabled = true;
  line(CAPTION[lang], cx, qrTop + qrSize + 12, { size: 15, weight: 700, color: '#fff', line: capLine }, 'center');
  const sst = { size: 13, weight: 500, color: 'rgba(255,255,255,.82)', line: siteLine };
  line(fit(`${host}/${slug}`, sst, PANEL - 24), cx, qrTop + qrSize + 12 + capLine + 3, sst, 'center');

  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('blob'))), 'image/png'));
}
