import XCTest

/// يجرّب التطبيق كما يستخدمه صاحبه، على الخادم الحقيقي بحساب تجريبي يُحذف في آخر الاختبار.
/// المحاكي لغته الإنجليزية، فالتطبيق يبدأ بالإنجليزية.
final class FlowTests: XCTestCase {
    private let base = "https://bcard.alshaye.ai"
    private var email = ""
    private var password = ""

    override func setUp() {
        continueAfterFailure = false
        let stamp = Int(Date().timeIntervalSince1970)
        email = "test-ios-ui-\(stamp)@example.com"
        password = "Tt-\(stamp)-pw"
    }

    /// إن توقف الاختبار قبل حذف الحساب من الواجهة، يُحذف هنا مباشرة من الخادم.
    override func tearDown() {
        let done = expectation(description: "cleanup")
        Task {
            await self.removeAccount()
            done.fulfill()
        }
        wait(for: [done], timeout: 40)
    }

    private func post(_ method: String, _ path: String, _ body: [String: Any], cookie: String?) async -> (Int, String?) {
        var req = URLRequest(url: URL(string: base + path)!)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(base, forHTTPHeaderField: "Origin")
        req.httpShouldHandleCookies = false
        if let cookie = cookie { req.setValue(cookie, forHTTPHeaderField: "Cookie") }
        req.httpBody = try? JSONSerialization.data(withJSONObject: body)
        guard let (_, response) = try? await URLSession.shared.data(for: req), let http = response as? HTTPURLResponse else { return (0, nil) }
        let set = http.value(forHTTPHeaderField: "Set-Cookie") ?? ""
        let sid = set.range(of: "sid=[0-9a-f]+", options: .regularExpression).map { String(set[$0]) }
        return (http.statusCode, sid)
    }

    private func removeAccount() async {
        let (status, sid) = await post("POST", "/api/auth/login", ["email": email, "password": password], cookie: nil)
        guard status == 200, let sid = sid else {
            print("cleanup: account already gone (login status \(status))")
            return
        }
        let (deleted, _) = await post("DELETE", "/api/me", ["password": password], cookie: sid)
        print("cleanup: account removed by the test itself, status \(deleted)")
    }

    private func shot(_ name: String) {
        let attachment = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }

    private func need(_ element: XCUIElement, _ what: String, timeout: TimeInterval = 20) {
        if !element.waitForExistence(timeout: timeout) {
            shot("missing-" + what)
            XCTFail("not found: " + what)
        }
    }

    /// ينقر الحقل حتى يأخذ لوحة المفاتيح ثم يكتب فيه (المحاكي يتأخر أحيانًا في التركيز).
    private func type(_ field: XCUIElement, _ text: String, _ what: String) {
        need(field, what)
        for round in 0..<8 {
            field.tap()
            usleep(700_000)
            if (field.value(forKey: "hasKeyboardFocus") as? Bool) == true { break }
            // ما منع التركيز غالبًا نافذة النظام «Save Password?» التي تظهر بعد إنشاء الحساب
            dismissPasswordPrompt(force: round >= 3)
        }
        field.typeText(text)
    }

    /// يرفض نافذة النظام «Save Password?» أينما ظهرت. force: ينقر موضع زر «Not Now» إن لم يُعثر عليه بالاسم.
    private func dismissPasswordPrompt(force: Bool = false) {
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        for host in [XCUIApplication(), springboard] {
            let notNow = host.buttons["Not Now"].firstMatch
            if notNow.waitForExistence(timeout: 1) {
                print("prompt: closing the system Save Password prompt")
                notNow.tap()
                sleep(1)
                return
            }
        }
        if force {
            print("prompt: no Not Now button found by name, tapping its place")
            shot("prompt-forced")
            springboard.coordinate(withNormalizedOffset: CGVector(dx: 0.31, dy: 0.626)).tap()
            sleep(1)
        }
    }

    /// يرجع من شاشة البطاقة بزر الرجوع في الشريط، ويسجّل إن احتاج إلى طريقة أخرى.
    private func goBack(_ app: XCUIApplication, _ what: String) {
        let tile = app.buttons["cardTile"].firstMatch
        print("back: bar buttons = \(app.navigationBars.buttons.allElementsBoundByIndex.map { $0.label + "/" + $0.identifier })")
        let named = app.navigationBars.buttons.matching(NSPredicate(format: "label IN %@", ["Back", "رجوع", "BackButton"])).firstMatch
        if named.exists {
            named.tap()
            if tile.waitForExistence(timeout: 6) {
                print("back: worked with the labelled back button (\(what))")
                return
            }
        }
        app.navigationBars.buttons.element(boundBy: 0).tap()
        if tile.waitForExistence(timeout: 6) {
            print("back: worked with the first bar button (\(what))")
            return
        }
        shot("missing-back-" + what)
        XCTFail("the back button did not return to the list (" + what + ")")
    }

    func testSignupEditShareDelete() {
        let app = XCUIApplication()
        // بلا رسائل لوحة التحكم ولا شاشة التحديث: الاختبار يتبع مسارًا ثابتًا
        app.launchEnvironment["BCARD_NO_REMOTE"] = "1"
        app.launch()

        // إنشاء حساب
        need(app.buttons["Create account"].firstMatch, "signup tab")
        shot("01-auth")
        app.buttons["Create account"].firstMatch.tap()
        type(app.textFields["Name"], "Ios Tester", "name field")
        type(app.textFields["Email"], email, "email field")
        type(app.secureTextFields["Password"], password + "\n", "password field")

        // الحساب الجديد يفتح محرّر بطاقته
        need(app.navigationBars["Edit card"], "editor", timeout: 30)
        shot("02-editor")
        sleep(2)
        // المحاكي الجديد يعرض تعريفًا بلوحة المفاتيح قد يبتلع الكتابة أو يحجب النقر: نتأكد أن النص وصل الحقل
        let job = app.textFields["Job title"]
        let tip = app.buttons["Continue"].firstMatch
        // النظام يعرض بعد إنشاء الحساب «Save Password?» فوق المحرّر فيحجب الكتابة: نرفضه أينما ظهر
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        dismissPasswordPrompt()
        for attempt in 0..<4 {
            type(job, "Quality Engineer", "job title field")
            if tip.exists { tip.tap(); sleep(1) }
            dismissPasswordPrompt()
            if ((job.value as? String) ?? "").contains("Quality Engineer") { break }
            print("typing: job title not in the field after attempt \(attempt + 1): \(String(describing: job.value))")
            shot("typing-retry-\(attempt + 1)")
        }
        let editor = app.navigationBars["Edit card"]
        for _ in 0..<3 where editor.exists {
            editor.buttons["Save"].tap()
            let closed = XCTNSPredicateExpectation(predicate: NSPredicate(format: "exists == false"), object: editor)
            if XCTWaiter().wait(for: [closed], timeout: 12) == .completed { break }
        }
        if editor.exists {
            shot("missing-editor-close")
            XCTFail("the editor did not close after saving")
        }

        // القائمة تعرض البطاقة المحفوظة
        let tile = app.buttons["cardTile"].firstMatch
        need(tile, "card tile", timeout: 30)
        sleep(2)
        shot("03-home")
        XCTAssertTrue(tile.label.contains("Ios Tester"), "tile shows the name: \(tile.label)")
        XCTAssertTrue(tile.label.contains("Quality Engineer"), "tile shows the saved job title: \(tile.label)")
        for _ in 0..<3 where !app.buttons["Save contact"].exists {
            tile.tap()
            _ = app.buttons["Save contact"].waitForExistence(timeout: 8)
        }

        // شاشة البطاقة ورمز QR
        need(app.buttons["Save contact"], "card screen")
        shot("04-card")
        app.buttons["QR code"].firstMatch.tap()
        need(app.staticTexts["Scan to open the card"], "qr sheet")
        shot("05-qr")
        app.buttons["Close"].firstMatch.tap()
        sleep(1)

        // مشاركة البطاقة كصورة: نافذة المشاركة تعرض «حفظ الصورة» (في تطبيق الصور)
        app.buttons["Share card"].firstMatch.tap()
        let saveImage = app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", "Save Image")).firstMatch
        // النافذة تفتح بنصف ارتفاعها: نرفعها ليظهر صف «حفظ الصورة»
        if !saveImage.waitForExistence(timeout: 20) {
            app.swipeUp()
            sleep(2)
        }
        let offered = saveImage.waitForExistence(timeout: 10)
        shot("05b-share-image")
        XCTAssertTrue(offered, "the share sheet offers Save Image")
        let closeShare = app.buttons["Close"].firstMatch
        if closeShare.exists { closeShare.tap() } else { app.swipeDown(velocity: .fast) }
        sleep(2)
        if !app.buttons["Save contact"].isHittable { app.swipeDown(velocity: .fast); sleep(2) }

        // حفظ جهة الاتصال: نموذج النظام «جهة اتصال جديدة» معبّأ ببيانات البطاقة
        app.buttons["Save contact"].tap()
        sleep(6)
        shot("06-contact")
        // تنبيه إذن جهات الاتصال يظهر من النظام نفسه، خارج التطبيق
        for label in ["Continue", "Allow Full Access", "Allow", "OK", "Don\u{2019}t Allow"] {
            let button = springboard.buttons[label].firstMatch
            if button.exists {
                button.tap()
                sleep(2)
                shot("06-contact-after-" + label)
                break
            }
        }
        XCTAssertTrue(app.navigationBars["New Contact"].exists || app.staticTexts["Ios"].exists || app.textFields["Ios"].exists,
                      "the new contact form is shown")
        // أزرار نموذج النظام تتأخر أحيانًا في الظهور: ننتظرها، وإن لم تظهر نسحب النافذة للأسفل
        let saveContact = app.buttons["Save contact"]
        for round in 0..<6 where !saveContact.isHittable {
            var tapped = false
            for label in ["Cancel", "Close", "Done"] {
                let button = app.navigationBars.buttons[label].firstMatch
                if button.exists && button.isHittable {
                    button.tap()
                    tapped = true
                    break
                }
            }
            if !tapped && round >= 3 {
                print("form: no bar button after \(round) rounds, swiping the sheet down")
                app.swipeDown(velocity: .fast)
            }
            let discard = app.buttons["Discard Changes"].firstMatch
            if discard.waitForExistence(timeout: 3) { discard.tap() }
            sleep(2)
        }
        need(app.buttons["Save contact"], "card screen after the contact form")
        XCTAssertTrue(app.buttons["Save contact"].isHittable, "the contact form is closed")
        shot("07-after-contact")

        // رجوع، ثم الإعدادات وتغيير اللغة
        goBack(app, "english")
        app.tabBars.buttons["Settings"].tap()
        need(app.staticTexts["Account"], "settings")
        shot("08-settings")
        app.buttons["العربية"].firstMatch.tap()
        need(app.staticTexts["الحساب"], "arabic settings")
        shot("09-settings-ar")

        // البطاقات بالعربية: الأشرطة تتبع اللغة الجديدة
        app.tabBars.buttons["بطاقاتي"].tap()
        need(app.buttons["cardTile"].firstMatch, "home in arabic")
        app.buttons["cardTile"].firstMatch.tap()
        need(app.buttons["Save contact"], "card screen in arabic app")
        shot("10-card-ar-app")
        goBack(app, "arabic")

        // حذف الحساب
        app.tabBars.buttons["الإعدادات"].tap()
        need(app.staticTexts["الحساب"], "arabic settings again")
        app.swipeUp()
        let delete = app.buttons["حذف الحساب"].firstMatch
        need(delete, "delete row")
        delete.tap()
        need(app.secureTextFields["كلمة المرور"], "delete sheet")
        sleep(1)
        shot("11-delete-sheet")
        type(app.secureTextFields["كلمة المرور"], password + "\n", "delete password")

        // العودة إلى شاشة الدخول، والنافذة أُغلقت
        need(app.staticTexts["مرحباً بعودتك"], "auth after delete", timeout: 30)
        sleep(2)
        shot("12-after-delete")
        XCTAssertTrue(app.buttons["إنشاء حساب"].firstMatch.isHittable, "the delete sheet is gone and the auth screen is usable")
    }
}
