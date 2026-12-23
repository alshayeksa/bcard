import UIKit

/// يرسم البطاقة صورة أفقية 1440×900 للمشاركة، بنفس تصميم صورة الموقع (public/js/card-image.js).
enum CardImage {
    private static let W: CGFloat = 720
    private static let H: CGFloat = 450
    private static let panel: CGFloat = 232
    private static let pad: CGFloat = 40
    private static let ink = UIColor(hex: 0x101623)
    private static let muted = UIColor(hex: 0x5E6778)

    private struct Style {
        let font: UIFont
        let color: UIColor
        let line: CGFloat

        init(_ size: CGFloat, bold: Bool, _ color: UIColor, _ line: CGFloat) {
            font = Tajawal.ui(size, bold: bold, medium: !bold)
            self.color = color
            self.line = line
        }

        var attrs: [NSAttributedString.Key: Any] { [.font: font, .foregroundColor: color] }
    }

    private enum Align {
        case left, right, center
    }

    private static func width(_ value: String, _ st: Style) -> CGFloat {
        (value as NSString).size(withAttributes: st.attrs).width
    }

    private static func line(_ value: String, x: CGFloat, top: CGFloat, _ st: Style, _ align: Align) {
        let w = width(value, st)
        let ox = align == .right ? x - w : (align == .center ? x - w / 2 : x)
        (value as NSString).draw(at: CGPoint(x: ox, y: top + (st.line - st.font.lineHeight) / 2), withAttributes: st.attrs)
    }

    private static func wrap(_ value: String, _ st: Style, _ maxWidth: CGFloat, _ maxLines: Int) -> [String] {
        var out: [String] = []
        for word in value.split(whereSeparator: { $0 == " " || $0 == "\n" || $0 == "\t" }).map(String.init) {
            if let last = out.last, width(last + " " + word, st) <= maxWidth {
                out[out.count - 1] = last + " " + word
            } else {
                out.append(word)
            }
        }
        if out.count > maxLines {
            out = Array(out.prefix(maxLines))
            out[maxLines - 1] += "…"
        }
        return out
    }

    private static func fit(_ value: String, _ st: Style, _ maxWidth: CGFloat) -> String {
        var v = value
        while v.count > 4 && width(v, st) > maxWidth { v = String(v.dropLast(2)) }
        return v == value ? v : v + "…"
    }

    static func png(data: CardData, lang: String, slug: String, photo: UIImage?, logo: UIImage?) -> Data? {
        render(data: data, lang: lang, slug: slug, photo: photo, logo: logo).pngData()
    }

    static func render(data: CardData, lang: String, slug: String, photo: UIImage?, logo: UIImage?) -> UIImage {
        let rtl = lang == "ar"
        let other = rtl ? "en" : "ar"
        let theme = CardRules.themes[data.theme] ?? (0x0A5C4C, 0x14A085)
        let c1 = UIColor(hex: theme.0)
        let c2 = UIColor(hex: theme.1)
        let name = data.name.tr(lang)
        let nameOther = (!data.name[other].isEmpty && data.name[other] != name) ? data.name[other] : ""
        let title = data.title.tr(lang)
        let titleOther = (!data.title[other].isEmpty && !data.title[lang].isEmpty) ? data.title[other] : ""
        let company = [data.company.tr(lang), data.dept.tr(lang)].filter { !$0.isEmpty }.joined(separator: " · ")

        let panelX: CGFloat = rtl ? 0 : W - panel
        let textEdge: CGFloat = rtl ? W - pad : pad
        let textWidth = W - panel - pad * 2
        let align: Align = rtl ? .right : .left

        let format = UIGraphicsImageRendererFormat()
        format.scale = 2
        format.opaque = false
        return UIGraphicsImageRenderer(size: CGSize(width: W, height: H), format: format).image { ctx in
            let cg = ctx.cgContext
            UIBezierPath(roundedRect: CGRect(x: 0, y: 0, width: W, height: H), cornerRadius: 16).addClip()
            UIColor.white.setFill()
            cg.fill(CGRect(x: 0, y: 0, width: W, height: H))

            func block(_ value: String, _ top: CGFloat, _ st: Style, _ maxLines: Int = 2) -> CGFloat {
                let lines = wrap(value, st, textWidth, maxLines)
                for (i, l) in lines.enumerated() {
                    line(fit(l, st, textWidth), x: textEdge, top: top + CGFloat(i) * st.line, st, align)
                }
                return top + CGFloat(lines.count) * st.line
            }

            // الاسم والمسمى والجهة من الأعلى
            let nameSize: CGFloat = name.count > 30 ? 26 : (name.count > 20 ? 31 : 36)
            var y = block(name, pad, Style(nameSize, bold: true, ink, nameSize * 1.3))
            if !nameOther.isEmpty { y = block(nameOther, y + 3, Style(17, bold: false, muted, 24), 1) }
            y += 14
            c2.setFill()
            cg.fill(CGRect(x: rtl ? textEdge - 44 : textEdge, y: y, width: 44, height: 3))
            y += 3
            if !title.isEmpty { y = block(title, y + 14, Style(19, bold: true, c1, 27)) }
            if !titleOther.isEmpty { y = block(titleOther, y + 2, Style(15, bold: false, muted, 22), 1) }
            if !company.isEmpty { _ = block(company, y + 6, Style(16, bold: true, ink, 24), 1) }

            // بيانات التواصل من الأسفل
            var contacts: [(String, Int)] = []
            for p in data.phones.prefix(2) { contacts.append((p.v, 0)) }
            for e in data.emails.prefix(1) { contacts.append((e.v, 1)) }
            if let site = data.links.map({ CardRules.normUrl($0.v) }).first(where: { !$0.isEmpty }) {
                contacts.append((CardRules.prettyUrl(site), 2))
            }
            let row: CGFloat = 24
            let gap: CGFloat = 9
            let cst = Style(16, bold: false, ink, row)
            y = H - 34 - CGFloat(contacts.count) * row - CGFloat(max(0, contacts.count - 1)) * gap
            for (value, kind) in contacts {
                cg.saveGState()
                cg.translateBy(x: rtl ? textEdge - 20 : textEdge, y: y + 2)
                cg.scaleBy(x: 20.0 / 24.0, y: 20.0 / 24.0)
                let p = UIBezierPath()
                switch kind {
                case 0:
                    p.append(UIBezierPath(roundedRect: CGRect(x: 7, y: 2.5, width: 10, height: 19), cornerRadius: 1.5))
                    p.move(to: CGPoint(x: 11, y: 18))
                    p.addLine(to: CGPoint(x: 13, y: 18))
                case 1:
                    p.append(UIBezierPath(roundedRect: CGRect(x: 3, y: 5, width: 18, height: 14), cornerRadius: 1.5))
                    p.move(to: CGPoint(x: 3.5, y: 7.5))
                    p.addLine(to: CGPoint(x: 12, y: 13))
                    p.addLine(to: CGPoint(x: 20.5, y: 7.5))
                default:
                    p.append(UIBezierPath(ovalIn: CGRect(x: 3, y: 3, width: 18, height: 18)))
                    p.move(to: CGPoint(x: 3, y: 12))
                    p.addLine(to: CGPoint(x: 21, y: 12))
                    p.append(UIBezierPath(ovalIn: CGRect(x: 8, y: 3, width: 8, height: 18)))
                }
                p.lineWidth = 1.7
                p.lineCapStyle = .round
                p.lineJoinStyle = .round
                c1.setStroke()
                p.stroke()
                cg.restoreGState()
                // الأرقام والبريد والروابط تُكتب من اليسار إلى اليمين حتى في البطاقة العربية
                line("\u{2066}" + fit(value, cst, textWidth - 30) + "\u{2069}", x: rtl ? textEdge - 30 : textEdge + 30, top: y, cst, align)
                y += row + gap
            }

            // اللوحة الملوّنة: الصورة أو الشعار في الأعلى، ورمز QR في الأسفل
            cg.saveGState()
            cg.clip(to: CGRect(x: panelX, y: 0, width: panel, height: H))
            if let gradient = CGGradient(colorsSpace: CGColorSpaceCreateDeviceRGB(), colors: [c1.cgColor, c2.cgColor] as CFArray, locations: [0, 1]) {
                cg.drawLinearGradient(gradient, start: CGPoint(x: panelX, y: 0), end: CGPoint(x: panelX + panel, y: H), options: [])
            }
            UIColor.white.withAlphaComponent(0.1).setFill()
            cg.fillEllipse(in: CGRect(x: panelX + panel - 10 - 120, y: -20 - 120, width: 240, height: 240))
            cg.restoreGState()

            let cx = panelX + panel / 2
            if let photo = photo {
                let r: CGFloat = 46
                let cy = 36 + r
                UIColor.white.setFill()
                cg.fillEllipse(in: CGRect(x: cx - r - 3, y: cy - r - 3, width: (r + 3) * 2, height: (r + 3) * 2))
                cg.saveGState()
                UIBezierPath(ovalIn: CGRect(x: cx - r, y: cy - r, width: r * 2, height: r * 2)).addClip()
                let k = (r * 2) / min(photo.size.width, photo.size.height)
                let w = photo.size.width * k
                let h = photo.size.height * k
                photo.draw(in: CGRect(x: cx - w / 2, y: cy - h / 2, width: w, height: h))
                cg.restoreGState()
            } else if let logo = logo, logo.size.width > 0, logo.size.height > 0 {
                let k = min(132 / logo.size.width, 52 / logo.size.height)
                let lw = logo.size.width * k
                let lh = logo.size.height * k
                UIColor.white.setFill()
                UIBezierPath(roundedRect: CGRect(x: cx - lw / 2 - 12, y: 40, width: lw + 24, height: lh + 16), cornerRadius: 10).fill()
                logo.draw(in: CGRect(x: cx - lw / 2, y: 48, width: lw, height: lh))
            } else {
                UIColor.white.withAlphaComponent(0.18).setFill()
                cg.fillEllipse(in: CGRect(x: cx - 44, y: 82 - 44, width: 88, height: 88))
                let ini = CardRules.initials(name)
                if !ini.isEmpty { line(ini, x: cx, top: 82 - 22, Style(34, bold: true, .white, 44), .center) }
            }

            let qrSize: CGFloat = 150
            let capLine: CGFloat = 22
            let siteLine: CGFloat = 19
            let qrTop = H - 30 - siteLine - 3 - capLine - 12 - qrSize
            UIColor.white.setFill()
            UIBezierPath(roundedRect: CGRect(x: cx - qrSize / 2, y: qrTop, width: qrSize, height: qrSize), cornerRadius: 8).fill()
            if let qr = QR.image(Config.cardUrl(slug)) {
                cg.saveGState()
                cg.interpolationQuality = .none
                // رمز Core Image يحمل هامشه الأبيض، فيكفي هامش صغير حوله
                qr.draw(in: CGRect(x: cx - qrSize / 2 + 3, y: qrTop + 3, width: qrSize - 6, height: qrSize - 6))
                cg.restoreGState()
            }
            let caption = rtl ? "امسح الرمز لفتح البطاقة" : "Scan to open the card"
            line(caption, x: cx, top: qrTop + qrSize + 12, Style(15, bold: true, .white, capLine), .center)
            let sst = Style(13, bold: false, UIColor.white.withAlphaComponent(0.82), siteLine)
            line(fit(Config.cardLabel(slug), sst, panel - 24), x: cx, top: qrTop + qrSize + 12 + capLine + 3, sst, .center)
        }
    }
}
