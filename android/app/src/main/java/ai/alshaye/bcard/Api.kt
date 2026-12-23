package ai.alshaye.bcard

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

object Config {
    const val HOST = "bcard.alshaye.ai"
    const val BASE = "https://$HOST"
    const val USER_AGENT = "bcard-android/1.0"

    fun cardUrl(slug: String): String = "$BASE/$slug"
    fun cardLabel(slug: String): String = "$HOST/$slug"
}

/** مكان حفظ رمز الجلسة (قيمة كعكة sid). */
interface SessionStore {
    var sid: String?
}

/** خطأ من الخادم برمزه (مثل bad_credentials)، أو "network" عند تعذّر الاتصال. */
class ApiException(val code: String, val status: Int = 0, val fields: List<FieldError> = emptyList()) : Exception(code)

/**
 * عميل واجهة bcard. الخادم يعرّف المستخدم بكعكة sid، ويرفض أي طلب كتابة لا يحمل Origin الموقع،
 * فالتطبيق يرسل الاثنين بنفسه.
 */
class Api(private val store: SessionStore, private val base: String = Config.BASE, client: OkHttpClient? = null) {
    private val http = client ?: OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(30, TimeUnit.SECONDS)
        .writeTimeout(30, TimeUnit.SECONDS)
        .build()

    val signedIn: Boolean get() = !store.sid.isNullOrEmpty()

    private suspend fun call(method: String, path: String, body: JSONObject? = null): JSONObject = withContext(Dispatchers.IO) {
        val rb = Request.Builder().url(base + "/api" + path)
            .header("Accept", "application/json")
            .header("User-Agent", Config.USER_AGENT)
        store.sid?.takeIf { it.isNotEmpty() }?.let { rb.header("Cookie", "sid=$it") }
        if (method == "GET") rb.get() else {
            rb.header("Origin", base)
            val payload = if (body != null) body.toString().toRequestBody(JSON) else ByteArray(0).toRequestBody(null)
            rb.method(method, payload)
        }
        try {
            http.newCall(rb.build()).execute().use { res ->
                for (c in res.headers("Set-Cookie")) parseSid(c)?.let { store.sid = it.ifEmpty { null } }
                val text = res.body.string()
                val json = try { JSONObject(text) } catch (_: Exception) { null }
                if (!res.isSuccessful) {
                    val code = json.str("error").ifEmpty { if (res.code >= 500) "server_error" else "http_${res.code}" }
                    if (res.code == 401 && code == "unauthorized") store.sid = null
                    throw ApiException(code, res.code, parseFieldErrors(json))
                }
                json ?: throw ApiException("server_error", res.code)
            }
        } catch (e: IOException) {
            throw ApiException("network")
        }
    }

    private suspend fun bytes(url: String): ByteArray = withContext(Dispatchers.IO) {
        val req = Request.Builder().url(url).header("User-Agent", Config.USER_AGENT).get().build()
        try {
            http.newCall(req).execute().use { res ->
                if (!res.isSuccessful) throw ApiException(if (res.code == 404) "not_found" else "server_error", res.code)
                res.body.bytes()
            }
        } catch (e: IOException) {
            throw ApiException("network")
        }
    }

    suspend fun signup(name: String, email: String, password: String, lang: String): Pair<User, Card> {
        val r = call("POST", "/auth/signup", JSONObject().put("name", name).put("email", email).put("password", password).put("lang", lang))
        return User.fromJson(r.getJSONObject("user")) to Card.fromJson(r.getJSONObject("card"))
    }

    suspend fun login(email: String, password: String): User =
        User.fromJson(call("POST", "/auth/login", JSONObject().put("email", email).put("password", password)).getJSONObject("user"))

    suspend fun logout() {
        try { call("POST", "/auth/logout") } finally { store.sid = null }
    }

    suspend fun me(): User = User.fromJson(call("GET", "/me").getJSONObject("user"))

    suspend fun updateMe(name: String? = null, lang: String? = null): User {
        val b = JSONObject()
        if (name != null) b.put("name", name)
        if (lang != null) b.put("lang", lang)
        return User.fromJson(call("PATCH", "/me", b).getJSONObject("user"))
    }

    suspend fun changePassword(current: String, next: String) {
        call("POST", "/me/password", JSONObject().put("current", current).put("next", next))
    }

    suspend fun deleteAccount(password: String) {
        call("DELETE", "/me", JSONObject().put("password", password))
        store.sid = null
    }

    suspend fun cards(): List<Card> = parseCards(call("GET", "/cards"))

    suspend fun createCard(): Card = Card.fromJson(call("POST", "/cards").getJSONObject("card"))

    suspend fun saveCard(id: String, data: CardData, slug: String): Card =
        Card.fromJson(call("PUT", "/cards/$id", JSONObject().put("data", data.toJson()).put("slug", slug)).getJSONObject("card"))

    suspend fun deleteCard(id: String) {
        call("DELETE", "/cards/$id")
    }

    /** kind: photo | logo. يعيد المسار /img/<id>. */
    suspend fun uploadImage(cardId: String, kind: String, dataUrl: String): String =
        call("POST", "/cards/$cardId/image", JSONObject().put("kind", kind).put("dataUrl", dataUrl)).str("url")

    suspend fun slugCheck(slug: String, cardId: String): SlugCheck =
        SlugCheck.fromJson(call("GET", "/slug-check?slug=${enc(slug)}&id=${enc(cardId)}"))

    suspend fun requestName(slug: String, phone: String, note: String) {
        call("POST", "/name-requests", JSONObject().put("slug", slug).put("phone", phone).put("note", note))
    }

    suspend fun myNames(): MyNames = MyNames.fromJson(call("GET", "/my-names"))

    suspend fun image(path: String): ByteArray = bytes(base + path)

    suspend fun vcard(slug: String, lang: String): ByteArray = bytes("$base/$slug/vcard.vcf?lang=$lang")

    companion object {
        private val JSON = "application/json".toMediaType()
        private val SID = Regex("(?:^|;\\s*)sid=([^;]*)")

        private fun enc(s: String): String = URLEncoder.encode(s, "UTF-8")

        /** قيمة sid من ترويسة Set-Cookie: نص فارغ عند حذفها، و null إن كانت الترويسة لكعكة أخرى. */
        fun parseSid(setCookie: String): String? {
            if (!setCookie.trimStart().startsWith("sid=")) return null
            val value = SID.find(setCookie)?.groupValues?.get(1) ?: return null
            return if (Regex("max-age=0(?:;|$)", RegexOption.IGNORE_CASE).containsMatchIn(setCookie)) "" else value
        }

        fun parseCards(o: JSONObject): List<Card> {
            val a = o.optJSONArray("cards") ?: JSONArray()
            return (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map(Card::fromJson)
        }

        fun parseFieldErrors(o: JSONObject?): List<FieldError> {
            val a = o?.optJSONArray("errors") ?: return emptyList()
            return (0 until a.length()).mapNotNull { a.optJSONObject(it) }.map { FieldError(it.str("field"), it.str("code")) }
        }
    }
}
