package ai.alshaye.bcard

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.security.KeyStore
import java.util.UUID
import java.util.Locale
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** نصوص الواجهة باللغة الحالية: L("home.new") */
class L10n(val lang: String) {
    private val index = if (lang == "en") 1 else 0
    val isArabic: Boolean get() = lang != "en"

    operator fun invoke(key: String): String = L10N_TABLE[key]?.get(index) ?: key

    /** رسالة خطأ الخادم برمزه، أو رسالة عامة للرموز غير المعروفة. */
    fun error(code: String): String = if (code == "slug_premium") invoke("pr.reserved") else L10N_TABLE["e.$code"]?.get(index) ?: invoke("e.server_error")
}

val LocalL10n = staticCompositionLocalOf { L10n("ar") }
val LocalModel = staticCompositionLocalOf<AppModel> { error("no model") }

/** رمز الجلسة مشفّرًا بمفتاح AES-GCM محفوظ في Android Keystore، فلا يُقرأ خارج هذا الجهاز. */
class KeystoreSessionStore(context: Context) : SessionStore {
    private val prefs = context.getSharedPreferences("session", Context.MODE_PRIVATE)

    @Volatile
    private var cached: String? = load()

    override var sid: String?
        get() = cached
        set(value) {
            cached = value
            val stored = value?.let { runCatching { encrypt(it) }.getOrNull() }
            prefs.edit().apply { if (stored == null) remove(KEY) else putString(KEY, stored) }.apply()
        }

    private fun load(): String? {
        val stored = prefs.getString(KEY, null) ?: return null
        return runCatching { decrypt(stored) }.getOrElse {
            prefs.edit().remove(KEY).apply()
            null
        }
    }

    private fun key(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        (ks.getKey(ALIAS, null) as? SecretKey)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        gen.init(
            KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build(),
        )
        return gen.generateKey()
    }

    private fun encrypt(plain: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.ENCRYPT_MODE, key()) }
        val out = cipher.iv + cipher.doFinal(plain.toByteArray())
        return Base64.encodeToString(out, Base64.NO_WRAP)
    }

    private fun decrypt(stored: String): String {
        val raw = Base64.decode(stored, Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding").apply { init(Cipher.DECRYPT_MODE, key(), GCMParameterSpec(128, raw, 0, 12)) }
        return String(cipher.doFinal(raw, 12, raw.size - 12))
    }

    private companion object {
        const val KEY = "sid"
        const val ALIAS = "bcard.session"
    }
}

enum class Phase { Loading, Offline, SignedOut, SignedIn }

sealed interface Screen {
    data class View(val cardId: String) : Screen
    data class Edit(val cardId: String) : Screen
}

class AppModel(context: Context) {
    private val app = context.applicationContext
    private val prefs = app.getSharedPreferences("app", Context.MODE_PRIVATE)
    val scope: CoroutineScope = MainScope()
    val api = Api(KeystoreSessionStore(app))

    init {
        Config.setBase(prefs.getString("siteUrl", null))
        val info = runCatching { app.packageManager.getPackageInfo(app.packageName, 0) }.getOrNull()
        if (info != null) {
            Config.versionName = info.versionName ?: "1.0"
            @Suppress("DEPRECATION")
            Config.build = if (android.os.Build.VERSION.SDK_INT >= 28) info.longVersionCode.toInt() else info.versionCode
        }
        // معرّف عشوائي لهذا التثبيت، لعدّ الأجهزة في الإحصائيات فقط
        Config.deviceId = prefs.getString("deviceId", null) ?: UUID.randomUUID().toString().also { prefs.edit().putString("deviceId", it).apply() }
    }

    var lang by mutableStateOf(prefs.getString("lang", null) ?: if (Locale.getDefault().language == "ar") "ar" else "en")
        private set
    var phase by mutableStateOf(Phase.Loading)
        private set
    var user by mutableStateOf<User?>(null)
        private set
    var cards by mutableStateOf<List<Card>>(emptyList())
        private set
    var refreshing by mutableStateOf(false)
        private set

    /** الشاشات المفتوحة فوق الرئيسية. */
    val stack = mutableStateListOf<Screen>()

    private var noticeText by mutableStateOf<String?>(null)

    /** رسالة قصيرة تظهر أسفل الشاشة. */
    var notice: String?
        get() = noticeText
        set(value) {
            noticeBad = false
            noticeText = value
        }
    var noticeBad by mutableStateOf(false)
        private set

    /** رسالة خطأ قصيرة أسفل الشاشة. */
    fun fail(text: String) {
        noticeText = text
        noticeBad = true
    }

    /** رابط المتجر عند وجوب التحديث (قد يكون فارغًا)، أو null إن كانت النسخة مسموحة. */
    var update by mutableStateOf<String?>(null)
        private set

    /** رسالة من لوحة التحكم معروضة الآن. */
    var message by mutableStateOf<AppMessage?>(null)
        private set

    /** يزيد عند تغيّر عنوان الموقع لتُعاد كتابة الروابط المعروضة. */
    var baseVersion by mutableStateOf(0)
        private set
    private var lastRemote = 0L
    private var remoteBusy = false
    private var remoteAgain = false

    /** في هذا البناء إعداد Firebase، فالإشعارات ممكنة. */
    val pushAvailable = PushService.available(app)
    /** المستخدم فعّل إشعارات bcard على هذا الجهاز. */
    var pushOn by mutableStateOf(prefs.getBoolean("pushOn", false))
        private set
    /** عرض تفعيل الإشعارات معروض الآن. */
    var pushOffer by mutableStateOf(false)
        private set
    /** تضبطه الشاشة: يطلب من النظام إذن الإشعارات (أندرويد 13 فأحدث). */
    var askNotifications: (() -> Unit)? = null
    private var poller: Job? = null
    private var live: LiveSocket? = null
    private var liveBase = ""
    private var liveWanted = false
    private var liveDelay = 2_000L
    private var liveRetry: Job? = null

    val l10n: L10n get() = L10n(lang)

    fun card(id: String): Card? = cards.firstOrNull { it.id == id }

    // ---- الإشعارات ----

    /** تفعيل أو إيقاف إشعارات bcard. التفعيل يطلب إذن النظام إن لزم؛ الإيقاف يحذف رمز الجهاز من الخادم. */
    fun setPush(on: Boolean) {
        if (!pushAvailable) return
        if (!on) {
            storePush(false)
            scope.launch { api.pushToken("", lang) }
            return
        }
        if (PushService.notificationsAllowed(app)) pushPermission(true)
        else if (android.os.Build.VERSION.SDK_INT >= 33 && askNotifications != null) askNotifications?.invoke()
        else pushPermission(false)
    }

    /** جواب النظام عن إذن الإشعارات. */
    fun pushPermission(granted: Boolean) {
        if (!granted) {
            storePush(false)
            fail(l10n("push.denied"))
            return
        }
        storePush(true)
        syncPush()
    }

    private fun storePush(on: Boolean) {
        pushOn = on
        prefs.edit().putBoolean("pushOn", on).apply()
    }

    /** يرسل رمز الجهاز إلى الخادم. المستخدم قد يوقف الإذن من إعدادات النظام، فيُلغى التسجيل. */
    private fun syncPush() {
        if (!pushAvailable || !pushOn) return
        if (!PushService.notificationsAllowed(app)) {
            storePush(false)
            scope.launch { api.pushToken("", lang) }
            return
        }
        PushService.requestToken(app) { token -> scope.launch { api.pushToken(token, lang) } }
    }

    fun pushTokenChanged() = syncPush()

    /** وصل إشعار والتطبيق مفتوح، أو فُتح التطبيق بالضغط على إشعار. */
    fun fromPush() {
        scope.launch { checkRemote(force = true, register = false) }
    }

    /** يعرض على المستخدم تفعيل الإشعارات مرة واحدة، بعد دخوله وحين لا يشغله شيء آخر. */
    fun offerPush() {
        if (!pushAvailable || pushOn || prefs.getBoolean("pushAsked", false)) return
        scope.launch {
            delay(1_500)
            if (phase != Phase.SignedIn || stack.isNotEmpty() || message != null || update != null || pushOffer || prefs.getBoolean("pushAsked", false)) return@launch
            prefs.edit().putBoolean("pushAsked", true).apply()
            pushOffer = true
        }
    }

    fun answerPushOffer(yes: Boolean) {
        pushOffer = false
        if (yes) setPush(true)
    }

    /** عند عودة التطبيق إلى الواجهة. */
    fun activated() {
        scope.launch { checkRemote(false) }
        syncPush()
        offerPush()
        liveWanted = true
        openLive()
        if (poller?.isActive == true) return
        // احتياط للقناة الحيّة: فحص كل خمس دقائق يلتقط الرسائل المجدولة وما قد يفوت اتصالًا متعطلًا
        poller = scope.launch {
            while (isActive) {
                delay(POLL_MS)
                checkRemote(force = true, register = false)
            }
        }
    }

    /** عند مغادرة الواجهة: تُغلق القناة الحيّة ويتوقف الفحص الدوري. */
    fun paused() {
        poller?.cancel()
        poller = null
        liveWanted = false
        closeLive()
    }

    /** القناة الحيّة: الخادم يبلّغ التطبيق المفتوح فور تغيّر الرسائل أو الإعدادات في لوحة التحكم. */
    private fun openLive() {
        if (!liveWanted || live != null) return
        liveRetry?.cancel()
        liveRetry = null
        val socket = LiveSocket()
        live = socket
        liveBase = Config.BASE
        socket.onOpen = {
            liveDelay = 2_000L
            // ما فات أثناء الانقطاع يُلتقط عند كل اتصال
            scope.launch { checkRemote(force = true, register = false) }
        }
        socket.onChanged = {
            scope.launch {
                // مهلة عشوائية قصيرة حتى لا تسأل كل الأجهزة الخادم في اللحظة نفسها
                delay((0L..1_500L).random())
                checkRemote(force = true, register = false)
            }
        }
        socket.onClose = {
            live = null
            if (liveWanted) {
                val wait = liveDelay
                liveDelay = minOf(wait * 2, 60_000L)
                liveRetry = scope.launch {
                    delay(wait)
                    openLive()
                }
            }
        }
        socket.connect("ws" + Config.BASE.removePrefix("http") + "/api/app/live")
    }

    private fun closeLive() {
        liveRetry?.cancel()
        liveRetry = null
        live?.close()
        live = null
    }

    /**
     * يقرأ إعدادات التطبيق من الخادم: التحديث الإلزامي، عنوان الموقع، والرسائل.
     * تعذّر الاتصال لا يحجب التطبيق.
     */
    private suspend fun checkRemote(force: Boolean, register: Boolean = true) {
        if (remoteBusy) {
            // إشارة وصلت أثناء فحص جارٍ: نعيد الفحص بعده حتى لا تضيع
            if (force) remoteAgain = true
            return
        }
        val now = System.currentTimeMillis()
        if (!force && update == null && now - lastRemote < 600_000) return
        remoteBusy = true
        try {
            var found = runCatching { api.appConfig(lang, register = register) }.getOrNull()
            if (found == null && Config.BASE != Config.DEFAULT_BASE) {
                // العنوان المحفوظ لا يجيب: نعود إلى العنوان المبني في التطبيق
                found = runCatching { api.appConfig(lang, Config.DEFAULT_BASE) }.getOrNull()
                if (found != null) saveBase(Config.DEFAULT_BASE)
            }
            var config = found ?: return
            lastRemote = now
            // عنوان جديد من لوحة التحكم: لا يُعتمد إلا إذا أجاب فعلًا
            val next = Config.cleanBase(config.siteUrl)
            if (next != null && next != Config.BASE) {
                // والعنوان الجديد نفسه يجب أن يعرّف نفسه بهذا العنوان (خادم bcard لا غيره)
                runCatching { api.appConfig(lang, next) }.getOrNull()?.takeIf { Config.cleanBase(it.siteUrl) == next }?.let {
                    saveBase(next)
                    config = it
                }
            }
            apply(config)
        } finally {
            remoteBusy = false
            // العنوان تغيّر: القناة الحيّة تنتقل إلى الخادم الجديد
            if (live != null && liveBase != Config.BASE) {
                closeLive()
                openLive()
            }
            if (remoteAgain) {
                remoteAgain = false
                scope.launch { checkRemote(force = true, register = false) }
            }
        }
    }

    private fun saveBase(value: String) {
        if (!Config.setBase(value)) return
        prefs.edit().apply { if (value == Config.DEFAULT_BASE) remove("siteUrl") else putString("siteUrl", value) }.apply()
        baseVersion++
    }

    private fun apply(config: AppConfig) {
        update = if (config.needsUpdate(Config.build)) config.storeUrl else null
        if (update != null) {
            message = null
            return
        }
        if (message != null) return
        val seen = prefs.getStringSet("seenMessages", emptySet()) ?: emptySet()
        val next = config.messages.firstOrNull { it.id !in seen && !(it.title.tr(lang).isEmpty() && it.body.tr(lang).isEmpty()) } ?: return
        message = next
        scope.launch { api.messageEvent(next.id, "seen") }
    }

    /** يغلق الرسالة فلا تظهر ثانية على هذا الجهاز، ويعيد رابطها إن طُلب فتحه. */
    fun closeMessage(open: Boolean): String? {
        val current = message ?: return null
        message = null
        val seen = (prefs.getStringSet("seenMessages", emptySet()) ?: emptySet()) + current.id
        prefs.edit().putStringSet("seenMessages", seen.toList().takeLast(100).toSet()).apply()
        if (!open || current.link.isEmpty()) return null
        scope.launch { api.messageEvent(current.id, "click") }
        return current.link
    }

    fun start() {
        scope.launch { checkRemote(true) }
        if (!api.signedIn) {
            phase = Phase.SignedOut
            return
        }
        phase = Phase.Loading
        scope.launch {
            try {
                user = api.me()
                cards = api.cards()
                phase = Phase.SignedIn
                offerPush()
            } catch (e: ApiException) {
                phase = if (api.signedIn) Phase.Offline else Phase.SignedOut
            }
        }
    }

    fun changeLang(value: String) {
        if (value == lang) return
        lang = value
        prefs.edit().putString("lang", value).apply()
        syncPush()
        if (phase == Phase.SignedIn) scope.launch { runCatching { api.updateMe(lang = value) }.onSuccess { user = it } }
    }

    /** يعرض الخطأ، ويعيد المستخدم إلى الدخول إن انتهت جلسته. */
    fun report(e: ApiException) {
        if (e.code == "unauthorized") signedOut()
        fail(l10n.error(e.code))
    }

    private fun signedOut() {
        user = null
        cards = emptyList()
        stack.clear()
        phase = Phase.SignedOut
    }

    suspend fun login(email: String, password: String) {
        user = api.login(email, password)
        cards = api.cards()
        phase = Phase.SignedIn
        offerPush()
    }

    suspend fun signup(name: String, email: String, password: String) {
        val (u, card) = api.signup(name, email, password, lang)
        user = u
        cards = listOf(card)
        phase = Phase.SignedIn
        offerPush()
        // الحساب الجديد يبدأ ببطاقة فارغة: نفتح محرّرها مباشرة
        stack.add(Screen.Edit(card.id))
    }

    suspend fun logout() {
        runCatching { api.logout() }
        signedOut()
    }

    suspend fun deleteAccount(password: String) {
        api.deleteAccount(password)
        signedOut()
    }

    fun refresh() {
        if (refreshing) return
        refreshing = true
        scope.launch {
            try {
                cards = api.cards()
            } catch (e: ApiException) {
                report(e)
            } finally {
                refreshing = false
            }
        }
    }

    suspend fun createCard(): Card {
        val card = api.createCard()
        cards = cards + card
        return card
    }

    suspend fun saveCard(id: String, data: CardData, slug: String): Card {
        val saved = api.saveCard(id, data, slug)
        cards = cards.map { if (it.id == id) saved else it }
        return saved
    }

    suspend fun deleteCard(id: String) {
        api.deleteCard(id)
        stack.removeAll { it is Screen.View && it.cardId == id || it is Screen.Edit && it.cardId == id }
        cards = cards.filterNot { it.id == id }
    }

    suspend fun renameUser(name: String) {
        user = api.updateMe(name = name)
    }

    companion object {
        private const val POLL_MS = 300_000L

        /** النموذج الحي في هذه العملية، لخدمة الإشعارات. */
        var current: AppModel? = null
    }
}
