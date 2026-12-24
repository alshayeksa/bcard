import SwiftUI

/// سؤال تأكيد بتصميم التطبيق (بدل نوافذ النظام).
struct AppDialog: Identifiable {
    let id = UUID()
    var icon: String
    var title: String
    var body = ""
    var confirm: String
    var cancel: String
    var danger = false
    let action: () -> Void
}

/// خلفية معتمة خلف النافذة.
private struct Scrim: View {
    let onTap: () -> Void

    var body: some View {
        Color.black.opacity(0.42)
            .ignoresSafeArea()
            .contentShape(Rectangle())
            .onTapGesture(perform: onTap)
            .accessibilityHidden(true)
            .transition(.opacity)
    }
}

private struct DialogCard<Content: View>: View {
    let icon: String
    var danger = false
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(spacing: 0) {
            Image(systemName: icon)
                .font(.system(size: 24, weight: .semibold))
                .foregroundColor(danger ? Palette.danger : Palette.emerald)
                .frame(width: 60, height: 60)
                .background(danger ? Palette.dangerSoft : Palette.mint)
                .clipShape(Circle())
                .padding(.bottom, 14)
                .accessibilityHidden(true)
            content()
        }
        .padding(22)
        .frame(maxWidth: 360)
        .background(Palette.surface)
        .clipShape(RoundedRectangle(cornerRadius: 26, style: .continuous))
        .shadow(color: Color.black.opacity(0.22), radius: 30, x: 0, y: 14)
        .padding(.horizontal, 26)
        .accessibilityAddTraits(.isModal)
        .transition(.scale(scale: 0.93).combined(with: .opacity))
    }
}

private struct ConfirmCard: View {
    let dialog: AppDialog
    let close: () -> Void

    var body: some View {
        DialogCard(icon: dialog.icon, danger: dialog.danger) {
            Text(dialog.title).tj(19, .bold).foregroundColor(Palette.ink).multilineTextAlignment(.center)
            if !dialog.body.isEmpty {
                Text(dialog.body).tj(15).foregroundColor(Palette.muted).multilineTextAlignment(.center).padding(.top, 6)
            }
            VStack(spacing: 6) {
                PrimaryButton(title: dialog.confirm,
                              gradient: dialog.danger ? LinearGradient(colors: [Palette.danger, Palette.danger], startPoint: .leading, endPoint: .trailing) : Palette.brand) {
                    close()
                    dialog.action()
                }
                .accessibilityIdentifier("dialogConfirm")
                GhostButton(title: dialog.cancel, color: Palette.muted, action: close)
                    .accessibilityIdentifier("dialogCancel")
            }
            .padding(.top, 20)
        }
    }
}

/// رسالة من لوحة التحكم: عنوان ونص، وزر يفتح الرابط إن وُجد.
@MainActor
private struct MessageCard: View {
    let message: AppMessage
    @EnvironmentObject private var model: AppModel

    var body: some View {
        let title = message.title.tr(model.lang)
        let text = message.body.tr(model.lang)
        DialogCard(icon: "megaphone") {
            if !title.isEmpty {
                Text(title).tj(19, .bold).foregroundColor(Palette.ink).multilineTextAlignment(.center)
            }
            if text.count > 240 {
                // نص طويل: يُمرَّر داخل ارتفاع ثابت
                ScrollView {
                    Text(text).tj(15).foregroundColor(Palette.muted).multilineTextAlignment(.center).frame(maxWidth: .infinity)
                }
                .frame(height: 220)
                .padding(.top, 6)
            } else if !text.isEmpty {
                Text(text).tj(15).foregroundColor(Palette.muted).multilineTextAlignment(.center).padding(.top, 6)
            }
            VStack(spacing: 6) {
                if !message.link.isEmpty {
                    PrimaryButton(title: L("msg.open"), icon: "arrow.up.right") { model.closeMessage(open: true) }
                    GhostButton(title: L("c.close"), color: Palette.muted) { model.closeMessage(open: false) }
                } else {
                    PrimaryButton(title: L("c.ok")) { model.closeMessage(open: false) }
                }
            }
            .padding(.top, 20)
        }
    }
}

/// تعرض نافذة التأكيد أو رسالة لوحة التحكم فوق الشاشة.
@MainActor
struct DialogLayer: ViewModifier {
    @EnvironmentObject private var model: AppModel

    func body(content: Content) -> some View {
        content.overlay {
            ZStack {
                if let dialog = model.dialog {
                    Scrim { model.dialog = nil }
                    ConfirmCard(dialog: dialog) { model.dialog = nil }
                } else if let message = model.message, model.phase != .loading {
                    Scrim { model.closeMessage(open: false) }
                    MessageCard(message: message)
                }
            }
            .animation(.spring(response: 0.3, dampingFraction: 0.86), value: model.dialog?.id)
            .animation(.spring(response: 0.3, dampingFraction: 0.86), value: model.message?.id)
        }
    }
}

extension View {
    /// للجذر وللشاشات التي تغطيه كاملًا.
    func dialogLayer() -> some View { modifier(DialogLayer()) }
}

/// شاشة تحجب التطبيق حتى يُحدَّث إلى نسخة مسموحة.
@MainActor
struct UpdateRequiredView: View {
    let info: UpdateInfo
    @EnvironmentObject private var model: AppModel

    var body: some View {
        VStack(spacing: 0) {
            Spacer()
            BrandMark(size: 88)
            Text(L("up.title")).tj(24, .bold).foregroundColor(Palette.ink).multilineTextAlignment(.center).padding(.top, 22)
            Text(L("up.body")).tj(16).foregroundColor(Palette.muted).multilineTextAlignment(.center).padding(.top, 8)
            Spacer()
            if info.storeUrl.isEmpty {
                Text(L("up.noLink")).tj(15, .medium).foregroundColor(Palette.emerald).multilineTextAlignment(.center)
            } else {
                PrimaryButton(title: L("up.button"), icon: "arrow.down.circle") {
                    Actions.open(info.storeUrl) { model.say(L("card.noApp"), .error) }
                }
            }
        }
        .padding(28)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Palette.paper.ignoresSafeArea())
    }
}
