import SwiftUI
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

struct Notice: Identifiable, Equatable {
    let id = UUID()
    let text: String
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

    /// وضع العرض: بيانات نموذجية بلا خادم، لتصوير الشاشات في البناء الآلي فقط.
    let demo: String?

    init() {
        let env = ProcessInfo.processInfo.environment
        var mode: String?
        #if DEBUG
        mode = env["BCARD_DEMO"]
        #endif
        let saved = UserDefaults.standard.string(forKey: "lang")
        let device = Locale.preferredLanguages.first?.hasPrefix("ar") == true ? "ar" : "en"
        let first = mode != nil ? (env["BCARD_LANG"] == "en" ? "en" : "ar") : (saved ?? device)
        AppLang.current = first
        Direction.apply(first)
        demo = mode
        lang = first
        api = API(store: mode != nil ? MemorySessionStore() : KeychainSessionStore())
    }

    func card(_ id: String) -> Card? { cards.first { $0.id == id } }

    func say(_ text: String) { notice = Notice(text: text) }

    func start() {
        if let demo = demo {
            startDemo(demo)
            return
        }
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
        guard phase == .signedIn, demo == nil else { return }
        Task {
            if let u = try? await api.updateMe(lang: value) { user = u }
        }
    }

    /// يعرض الخطأ، ويعيد المستخدم إلى الدخول إن انتهت جلسته.
    func report(_ error: Error) {
        let code = (error as? APIError)?.code ?? "server_error"
        if code == "unauthorized" { signedOut() }
        say(LError(code))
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
    }

    func signup(name: String, email: String, password: String) async throws {
        let (u, card) = try await api.signup(name: name, email: email, password: password, lang: lang)
        user = u
        cards = [card]
        phase = .signedIn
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
        d.name = Bi(ar: "نموذج تجريبي", en: "Demo Tester")
        d.title = Bi(ar: "مدير تطوير الأعمال", en: "Business Development Manager")
        d.company = Bi(ar: "شركة التجربة", en: "Sample Co")
        d.dept = Bi(ar: "المبيعات", en: "Sales")
        d.bio = Bi(ar: "أساعد الشركات على النمو وبناء شراكات ناجحة.", en: "I help companies grow and build successful partnerships.")
        d.address = Bi(ar: "الرياض، حي العليا", en: "Olaya, Riyadh")
        d.phones = [Phone(v: "+966 50 000 0001", type: "mobile", wa: true), Phone(v: "011 000 0002", type: "work", wa: false)]
        d.emails = [Email(v: "demo@example.com", type: "work")]
        d.links = [Link(v: "example.com", label: "")]
        d.socials = ["linkedin": "demo", "x": "@demo", "instagram": "demo", "github": "demo"]
        d.theme = "ocean"
        var second = CardData()
        second.name = Bi(ar: "", en: "Second Card")
        second.title = Bi(ar: "", en: "Consultant")
        second.theme = "emerald"
        second.defLang = "en"
        var first = Card(id: "demo-1", slug: "demo-card", data: d)
        first.views = 128
        first.saves = 17
        cards = [first, Card(id: "demo-2", slug: "second-card", data: second)]
        user = User(id: "demo", email: "demo@example.com", name: "Demo Tester", lang: lang)
        switch screen {
        case "auth":
            phase = .signedOut
            return
        case "view": path = [.view("demo-1")]
        case "edit": editing = EditTarget(id: "demo-1")
        case "settings": tab = 1
        default: break
        }
        phase = .signedIn
    }
}
