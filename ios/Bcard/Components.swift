import SwiftUI
import UIKit

/// الزر الرئيسي: تدرّج العلامة أو تدرّج تمرّره.
struct PrimaryButton: View {
    let title: String
    var icon: String?
    var loading = false
    var gradient: LinearGradient = Palette.brand
    let action: () -> Void

    @Environment(\.isEnabled) private var enabled

    var body: some View {
        Button(action: action) {
            HStack(spacing: 10) {
                if loading {
                    ProgressView().tint(.white)
                } else {
                    if let icon = icon { Image(systemName: icon).font(.system(size: 16, weight: .semibold)) }
                    Text(title).tj(16, .bold).lineLimit(1)
                }
            }
            .foregroundColor(.white)
            .frame(maxWidth: .infinity, minHeight: 52)
            .padding(.horizontal, 16)
            .background(gradient)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .opacity(enabled ? 1 : 0.5)
        }
        .buttonStyle(.plain)
        .disabled(loading)
    }
}

/// زر ثانوي بإطار.
struct GhostButton: View {
    let title: String
    var icon: String?
    var color: Color = Palette.ink
    var loading = false
    let action: () -> Void

    @Environment(\.isEnabled) private var enabled

    var body: some View {
        Button(action: action) {
            HStack(spacing: 9) {
                if loading {
                    ProgressView().tint(color)
                } else {
                    if let icon = icon { Image(systemName: icon).font(.system(size: 15, weight: .semibold)) }
                    Text(title).tj(16, .bold).lineLimit(1)
                }
            }
            .foregroundColor(color)
            .frame(maxWidth: .infinity, minHeight: 52)
            .padding(.horizontal, 14)
            .background(Palette.surface)
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Palette.line, lineWidth: 1))
            .opacity(enabled ? 1 : 0.5)
        }
        .buttonStyle(.plain)
        .disabled(loading)
    }
}

enum FieldKind {
    case text, email, phone, url, ascii
}

/// حقل إدخال موحّد: عنوان فوقه، ورسالة خطأ أو تلميح تحته. ltr للقيم اللاتينية دائمًا (بريد، هاتف، رابط).
struct Field: View {
    let label: String
    @Binding var text: String
    var error: String?
    var hint: String?
    var kind: FieldKind = .text
    var ltr = false
    var secure = false
    var lines = 1
    var prefix: String?
    var submit: SubmitLabel = .next
    var onSubmit: (() -> Void)?

    @FocusState private var focused: Bool
    @State private var shown = false

    private var keyboard: UIKeyboardType {
        switch kind {
        case .email: return .emailAddress
        case .phone: return .phonePad
        case .url: return .URL
        case .ascii: return .asciiCapable
        case .text: return .default
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).tj(13, .medium).foregroundColor(error != nil ? Palette.danger : Palette.muted)
            HStack(spacing: 4) {
                if let prefix = prefix {
                    Text(prefix).tj(16).foregroundColor(Palette.muted).lineLimit(1).fixedSize()
                }
                input
                if secure {
                    Button { shown.toggle() } label: {
                        Image(systemName: shown ? "eye.slash" : "eye").foregroundColor(Palette.muted).frame(width: 36, height: 36)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(L(shown ? "auth.hide" : "auth.show"))
                }
            }
            // القيم اللاتينية تُكتب من اليسار دائمًا، والبادئة قبلها
            .environment(\.layoutDirection, (ltr || secure || prefix != nil) ? .leftToRight : (AppLang.isArabic ? .rightToLeft : .leftToRight))
            .padding(.horizontal, 14)
            .frame(minHeight: 52)
            .background(focused ? Palette.surface : Palette.field)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 14, style: .continuous)
                    .stroke(error != nil ? Palette.danger : (focused ? Palette.emerald2 : Palette.line), lineWidth: focused || error != nil ? 1.6 : 1)
            )
            .contentShape(Rectangle())
            .onTapGesture { focused = true }
            if let message = error ?? hint {
                Text(message).tj(12).foregroundColor(error != nil ? Palette.danger : Palette.muted).fixedSize(horizontal: false, vertical: true)
            }
        }
    }

    @ViewBuilder private var input: some View {
        if secure && !shown {
            SecureField("", text: $text)
                .tj(16)
                .focused($focused)
                .submitLabel(submit)
                .onSubmit { onSubmit?() }
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .accessibilityLabel(label)
        } else if lines > 1 {
            // محرّر النص يترك هامشًا فوق السطر الأول، فلا تُقصّ الهمزات والنقاط العالية في خط تجوال
            TextEditor(text: $text)
                .tj(16)
                .scrollContentBackground(.hidden)
                .focused($focused)
                .frame(minHeight: CGFloat(lines) * 26 + 18)
                .padding(.horizontal, -5)
                .padding(.vertical, 4)
                .accessibilityLabel(label)
        } else {
            TextField("", text: $text)
                .tj(16)
                .focused($focused)
                .keyboardType(keyboard)
                .submitLabel(submit)
                .onSubmit { onSubmit?() }
                .textInputAutocapitalization(kind == .text && !ltr && !secure ? .sentences : .never)
                .autocorrectionDisabled(kind != .text || secure)
                .accessibilityLabel(label)
        }
    }
}

/// بطاقة قسم بيضاء بعنوان.
struct SectionCard<Content: View>: View {
    var title: String?
    @ViewBuilder let content: () -> Content

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let title = title {
                Text(title).tj(17, .bold).foregroundColor(Palette.ink)
            }
            content()
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.surface)
        .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 22, style: .continuous).stroke(Palette.line, lineWidth: 1))
    }
}

/// اختيار واحد من عدة خيارات على شكل شريط.
struct Segmented: View {
    let options: [(String, String)] // القيمة، العنوان
    let selected: String
    let onSelect: (String) -> Void

    var body: some View {
        HStack(spacing: 4) {
            ForEach(options, id: \.0) { option in
                let on = option.0 == selected
                Button { onSelect(option.0) } label: {
                    Text(option.1)
                        .tj(15, .bold)
                        .lineLimit(1)
                        .foregroundColor(on ? .white : Palette.muted)
                        .frame(maxWidth: .infinity, minHeight: 40)
                        .background(on ? Palette.emerald : Color.clear)
                        .clipShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
        .padding(4)
        .background(Palette.field)
        .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Palette.line, lineWidth: 1))
    }
}

/// رقاقة اختيار صغيرة.
struct Pill: View {
    let text: String
    let selected: Bool
    var brand: String?
    var icon: String?
    var tint: Color = Palette.emerald
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                if let brand = brand {
                    BrandIcon(key: brand).fill(selected ? tint : Palette.muted).frame(width: 15, height: 15)
                }
                if let icon = icon {
                    Image(systemName: icon).font(.system(size: 13, weight: .semibold))
                }
                Text(text).tj(14, .medium).lineLimit(1)
            }
            .foregroundColor(selected ? tint : Palette.muted)
            .padding(.horizontal, 13)
            .frame(minHeight: 36)
            .background(selected ? tint.opacity(0.12) : Palette.field)
            .clipShape(Capsule())
            .overlay(Capsule().stroke(selected ? tint : Palette.line, lineWidth: 1))
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// صورة من الخادم (/img/<id>)، مع ما يُعرض قبل وصولها أو عند غيابها.
struct RemoteImage<Placeholder: View>: View {
    let path: String
    var fill = true
    @ViewBuilder let placeholder: () -> Placeholder

    @EnvironmentObject private var model: AppModel
    @State private var image: UIImage?

    var body: some View {
        Group {
            if let image = image {
                Image(uiImage: image).resizable().aspectRatio(contentMode: fill ? .fill : .fit)
            } else {
                placeholder()
            }
        }
        .task(id: path) {
            image = await Images.load(model.api, path)
        }
    }
}

/// الصورة الشخصية، أو الحروف الأولى على تدرّج السمة.
struct AvatarView: View {
    let data: CardData
    let lang: String
    let size: CGFloat
    var ring: CGFloat = 4

    var body: some View {
        ZStack {
            Circle().fill(Palette.surface)
            ZStack {
                Circle().fill(CardTheme.gradient(data.theme))
                RemoteImage(path: data.photo) {
                    Text(data.photo.isEmpty ? CardRules.initials(data.name.tr(lang)) : "")
                        .font(.tj(size * 0.34, .bold))
                        .foregroundColor(.white)
                        .lineLimit(1)
                }
            }
            .frame(width: size - ring * 2, height: size - ring * 2)
            .clipShape(Circle())
        }
        .frame(width: size, height: size)
        .accessibilityHidden(true)
    }
}

/// نص لاتيني (رابط، بريد، رقم) داخل واجهة قد تكون عربية: يُكتب من اليسار ويُحاذى مع بداية السطر.
struct LtrText: View {
    let text: String
    var size: CGFloat = 15
    var weight: Font.Weight = .regular
    var color: Color = Palette.ink

    @Environment(\.layoutDirection) private var direction

    var body: some View {
        Text(verbatim: "\u{2066}" + text + "\u{2069}")
            .tj(size, weight)
            .foregroundColor(color)
            .lineLimit(1)
            .truncationMode(.middle)
            .multilineTextAlignment(.leading)
    }
}

/// رسالة قصيرة أسفل الشاشة تختفي وحدها.
struct NoticeOverlay: ViewModifier {
    @EnvironmentObject private var model: AppModel

    func body(content: Content) -> some View {
        content.overlay(alignment: .bottom) {
            if let notice = model.notice {
                let bad = notice.kind == .error
                HStack(spacing: 11) {
                    Image(systemName: bad ? "exclamationmark" : "checkmark")
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(.white)
                        .frame(width: 26, height: 26)
                        .background(bad ? Palette.danger : Palette.emerald2)
                        .clipShape(Circle())
                        .accessibilityHidden(true)
                    Text(notice.text)
                        .tj(14.5, .medium)
                        .multilineTextAlignment(.leading)
                        .foregroundColor(Palette.ink)
                        .fixedSize(horizontal: false, vertical: true)
                }
                    .padding(.leading, 12)
                    .padding(.trailing, 18)
                    .padding(.vertical, 11)
                    .background(Palette.surface)
                    .clipShape(RoundedRectangle(cornerRadius: 18, style: .continuous))
                    .overlay(RoundedRectangle(cornerRadius: 18, style: .continuous).stroke(bad ? Palette.danger.opacity(0.25) : Palette.line, lineWidth: 1))
                    .shadow(color: Color.black.opacity(0.16), radius: 18, x: 0, y: 8)
                    .padding(.horizontal, 20)
                    .padding(.bottom, 76)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .task(id: notice.id) {
                        try? await Task.sleep(nanoseconds: 3_200_000_000)
                        if model.demo == nil, model.notice?.id == notice.id { model.notice = nil }
                    }
                    .accessibilityAddTraits(.isStaticText)
            }
        }
        .animation(.easeInOut(duration: 0.2), value: model.notice)
    }
}

extension View {
    func noticeOverlay() -> some View { modifier(NoticeOverlay()) }

    /// ما تحتاجه كل نافذة تُعرض فوق الجذر: الحالة، اتجاه اللغة، والرسائل.
    func presented(_ model: AppModel) -> some View {
        self
            .noticeOverlay()
            .environmentObject(model)
            .environment(\.layoutDirection, model.lang == "ar" ? .rightToLeft : .leftToRight)
            .environment(\.locale, Locale(identifier: model.lang))
            .preferredColorScheme(.light)
            .tint(Palette.emerald)
    }
}

/// نموذج صغير في نافذة سفلية: عنوان، محتوى، زر تأكيد وزر إلغاء.
struct FormSheet<Content: View>: View {
    let title: String
    let confirm: String
    var danger = false
    var loading = false
    var confirmEnabled = true
    let onConfirm: () -> Void
    let onCancel: () -> Void
    @ViewBuilder let content: () -> Content

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text(title).tj(20, .bold).foregroundColor(Palette.ink)
                content()
                PrimaryButton(title: confirm, loading: loading,
                              gradient: danger ? LinearGradient(colors: [Palette.danger, Palette.danger], startPoint: .leading, endPoint: .trailing) : Palette.brand,
                              action: onConfirm)
                    .disabled(!confirmEnabled)
                GhostButton(title: L("c.cancel"), color: Palette.muted, action: onCancel).disabled(loading)
            }
            .padding(20)
        }
        .background(Palette.paper.ignoresSafeArea())
        .presentationDetents([.medium, .large])
    }
}
