import SwiftUI

/// الدخول وإنشاء الحساب في شاشة واحدة.
@MainActor
struct AuthView: View {
    @EnvironmentObject private var model: AppModel
    @State private var signup = false
    @State private var name = ""
    @State private var email = ""
    @State private var password = ""
    @State private var loading = false
    @State private var errorField = ""
    @State private var errorCode = ""

    private func error(_ field: String) -> String? {
        errorField == field ? LError(errorCode) : nil
    }

    private func fail(_ field: String, _ code: String) {
        errorField = field
        errorCode = code
    }

    private func submit() {
        guard !loading else { return }
        let n = name.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
        let e = email.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        errorField = ""
        if signup && n.count < 2 { return fail("name", "name_invalid") }
        if e.range(of: "^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$", options: .regularExpression) == nil { return fail("email", "email_invalid") }
        if signup && password.count < 8 { return fail("password", "password_short") }
        if password.isEmpty { return fail("password", "bad_credentials") }
        loading = true
        let creating = signup
        let pass = password
        Task {
            do {
                if creating {
                    try await model.signup(name: n, email: e, password: pass)
                } else {
                    try await model.login(email: e, password: pass)
                }
            } catch {
                let code = (error as? APIError)?.code ?? "server_error"
                switch code {
                case "name_invalid": fail("name", code)
                case "email_invalid", "email_taken": fail("email", code)
                case "password_short", "bad_credentials": fail("password", code)
                default: model.report(error)
                }
            }
            loading = false
        }
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                HStack {
                    Spacer()
                    Pill(text: AppLang.isArabic ? "English" : "العربية", selected: false, icon: "globe") {
                        model.changeLang(AppLang.isArabic ? "en" : "ar")
                    }
                }
                .padding(.top, 10)

                BrandMark(size: 76)
                    .shadow(color: Palette.emerald.opacity(0.3), radius: 14, x: 0, y: 8)
                    .padding(.top, 26)
                Text(verbatim: "bcard").tj(34, .bold).foregroundColor(Palette.ink).padding(.top, 14)
                Text(L("app.tagline")).tj(17, .medium).foregroundColor(Palette.emerald)
                Text(L("app.sub")).tj(14).foregroundColor(Palette.muted).multilineTextAlignment(.center).padding(.top, 6)

                SectionCard {
                    Segmented(options: [("login", L("auth.login")), ("signup", L("auth.signup"))], selected: signup ? "signup" : "login") { value in
                        signup = value == "signup"
                        errorField = ""
                    }
                    Text(L(signup ? "auth.signupTitle" : "auth.loginTitle")).tj(21, .bold).foregroundColor(Palette.ink)
                    if signup {
                        Field(label: L("auth.name"), text: $name, error: error("name"))
                    }
                    Field(label: L("auth.email"), text: $email, error: error("email"), kind: .email, ltr: true)
                    Field(label: L("auth.password"), text: $password, error: error("password"), hint: signup ? L("auth.passwordHint") : nil,
                          secure: true, submit: .go, onSubmit: submit)
                    PrimaryButton(title: L(signup ? "auth.signup" : "auth.login"), loading: loading, action: submit)
                }
                .padding(.top, 26)

                Button {
                    signup.toggle()
                    errorField = ""
                } label: {
                    Text(L(signup ? "auth.toLogin" : "auth.toSignup")).tj(15, .bold).foregroundColor(Palette.emerald)
                        .padding(.horizontal, 14).padding(.vertical, 12)
                }
                .buttonStyle(.plain)
                .padding(.top, 12)

                Text(L("auth.terms") + " " + Config.host).tj(12).foregroundColor(Palette.muted).multilineTextAlignment(.center)
                    .padding(.top, 4)
                VStack(spacing: 2) {
                    Text(L("auth.agree")).tj(12).foregroundColor(Palette.muted)
                    HStack(spacing: 5) {
                        Button { Actions.open(Config.base + "/terms") {} } label: {
                            Text(L("set.terms")).tj(12, .bold).foregroundColor(Palette.emerald).underline()
                        }
                        .buttonStyle(.plain)
                        Text(L("auth.and")).tj(12).foregroundColor(Palette.muted)
                        Button { Actions.open(Config.base + "/privacy") {} } label: {
                            Text(L("set.privacy")).tj(12, .bold).foregroundColor(Palette.emerald).underline()
                        }
                        .buttonStyle(.plain)
                    }
                }
                .padding(.top, 8).padding(.bottom, 24)
            }
            .padding(.horizontal, 22)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Palette.paper.ignoresSafeArea())
        .onChange(of: name) { _ in errorField = "" }
        .onChange(of: email) { _ in errorField = "" }
        .onChange(of: password) { _ in errorField = "" }
    }
}
