package ai.alshaye.bcard

import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

/** نص بلغتين. */
data class Bi(val ar: String = "", val en: String = "") {
    operator fun get(lang: String): String = if (lang == "en") en else ar
    fun with(lang: String, value: String): Bi = if (lang == "en") copy(en = value) else copy(ar = value)

    /** القيمة بهذه اللغة، وإن كانت فارغة فباللغة الأخرى. */
    fun tr(lang: String): String = get(lang).ifEmpty { get(if (lang == "ar") "en" else "ar") }
}

data class Phone(val v: String = "", val type: String = "mobile", val wa: Boolean = false)
data class Email(val v: String = "", val type: String = "work")
data class Link(val v: String = "", val label: String = "")

data class CardData(
    val name: Bi = Bi(),
    val title: Bi = Bi(),
    val company: Bi = Bi(),
    val dept: Bi = Bi(),
    val bio: Bi = Bi(),
    val address: Bi = Bi(),
    val map: String = "",
    val phones: List<Phone> = emptyList(),
    val emails: List<Email> = emptyList(),
    val links: List<Link> = emptyList(),
    val socials: Map<String, String> = emptyMap(),
    val theme: String = "emerald",
    val defLang: String = "ar",
    val photo: String = "",
    val logo: String = "",
) {
    fun hasLang(lang: String): Boolean = name[lang].isNotEmpty()
    val bilingual: Boolean get() = hasLang("ar") && hasLang("en")

    fun toJson(): JSONObject = JSONObject().apply {
        fun bi(b: Bi) = JSONObject().put("ar", b.ar).put("en", b.en)
        put("name", bi(name)); put("title", bi(title)); put("company", bi(company)); put("dept", bi(dept))
        put("bio", bi(bio)); put("address", bi(address)); put("map", map)
        put("phones", JSONArray().also { a -> phones.forEach { a.put(JSONObject().put("v", it.v).put("type", it.type).put("wa", it.wa)) } })
        put("emails", JSONArray().also { a -> emails.forEach { a.put(JSONObject().put("v", it.v).put("type", it.type)) } })
        put("links", JSONArray().also { a -> links.forEach { a.put(JSONObject().put("v", it.v).put("label", it.label)) } })
        put("socials", JSONObject().also { o -> socials.forEach { (k, v) -> o.put(k, v) } })
        put("theme", theme); put("defLang", defLang); put("photo", photo); put("logo", logo)
    }

    companion object {
        fun fromJson(o: JSONObject?): CardData {
            if (o == null) return CardData()
            fun bi(k: String): Bi = o.optJSONObject(k).let { Bi(it.str("ar"), it.str("en")) }
            fun <T> list(k: String, f: (JSONObject) -> T): List<T> {
                val a = o.optJSONArray(k) ?: return emptyList()
                return (0 until a.length()).mapNotNull { i -> a.optJSONObject(i)?.let(f) }
            }
            val soc = o.optJSONObject("socials")
            val socials = LinkedHashMap<String, String>()
            if (soc != null) for (k in CardRules.SOCIALS.keys) soc.str(k).takeIf { it.isNotEmpty() }?.let { socials[k] = it }
            return CardData(
                name = bi("name"), title = bi("title"), company = bi("company"), dept = bi("dept"),
                bio = bi("bio"), address = bi("address"), map = o.str("map"),
                phones = list("phones") { Phone(it.str("v"), it.str("type").ifEmpty { "mobile" }, it.optBoolean("wa", false)) },
                emails = list("emails") { Email(it.str("v"), it.str("type").ifEmpty { "work" }) },
                links = list("links") { Link(it.str("v"), it.str("label")) },
                socials = socials,
                theme = o.str("theme").takeIf { it in CardRules.THEMES } ?: "emerald",
                defLang = if (o.str("defLang") == "en") "en" else "ar",
                photo = o.str("photo"), logo = o.str("logo"),
            )
        }
    }
}

data class Card(
    val id: String,
    val slug: String,
    val data: CardData,
    val views: Int = 0,
    val saves: Int = 0,
    val createdAt: Long = 0,
    val updatedAt: Long = 0,
) {
    companion object {
        fun fromJson(o: JSONObject): Card = Card(
            id = o.str("id"), slug = o.str("slug"), data = CardData.fromJson(o.optJSONObject("data")),
            views = o.optInt("views", 0), saves = o.optInt("saves", 0),
            createdAt = o.optLong("createdAt", 0), updatedAt = o.optLong("updatedAt", 0),
        )
    }
}

data class User(val id: String, val email: String, val name: String, val lang: String, val isAdmin: Boolean = false) {
    companion object {
        fun fromJson(o: JSONObject): User = User(
            o.str("id"), o.str("email"), o.str("name"), if (o.str("lang") == "en") "en" else "ar", o.optBoolean("isAdmin", false),
        )
    }
}

/** نتيجة فحص الرابط. reason: slug_taken | slug_invalid | slug_premium | slug_blocked */
data class SlugCheck(val ok: Boolean, val reason: String = "", val price: String = "", val category: String = "", val suggest: String = "") {
    companion object {
        fun fromJson(o: JSONObject): SlugCheck = SlugCheck(
            ok = o.optBoolean("ok", false), reason = o.str("reason"),
            price = if (o.isNull("price")) "" else formatPrice(o.opt("price")),
            category = o.str("category"), suggest = o.str("suggest"),
        )

        private fun formatPrice(v: Any?): String = when (v) {
            is Number -> if (v.toDouble() % 1.0 == 0.0) v.toLong().toString() else v.toString()
            null -> ""
            else -> v.toString()
        }
    }
}

data class FieldError(val field: String, val code: String)

data class NameRequest(val slug: String, val status: String, val createdAt: Long)
data class MyNames(val requests: List<NameRequest>, val grants: List<Pair<String, Boolean>>) {
    companion object {
        fun fromJson(o: JSONObject): MyNames {
            val r = o.optJSONArray("requests") ?: JSONArray()
            val g = o.optJSONArray("grants") ?: JSONArray()
            return MyNames(
                (0 until r.length()).mapNotNull { r.optJSONObject(it) }.map { NameRequest(it.str("slug"), it.str("status"), it.optLong("createdAt", 0)) },
                (0 until g.length()).mapNotNull { g.optJSONObject(it) }.map { it.str("slug") to (it.optInt("used", 0) == 1) },
            )
        }
    }
}

/** نص من JSON: فارغ إن غاب المفتاح أو كانت قيمته null. */
internal fun JSONObject?.str(key: String): String {
    if (this == null || isNull(key)) return ""
    return opt(key) as? String ?: ""
}

/** قواعد البطاقة، مطابقة لملف الموقع public/js/card-core.js. */
object CardRules {
    val THEMES: Map<String, Pair<Long, Long>> = linkedMapOf(
        "emerald" to (0xFF0A5C4C to 0xFF14A085),
        "ocean" to (0xFF0B3C7A to 0xFF2E86DE),
        "midnight" to (0xFF0F172A to 0xFF3B4A63),
        "violet" to (0xFF4C1D95 to 0xFF8B5CF6),
        "rose" to (0xFF9F1239 to 0xFFF43F5E),
        "sunset" to (0xFFB45309 to 0xFFF59E0B),
        "teal" to (0xFF115E59 to 0xFF2DD4BF),
        "gold" to (0xFF6B4E16 to 0xFFC9A24B),
        "graphite" to (0xFF18181B to 0xFF5B5B66),
    )

    /** المفتاح ← (الاسم الظاهر، بداية الرابط) */
    val SOCIALS: Map<String, Pair<String, String>> = linkedMapOf(
        "linkedin" to ("LinkedIn" to "https://www.linkedin.com/in/"),
        "x" to ("X" to "https://x.com/"),
        "instagram" to ("Instagram" to "https://www.instagram.com/"),
        "snapchat" to ("Snapchat" to "https://www.snapchat.com/add/"),
        "tiktok" to ("TikTok" to "https://www.tiktok.com/@"),
        "youtube" to ("YouTube" to "https://www.youtube.com/@"),
        "telegram" to ("Telegram" to "https://t.me/"),
        "facebook" to ("Facebook" to "https://www.facebook.com/"),
        "github" to ("GitHub" to "https://github.com/"),
    )

    val PHONE_TYPES = listOf("mobile", "work", "home", "fax")
    val EMAIL_TYPES = listOf("work", "personal")
    const val MAX_PHONES = 6
    const val MAX_EMAILS = 4
    const val MAX_LINKS = 6
    const val MAX_CARDS = 10
    const val SLUG_MIN_FREE = 4

    private val SLUG = Regex("^[a-z0-9](?:[a-z0-9-]{0,28}[a-z0-9])?$")
    private val SCHEME = Regex("^[a-z][a-z0-9+.-]*:", RegexOption.IGNORE_CASE)
    private val HTTP = Regex("^https?://", RegexOption.IGNORE_CASE)
    private val DOMAIN_PATH = Regex("^[a-z0-9-]+(\\.[a-z0-9-]+)+/", RegexOption.IGNORE_CASE)
    private val HANDLE = Regex("^[\\w.\\-]{1,100}$")
    private val PHONE = Regex("^\\+?[\\d\\s().-]+$")
    private val EMAIL = Regex("^[^\\s@<>\"]+@[^\\s@<>\"]+\\.[^\\s@<>\"]{2,}$")
    private val CTRL = Regex("[\\u0000-\\u0008\\u000B\\u000C\\u000E-\\u001F\\u007F\\u200B\\u202A-\\u202E\\u2066-\\u2069]")
    private val SPACES = Regex("\\s+")

    fun slugValid(s: String): Boolean = SLUG.matches(s)

    /** يحوّل ما يكتبه المستخدم إلى شكل الرابط: أحرف صغيرة وأرقام وشرطة. */
    fun slugInput(s: String): String = toLatinDigits(s).lowercase().replace(Regex("[\\s_]+"), "-").replace(Regex("[^a-z0-9-]"), "").take(30)

    fun toLatinDigits(s: String): String = buildString(s.length) {
        for (c in s) append(
            when (c) {
                in '\u0660'..'\u0669' -> '0' + (c - '\u0660')
                in '\u06F0'..'\u06F9' -> '0' + (c - '\u06F0')
                else -> c
            },
        )
    }

    private fun safeUrl(u: String): String = u.toHttpUrlOrNull()?.toString() ?: ""

    /** رابط http(s) صالح، أو نص فارغ. يضيف https:// إن غاب البروتوكول. */
    fun normUrl(v: String): String {
        val s = v.trim()
        if (s.isEmpty()) return ""
        return safeUrl(if (SCHEME.containsMatchIn(s)) s else "https://$s")
    }

    fun socialUrl(key: String, value: String): String {
        val s = value.trim()
        val def = SOCIALS[key] ?: return ""
        if (s.isEmpty()) return ""
        if (HTTP.containsMatchIn(s)) return safeUrl(s)
        if (DOMAIN_PATH.containsMatchIn(s)) return safeUrl("https://$s")
        val handle = s.trimStart('@')
        if (!HANDLE.matches(handle)) return ""
        return def.second + URLEncoder.encode(handle, "UTF-8")
    }

    fun telUri(v: String): String = "tel:" + v.replace(Regex("[^\\d+]"), "")
    fun waUrl(v: String): String = "https://wa.me/" + v.replace(Regex("\\D"), "").replace(Regex("^00"), "")

    fun prettyUrl(u: String): String {
        val x = u.toHttpUrlOrNull() ?: return u
        val path = x.encodedPath.let { if (it == "/") "" else it }
        return (x.host.removePrefix("www.") + path).take(60)
    }

    fun initials(name: String): String {
        val parts = name.trim().split(SPACES).filter { it.isNotEmpty() }
        if (parts.isEmpty()) return ""
        fun first(s: String) = s.substring(0, s.offsetByCodePoints(0, 1))
        val a = first(parts.first())
        if (a[0] in '\u0600'..'\u06FF') return a
        val b = if (parts.size > 1) first(parts.last()) else ""
        return (a + b).uppercase()
    }

    private fun line(v: String, max: Int): String = v.replace(CTRL, "").replace(SPACES, " ").trim().take(max)
    private fun text(v: String, max: Int): String = v.replace(CTRL, "").replace("\r\n", "\n").replace('\r', '\n').trim().take(max)
    private fun bi(b: Bi, max: Int, multi: Boolean = false): Bi =
        if (multi) Bi(text(b.ar, max), text(b.en, max)) else Bi(line(b.ar, max), line(b.en, max))

    /** ينظّف البطاقة قبل الإرسال كما يفعل الخادم: قصّ الفراغات وحذف الصفوف الفارغة. */
    fun sanitize(d: CardData): CardData = d.copy(
        name = bi(d.name, 80), title = bi(d.title, 100), company = bi(d.company, 100), dept = bi(d.dept, 100),
        bio = bi(d.bio, 500, multi = true), address = bi(d.address, 200), map = line(d.map, 500),
        phones = d.phones.map { it.copy(v = toLatinDigits(line(it.v, 30)), type = it.type.takeIf { t -> t in PHONE_TYPES } ?: "mobile") }.filter { it.v.isNotEmpty() },
        emails = d.emails.map { it.copy(v = line(it.v, 120).lowercase(), type = it.type.takeIf { t -> t in EMAIL_TYPES } ?: "work") }.filter { it.v.isNotEmpty() },
        links = d.links.map { Link(line(it.v, 500), line(it.label, 40)) }.filter { it.v.isNotEmpty() },
        socials = LinkedHashMap<String, String>().also { m -> for (k in SOCIALS.keys) d.socials[k]?.let { line(it, 200) }?.takeIf { it.isNotEmpty() }?.let { m[k] = it } },
        theme = d.theme.takeIf { it in THEMES } ?: "emerald",
        defLang = if (d.defLang == "en") "en" else "ar",
    )

    /** أخطاء بطاقة منظّفة، بنفس حقول ورموز الخادم. */
    fun validate(d: CardData): List<FieldError> {
        val errs = ArrayList<FieldError>()
        if (d.name.ar.isEmpty() && d.name.en.isEmpty()) errs += FieldError("name", "name_required")
        if (d.phones.size > MAX_PHONES) errs += FieldError("phones", "too_many")
        if (d.emails.size > MAX_EMAILS) errs += FieldError("emails", "too_many")
        if (d.links.size > MAX_LINKS) errs += FieldError("links", "too_many")
        d.phones.forEachIndexed { i, p ->
            val digits = p.v.count { it.isDigit() }
            if (!PHONE.matches(p.v) || digits < 5 || digits > 15) errs += FieldError("phones.$i", "phone_invalid")
        }
        d.emails.forEachIndexed { i, e -> if (!EMAIL.matches(e.v)) errs += FieldError("emails.$i", "email_invalid") }
        d.links.forEachIndexed { i, l -> if (normUrl(l.v).isEmpty()) errs += FieldError("links.$i", "url_invalid") }
        if (d.map.isNotEmpty() && normUrl(d.map).isEmpty()) errs += FieldError("map", "url_invalid")
        for ((k, v) in d.socials) if (socialUrl(k, v).isEmpty()) errs += FieldError("socials.$k", "social_invalid")
        return errs
    }

    /** نص البطاقة المرافق لصورتها عند المشاركة. */
    fun cardText(d: CardData, lang: String, url: String): String {
        val other = if (lang == "ar") "en" else "ar"
        val phone = if (lang == "ar") "الجوال" else "Mobile"
        val email = if (lang == "ar") "البريد" else "Email"
        val card = if (lang == "ar") "البطاقة الرقمية" else "Digital card"
        val lines = ArrayList<String>()
        lines += d.name.tr(lang)
        if (d.hasLang(other) && d.name[other] != lines[0]) lines += d.name[other]
        d.title.tr(lang).takeIf { it.isNotEmpty() }?.let { lines += it }
        d.company.tr(lang).takeIf { it.isNotEmpty() }?.let { lines += it }
        lines += ""
        for (p in d.phones) lines += "$phone: ${p.v.replace(Regex("[^\\d+]"), "")}"
        for (e in d.emails) lines += "$email: ${e.v}"
        lines += "$card: $url"
        return lines.joinToString("\n")
    }
}

/** رسالة من لوحة التحكم (توعية أو تسويق) تظهر داخل التطبيق. */
data class AppMessage(val id: String, val title: Bi, val body: Bi, val link: String) {
    companion object {
        fun fromJson(o: JSONObject): AppMessage {
            val t = o.optJSONObject("title")
            val b = o.optJSONObject("body")
            return AppMessage(o.str("id"), Bi(t.str("ar"), t.str("en")), Bi(b.str("ar"), b.str("en")), o.str("link"))
        }
    }
}

/** ما يقرؤه التطبيق عند فتحه: أقل رقم بناء مسموح، رابط المتجر، عنوان الموقع، والرسائل. */
data class AppConfig(val minBuild: Int = 0, val storeUrl: String = "", val siteUrl: String = "", val messages: List<AppMessage> = emptyList()) {
    /** هل هذه النسخة أقدم من المسموح؟ */
    fun needsUpdate(build: Int): Boolean = minBuild > 0 && build < minBuild

    companion object {
        fun fromJson(o: JSONObject): AppConfig {
            val a = o.optJSONArray("messages")
            val list = if (a == null) emptyList() else (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map(AppMessage::fromJson).filter { it.id.isNotEmpty() }
            return AppConfig(o.optInt("minBuild", 0), o.str("storeUrl"), o.str("siteUrl"), list)
        }
    }
}
