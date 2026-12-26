import SwiftUI

private enum SettingsSheet: String, Identifiable {
    case name, password, delete
    var id: String { rawValue }
}

/// تبويب الإعدادات: الحساب، اللغة، طلبات الروابط المميزة، الأمان، وحذف الحساب.
@MainActor
struct SettingsView: View {
    @EnvironmentObject private var model: AppModel
    @State private var sheet: SettingsSheet?
    @State private var names: MyNames?

    private var version: String { "\(Config.version) (\(Config.build))" }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text(L("tab.settings")).tj(24, .bold).foregroundColor(Palette.ink).padding(.top, 14)
                account
                SectionCard(title: L("set.language")) {
                    Segmented(options: [("ar", "العربية"), ("en", "English")], selected: model.lang) { model.changeLang($0) }
                }
                SectionCard(title: L("set.security")) {
                    SettingRow(icon: "lock", title: L("set.changePw"), chevron: true) { sheet = .password }
                    Divider().overlay(Palette.line)
                    SettingRow(icon: "rectangle.portrait.and.arrow.right", title: L("set.logout")) {
                        model.ask(AppDialog(icon: "rectangle.portrait.and.arrow.right", title: L("set.logoutAsk"), body: L("set.logoutBody"), confirm: L("set.logout"), cancel: L("c.cancel")) {
                            Task { await model.logout() }
                        })
                    }
                }
                SectionCard(title: L("set.notifications")) {
                    Toggle(isOn: Binding(get: { model.pushOn }, set: { model.setPush($0) })) {
                        VStack(alignment: .leading, spacing: 2) {
                            Text(L("set.push")).tj(16, .bold).foregroundColor(Palette.ink)
                            Text(L("set.pushHint")).tj(12).foregroundColor(Palette.muted).fixedSize(horizontal: false, vertical: true)
                        }
                    }
                    .tint(Palette.emerald)
                    .accessibilityIdentifier("pushToggle")
                }
                SectionCard(title: L("set.about")) {
                    SettingRow(icon: "globe", title: L("set.website"), value: Config.host, ltr: true, trailing: "arrow.up.right") {
                        Actions.open(Config.base) { model.say(L("card.noApp"), .error) }
                    }
                    Divider().overlay(Palette.line)
                    SettingRow(icon: "hand.raised", title: L("set.privacy"), trailing: "arrow.up.right") {
                        Actions.open(Config.base + "/privacy") { model.say(L("card.noApp"), .error) }
                    }
                    Divider().overlay(Palette.line)
                    SettingRow(icon: "doc.text", title: L("set.terms"), trailing: "arrow.up.right") {
                        Actions.open(Config.base + "/terms") { model.say(L("card.noApp"), .error) }
                    }
                    Divider().overlay(Palette.line)
                    SettingRow(icon: "questionmark.circle", title: L("set.support"), trailing: "arrow.up.right") {
                        Actions.open(Config.base + "/support") { model.say(L("card.noApp"), .error) }
                    }
                    Divider().overlay(Palette.line)
                    SettingRow(icon: "star", title: L("set.version"), value: version, ltr: true)
                }
                SectionCard(title: L("set.danger")) {
                    SettingRow(icon: "trash", title: L("set.delete"), danger: true) { sheet = .delete }
                }
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 28)
        }
        .background(Palette.paper.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .task {
            guard model.demo == nil else { return }
        }
        .sheet(item: $sheet) { item in
            Group {
                switch item {
                case .name: NameSheet(current: model.user?.name ?? "") { sheet = nil }
                case .password: PasswordSheet { sheet = nil }
                case .delete: DeleteSheet { sheet = nil }
                }
            }
            .presented(model)
        }
    }

    private var account: some View {
        SectionCard(title: L("set.account")) {
            SettingRow(icon: "person", title: L("set.name"), value: model.user?.name ?? "", trailing: "pencil") { sheet = .name }
            Divider().overlay(Palette.line)
            SettingRow(icon: "envelope", title: L("auth.email"), value: model.user?.email ?? "", ltr: true)
        }
    }

    @ViewBuilder private var premium: some View {
        if let n = names, !n.requests.isEmpty || !n.grants.isEmpty {
            SectionCard(title: L("pr.mine")) {
                ForEach(n.grants) { g in
                    NameRow(slug: g.slug, status: L(g.used ? "pr.used" : "pr.granted"), color: Palette.emerald)
                }
                ForEach(n.requests) { r in
                    NameRow(slug: r.slug, status: status(r.status), color: r.status == "rejected" ? Palette.danger : (r.status == "granted" ? Palette.emerald : Palette.gold))
                }
            }
        }
    }

    private func status(_ value: String) -> String {
        switch value {
        case "granted": return L("pr.st.granted")
        case "rejected": return L("pr.st.rejected")
        default: return L("pr.st.new")
        }
    }
}

private struct SettingRow: View {
    let icon: String
    let title: String
    var value: String?
    var ltr = false
    var danger = false
    var trailing: String?
    var chevron = false
    var action: (() -> Void)?

    var body: some View {
        if let action = action {
            Button(action: action) { row }.buttonStyle(.plain)
        } else {
            row
        }
    }

    private var row: some View {
        HStack(spacing: 12) {
            Image(systemName: icon)
                .font(.system(size: 16, weight: .semibold))
                .foregroundColor(danger ? Palette.danger : Palette.emerald)
                .frame(width: 38, height: 38)
                .background(danger ? Palette.dangerSoft : Palette.mint)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
            VStack(alignment: .leading, spacing: 1) {
                Text(title)
                    .tj(value == nil ? 16 : 12, value == nil ? .bold : .regular)
                    .foregroundColor(value == nil ? (danger ? Palette.danger : Palette.ink) : Palette.muted)
                if let value = value {
                    if ltr {
                        LtrText(text: value, size: 16)
                    } else {
                        Text(value).tj(16).foregroundColor(Palette.ink).lineLimit(1)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let trailing = trailing {
                Image(systemName: trailing).font(.system(size: 14, weight: .medium)).foregroundColor(Palette.muted)
            } else if chevron {
                Image(systemName: AppLang.isArabic ? "chevron.left" : "chevron.right").font(.system(size: 13, weight: .semibold)).foregroundColor(Palette.muted)
            }
        }
        .frame(minHeight: 48)
        .contentShape(Rectangle())
    }
}

private struct NameRow: View {
    let slug: String
    let status: String
    let color: Color

    var body: some View {
        HStack(spacing: 10) {
            LtrText(text: "/" + slug, size: 16).frame(maxWidth: .infinity, alignment: .leading)
            Text(status).tj(13, .medium).foregroundColor(color)
                .padding(.horizontal, 12).padding(.vertical, 4)
                .background(color.opacity(0.12))
                .clipShape(Capsule())
        }
        .frame(minHeight: 40)
    }
}

@MainActor
private struct NameSheet: View {
    let onClose: () -> Void

    @EnvironmentObject private var model: AppModel
    @State private var name: String
    @State private var error: String?
    @State private var loading = false

    init(current: String, onClose: @escaping () -> Void) {
        self.onClose = onClose
        _name = State(initialValue: current)
    }

    private func save() {
        guard !loading else { return }
        let value = name.replacingOccurrences(of: "\\s+", with: " ", options: .regularExpression).trimmingCharacters(in: .whitespaces)
        if value.count < 2 {
            error = LError("name_invalid")
            return
        }
        loading = true
        Task {
            do {
                try await model.renameUser(value)
                onClose()
                model.say(L("set.nameSaved"))
            } catch {
                if (error as? APIError)?.code == "name_invalid" {
                    self.error = LError("name_invalid")
                } else {
                    onClose()
                    model.report(error)
                }
            }
            loading = false
        }
    }

    var body: some View {
        FormSheet(title: L("set.editName"), confirm: L("c.save"), loading: loading, onConfirm: save, onCancel: onClose) {
            Field(label: L("set.name"), text: $name, error: error, submit: .done, onSubmit: save)
        }
        .onChange(of: name) { _ in error = nil }
    }
}

@MainActor
private struct PasswordSheet: View {
    let onClose: () -> Void

    @EnvironmentObject private var model: AppModel
    @State private var current = ""
    @State private var next = ""
    @State private var errorField = ""
    @State private var errorCode = ""
    @State private var loading = false

    private func error(_ field: String) -> String? {
        errorField == field ? LError(errorCode) : nil
    }

    private func fail(_ field: String, _ code: String) {
        errorField = field
        errorCode = code
    }

    private func save() {
        guard !loading else { return }
        if current.isEmpty { return fail("current", "wrong_password") }
        if next.count < 8 { return fail("next", "password_short") }
        loading = true
        let old = current
        let new = next
        Task {
            do {
                try await model.api.changePassword(current: old, next: new)
                onClose()
                model.say(L("set.pwChanged"))
            } catch {
                switch (error as? APIError)?.code ?? "" {
                case "wrong_password": fail("current", "wrong_password")
                case "password_short": fail("next", "password_short")
                default:
                    onClose()
                    model.report(error)
                }
            }
            loading = false
        }
    }

    var body: some View {
        FormSheet(title: L("set.changePw"), confirm: L("c.save"), loading: loading, onConfirm: save, onCancel: onClose) {
            Field(label: L("set.currentPw"), text: $current, error: error("current"), secure: true)
            Field(label: L("set.newPw"), text: $next, error: error("next"), hint: L("auth.passwordHint"), secure: true, submit: .done, onSubmit: save)
        }
        .onChange(of: current) { _ in errorField = "" }
        .onChange(of: next) { _ in errorField = "" }
    }
}

@MainActor
private struct DeleteSheet: View {
    let onClose: () -> Void

    @EnvironmentObject private var model: AppModel
    @State private var password = ""
    @State private var error: String?
    @State private var loading = false

    private func confirm() {
        guard !loading, !password.isEmpty else { return }
        loading = true
        let value = password
        Task {
            do {
                try await model.deleteAccount(password: value)
                model.say(L("set.deleted"))
            } catch {
                if (error as? APIError)?.code == "wrong_password" {
                    self.error = LError("wrong_password")
                } else {
                    onClose()
                    model.report(error)
                }
            }
            loading = false
        }
    }

    var body: some View {
        FormSheet(title: L("set.delete"), confirm: L("set.delete"), danger: true, loading: loading, confirmEnabled: !password.isEmpty,
                  onConfirm: confirm, onCancel: onClose) {
            Text(L("set.deleteBody")).tj(14).foregroundColor(Palette.muted).fixedSize(horizontal: false, vertical: true)
            Field(label: L("auth.password"), text: $password, error: error, secure: true, submit: .done, onSubmit: confirm)
        }
        .onChange(of: password) { _ in error = nil }
    }
}
