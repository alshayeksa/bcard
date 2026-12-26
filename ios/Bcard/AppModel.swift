import SwiftUI
import UserNotifications
import Security

/// رمز الجلسة في Keychain: مشفّر، خاص بهذا الجهاز، ولا يدخل في النسخ الاحتياطي.
final class KeychainSessionStore: SessionStore {
    private let service = "ai.alshaye.bcard.session"
    private let account = "sid"
    private let lock = NSLock()
    private var cached: String?

    init() {
        // Keychain يبقى بعد حذف التطبيق: عند أول تشغيل بعد التثبيت نبدأ بلا جلسة قديمة
        let defaults = UserDefaults.standard
        if defaults.bool(forKey: "installed") {
            cached = read()
        } else {
            SecItemDelete(query() as CFDictionary)
            defaults.set(true, forKey: "installed")
        }
    }

    var sid: String? {
        get {
            lock.lock()
            defer { lock.unlock() }
            return cached
        }
        set {
            lock.lock()
            cached = newValue
            lock.unlock()
            write(newValue)
        }
    }

    private func query() -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
    }

    private func read() -> String? {
        var q = query()
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: CFTypeRef?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private func write(_ value: String?) {
        SecItemDelete(query() as CFDictionary)
        guard let value = value, let data = value.data(using: .utf8) else { return }
        var q = query()
        q[kSecValueData as String] = data
        q[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
        SecItemAdd(q as CFDictionary, nil)
    }
}

enum Phase {
    case loading, offline, signedOut, signedIn
}

enum Route: Hashable {
    case view(String)
}

struct EditTarget: Identifiable, Equatable {
    let id: String
}

enum NoticeKind {
    case success, error
}

struct Notice: Identifiable, Equatable {
    let id = UUID()
    let text: String
    var kind = NoticeKind.success
}

/// النسخة أقدم من المسموح: يُعرض زر التحديث بهذا الرابط.
struct UpdateInfo: Equatable {
    let storeUrl: String
}

@MainActor
final class AppModel: ObservableObject {
    let api: API

    @Published private(set) var lang: String
    @Published private(set) var phase: Phase = .loading
    @Published private(set) var user: User?
    @Published private(set) var cards: [Card] = []
    @Published private(set) var refreshing = false

    /// الشاشات المفتوحة فوق قائمة البطاقات.
    @Published var path: [Route] = []
    /// البطاقة المفتوحة في المحرّر.
    @Published var editing: EditTarget?
    @Published var tab = 0
    /// رسالة قصيرة تظهر أسفل الشاشة وتختفي وحدها.
    @Published var notice: Notice?

    /// سؤال تأكيد معروض الآن.
    @Published var dialog: AppDialog?
    /// تحديث إلزامي مطلوب.
    @Published private(set) var update: UpdateInfo?
    /// رسالة من لوحة التحكم معروضة الآن.
    @Published private(set) var message: AppMessage?
    private var lastRemote = Date.distantPast
    private var remoteBusy = false
    private var remoteAgain = false
    /// المستخدم فعّل إشعارات bcard على هذا الجهاز.
    @Published private(set) var pushOn = UserDefaults.standard.bool(forKey: "pushOn")
    private var pushToken: String?
    private var pushWatch: [NSObjectProtocol] = []
    private var poller: Task<Void, Never>?
    static let pollSeconds: UInt64 = 300
    private var live: LiveSocket?
    private var liveBase = ""
    private var liveWanted = false
    private var liveDelay = 2
    private var liveRetry: Task<Void, Never>?
    /// بلا إعدادات من الخادم (وضع العرض واختبار الواجهة الآلي).
    private let remoteOff: Bool

    /// وضع العرض: بيانات نموذجية بلا خادم، لتصوير الشاشات في البناء الآلي فقط.
    let demo: String?

    init() {
        let env = ProcessInfo.processInfo.environment
        var mode: String?
        #if DEBUG
        mode = env["BCARD_DEMO"]
        // اختبارات الوحدة تشغّل التطبيق مضيفًا لها: لا تُسجَّل جهازًا في الإحصائيات
        let noRemote = env["BCARD_NO_REMOTE"] != nil || env["XCTestConfigurationFilePath"] != nil
        #else
        let noRemote = false
        #endif
        remoteOff = noRemote || mode != nil
        let saved = UserDefaults.standard.string(forKey: "lang")
        let device = Locale.preferredLanguages.first?.hasPrefix("ar") == true ? "ar" : "en"
        let first = mode != nil ? (env["BCARD_LANG"] == "en" ? "en" : "ar") : (saved ?? device)
        AppLang.current = first
        Direction.apply(first)
        demo = mode
        lang = first
        api = API(store: mode != nil ? MemorySessionStore() : KeychainSessionStore())
        guard !remoteOff else { return }
        let center = NotificationCenter.default
        pushWatch.append(center.addObserver(forName: .pushToken, object: nil, queue: .main) { [weak self] note in
            let token = note.object as? String
            Task { @MainActor in
                guard let self = self, let token = token else { return }
                self.pushToken = token
                self.sendPushToken()
            }
        })
        pushWatch.append(center.addObserver(forName: .pushArrived, object: nil, queue: .main) { [weak self] _ in
            Task { @MainActor in await self?.checkRemote(force: true, register: false) }
        })
    }

    // MARK: الإشعارات

    /// تفعيل أو إيقاف إشعارات bcard. التفعيل يطلب إذن النظام؛ الإيقاف يحذف رمز الجهاز من الخادم.
    func setPush(_ on: Bool) {
        guard !remoteOff else { return }
        guard on else {
            storePush(false)
            UIApplication.shared.unregisterForRemoteNotifications()
            Task { await api.pushToken("", lang: lang) }
            return
        }
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
            Task { @MainActor in
                guard granted else {
                    self.storePush(false)
                    self.say(L("push.denied"), .error)
                    return
                }
                self.storePush(true)
                UIApplication.shared.registerForRemoteNotifications()
            }
        }
    }

    private func storePush(_ on: Bool) {
        pushOn = on
        UserDefaults.standard.set(on, forKey: "pushOn")
    }

    private func sendPushToken() {
        guard pushOn, let token = pushToken else { return }
        Task { await api.pushToken(token, lang: lang) }
    }

    /// عند كل تشغيل: رمز الجهاز قد يتغيّر، والمستخدم قد يوقف الإذن من إعدادات النظام.
    private func refreshPush() {
        guard !remoteOff, pushOn else { return }
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let status = settings.authorizationStatus
            Task { @MainActor in
                if status == .denied {
                    self.storePush(false)
                    await self.api.pushToken("", lang: self.lang)
                } else {
                    UIApplication.shared.registerForRemoteNotifications()
                }
            }
        }
    }

    /// يعرض على المستخدم تفعيل الإشعارات مرة واحدة، بعد دخوله وحين لا يشغله شيء آخر.
    func offerPush() {
        guard !remoteOff, !pushOn, !UserDefaults.standard.bool(forKey: "pushAsked") else { return }
        Task {
            try? await Task.sleep(nanoseconds: 1_500_000_000)
            guard phase == .signedIn, editing == nil, dialog == nil, message == nil, update == nil, path.isEmpty,
                  !UserDefaults.standard.bool(forKey: "pushAsked") else { return }
            UserDefaults.standard.set(true, forKey: "pushAsked")
            ask(AppDialog(icon: "bell.badge", title: L("push.askTitle"), body: L("push.askBody"), confirm: L("push.enable"), cancel: L("push.later")) { [weak self] in
                self?.setPush(true)
            })
        }
    }

    func card(_ id: String) -> Card? { cards.first { $0.id == id } }

    func say(_ text: String, _ kind: NoticeKind = .success) { notice = Notice(text: text, kind: kind) }

    func ask(_ dialog: AppDialog) { self.dialog = dialog }

    /// عند عودة التطبيق إلى الواجهة.
    func activated() {
        Task { await checkRemote() }
        refreshPush()
        offerPush()
        startPolling()
        liveWanted = true
        openLive()
    }

    /// عند مغادرة الواجهة: تُغلق القناة الحيّة ويتوقف الفحص الدوري.
    func paused() {
        poller?.cancel()
        poller = nil
        liveWanted = false
        closeLive()
    }

    /// القناة الحيّة: الخادم يبلّغ التطبيق المفتوح فور تغيّر الرسائل أو الإعدادات في لوحة التحكم.
    private func openLive() {
        guard !remoteOff, liveWanted, live == nil else { return }
        liveRetry?.cancel()
        liveRetry = nil
        guard let url = URL(string: "ws" + String(Config.base.dropFirst(4)) + "/api/app/live") else { return }
        let socket = LiveSocket()
        live = socket
        liveBase = Config.base
        socket.onOpen = { [weak self] in
            guard let self = self else { return }
            self.liveDelay = 2
            // ما فات أثناء الانقطاع يُلتقط عند كل اتصال
            Task { await self.checkRemote(force: true, register: false) }
        }
        socket.onChanged = { [weak self] in
            Task {
                // مهلة عشوائية قصيرة حتى لا تسأل كل الأجهزة الخادم في اللحظة نفسها
                try? await Task.sleep(nanoseconds: UInt64.random(in: 0...1_500_000_000))
                await self?.checkRemote(force: true, register: false)
            }
        }
        socket.onClose = { [weak self] in
            guard let self = self else { return }
            self.live = nil
            guard self.liveWanted else { return }
            let delay = self.liveDelay
            self.liveDelay = min(delay * 2, 60)
            self.liveRetry = Task { [weak self] in
                try? await Task.sleep(nanoseconds: UInt64(delay) * 1_000_000_000)
                if Task.isCancelled { return }
                self?.openLive()
            }
        }
        socket.connect(to: url)
    }

    private func closeLive() {
        liveRetry?.cancel()
        liveRetry = nil
        live?.close()
        live = nil
    }

    /// احتياط للقناة الحيّة: فحص كل خمس دقائق يلتقط الرسائل المجدولة وما قد يفوت اتصالًا متعطلًا.
    private func startPolling() {
        guard !remoteOff, poller == nil else { return }
        poller = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(nanoseconds: AppModel.pollSeconds * 1_000_000_000)
                if Task.isCancelled { return }
                await self?.checkRemote(force: true, register: false)
            }
        }
    }

    /// يقرأ إعدادات التطبيق من الخادم: التحديث الإلزامي، عنوان الموقع، والرسائل.
    /// تعذّر الاتصال لا يحجب التطبيق.
    func checkRemote(force: Bool = false, register: Bool = true) async {
        guard !remoteOff else { return }
        if remoteBusy {
            // إشارة وصلت أثناء فحص جارٍ: نعيد الفحص بعده حتى لا تضيع
            if force { remoteAgain = true }
            return
        }
        guard force || update != nil || Date().timeIntervalSince(lastRemote) > 600 else { return }
        remoteBusy = true
        await readRemote(register: register)
        remoteBusy = false
        if remoteAgain {
            remoteAgain = false
            await checkRemote(force: true, register: false)
        }
        // العنوان تغيّر: القناة الحيّة تنتقل إلى الخادم الجديد
        if live != nil, liveBase != Config.base {
            closeLive()
            openLive()
            sendPushToken()
        }
    }

    private func readRemote(register: Bool) async {
        var found = try? await api.appConfig(lang: lang, register: register)
        if found == nil, Config.base != Config.defaultBase, let original = try? await api.appConfig(lang: lang, base: Config.defaultBase) {
            // العنوان المحفوظ لا يجيب: نعود إلى العنوان المبني في التطبيق
            Config.setBase(Config.defaultBase)
            found = original
        }
        guard var config = found else { return }
        lastRemote = Date()
        // عنوان جديد من لوحة التحكم: لا يُعتمد إلا إذا أجاب فعلًا
        // والعنوان الجديد نفسه يجب أن يعرّف نفسه بهذا العنوان (خادم bcard لا غيره)
        if let next = Config.cleanBase(config.siteUrl), next != Config.base, let moved = try? await api.appConfig(lang: lang, base: next),
           Config.cleanBase(moved.siteUrl) == next {
            Config.setBase(next)
            config = moved
            objectWillChange.send()
        }
        apply(config)
    }

    private func apply(_ config: AppConfig) {
        update = config.needsUpdate(build: Config.build) ? UpdateInfo(storeUrl: config.storeUrl) : nil
        if update != nil {
            message = nil
            dialog = nil
            return
        }
        guard message == nil else { return }
        let seen = Set(UserDefaults.standard.stringArray(forKey: "seenMessages") ?? [])
        guard let next = config.messages.first(where: { !seen.contains($0.id) && !($0.title.tr(lang).isEmpty && $0.body.tr(lang).isEmpty) }) else { return }
        message = next
        Task { await api.messageEvent(id: next.id, type: "seen") }
    }

    /// يغلق الرسالة فلا تظهر ثانية على هذا الجهاز. open: فتح رابطها.
    func closeMessage(open: Bool) {
        guard let current = message else { return }
        message = nil
        var seen = UserDefaults.standard.stringArray(forKey: "seenMessages") ?? []
        seen.append(current.id)
        UserDefaults.standard.set(Array(seen.suffix(100)), forKey: "seenMessages")
        guard open, !current.link.isEmpty else { return }
        Actions.open(current.link) { [weak self] in self?.say(L("card.noApp"), .error) }
        Task { await api.messageEvent(id: current.id, type: "click") }
    }

    func start() {
        if let demo = demo {
            startDemo(demo)
            return
        }
        Task { await checkRemote(force: true) }
        startPolling()
        liveWanted = true
        openLive()
        refreshPush()
        guard api.signedIn else {
            phase = .signedOut
            return
        }
        phase = .loading
        Task {
            do {
                user = try await api.me()
                cards = try await api.cards()
                phase = .signedIn
                offerPush()
            } catch {
                phase = api.signedIn ? .offline : .signedOut
            }
        }
    }

    func changeLang(_ value: String) {
        guard value != lang else { return }
        AppLang.current = value
        Direction.apply(value)
        lang = value
        UserDefaults.standard.set(value, forKey: "lang")
        sendPushToken()
        guard phase == .signedIn, demo == nil else { return }
        Task {
            if let u = try? await api.updateMe(lang: value) { user = u }
        }
    }

    /// يعرض الخطأ، ويعيد المستخدم إلى الدخول إن انتهت جلسته.
    func report(_ error: Error) {
        let code = (error as? APIError)?.code ?? "server_error"
        if code == "unauthorized" { signedOut() }
        say(LError(code), .error)
    }

    private func signedOut() {
        user = nil
        cards = []
        path = []
        editing = nil
        tab = 0
        phase = .signedOut
    }

    func login(email: String, password: String) async throws {
        user = try await api.login(email: email, password: password)
        cards = try await api.cards()
        phase = .signedIn
        offerPush()
    }

    func signup(name: String, email: String, password: String) async throws {
        let (u, card) = try await api.signup(name: name, email: email, password: password, lang: lang)
        user = u
        cards = [card]
        phase = .signedIn
        offerPush()
        // الحساب الجديد يبدأ ببطاقة فارغة: نفتح محرّرها مباشرة
        editing = EditTarget(id: card.id)
    }

    func logout() async {
        await api.logout()
        signedOut()
    }

    func deleteAccount(password: String) async throws {
        try await api.deleteAccount(password: password)
        signedOut()
    }

    func refresh() async {
        guard demo == nil else { return }
        do {
            cards = try await api.cards()
        } catch {
            report(error)
        }
    }

    func createCard() async throws -> Card {
        let card = try await api.createCard()
        cards.append(card)
        return card
    }

    func saveCard(id: String, data: CardData, slug: String) async throws -> Card {
        let saved = try await api.saveCard(id: id, data: data, slug: slug)
        if let i = cards.firstIndex(where: { $0.id == id }) { cards[i] = saved }
        return saved
    }

    func deleteCard(id: String) async throws {
        try await api.deleteCard(id: id)
        path.removeAll { $0 == .view(id) }
        cards.removeAll { $0.id == id }
    }

    func renameUser(_ name: String) async throws {
        user = try await api.updateMe(name: name)
    }

    private func startDemo(_ screen: String) {
        var d = CardData()
        d.name = Bi(ar: "نورة الأحمد", en: "Noura Alahmad")
        d.title = Bi(ar: "مديرة تطوير الأعمال", en: "Business Development Director")
        d.company = Bi(ar: "أفق الرقمية", en: "Ofoq Digital")
        d.dept = Bi(ar: "المبيعات", en: "Sales")
        d.bio = Bi(ar: "أساعد الشركات على النمو وبناء شراكات ناجحة في المنطقة.", en: "I help companies grow and build lasting partnerships across the region.")
        d.address = Bi(ar: "الرياض، حي العليا", en: "Olaya, Riyadh")
        d.phones = [Phone(v: "+966 50 000 0001", type: "mobile", wa: true), Phone(v: "+966 11 000 0002", type: "work", wa: false)]
        d.emails = [Email(v: "noura@example.com", type: "work")]
        d.links = [Link(v: "example.com", label: "")]
        d.socials = ["linkedin": "noura-alahmad", "x": "@noura_alahmad", "instagram": "noura.alahmad"]
        d.theme = "ocean"
        var second = CardData()
        second.name = Bi(ar: "نورة الأحمد", en: "Noura Alahmad")
        second.title = Bi(ar: "مستشارة ومتحدثة", en: "Advisor and Speaker")
        second.company = Bi(ar: "عمل حر", en: "Independent")
        second.phones = [Phone(v: "+966 50 000 0001", type: "mobile", wa: true)]
        second.theme = "emerald"
        var first = Card(id: "demo-1", slug: "noura-alahmad", data: d)
        first.views = 128
        first.saves = 17
        cards = [first, Card(id: "demo-2", slug: "noura-talks", data: second)]
        cards[1].views = 46
        cards[1].saves = 9
        user = User(id: "demo", email: "noura@example.com", name: lang == "ar" ? "نورة الأحمد" : "Noura Alahmad", lang: lang)
        switch screen {
        case "auth":
            phase = .signedOut
            return
        case "view": path = [.view("demo-1")]
        case "edit": editing = EditTarget(id: "demo-1")
        case "settings": tab = 1
        case "qr": break
        case "view2": path = [.view("demo-2")]
        case "dialog":
            path = [.view("demo-1")]
            dialog = AppDialog(icon: "trash", title: L("card.deleteAsk"), body: L("card.deleteBody"), confirm: L("c.delete"), cancel: L("c.cancel"), danger: true) {}
        case "notice":
            notice = Notice(text: LError("network"), kind: .error)
        case "message":
            message = AppMessage(json: [
                "id": "demo",
                "title": ["ar": "جديد: شارك بطاقتك كصورة", "en": "New: share your card as an image"],
                "body": ["ar": "احفظ بطاقتك صورةً وأرسلها في أي محادثة.", "en": "Save your card as an image and send it in any chat."],
                "link": "https://bcard.alshaye.ai",
            ])
        case "update":
            update = UpdateInfo(storeUrl: "https://bcard.alshaye.ai")
        default: break
        }
        phase = .signedIn
        offerPush()
    }
}
