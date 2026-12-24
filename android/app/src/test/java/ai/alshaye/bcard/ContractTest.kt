package ai.alshaye.bcard

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** يقرأ ردود الخادم الحقيقية المسجّلة في tests/fixtures، ويطابق قواعد البطاقة مع قواعد الخادم. */
class ContractTest {
    private fun fixture(name: String): JSONObject =
        JSONObject(javaClass.getResourceAsStream("/$name.json")!!.readBytes().toString(Charsets.UTF_8))

    @Test
    fun decodesCardList() {
        val cards = Api.parseCards(fixture("cards"))
        assertEquals(1, cards.size)
        val c = cards[0]
        assertEquals("sample-card", c.slug)
        assertEquals(36, c.id.length)
        assertEquals("نموذج تجريبي", c.data.name.ar)
        assertEquals("Sample Person", c.data.name.en)
        assertEquals("", c.data.dept.ar)
        assertEquals("Growth", c.data.dept.tr("ar"))
        assertEquals("سطر أول\nسطر ثانٍ", c.data.bio.ar)
        assertEquals(listOf(Phone("+966 50 000 0001", "mobile", true), Phone("011 000 0002", "work", false)), c.data.phones)
        assertEquals(listOf(Email("sample@example.com", "work")), c.data.emails)
        assertEquals(listOf(Link("example.com/me", "Portfolio")), c.data.links)
        assertEquals(mapOf("linkedin" to "sample", "x" to "@sample"), c.data.socials)
        assertEquals("ocean", c.data.theme)
        assertEquals("ar", c.data.defLang)
        assertTrue(c.data.bilingual)
        assertTrue(c.updatedAt >= c.createdAt && c.createdAt > 1_700_000_000)
    }

    @Test
    fun decodesAppConfig() {
        val c = AppConfig.fromJson(fixture("app_config"))
        assertEquals(20, c.minBuild)
        assertEquals("https://apps.apple.com/app/id1", c.storeUrl)
        assertEquals("https://bcard.alshaye.ai", c.siteUrl)
        assertTrue(c.needsUpdate(19))
        assertFalse(c.needsUpdate(20))
        assertFalse("no minimum means no forced update", AppConfig.fromJson(JSONObject()).needsUpdate(1))
        val m = c.messages.single()
        assertEquals("a missing language falls back to the other", "عرض خاص", m.title.tr("en"))
        assertEquals("Discount on premium names", m.body.tr("en"))
        assertEquals("https://bcard.alshaye.ai/", m.link)
    }

    @Test
    fun siteAddressRules() {
        assertEquals("https://cards.example.com", Config.cleanBase("https://cards.example.com/"))
        assertEquals("https://cards.example.com", Config.cleanBase("https://cards.example.com"))
        assertNull("only https is accepted", Config.cleanBase("http://cards.example.com"))
        assertNull(Config.cleanBase("https://cards.example.com/path"))
        assertNull(Config.cleanBase("https://user@cards.example.com"))
        assertNull(Config.cleanBase("javascript:alert(1)"))
        assertNull(Config.cleanBase(""))
        assertNull(Config.cleanBase(null))
    }

    @Test
    fun cardSurvivesRoundTrip() {
        val card = Card.fromJson(fixture("card").getJSONObject("card"))
        assertEquals(card.data, CardData.fromJson(JSONObject(card.data.toJson().toString())))
        // ما يُرسل إلى الخادم يحمل كل الحقول التي أعادها
        val sent = card.data.toJson()
        val got = fixture("card").getJSONObject("card").getJSONObject("data")
        assertEquals(got.keys().asSequence().toSet(), sent.keys().asSequence().toSet())
        assertEquals(got.getJSONArray("phones").toString(), sent.getJSONArray("phones").toString())
        // بطاقة نظيفة لا يغيّرها التنظيف المحلي ولا تُرفض
        assertEquals(card.data, CardRules.sanitize(card.data))
        assertTrue(CardRules.validate(card.data).isEmpty())
    }

    @Test
    fun decodesUsers() {
        val signup = fixture("signup")
        val u = User.fromJson(signup.getJSONObject("user"))
        assertEquals("sample@example.com", u.email)
        assertEquals("Sample Person", u.name)
        assertEquals("ar", u.lang)
        assertFalse(u.isAdmin)
        val first = Card.fromJson(signup.getJSONObject("card"))
        assertTrue(first.slug.isNotEmpty())
        assertEquals(u, User.fromJson(fixture("login").getJSONObject("user")))
        assertEquals(u, User.fromJson(fixture("me").getJSONObject("user")))
    }

    @Test
    fun decodesSlugChecks() {
        assertEquals(SlugCheck(true), SlugCheck.fromJson(fixture("slug_ok")))
        assertEquals(SlugCheck(false, "slug_taken"), SlugCheck.fromJson(fixture("slug_taken")))
        assertEquals(SlugCheck(false, "slug_invalid"), SlugCheck.fromJson(fixture("slug_invalid")))
        val premium = SlugCheck.fromJson(fixture("slug_premium"))
        assertEquals("slug_premium", premium.reason)
        assertEquals("", premium.price) // لا سعر محدد: «السعر عند الطلب»
        assertEquals("name", premium.category)
        assertEquals("ahmed-sa", premium.suggest)
        assertEquals("slug_blocked", SlugCheck.fromJson(fixture("slug_blocked")).reason)
        assertEquals("250", SlugCheck.fromJson(JSONObject("""{"ok":false,"reason":"slug_premium","price":250}""")).price)
        assertEquals("99.5", SlugCheck.fromJson(JSONObject("""{"ok":false,"reason":"slug_premium","price":99.5}""")).price)
    }

    @Test
    fun localValidationMatchesServer() {
        val server = Api.parseFieldErrors(fixture("invalid_card"))
        assertEquals(listOf(FieldError("name", "name_required"), FieldError("phones.0", "phone_invalid"), FieldError("links.0", "url_invalid")), server)
        // البطاقة نفسها التي أرسلها tests/mobile-contract.mjs
        val bad = CardData(phones = listOf(Phone("abc")), links = listOf(Link("javascript:x")))
        assertEquals(server, CardRules.validate(CardRules.sanitize(bad)))
        assertEquals("bad_credentials", fixture("error").getString("error"))
    }

    @Test
    fun readsSessionCookie() {
        val sid = "a".repeat(64)
        assertEquals(sid, Api.parseSid("sid=$sid; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=2592000"))
        assertEquals("", Api.parseSid("sid=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0"))
        assertNull(Api.parseSid("other=1; Path=/"))
    }

    @Test
    fun urlRules() {
        assertEquals("https://example.com/me", CardRules.normUrl("example.com/me"))
        assertEquals("http://a.sa/", CardRules.normUrl(" http://a.sa "))
        assertEquals("", CardRules.normUrl("javascript:x"))
        assertEquals("", CardRules.normUrl("mailto:a@b.co"))
        assertEquals("", CardRules.normUrl(""))
        assertEquals("https://www.linkedin.com/in/sample", CardRules.socialUrl("linkedin", "sample"))
        assertEquals("https://x.com/sample", CardRules.socialUrl("x", "@sample"))
        assertEquals("https://t.me/abc", CardRules.socialUrl("telegram", "https://t.me/abc"))
        assertEquals("https://instagram.com/abc", CardRules.socialUrl("instagram", "instagram.com/abc"))
        assertEquals("", CardRules.socialUrl("x", "has space"))
        assertEquals("", CardRules.socialUrl("unknown", "abc"))
        assertEquals("tel:+966500000001", CardRules.telUri("+966 50 000 0001"))
        assertEquals("https://wa.me/966500000001", CardRules.waUrl("00966 50 000 0001"))
        assertEquals("example.com/me", CardRules.prettyUrl("https://www.example.com/me"))
        assertEquals("example.com", CardRules.prettyUrl("https://example.com/"))
    }

    @Test
    fun textRules() {
        assertEquals("ش", CardRules.initials("شايع الشايع"))
        assertEquals("SA", CardRules.initials("shaye alshaye"))
        assertEquals("S", CardRules.initials("Shaye"))
        assertEquals("", CardRules.initials("  "))
        assertEquals("0501234567", CardRules.toLatinDigits("٠٥٠١٢٣٤٥٦٧"))
        assertEquals("my-name-12", CardRules.slugInput("My Name_١٢!"))
        assertTrue(CardRules.slugValid("shaye"))
        assertTrue(CardRules.slugValid("a"))
        assertFalse(CardRules.slugValid("-a"))
        assertFalse(CardRules.slugValid("Bad Slug!"))
        val messy = CardData(
            name = Bi("  شايع   الشايع ", ""), bio = Bi("سطر\r\nثانٍ  ", ""),
            phones = listOf(Phone(" ٠٥٠ ١٢٣ ٤٥٦٧ ", "weird"), Phone("  ")), emails = listOf(Email(" A@B.CO ")),
            links = listOf(Link("")), socials = mapOf("x" to " @me ", "bogus" to "z", "github" to " "),
        )
        val clean = CardRules.sanitize(messy)
        assertEquals("شايع الشايع", clean.name.ar)
        assertEquals("سطر\nثانٍ", clean.bio.ar)
        assertEquals(listOf(Phone("050 123 4567", "mobile")), clean.phones)
        assertEquals(listOf(Email("a@b.co")), clean.emails)
        assertTrue(clean.links.isEmpty())
        assertEquals(mapOf("x" to "@me"), clean.socials)
        assertTrue(CardRules.validate(clean).isEmpty())
        val many = CardData(name = Bi("أ", ""), phones = List(7) { Phone("0500000000") }, emails = listOf(Email("nope")), map = "ftp://x", socials = mapOf("x" to "a b"))
        assertEquals(
            listOf("phones" to "too_many", "emails.0" to "email_invalid", "map" to "url_invalid", "socials.x" to "social_invalid"),
            CardRules.validate(many).map { it.field to it.code },
        )
    }

    @Test
    fun shareText() {
        val card = Card.fromJson(fixture("card").getJSONObject("card"))
        assertEquals(
            "نموذج تجريبي\nSample Person\nمدير المنتجات\nشركة التجربة\n\nالجوال: +966500000001\nالجوال: 0110000002\nالبريد: sample@example.com\nالبطاقة الرقمية: https://bcard.alshaye.ai/sample-card",
            CardRules.cardText(card.data, "ar", Config.cardUrl(card.slug)),
        )
    }

    @Test
    fun everyTextHasBothLanguages() {
        assertTrue(L10N_TABLE.size > 150)
        for ((key, v) in L10N_TABLE) assertTrue(key, v.size == 2 && v[0].isNotBlank() && v[1].isNotBlank())
        assertEquals("حفظ", L10n("ar")("c.save"))
        assertEquals("Save", L10n("en")("c.save"))
        assertEquals("Wrong email or password", L10n("en").error("bad_credentials"))
        assertEquals(L10n("ar")("e.server_error"), L10n("ar").error("something_new"))
    }
}
