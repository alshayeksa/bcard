// Brand icons (simple-icons, 24x24 filled paths) for both native apps.
// Kotlin gets the path string (Compose parses it). Swift gets move/line/curve calls, since SwiftUI has no path parser.
// Usage: node scripts/gen-app-icons.mjs
import fs from 'node:fs';
import svgpath from 'svgpath';
import * as si from 'simple-icons';

const brands = { whatsapp: 'siWhatsapp', linkedin: 'siLinkedin', x: 'siX', instagram: 'siInstagram', snapchat: 'siSnapchat', tiktok: 'siTiktok', youtube: 'siYoutube', telegram: 'siTelegram', facebook: 'siFacebook', github: 'siGithub' };
const n = (v) => String(Math.round(v * 1000) / 1000);
const kt = [], sw = [];
for (const [key, id] of Object.entries(brands)) {
  const d = si[id].path;
  kt.push(`    "${key}" to "${d}",`);
  const calls = [];
  let cx = 0, cy = 0;
  svgpath(d).abs().unarc().unshort().iterate((s) => {
    const [c, ...a] = s;
    if (c === 'M') { calls.push(`p.move(to: CGPoint(x: ${n(a[0])}, y: ${n(a[1])}))`); [cx, cy] = a; }
    else if (c === 'L') { calls.push(`p.addLine(to: CGPoint(x: ${n(a[0])}, y: ${n(a[1])}))`); [cx, cy] = a; }
    else if (c === 'H') { cx = a[0]; calls.push(`p.addLine(to: CGPoint(x: ${n(cx)}, y: ${n(cy)}))`); }
    else if (c === 'V') { cy = a[0]; calls.push(`p.addLine(to: CGPoint(x: ${n(cx)}, y: ${n(cy)}))`); }
    else if (c === 'C') { calls.push(`p.addCurve(to: CGPoint(x: ${n(a[4])}, y: ${n(a[5])}), control1: CGPoint(x: ${n(a[0])}, y: ${n(a[1])}), control2: CGPoint(x: ${n(a[2])}, y: ${n(a[3])}))`); cx = a[4]; cy = a[5]; }
    else if (c === 'Q') { calls.push(`p.addQuadCurve(to: CGPoint(x: ${n(a[2])}, y: ${n(a[3])}), control: CGPoint(x: ${n(a[0])}, y: ${n(a[1])}))`); cx = a[2]; cy = a[3]; }
    else if (c === 'Z' || c === 'z') calls.push('p.closeSubpath()');
    else throw new Error(`unexpected ${c} in ${key}`);
  });
  sw.push(`    private static func ${key}(_ p: inout Path) {\n        ${calls.join('\n        ')}\n    }`);
}
fs.writeFileSync('android/app/src/main/java/ai/alshaye/bcard/BrandPaths.kt', `package ai.alshaye.bcard

// مولَّد من scripts/gen-app-icons.mjs (simple-icons، مربع 24×24). لا تعدّله يدويًا.
internal val BRAND_PATHS: Map<String, String> = mapOf(
${kt.join('\n')}
)
`);
if (fs.existsSync('ios/Bcard')) fs.writeFileSync('ios/Bcard/BrandPaths.swift', `import SwiftUI

// مولَّد من scripts/gen-app-icons.mjs (simple-icons، مربع 24×24). لا تعدّله يدويًا.
enum BrandPaths {
    static let keys: Set<String> = [${Object.keys(brands).map((k) => `"${k}"`).join(', ')}]

    /** مسار الأيقونة في مربع 24×24، أو مسار فارغ لمفتاح غير معروف. */
    static func path(_ key: String) -> Path {
        var p = Path()
        switch key {
${Object.keys(brands).map((k) => `        case "${k}": ${k}(&p)`).join('\n')}
        default: break
        }
        return p
    }

${sw.join('\n\n')}
}
`);
console.log('brand icons:', Object.keys(brands).join(', '));
