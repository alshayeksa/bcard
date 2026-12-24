import Foundation

enum Config {
    /// العنوان المبني في التطبيق: يبقى مرجعًا دائمًا إن تعذّر الوصول إلى العنوان المحفوظ.
    static let defaultBase = "https://bcard.alshaye.ai"
    /// عنوان الموقع الحالي. يتغيّر من لوحة التحكم (إعدادات التطبيق) ويُحفظ على الجهاز.
    private(set) static var base: String = cleanBase(UserDefaults.standard.string(forKey: "siteUrl")) ?? defaultBase
    static var host: String { URL(string: base)?.host ?? "bcard.alshaye.ai" }

    static let version = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "1.0"
    static let build = Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") ?? 0
    static let userAgent = "bcard-ios/" + version

    /// عنوان https بلا مسار، أو nil إن لم يكن صالحًا.
    static func cleanBase(_ value: String?) -> String? {
        guard let value = value, let u = URL(string: value), u.scheme == "https", let h = u.host, !h.isEmpty,
              u.path.isEmpty || u.path == "/", u.query == nil, u.user == nil else { return nil }
        return "https://" + h + (u.port.map { ":\($0)" } ?? "")
    }

    static func setBase(_ value: String) {
        guard let clean = cleanBase(value), clean != base else { return }
        base = clean
        UserDefaults.standard.set(clean == defaultBase ? nil : clean, forKey: "siteUrl")
    }

    /// معرّف عشوائي لهذا التثبيت، لعدّ الأجهزة في الإحصائيات فقط.
    static let deviceId: String = {
        let d = UserDefaults.standard
        if let id = d.string(forKey: "deviceId") { return id }
        let id = UUID().uuidString.lowercased()
        d.set(id, forKey: "deviceId")
        return id
    }()

    static func cardUrl(_ slug: String) -> String { base + "/" + slug }
    static func cardLabel(_ slug: String) -> String { host + "/" + slug }
}

/// نص بلغتين.
struct Bi: Equatable {
    var ar = ""
    var en = ""

    subscript(lang: String) -> String {
        get { lang == "en" ? en : ar }
        set { if lang == "en" { en = newValue } else { ar = newValue } }
    }

    /// القيمة بهذه اللغة، وإن كانت فارغة فباللغة الأخرى.
    func tr(_ lang: String) -> String {
        let v = self[lang]
        return v.isEmpty ? self[lang == "ar" ? "en" : "ar"] : v
    }
}

// المعرّف id للواجهة فقط (قوائم التعديل)، ولا يدخل في المقارنة ولا يُرسل إلى الخادم.
struct Phone: Equatable, Identifiable {
    var id = UUID()
    var v = ""
    var type = "mobile"
    var wa = false
    static func == (a: Phone, b: Phone) -> Bool { a.v == b.v && a.type == b.type && a.wa == b.wa }
}

struct Email: Equatable, Identifiable {
    var id = UUID()
    var v = ""
    var type = "work"
    static func == (a: Email, b: Email) -> Bool { a.v == b.v && a.type == b.type }
}

struct Link: Equatable, Identifiable {
    var id = UUID()
    var v = ""
    var label = ""
    static func == (a: Link, b: Link) -> Bool { a.v == b.v && a.label == b.label }
}

struct CardData: Equatable {
    var name = Bi()
    var title = Bi()
    var company = Bi()
    var dept = Bi()
    var bio = Bi()
    var address = Bi()
    var map = ""
    var phones: [Phone] = []
    var emails: [Email] = []
    var links: [Link] = []
    var socials: [String: String] = [:]
    var theme = "emerald"
    var defLang = "ar"
    var photo = ""
    var logo = ""

    func hasLang(_ lang: String) -> Bool { !name[lang].isEmpty }
    var bilingual: Bool { hasLang("ar") && hasLang("en") }

    /// اللغة التي تُعرض بها البطاقة أولاً: الافتراضية إن كان لها اسم، وإلا الأخرى.
    var firstLang: String {
        let other = defLang == "ar" ? "en" : "ar"
        return hasLang(defLang) || !hasLang(other) ? defLang : other
    }

    init() {}

    init(json: [String: Any]?) {
        guard let o = json else { return }
        func bi(_ k: String) -> Bi {
            let d = o[k] as? [String: Any]
            return Bi(ar: d?["ar"] as? String ?? "", en: d?["en"] as? String ?? "")
        }
        func list(_ k: String) -> [[String: Any]] { (o[k] as? [Any] ?? []).compactMap { $0 as? [String: Any] } }
        name = bi("name"); title = bi("title"); company = bi("company"); dept = bi("dept")
        bio = bi("bio"); address = bi("address")
        map = o["map"] as? String ?? ""
        phones = list("phones").map {
            let t = $0["type"] as? String ?? ""
            return Phone(v: $0["v"] as? String ?? "", type: t.isEmpty ? "mobile" : t, wa: $0["wa"] as? Bool ?? false)
        }
        emails = list("emails").map {
            let t = $0["type"] as? String ?? ""
            return Email(v: $0["v"] as? String ?? "", type: t.isEmpty ? "work" : t)
        }
        links = list("links").map { Link(v: $0["v"] as? String ?? "", label: $0["label"] as? String ?? "") }
        if let s = o["socials"] as? [String: Any] {
            for k in CardRules.socialKeys {
                if let v = s[k] as? String, !v.isEmpty { socials[k] = v }
            }
        }
        let t = o["theme"] as? String ?? ""
        theme = CardRules.themes[t] != nil ? t : "emerald"
        defLang = (o["defLang"] as? String) == "en" ? "en" : "ar"
        photo = o["photo"] as? String ?? ""
        logo = o["logo"] as? String ?? ""
    }

    func toJson() -> [String: Any] {
        func bi(_ b: Bi) -> [String: Any] { ["ar": b.ar, "en": b.en] }
        return [
            "name": bi(name), "title": bi(title), "company": bi(company), "dept": bi(dept),
            "bio": bi(bio), "address": bi(address), "map": map,
            "phones": phones.map { ["v": $0.v, "type": $0.type, "wa": $0.wa] as [String: Any] },
            "emails": emails.map { ["v": $0.v, "type": $0.type] as [String: Any] },
            "links": links.map { ["v": $0.v, "label": $0.label] as [String: Any] },
            "socials": socials,
            "theme": theme, "defLang": defLang, "photo": photo, "logo": logo,
        ]
    }
}

struct Card: Equatable, Identifiable {
    var id = ""
    var slug = ""
    var data = CardData()
    var views = 0
    var saves = 0
    var createdAt = 0
    var updatedAt = 0

    init(id: String = "", slug: String = "", data: CardData = CardData()) {
        self.id = id
        self.slug = slug
        self.data = data
    }

    init(json o: [String: Any]) {
        id = o["id"] as? String ?? ""
        slug = o["slug"] as? String ?? ""
        data = CardData(json: o["data"] as? [String: Any])
        views = (o["views"] as? NSNumber)?.intValue ?? 0
        saves = (o["saves"] as? NSNumber)?.intValue ?? 0
        createdAt = (o["createdAt"] as? NSNumber)?.intValue ?? 0
        updatedAt = (o["updatedAt"] as? NSNumber)?.intValue ?? 0
    }
}

struct User: Equatable {
    var id = ""
    var email = ""
    var name = ""
    var lang = "ar"
    var isAdmin = false

    init(id: String = "", email: String = "", name: String = "", lang: String = "ar") {
        self.id = id
        self.email = email
        self.name = name
        self.lang = lang
    }

    init(json o: [String: Any]) {
        id = o["id"] as? String ?? ""
        email = o["email"] as? String ?? ""
        name = o["name"] as? String ?? ""
        lang = (o["lang"] as? String) == "en" ? "en" : "ar"
        isAdmin = o["isAdmin"] as? Bool ?? false
    }
}

/// نتيجة فحص الرابط. reason: slug_taken | slug_invalid | slug_premium | slug_blocked
struct SlugCheck: Equatable {
    var ok = false
    var reason = ""
    var price = ""
    var category = ""
    var suggest = ""

    init(ok: Bool, reason: String = "") {
        self.ok = ok
        self.reason = reason
    }

    init(json o: [String: Any]) {
        ok = o["ok"] as? Bool ?? false
        reason = o["reason"] as? String ?? ""
        if let n = o["price"] as? NSNumber {
            let d = n.doubleValue
            price = d == d.rounded() ? String(Int64(d)) : String(d)
        } else if let s = o["price"] as? String {
            price = s
        }
        category = o["category"] as? String ?? ""
        suggest = o["suggest"] as? String ?? ""
    }
}

struct FieldError: Equatable {
    var field: String
    var code: String
}

struct NameRequest: Equatable, Identifiable {
    var id = UUID()
    var slug: String
    var status: String
    static func == (a: NameRequest, b: NameRequest) -> Bool { a.slug == b.slug && a.status == b.status }
}

struct NameGrant: Equatable, Identifiable {
    var id = UUID()
    var slug: String
    var used: Bool
    static func == (a: NameGrant, b: NameGrant) -> Bool { a.slug == b.slug && a.used == b.used }
}

struct MyNames: Equatable {
    var requests: [NameRequest] = []
    var grants: [NameGrant] = []

    init() {}

    init(json o: [String: Any]) {
        requests = (o["requests"] as? [Any] ?? []).compactMap { $0 as? [String: Any] }.map {
            NameRequest(slug: $0["slug"] as? String ?? "", status: $0["status"] as? String ?? "")
        }
        grants = (o["grants"] as? [Any] ?? []).compactMap { $0 as? [String: Any] }.map {
            NameGrant(slug: $0["slug"] as? String ?? "", used: (($0["used"] as? NSNumber)?.intValue ?? 0) == 1)
        }
    }
}

/// قواعد البطاقة، مطابقة لملف الموقع public/js/card-core.js.
enum CardRules {
    /// المفتاح ← لونا التدرّج (RGB)
    static let themes: [String: (UInt32, UInt32)] = [
        "emerald": (0x0A5C4C, 0x14A085),
        "ocean": (0x0B3C7A, 0x2E86DE),
        "midnight": (0x0F172A, 0x3B4A63),
        "violet": (0x4C1D95, 0x8B5CF6),
        "rose": (0x9F1239, 0xF43F5E),
        "sunset": (0xB45309, 0xF59E0B),
        "teal": (0x115E59, 0x2DD4BF),
        "gold": (0x6B4E16, 0xC9A24B),
        "graphite": (0x18181B, 0x5B5B66),
    ]
    static let themeKeys = ["emerald", "ocean", "midnight", "violet", "rose", "sunset", "teal", "gold", "graphite"]

    /// المفتاح ← (الاسم الظاهر، بداية الرابط)
    static let socials: [String: (String, String)] = [
        "linkedin": ("LinkedIn", "https://www.linkedin.com/in/"),
        "x": ("X", "https://x.com/"),
        "instagram": ("Instagram", "https://www.instagram.com/"),
        "snapchat": ("Snapchat", "https://www.snapchat.com/add/"),
        "tiktok": ("TikTok", "https://www.tiktok.com/@"),
        "youtube": ("YouTube", "https://www.youtube.com/@"),
        "telegram": ("Telegram", "https://t.me/"),
        "facebook": ("Facebook", "https://www.facebook.com/"),
        "github": ("GitHub", "https://github.com/"),
    ]
    static let socialKeys = ["linkedin", "x", "instagram", "snapchat", "tiktok", "youtube", "telegram", "facebook", "github"]

    static let phoneTypes = ["mobile", "work", "home", "fax"]
    static let emailTypes = ["work", "personal"]
    static let maxPhones = 6
    static let maxEmails = 4
    static let maxLinks = 6
    static let maxCards = 10

    private static func matches(_ s: String, _ pattern: String) -> Bool {
        s.range(of: pattern, options: .regularExpression) != nil
    }

    private static func replacing(_ s: String, _ pattern: String, _ with: String) -> String {
        s.replacingOccurrences(of: pattern, with: with, options: .regularExpression)
    }

    static func slugValid(_ s: String) -> Bool { matches(s, "^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$") }

    /// يحوّل ما يكتبه المستخدم إلى شكل الرابط: أحرف صغيرة وأرقام وشرطة.
    static func slugInput(_ s: String) -> String {
        var v = toLatinDigits(s).lowercased()
        v = replacing(v, "[\\s_]+", "-")
        v = replacing(v, "[^a-z0-9-]", "")
        return String(v.prefix(30))
    }

    static func toLatinDigits(_ s: String) -> String {
        var out = String.UnicodeScalarView()
        for u in s.unicodeScalars {
            switch u.value {
            case 0x660...0x669: out.append(Unicode.Scalar(u.value - 0x660 + 0x30)!)
            case 0x6F0...0x6F9: out.append(Unicode.Scalar(u.value - 0x6F0 + 0x30)!)
            default: out.append(u)
            }
        }
        return String(out)
    }

    /// رابط http(s) صالح، أو نص فارغ. يضيف https:// إن غاب البروتوكول.
    static func normUrl(_ v: String) -> String {
        let s = v.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.isEmpty { return "" }
        let full = matches(s, "^[A-Za-z][A-Za-z0-9+.-]*:") ? s : "https://" + s
        guard matches(full, "^[Hh][Tt][Tt][Pp][Ss]?://") else { return "" }
        let rest = String(full[full.range(of: "://")!.upperBound...])
        // اسم النطاق: ما قبل أول / أو ? أو #، بعد حذف بيانات الدخول والمنفذ
        var authority = rest
        if let end = rest.firstIndex(where: { $0 == "/" || $0 == "?" || $0 == "#" }) { authority = String(rest[..<end]) }
        if let at = authority.lastIndex(of: "@") { authority = String(authority[authority.index(after: at)...]) }
        let hostName = replacing(authority, ":[0-9]*$", "")
        guard matches(hostName, "^[A-Za-z0-9\\u0080-\\uFFFF]([A-Za-z0-9\\u0080-\\uFFFF.-]*[A-Za-z0-9\\u0080-\\uFFFF])?$") else { return "" }
        let encoded = full.addingPercentEncoding(withAllowedCharacters: urlAllowed) ?? full
        guard URL(string: encoded) != nil else { return "" }
        return authority.count == rest.count ? encoded + "/" : encoded
    }

    private static let urlAllowed: CharacterSet = {
        var c = CharacterSet.urlQueryAllowed
        c.insert(charactersIn: "#%[]@!$&'()*+,;=:/?")
        return c
    }()

    static func socialUrl(_ key: String, _ value: String) -> String {
        let s = value.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let def = socials[key], !s.isEmpty else { return "" }
        if matches(s, "^[Hh][Tt][Tt][Pp][Ss]?://") { return normUrl(s) }
        if matches(s, "^[A-Za-z0-9-]+(\\.[A-Za-z0-9-]+)+/") { return normUrl("https://" + s) }
        let handle = replacing(s, "^@+", "")
        guard matches(handle, "^[A-Za-z0-9_.\\-]{1,100}$") else { return "" }
        return def.1 + handle
    }

    static func telUrl(_ v: String) -> String { "tel:" + replacing(v, "[^0-9+]", "") }
    static func waUrl(_ v: String) -> String { "https://wa.me/" + replacing(replacing(v, "[^0-9]", ""), "^00", "") }

    static func prettyUrl(_ u: String) -> String {
        guard let c = URLComponents(string: u), let h = c.host else { return u }
        let host = h.hasPrefix("www.") ? String(h.dropFirst(4)) : h
        let path = c.path == "/" ? "" : c.path
        return String((host + path).prefix(60))
    }

    static func initials(_ name: String) -> String {
        let parts = name.split(whereSeparator: { $0 == " " || $0 == "\n" || $0 == "\t" })
        guard let first = parts.first, let a = first.first else { return "" }
        if let u = a.unicodeScalars.first, (0x600...0x6FF).contains(u.value) { return String(a) }
        let b = parts.count > 1 ? (parts.last?.first.map { String($0) } ?? "") : ""
        return (String(a) + b).uppercased()
    }

    private static let ctrl = "[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B\\u202A-\\u202E\\u2066-\\u2069]"

    private static func line(_ v: String, _ max: Int) -> String {
        let s = replacing(replacing(v, ctrl, ""), "\\s+", " ").trimmingCharacters(in: .whitespacesAndNewlines)
        return String(s.prefix(max))
    }

    private static func text(_ v: String, _ max: Int) -> String {
        var s = replacing(v, ctrl, "")
        s = s.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n")
        return String(s.trimmingCharacters(in: .whitespacesAndNewlines).prefix(max))
    }

    /// ينظّف البطاقة قبل الإرسال كما يفعل الخادم: قصّ الفراغات وحذف الصفوف الفارغة.
    static func sanitize(_ d: CardData) -> CardData {
        var o = d
        func bi(_ b: Bi, _ max: Int) -> Bi { Bi(ar: line(b.ar, max), en: line(b.en, max)) }
        o.name = bi(d.name, 80)
        o.title = bi(d.title, 100)
        o.company = bi(d.company, 100)
        o.dept = bi(d.dept, 100)
        o.bio = Bi(ar: text(d.bio.ar, 500), en: text(d.bio.en, 500))
        o.address = bi(d.address, 200)
        o.map = line(d.map, 500)
        o.phones = d.phones.map {
            var p = $0
            p.v = toLatinDigits(line($0.v, 30))
            p.type = phoneTypes.contains($0.type) ? $0.type : "mobile"
            return p
        }.filter { !$0.v.isEmpty }
        o.emails = d.emails.map {
            var e = $0
            e.v = line($0.v, 120).lowercased()
            e.type = emailTypes.contains($0.type) ? $0.type : "work"
            return e
        }.filter { !$0.v.isEmpty }
        o.links = d.links.map {
            var l = $0
            l.v = line($0.v, 500)
            l.label = line($0.label, 40)
            return l
        }.filter { !$0.v.isEmpty }
        var soc: [String: String] = [:]
        for k in socialKeys {
            if let v = d.socials[k] {
                let c = line(v, 200)
                if !c.isEmpty { soc[k] = c }
            }
        }
        o.socials = soc
        o.theme = themes[d.theme] != nil ? d.theme : "emerald"
        o.defLang = d.defLang == "en" ? "en" : "ar"
        return o
    }

    /// أخطاء بطاقة منظّفة، بنفس حقول ورموز الخادم.
    static func validate(_ d: CardData) -> [FieldError] {
        var errs: [FieldError] = []
        if d.name.ar.isEmpty && d.name.en.isEmpty { errs.append(FieldError(field: "name", code: "name_required")) }
        if d.phones.count > maxPhones { errs.append(FieldError(field: "phones", code: "too_many")) }
        if d.emails.count > maxEmails { errs.append(FieldError(field: "emails", code: "too_many")) }
        if d.links.count > maxLinks { errs.append(FieldError(field: "links", code: "too_many")) }
        for (i, p) in d.phones.enumerated() {
            let digits = p.v.unicodeScalars.filter { $0.value >= 0x30 && $0.value <= 0x39 }.count
            if !matches(p.v, "^\\+?[0-9\\s().-]+$") || digits < 5 || digits > 15 {
                errs.append(FieldError(field: "phones.\(i)", code: "phone_invalid"))
            }
        }
        for (i, e) in d.emails.enumerated() where !matches(e.v, "^[^\\s@<>\"]+@[^\\s@<>\"]+\\.[^\\s@<>\"]{2,}$") {
            errs.append(FieldError(field: "emails.\(i)", code: "email_invalid"))
        }
        for (i, l) in d.links.enumerated() where normUrl(l.v).isEmpty {
            errs.append(FieldError(field: "links.\(i)", code: "url_invalid"))
        }
        if !d.map.isEmpty && normUrl(d.map).isEmpty { errs.append(FieldError(field: "map", code: "url_invalid")) }
        for k in socialKeys {
            if let v = d.socials[k], socialUrl(k, v).isEmpty { errs.append(FieldError(field: "socials.\(k)", code: "social_invalid")) }
        }
        return errs
    }

    /// نص البطاقة المرافق لصورتها عند المشاركة.
    static func cardText(_ d: CardData, _ lang: String, _ url: String) -> String {
        let other = lang == "ar" ? "en" : "ar"
        let phone = lang == "ar" ? "الجوال" : "Mobile"
        let email = lang == "ar" ? "البريد" : "Email"
        let card = lang == "ar" ? "البطاقة الرقمية" : "Digital card"
        var lines = [d.name.tr(lang)]
        if d.hasLang(other) && d.name[other] != lines[0] { lines.append(d.name[other]) }
        if !d.title.tr(lang).isEmpty { lines.append(d.title.tr(lang)) }
        if !d.company.tr(lang).isEmpty { lines.append(d.company.tr(lang)) }
        lines.append("")
        for p in d.phones { lines.append("\(phone): \(replacing(p.v, "[^0-9+]", ""))") }
        for e in d.emails { lines.append("\(email): \(e.v)") }
        lines.append("\(card): \(url)")
        return lines.joined(separator: "\n")
    }
}

/// رسالة من لوحة التحكم (توعية أو تسويق) تظهر داخل التطبيق.
struct AppMessage: Identifiable, Equatable {
    var id = ""
    var title = Bi()
    var body = Bi()
    var link = ""

    init(json: [String: Any]) {
        id = json["id"] as? String ?? ""
        let t = json["title"] as? [String: Any] ?? [:]
        let b = json["body"] as? [String: Any] ?? [:]
        title = Bi(ar: t["ar"] as? String ?? "", en: t["en"] as? String ?? "")
        body = Bi(ar: b["ar"] as? String ?? "", en: b["en"] as? String ?? "")
        link = json["link"] as? String ?? ""
    }
}

/// ما يقرؤه التطبيق عند فتحه: أقل رقم بناء مسموح، رابط المتجر، عنوان الموقع، والرسائل.
struct AppConfig: Equatable {
    var minBuild = 0
    var storeUrl = ""
    var siteUrl = ""
    var messages: [AppMessage] = []

    init(json: [String: Any]) {
        minBuild = (json["minBuild"] as? NSNumber)?.intValue ?? 0
        storeUrl = json["storeUrl"] as? String ?? ""
        siteUrl = json["siteUrl"] as? String ?? ""
        messages = (json["messages"] as? [Any] ?? []).compactMap { $0 as? [String: Any] }.map { AppMessage(json: $0) }.filter { !$0.id.isEmpty }
    }

    /// هل هذه النسخة أقدم من المسموح؟
    func needsUpdate(build: Int) -> Bool { minBuild > 0 && build < minBuild }
}
