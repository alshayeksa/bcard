// Builds the Google Play graphics: phone screenshots (1290x2292), feature graphics (1024x500) and the 512 icon.
// Usage: node store/google-play/compose.mjs   (raw emulator captures in ./raw)
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import url from 'node:url';
const here = path.dirname(url.fileURLToPath(import.meta.url));
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const shot = (out, w, h, href) => { execFileSync(edge, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${w},${h}`, '--virtual-time-budget=4000', '--allow-file-access-from-files', `--screenshot=${out}`, href], { stdio: 'ignore' }); console.log('wrote', path.relative(here, out)); };
const shots = [
  ['view', 'بطاقة أعمالك في رابط واحد', 'بالعربية والإنجليزية، تفتح في أي جوال', 'Your business card in one link', 'In Arabic and English, opens on any phone'],
  ['qr', 'شاركها برمز QR', 'يمسحه من أمامك بكاميرا جواله', 'Share it with a QR code', 'They scan it with their phone camera'],
  ['home', 'أكثر من بطاقة', 'لعملك ولمشروعك، ولكل بطاقة رابطها', 'More than one card', 'For your job and your project, each with its link'],
  ['edit', 'عدّلها متى شئت', 'تتحدث عند كل من يملك رابطها', 'Edit it any time', 'It updates for everyone who has the link'],
];
const compose = url.pathToFileURL(path.join(here, '../app-store/tools/compose.html')).href;
for (const lang of ['ar', 'en']) {
  fs.mkdirSync(path.join(here, 'screenshots', lang), { recursive: true });
  shots.forEach(([name, ta, sa, te, se], n) => {
    const raw = path.join(here, 'raw', `${lang}-${name}.png`); if (!fs.existsSync(raw)) return console.log('missing', raw);
    const q = new URLSearchParams({ play: '1', dir: lang === 'ar' ? 'rtl' : 'ltr', t: lang === 'ar' ? ta : te, s: lang === 'ar' ? sa : se, img: url.pathToFileURL(raw).href });
    shot(path.join(here, 'screenshots', lang, `${n + 1}-${name}.png`), 1290, 2292, compose + '?' + q);
  });
  shot(path.join(here, `feature-graphic-${lang}.png`), 1024, 500, url.pathToFileURL(path.join(here, 'feature.html')).href + '?l=' + lang);
}
