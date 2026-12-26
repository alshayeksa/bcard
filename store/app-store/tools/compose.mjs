// Builds the App Store screenshots (1290x2796) from raw simulator captures in ../raw.
// Usage: node store/app-store/tools/compose.mjs
import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import url from 'node:url';
const here = path.dirname(url.fileURLToPath(import.meta.url)); const root = path.join(here, '..');
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const shots = [
  ['view', 'بطاقة أعمالك في رابط واحد', 'بالعربية والإنجليزية، تفتح في أي جوال', 'Your business card in one link', 'In Arabic and English, opens on any phone'],
  ['qr', 'شاركها برمز QR', 'يمسحه من أمامك بكاميرا جواله', 'Share it with a QR code', 'They scan it with their phone camera'],
  ['home', 'أكثر من بطاقة', 'لعملك ولمشروعك، ولكل بطاقة رابطها', 'More than one card', 'For your job and your project, each with its link'],
  ['edit', 'عدّلها متى شئت', 'تتحدث عند كل من يملك رابطها', 'Edit it any time', 'It updates for everyone who has the link'],
  ['view2', 'ألوان تناسب هويتك', 'لكل بطاقة لونها ورابطها', 'Colours to match your brand', 'Each card has its own colour and link'],
];
for (const lang of ['ar', 'en']) {
  fs.mkdirSync(path.join(root, 'screenshots', lang), { recursive: true });
  shots.forEach(([name, ta, sa, te, se], n) => {
    const raw = path.join(root, 'raw', `${lang}-${name}.png`); if (!fs.existsSync(raw)) { console.log('missing', raw); return; }
    const out = path.join(root, 'screenshots', lang, `${n + 1}-${name}.png`);
    const q = new URLSearchParams({ dir: lang === 'ar' ? 'rtl' : 'ltr', t: lang === 'ar' ? ta : te, s: lang === 'ar' ? sa : se, img: url.pathToFileURL(raw).href });
    execFileSync(edge, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', '--window-size=1290,2796', '--virtual-time-budget=4000', '--allow-file-access-from-files', `--screenshot=${out}`, url.pathToFileURL(path.join(here, 'compose.html')).href + '?' + q], { stdio: 'ignore' });
    console.log('wrote', path.relative(root, out));
  });
}
