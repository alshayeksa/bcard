import XCTest
@testable import Bcard

/// يقرأ ردود الخادم الحقيقية المسجّلة في tests/fixtures، ويطابق قواعد البطاقة مع قواعد الخادم.
final class ContractTests: XCTestCase {
    private func fixture(_ name: String) throws -> [String: Any] {
        let bundle = Bundle(for: ContractTests.self)
        let url = bundle.url(forResource: name, withExtension: "json", subdirectory: "fixtures")
            ?? bundle.url(forResource: name, withExtension: "json")
        let data = try Data(contentsOf: try XCTUnwrap(url, "fixture \(name) is not in the test bundle"))
        return try XCTUnwrap(try JSONSerialization.jsonObject(with: data) as? [String: Any])
    }

    func testDecodesCardList() throws {
        let cards = API.parseCards(try fixture("cards"))
        XCTAssertEqual(cards.count, 1)
        let c = cards[0]
        XCTAssertEqual(c.slug, "sample-card")
        XCTAssertEqual(c.id.count, 36)
        XCTAssertEqual(c.data.name.ar, "نموذج تجريبي")
        XCTAssertEqual(c.data.name.en, "Sample Person")
        XCTAssertEqual(c.data.dept.ar, "")
        XCTAssertEqual(c.data.dept.tr("ar"), "Growth")
        XCTAssertEqual(c.data.bio.ar, "سطر أول\nسطر ثانٍ")
        XCTAssertEqual(c.data.phones, [Phone(v: "+966 50 000 0001", type: "mobile", wa: true), Phone(v: "011 000 0002", type: "work", wa: false)])
        XCTAssertEqual(c.data.emails, [Email(v: "sample@example.com", type: "work")])
        XCTAssertEqual(c.data.links, [Link(v: "example.com/me", label: "Portfolio")])
        XCTAssertEqual(c.data.socials, ["linkedin": "sample", "x": "@sample"])
        XCTAssertEqual(c.data.theme, "ocean")
        XCTAssertEqual(c.data.defLang, "ar")
        XCTAssertTrue(c.data.bilingual)
        XCTAssertTrue(c.updatedAt >= c.createdAt && c.createdAt > 1_700_000_000)
    }

    func testCardSurvivesRoundTrip() throws {
        let raw = try XCTUnwrap(try fixture("card")["card"] as? [String: Any])
        let card = Card(json: raw)
        let sent = card.data.toJson()
        let encoded = try JSONSerialization.data(withJSONObject: sent)
        let back = try XCTUnwrap(try JSONSerialization.jsonObject(with: encoded) as? [String: Any])
        XCTAssertEqual(CardData(json: back), card.data)
        // ما يُرسل إلى الخادم يحمل كل الحقول التي أعادها
        let got = try XCTUnwrap(raw["data"] as? [String: Any])
        XCTAssertEqual(Set(sent.keys), Set(got.keys))
        XCTAssertEqual((back["phones"] as? [[String: Any]])?.first?["wa"] as? Bool, true)
        // بطاقة نظيفة لا يغيّرها التنظيف المحلي ولا تُرفض
        XCTAssertEqual(CardRules.sanitize(card.data), card.data)
        XCTAssertTrue(CardRules.validate(card.data).isEmpty)
    }

    func testDecodesAppConfig() throws {
        let c = AppConfig(json: try fixture("app_config"))
        XCTAssertEqual(c.minBuild, 20)
        XCTAssertEqual(c.storeUrl, "https://apps.apple.com/app/id1")
        XCTAssertEqual(c.siteUrl, "https://bcard.alshaye.ai")
        XCTAssertTrue(c.needsUpdate(build: 19))
        XCTAssertFalse(c.needsUpdate(build: 20))
        XCTAssertFalse(AppConfig(json: [:]).needsUpdate(build: 1), "no minimum means no forced update")
        let m = try XCTUnwrap(c.messages.first)
        XCTAssertEqual(m.title.tr("en"), "عرض خاص", "a missing language falls back to the other")
        XCTAssertEqual(m.body.tr("en"), "Discount on premium names")
        XCTAssertEqual(m.link, "https://bcard.alshaye.ai/")
    }

    func testSiteAddressRules() {
        XCTAssertEqual(Config.cleanBase("https://cards.example.com/"), "https://cards.example.com")
        XCTAssertEqual(Config.cleanBase("https://cards.example.com"), "https://cards.example.com")
        XCTAssertNil(Config.cleanBase("http://cards.example.com"), "only https is accepted")
        XCTAssertNil(Config.cleanBase("https://cards.example.com/path"))
        XCTAssertNil(Config.cleanBase("https://user@cards.example.com"))
        XCTAssertNil(Config.cleanBase("javascript:alert(1)"))
        XCTAssertNil(Config.cleanBase(""))
        XCTAssertNil(Config.cleanBase(nil))
    }

    func testDecodesUsers() throws {
        let signup = try fixture("signup")
        let u = User(json: try XCTUnwrap(signup["user"] as? [String: Any]))
        XCTAssertEqual(u.email, "sample@example.com")
        XCTAssertEqual(u.name, "Sample Person")
        XCTAssertEqual(u.lang, "ar")
        XCTAssertFalse(u.isAdmin)
        XCTAssertFalse(Card(json: try XCTUnwrap(signup["card"] as? [String: Any])).slug.isEmpty)
        XCTAssertEqual(User(json: try XCTUnwrap(try fixture("login")["user"] as? [String: Any])), u)
        XCTAssertEqual(User(json: try XCTUnwrap(try fixture("me")["user"] as? [String: Any])), u)
    }

    func testDecodesSlugChecks() throws {
        XCTAssertEqual(SlugCheck(json: try fixture("slug_ok")), SlugCheck(ok: true))
        XCTAssertEqual(SlugCheck(json: try fixture("slug_taken")), SlugCheck(ok: false, reason: "slug_taken"))
        XCTAssertEqual(SlugCheck(json: try fixture("slug_invalid")), SlugCheck(ok: false, reason: "slug_invalid"))
        let premium = SlugCheck(json: try fixture("slug_premium"))
        XCTAssertEqual(premium.reason, "slug_premium")
        XCTAssertEqual(premium.price, "") // لا سعر محدد: «السعر عند الطلب»
        XCTAssertEqual(premium.category, "name")
        XCTAssertEqual(premium.suggest, "ahmed-sa")
        XCTAssertEqual(SlugCheck(json: try fixture("slug_blocked")).reason, "slug_blocked")
        XCTAssertEqual(SlugCheck(json: ["ok": false, "reason": "slug_premium", "price": 250]).price, "250")
        XCTAssertEqual(SlugCheck(json: ["ok": false, "reason": "slug_premium", "price": 99.5]).price, "99.5")
    }

    func testLocalValidationMatchesServer() throws {
        let server = API.parseFieldErrors(try fixture("invalid_card"))
        XCTAssertEqual(server, [
            FieldError(field: "name", code: "name_required"),
            FieldError(field: "phones.0", code: "phone_invalid"),
            FieldError(field: "links.0", code: "url_invalid"),
        ])
        // البطاقة نفسها التي أرسلها tests/mobile-contract.mjs
        var bad = CardData()
        bad.phones = [Phone(v: "abc")]
        bad.links = [Link(v: "javascript:x")]
        XCTAssertEqual(CardRules.validate(CardRules.sanitize(bad)), server)
        XCTAssertEqual(try fixture("error")["error"] as? String, "bad_credentials")
    }

    func testReadsSessionCookie() {
        let sid = String(repeating: "a", count: 64)
        XCTAssertEqual(API.parseSid("sid=\(sid); Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000"), sid)
        XCTAssertEqual(API.parseSid("sid=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"), "")
        XCTAssertEqual(API.parseSid("other=1; Path=/, sid=\(sid); Path=/"), sid)
        XCTAssertNil(API.parseSid("other=1; Path=/"))
        XCTAssertNil(API.parseSid("xsid=1; Path=/"))
    }

    func testUrlRules() {
        XCTAssertEqual(CardRules.normUrl("example.com/me"), "https://example.com/me")
        XCTAssertEqual(CardRules.normUrl(" http://a.sa "), "http://a.sa/")
        XCTAssertEqual(CardRules.normUrl("javascript:x"), "")
        XCTAssertEqual(CardRules.normUrl("mailto:a@b.co"), "")
        XCTAssertEqual(CardRules.normUrl(""), "")
        XCTAssertEqual(CardRules.normUrl("https://"), "")
        XCTAssertEqual(CardRules.socialUrl("linkedin", "sample"), "https://www.linkedin.com/in/sample")
        XCTAssertEqual(CardRules.socialUrl("x", "@sample"), "https://x.com/sample")
        XCTAssertEqual(CardRules.socialUrl("telegram", "https://t.me/abc"), "https://t.me/abc")
        XCTAssertEqual(CardRules.socialUrl("instagram", "instagram.com/abc"), "https://instagram.com/abc")
        XCTAssertEqual(CardRules.socialUrl("x", "has space"), "")
        XCTAssertEqual(CardRules.socialUrl("unknown", "abc"), "")
        XCTAssertEqual(CardRules.telUrl("+966 50 000 0001"), "tel:+966500000001")
        XCTAssertEqual(CardRules.waUrl("00966 50 000 0001"), "https://wa.me/966500000001")
        XCTAssertEqual(CardRules.prettyUrl("https://www.example.com/me"), "example.com/me")
        XCTAssertEqual(CardRules.prettyUrl("https://example.com/"), "example.com")
    }

    func testTextRules() {
        XCTAssertEqual(CardRules.initials("شايع الشايع"), "ش")
        XCTAssertEqual(CardRules.initials("shaye alshaye"), "SA")
        XCTAssertEqual(CardRules.initials("Shaye"), "S")
        XCTAssertEqual(CardRules.initials("  "), "")
        XCTAssertEqual(CardRules.toLatinDigits("٠٥٠١٢٣٤٥٦٧"), "0501234567")
        XCTAssertEqual(CardRules.slugInput("My Name_١٢!"), "my-name-12")
        XCTAssertTrue(CardRules.slugValid("shaye"))
        XCTAssertTrue(CardRules.slugValid("a"))
        XCTAssertFalse(CardRules.slugValid("-a"))
        XCTAssertFalse(CardRules.slugValid("Bad Slug!"))
        var messy = CardData()
        messy.name = Bi(ar: "  شايع   الشايع ", en: "")
        messy.bio = Bi(ar: "سطر\r\nثانٍ  ", en: "")
        messy.phones = [Phone(v: " ٠٥٠ ١٢٣ ٤٥٦٧ ", type: "weird"), Phone(v: "  ")]
        messy.emails = [Email(v: " A@B.CO ")]
        messy.links = [Link(v: "")]
        messy.socials = ["x": " @me ", "bogus": "z", "github": " "]
        let clean = CardRules.sanitize(messy)
        XCTAssertEqual(clean.name.ar, "شايع الشايع")
        XCTAssertEqual(clean.bio.ar, "سطر\nثانٍ")
        XCTAssertEqual(clean.phones, [Phone(v: "050 123 4567", type: "mobile")])
        XCTAssertEqual(clean.emails, [Email(v: "a@b.co")])
        XCTAssertTrue(clean.links.isEmpty)
        XCTAssertEqual(clean.socials, ["x": "@me"])
        XCTAssertTrue(CardRules.validate(clean).isEmpty)
        var many = CardData()
        many.name = Bi(ar: "أ", en: "")
        many.phones = (0..<7).map { _ in Phone(v: "0500000000") }
        many.emails = [Email(v: "nope")]
        many.map = "ftp://x"
        many.socials = ["x": "a b"]
        XCTAssertEqual(CardRules.validate(many).map { $0.field + ":" + $0.code },
                       ["phones:too_many", "emails.0:email_invalid", "map:url_invalid", "socials.x:social_invalid"])
    }

    func testShareText() throws {
        let card = Card(json: try XCTUnwrap(try fixture("card")["card"] as? [String: Any]))
        XCTAssertEqual(
            CardRules.cardText(card.data, "ar", Config.cardUrl(card.slug)),
            "نموذج تجريبي\nSample Person\nمدير المنتجات\nشركة التجربة\n\nالجوال: +966500000001\nالجوال: 0110000002\nالبريد: sample@example.com\nالبطاقة الرقمية: https://bcard.alshaye.ai/sample-card")
    }

    func testEveryTextHasBothLanguages() {
        XCTAssertTrue(l10nTable.count > 150)
        for (key, v) in l10nTable {
            XCTAssertTrue(v.count == 2 && !v[0].isEmpty && !v[1].isEmpty, key)
        }
        XCTAssertEqual(LL("c.save", "ar"), "حفظ")
        XCTAssertEqual(LL("c.save", "en"), "Save")
        AppLang.current = "en"
        XCTAssertEqual(LError("bad_credentials"), "Wrong email or password")
        XCTAssertEqual(LError("something_new"), L("e.server_error"))
        AppLang.current = "ar"
    }

    func testBrandIconsExist() {
        for key in CardRules.socialKeys + ["whatsapp"] {
            XCTAssertTrue(BrandPaths.keys.contains(key), key)
            XCTAssertFalse(BrandPaths.path(key).isEmpty, key)
        }
    }
}
