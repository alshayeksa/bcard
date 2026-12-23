import { tr, normUrl, socialUrl, SOCIALS } from '../public/js/card-core.js';

const enc = new TextEncoder();

// Escapes a value for a vCard 3.0 text property.
export function vEsc(s) {
  return String(s ?? '').replace(/\\/g, '\\\\').replace(/\r\n?|\n/g, '\\n').replace(/([,;])/g, '\\$1');
}

// Folds a content line at 75 octets without splitting a UTF-8 character.
export function fold(line) {
  let out = '';
  let cur = '';
  let bytes = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (bytes + b > 75) {
      out += cur + '\r\n ';
      cur = '';
      bytes = 1;
    }
    cur += ch;
    bytes += b;
  }
  return out + cur;
}

function base64(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

const TEL_TYPE = { mobile: 'CELL,VOICE', work: 'WORK,VOICE', home: 'HOME,VOICE', fax: 'WORK,FAX' };

export function buildVCard(d, lang, cardUrl, photoJpeg) {
  const name = tr(d, 'name', lang);
  const parts = name.split(/\s+/).filter(Boolean);
  const given = parts[0] || '';
  const family = parts.slice(1).join(' ');
  const title = tr(d, 'title', lang);
  const company = tr(d, 'company', lang);
  const dept = tr(d, 'dept', lang);
  const bio = tr(d, 'bio', lang);
  const address = tr(d, 'address', lang);
  const L = ['BEGIN:VCARD', 'VERSION:3.0'];
  L.push(`N:${vEsc(family)};${vEsc(given)};;;`);
  L.push(`FN:${vEsc(name)}`);
  if (company || dept) L.push(`ORG:${vEsc(company)}${dept ? ';' + vEsc(dept) : ''}`);
  if (title) L.push(`TITLE:${vEsc(title)}`);
  d.phones.forEach((p, i) => {
    const num = p.v.replace(/[^\d+]/g, '');
    L.push(`TEL;TYPE=${TEL_TYPE[p.type] || TEL_TYPE.mobile}${i === 0 ? ',PREF' : ''}:${num}`);
  });
  d.emails.forEach((e, i) => L.push(`EMAIL;TYPE=INTERNET,${e.type === 'personal' ? 'HOME' : 'WORK'}${i === 0 ? ',PREF' : ''}:${vEsc(e.v)}`));
  for (const l of d.links) {
    const u = normUrl(l.v);
    if (u) L.push(`URL:${u}`);
  }
  L.push(`URL:${cardUrl}`);
  if (address) L.push(`ADR;TYPE=WORK:;;${vEsc(address)};;;;`);
  for (const k of Object.keys(SOCIALS)) {
    const u = socialUrl(k, d.socials[k]);
    if (u) L.push(`X-SOCIALPROFILE;TYPE=${k}:${u}`);
  }
  if (bio) L.push(`NOTE:${vEsc(bio)}`);
  if (photoJpeg && photoJpeg.length) L.push(`PHOTO;ENCODING=b;TYPE=JPEG:${base64(photoJpeg)}`);
  L.push(`REV:${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}`);
  L.push('END:VCARD');
  return L.map(fold).join('\r\n') + '\r\n';
}
