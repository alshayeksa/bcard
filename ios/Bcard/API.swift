import Foundation
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

/// مكان حفظ رمز الجلسة (قيمة كعكة sid).
protocol SessionStore: AnyObject {
    var sid: String? { get set }
}

final class MemorySessionStore: SessionStore {
    var sid: String?
    init(sid: String? = nil) { self.sid = sid }
}

/// خطأ من الخادم برمزه (مثل bad_credentials)، أو "network" عند تعذّر الاتصال.
struct APIError: Error, Equatable {
    var code: String
    var status = 0
    var fields: [FieldError] = []

    init(_ code: String, status: Int = 0, fields: [FieldError] = []) {
        self.code = code
        self.status = status
        self.fields = fields
    }
}

/// عميل واجهة bcard. الخادم يعرّف المستخدم بكعكة sid، ويرفض أي طلب كتابة لا يحمل Origin الموقع،
/// فالتطبيق يرسل الاثنين بنفسه ولا يعتمد على مخزن الكعكات في النظام.
final class API {
    private let store: SessionStore
    private let fixedBase: String?
    private let session: URLSession
    /// عنوان الخادم: ثابت في الاختبارات، وإلا فهو عنوان الموقع الحالي.
    private var base: String { fixedBase ?? Config.base }

    init(store: SessionStore, base: String? = nil, session: URLSession? = nil) {
        self.store = store
        self.fixedBase = base
        if let session = session {
            self.session = session
        } else {
            let cfg = URLSessionConfiguration.ephemeral
            cfg.httpShouldSetCookies = false
            cfg.httpCookieAcceptPolicy = .never
            cfg.timeoutIntervalForRequest = 30
            cfg.requestCachePolicy = .reloadIgnoringLocalCacheData
            self.session = URLSession(configuration: cfg)
        }
    }

    var signedIn: Bool { !(store.sid ?? "").isEmpty }

    /// قيمة sid من ترويسة Set-Cookie: نص فارغ عند حذفها، و nil إن لم تكن فيها.
    static func parseSid(_ header: String) -> String? {
        guard let r = header.range(of: "(^|[;,]\\s*)sid=[^;,]*", options: .regularExpression) else { return nil }
        let pair = String(header[r])
        let value = String(pair[pair.range(of: "sid=")!.upperBound...])
        return value // الحذف يأتي بقيمة فارغة
    }

    static func parseFieldErrors(_ json: [String: Any]?) -> [FieldError] {
        (json?["errors"] as? [Any] ?? []).compactMap { $0 as? [String: Any] }.map {
            FieldError(field: $0["field"] as? String ?? "", code: $0["code"] as? String ?? "")
        }
    }

    static func parseCards(_ json: [String: Any]) -> [Card] {
        (json["cards"] as? [Any] ?? []).compactMap { $0 as? [String: Any] }.map { Card(json: $0) }
    }

    private func request(_ method: String, _ path: String, _ body: [String: Any]?, base: String) -> URLRequest? {
        guard let url = URL(string: base + "/api" + path) else { return nil }
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.setValue(Config.userAgent, forHTTPHeaderField: "User-Agent")
        if let sid = store.sid, !sid.isEmpty { req.setValue("sid=" + sid, forHTTPHeaderField: "Cookie") }
        if method != "GET" {
            req.setValue(base, forHTTPHeaderField: "Origin")
            if let body = body {
                req.setValue("application/json", forHTTPHeaderField: "Content-Type")
                req.httpBody = try? JSONSerialization.data(withJSONObject: body)
            }
        }
        return req
    }

    @discardableResult
    private func call(_ method: String, _ path: String, _ body: [String: Any]? = nil, base other: String? = nil) async throws -> [String: Any] {
        guard let req = request(method, path, body, base: other ?? base) else { throw APIError("server_error") }
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: req)
        } catch {
            throw APIError("network")
        }
        guard let http = response as? HTTPURLResponse else { throw APIError("server_error") }
        if let cookie = http.value(forHTTPHeaderField: "Set-Cookie"), let sid = API.parseSid(cookie) {
            store.sid = sid.isEmpty ? nil : sid
        }
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
        guard (200..<300).contains(http.statusCode) else {
            var code = json?["error"] as? String ?? ""
            if code.isEmpty { code = http.statusCode >= 500 ? "server_error" : "http_\(http.statusCode)" }
            if http.statusCode == 401 && code == "unauthorized" { store.sid = nil }
            throw APIError(code, status: http.statusCode, fields: API.parseFieldErrors(json))
        }
        guard let ok = json else { throw APIError("server_error", status: http.statusCode) }
        return ok
    }

    private func bytes(_ url: String) async throws -> Data {
        guard let u = URL(string: url) else { throw APIError("not_found") }
        var req = URLRequest(url: u)
        req.setValue(Config.userAgent, forHTTPHeaderField: "User-Agent")
        let data: Data
        let response: URLResponse
        do {
            (data, response) = try await session.data(for: req)
        } catch {
            throw APIError("network")
        }
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        guard (200..<300).contains(status) else { throw APIError(status == 404 ? "not_found" : "server_error", status: status) }
        return data
    }

    private func object(_ json: [String: Any], _ key: String) throws -> [String: Any] {
        guard let o = json[key] as? [String: Any] else { throw APIError("server_error") }
        return o
    }

    func signup(name: String, email: String, password: String, lang: String) async throws -> (User, Card) {
        let r = try await call("POST", "/auth/signup", ["name": name, "email": email, "password": password, "lang": lang])
        return (User(json: try object(r, "user")), Card(json: try object(r, "card")))
    }

    func login(email: String, password: String) async throws -> User {
        User(json: try object(try await call("POST", "/auth/login", ["email": email, "password": password]), "user"))
    }

    func logout() async {
        _ = try? await call("POST", "/auth/logout")
        store.sid = nil
    }

    func me() async throws -> User { User(json: try object(try await call("GET", "/me"), "user")) }

    func updateMe(name: String? = nil, lang: String? = nil) async throws -> User {
        var b: [String: Any] = [:]
        if let name = name { b["name"] = name }
        if let lang = lang { b["lang"] = lang }
        return User(json: try object(try await call("PATCH", "/me", b), "user"))
    }

    func changePassword(current: String, next: String) async throws {
        try await call("POST", "/me/password", ["current": current, "next": next])
    }

    func deleteAccount(password: String) async throws {
        try await call("DELETE", "/me", ["password": password])
        store.sid = nil
    }

    func cards() async throws -> [Card] { API.parseCards(try await call("GET", "/cards")) }

    func createCard() async throws -> Card { Card(json: try object(try await call("POST", "/cards"), "card")) }

    func saveCard(id: String, data: CardData, slug: String) async throws -> Card {
        Card(json: try object(try await call("PUT", "/cards/" + id, ["data": data.toJson(), "slug": slug]), "card"))
    }

    func deleteCard(id: String) async throws { try await call("DELETE", "/cards/" + id) }

    /// kind: photo | logo. يعيد المسار /img/<id>.
    func uploadImage(cardId: String, kind: String, dataUrl: String) async throws -> String {
        let r = try await call("POST", "/cards/\(cardId)/image", ["kind": kind, "dataUrl": dataUrl])
        guard let url = r["url"] as? String else { throw APIError("server_error") }
        return url
    }

    func slugCheck(slug: String, cardId: String) async throws -> SlugCheck {
        let q = slug.addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
        return SlugCheck(json: try await call("GET", "/slug-check?slug=\(q)&id=\(cardId)"))
    }

    func requestName(slug: String, phone: String, note: String) async throws {
        try await call("POST", "/name-requests", ["slug": slug, "phone": phone, "note": note])
    }

    func myNames() async throws -> MyNames { MyNames(json: try await call("GET", "/my-names")) }

    /// إعدادات التطبيق من الخادم. base: لتجربة عنوان آخر قبل اعتماده.
    /// register: يُرسل معرّف التثبيت ليُحسب الجهاز في الإحصائيات؛ الفحص الدوري لا يرسله فلا يكتب الخادم شيئًا.
    func appConfig(lang: String, base other: String? = nil, register: Bool = true) async throws -> AppConfig {
        let device = register ? "&d=\(Config.deviceId)" : ""
        return AppConfig(json: try await call("GET", "/app/config?p=ios&b=\(Config.build)&v=\(Config.version)&l=\(lang)\(device)", nil, base: other))
    }

    /// يسجّل رمز الإشعارات لهذا الجهاز عند الخادم. رمز فارغ يلغي التسجيل.
    func pushToken(_ token: String, lang: String) async {
        #if DEBUG
        let sandbox = true
        #else
        let sandbox = false
        #endif
        _ = try? await call("POST", "/app/push", ["d": Config.deviceId, "p": "ios", "token": token, "lang": lang, "sandbox": sandbox])
    }

    /// type: seen | click
    func messageEvent(id: String, type: String) async {
        _ = try? await call("POST", "/app/event", ["id": id, "type": type])
    }

    func image(_ path: String) async throws -> Data { try await bytes(base + path) }

    func vcard(slug: String, lang: String) async throws -> Data { try await bytes("\(base)/\(slug)/vcard.vcf?lang=\(lang)") }
}
