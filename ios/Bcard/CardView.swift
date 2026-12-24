import SwiftUI
import UIKit

/// ما يفعله المستخدم من داخل البطاقة. في المعاينة لا تُمرَّر، فلا تظهر الأزرار.
struct CardActions {
    let saveContact: (String) -> Void
    let shareCard: (String) -> Void
    let shareLink: () -> Void
    let showQr: () -> Void
    let busy: String?
}

/// البطاقة نفسها كما تظهر في الموقع: رأس ملوّن، صورة، اسم، أزرار سريعة، قائمة بيانات، حسابات.
/// تُعرض بلغة البطاقة واتجاهها، لا بلغة التطبيق.
@MainActor
struct CardContent: View {
    let data: CardData
    let lang: String
    var onLang: ((String) -> Void)?
    var actions: CardActions?

    @EnvironmentObject private var model: AppModel

    private var rtl: Bool { lang == "ar" }
    private var color: Color { CardTheme.colors(data.theme).0 }
    private func T(_ key: String) -> String { LL(key, lang) }

    private func open(_ url: String) {
        Actions.open(url) { model.say(L("card.noApp")) }
    }

    var body: some View {
        VStack(spacing: 0) {
            head
            identity
            quick
            rows
            socials
            buttons
        }
        .padding(.bottom, 22)
        .frame(maxWidth: .infinity)
        .background(Palette.surface)
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .shadow(color: Palette.ink.opacity(0.12), radius: 14, x: 0, y: 8)
        .environment(\.layoutDirection, rtl ? .rightToLeft : .leftToRight)
    }

    private var head: some View {
        ZStack(alignment: .top) {
            CardTheme.gradient(data.theme)
                .frame(height: 132)
                .overlay(alignment: .topTrailing) {
                    Circle().fill(Color.white.opacity(0.1)).frame(width: 190, height: 190).offset(x: rtl ? -40 : 40, y: -60)
                }
                .clipped()
                .overlay(alignment: .top) {
                    HStack(alignment: .top, spacing: 8) {
                        if let onLang = onLang, data.bilingual {
                            HeadChip(text: rtl ? "English" : "العربية", icon: "globe", label: rtl ? "English" : "العربية") {
                                onLang(rtl ? "en" : "ar")
                            }
                        }
                        if let actions = actions {
                            HeadChip(text: nil, icon: "qrcode", label: T("card.qr"), action: actions.showQr)
                        }
                        Spacer(minLength: 8)
                        LogoBadge(path: data.logo)
                    }
                    .padding(14)
                }
            AvatarView(data: data, lang: lang, size: 108).padding(.top, 74)
        }
        .frame(height: 186, alignment: .top)
    }

    private var identity: some View {
        let name = data.name.tr(lang)
        let title = data.title.tr(lang)
        let org = [data.company.tr(lang), data.dept.tr(lang)].filter { !$0.isEmpty }.joined(separator: " · ")
        let bio = data.bio.tr(lang)
        return VStack(spacing: 0) {
            Text(name.isEmpty ? T("card.yourName") : name)
                .tj(26, .bold)
                .foregroundColor(name.isEmpty ? Palette.muted.opacity(0.6) : Palette.ink)
                .multilineTextAlignment(.center)
            if !title.isEmpty {
                Text(title).tj(17, .medium).foregroundColor(color).multilineTextAlignment(.center).padding(.top, 2)
            }
            if !org.isEmpty {
                HStack(spacing: 6) {
                    Image(systemName: "building.2").font(.system(size: 13)).foregroundColor(Palette.muted)
                    Text(org).tj(14).foregroundColor(Palette.muted).multilineTextAlignment(.center)
                }
                .padding(.top, 6)
            }
            if !bio.isEmpty {
                Text(bio).tj(16).foregroundColor(Palette.ink.opacity(0.82)).multilineTextAlignment(.center).lineSpacing(3).padding(.top, 14)
            }
        }
        .padding(.horizontal, 20)
        .frame(maxWidth: .infinity)
    }

    /// أزرار سريعة: أول رقم، أول رقم واتساب، أول بريد، أول رابط.
    @ViewBuilder private var quick: some View {
        let firstPhone = data.phones.first
        let waPhone = data.phones.first { $0.wa }
        let firstEmail = data.emails.first
        let firstLink = data.links.map { CardRules.normUrl($0.v) }.first { !$0.isEmpty }
        if firstPhone != nil || waPhone != nil || firstEmail != nil || firstLink != nil {
            HStack(spacing: 10) {
                if let p = firstPhone {
                    QuickButton(label: T("card.call"), icon: "phone.fill", brand: nil, color: color) { open(CardRules.telUrl(p.v)) }
                }
                if let p = waPhone {
                    QuickButton(label: T("card.whatsapp"), icon: nil, brand: "whatsapp", color: color) { open(CardRules.waUrl(p.v)) }
                }
                if let e = firstEmail {
                    QuickButton(label: T("card.email"), icon: "envelope.fill", brand: nil, color: color) { open("mailto:" + e.v) }
                }
                if let u = firstLink {
                    QuickButton(label: T("card.website"), icon: "globe", brand: nil, color: color) { open(u) }
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 18)
        }
    }

    private func whatsApp(_ p: Phone) -> (() -> Void)? {
        guard p.wa else { return nil }
        return { open(CardRules.waUrl(p.v)) }
    }

    private var mapUrl: String {
        let direct = CardRules.normUrl(data.map)
        if !direct.isEmpty { return direct }
        let query = data.address.tr(lang).addingPercentEncoding(withAllowedCharacters: .alphanumerics) ?? ""
        return "https://www.google.com/maps/search/?api=1&query=" + query
    }

    private var rows: some View {
        let address = data.address.tr(lang)
        return VStack(spacing: 8) {
            ForEach(data.phones) { p in
                InfoRow(icon: "phone.fill", value: p.v, label: T("t." + p.type), color: color, ltr: true,
                        whatsApp: whatsApp(p), whatsAppLabel: T("card.whatsapp")) {
                    open(CardRules.telUrl(p.v))
                }
            }
            ForEach(data.emails) { e in
                InfoRow(icon: "envelope.fill", value: e.v, label: T("card.email") + " · " + T("t." + e.type), color: color, ltr: true) {
                    open("mailto:" + e.v)
                }
            }
            ForEach(data.links) { l in
                let u = CardRules.normUrl(l.v)
                if !u.isEmpty {
                    InfoRow(icon: "globe", value: CardRules.prettyUrl(u), label: l.label.isEmpty ? T("card.website") : l.label, color: color, ltr: true) {
                        open(u)
                    }
                }
            }
            if !address.isEmpty || !data.map.isEmpty {
                InfoRow(icon: "mappin.and.ellipse", value: address.isEmpty ? CardRules.prettyUrl(mapUrl) : address, label: T("card.address"),
                        color: color, ltr: address.isEmpty) {
                    open(mapUrl)
                }
            }
        }
        .padding(.horizontal, 20)
        .padding(.top, 16)
    }

    @ViewBuilder private var socials: some View {
        let list = CardRules.socialKeys.compactMap { key -> SocialLink? in
            let url = CardRules.socialUrl(key, data.socials[key] ?? "")
            return url.isEmpty ? nil : SocialLink(id: key, url: url)
        }
        if !list.isEmpty {
            FlowLayout(spacing: 10, lineSpacing: 10, centered: true) {
                ForEach(list) { item in
                    Button { open(item.url) } label: {
                        BrandIcon(key: item.id).fill(color).frame(width: 20, height: 20)
                            .frame(width: 46, height: 46)
                            .background(color.opacity(0.09))
                            .clipShape(Circle())
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel(CardRules.socials[item.id]?.0 ?? item.id)
                }
            }
            .padding(.horizontal, 20)
            .padding(.top, 18)
        }
    }

    @ViewBuilder private var buttons: some View {
        if let actions = actions {
            let other = rtl ? "en" : "ar"
            VStack(spacing: 10) {
                PrimaryButton(title: T("card.save"), icon: "person.crop.circle.badge.plus", loading: actions.busy == "save-" + lang,
                              gradient: CardTheme.gradient(data.theme)) { actions.saveContact(lang) }
                if data.bilingual {
                    // هذا الزر مكتوب بلغته هو، كما في الموقع
                    GhostButton(title: LL(other == "ar" ? "card.saveAr" : "card.saveEn", other), icon: "person.crop.circle.badge.plus",
                                loading: actions.busy == "save-" + other) { actions.saveContact(other) }
                }
                GhostButton(title: T("card.shareCard"), icon: "photo", loading: actions.busy == "image") { actions.shareCard(lang) }
                GhostButton(title: T("card.shareLink"), icon: "link", action: actions.shareLink)
            }
            .padding(.horizontal, 20)
            .padding(.top, 22)
        }
    }
}

private struct SocialLink: Identifiable {
    let id: String
    let url: String
}

/// شعار الجهة في مربع أبيض، ولا يظهر شيء قبل وصول الصورة.
private struct LogoBadge: View {
    let path: String

    @EnvironmentObject private var model: AppModel
    @State private var image: UIImage?

    var body: some View {
        Group {
            if let image = image {
                Image(uiImage: image)
                    .resizable()
                    .aspectRatio(contentMode: .fit)
                    .frame(maxWidth: 96, maxHeight: 34)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 7)
                    .background(Color.white)
                    .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    .accessibilityHidden(true)
            }
        }
        .task(id: path) {
            image = await Images.load(model.api, path)
        }
    }
}

private struct HeadChip: View {
    let text: String?
    let icon: String
    let label: String
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 6) {
                Image(systemName: icon).font(.system(size: text == nil ? 18 : 14, weight: .semibold))
                if let text = text { Text(text).tj(13, .bold) }
            }
            .foregroundColor(.white)
            .padding(.horizontal, text == nil ? 9 : 13)
            .frame(minWidth: 38, minHeight: 38)
            .background(Color.white.opacity(0.2))
            .clipShape(Capsule())
            .contentShape(Capsule())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(label)
    }
}

private struct QuickButton: View {
    let label: String
    let icon: String?
    let brand: String?
    let color: Color
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 5) {
                if let brand = brand {
                    BrandIcon(key: brand).fill(color).frame(width: 22, height: 22)
                } else if let icon = icon {
                    Image(systemName: icon).font(.system(size: 19, weight: .semibold)).foregroundColor(color).frame(height: 22)
                }
                Text(label).tj(13, .bold).foregroundColor(color).lineLimit(1).minimumScaleFactor(0.8)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 12)
            .padding(.horizontal, 4)
            .background(color.opacity(0.08))
            .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

private struct InfoRow: View {
    let icon: String
    let value: String
    let label: String
    let color: Color
    let ltr: Bool
    var whatsApp: (() -> Void)?
    var whatsAppLabel = ""
    let action: () -> Void

    var body: some View {
        HStack(spacing: 0) {
            Button(action: action) {
                HStack(spacing: 12) {
                    Image(systemName: icon)
                        .font(.system(size: 16, weight: .semibold))
                        .foregroundColor(color)
                        .frame(width: 38, height: 38)
                        .background(color.opacity(0.09))
                        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                    VStack(alignment: .leading, spacing: 2) {
                        if ltr {
                            LtrText(text: value, size: 16, weight: .medium)
                        } else {
                            Text(value).tj(16, .medium).foregroundColor(Palette.ink).lineLimit(2).multilineTextAlignment(.leading)
                        }
                        Text(label).tj(12).foregroundColor(Palette.muted).lineLimit(1)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                }
                .padding(.vertical, 8)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            if let whatsApp = whatsApp {
                Button(action: whatsApp) {
                    BrandIcon(key: "whatsapp").fill(Palette.whatsApp).frame(width: 22, height: 22).frame(width: 46, height: 46).contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(whatsAppLabel)
            }
        }
        .padding(.leading, 12)
        .padding(.trailing, whatsApp == nil ? 12 : 2)
        .frame(minHeight: 60)
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Palette.line, lineWidth: 1))
    }
}

/// شريط رابط البطاقة مع زر النسخ.
@MainActor
struct LinkStrip: View {
    let slug: String

    @EnvironmentObject private var model: AppModel

    var body: some View {
        Button {
            Actions.copy(Config.cardUrl(slug))
            model.say(L("c.copied"))
        } label: {
            HStack(spacing: 10) {
                Image(systemName: "link").font(.system(size: 15, weight: .semibold)).foregroundColor(Palette.emerald)
                LtrText(text: Config.cardLabel(slug), size: 15, weight: .medium).frame(maxWidth: .infinity, alignment: .leading)
                Image(systemName: "doc.on.doc").font(.system(size: 15)).foregroundColor(Palette.muted)
            }
            .padding(.horizontal, 14)
            .padding(.vertical, 12)
            .background(Palette.surface)
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).stroke(Palette.line, lineWidth: 1))
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(L("card.copyLink"))
    }
}

/// رمز QR للبطاقة في نافذة سفلية.
@MainActor
struct QRSheet: View {
    let slug: String
    let lang: String
    let onClose: () -> Void

    @EnvironmentObject private var model: AppModel

    var body: some View {
        ScrollView {
            VStack(spacing: 0) {
                Text(LL("card.qrCaption", lang)).tj(18, .bold).foregroundColor(Palette.ink).multilineTextAlignment(.center)
                Group {
                    if let image = QR.image(Config.cardUrl(slug)) {
                        Image(uiImage: image).interpolation(.none).resizable().aspectRatio(contentMode: .fit)
                    }
                }
                .frame(width: 216, height: 216)
                .padding(8)
                .background(Color.white)
                .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
                .overlay(RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(Palette.line, lineWidth: 1))
                .padding(.top, 16)
                .accessibilityLabel(L("card.qr"))
                LtrText(text: Config.cardLabel(slug), size: 14, color: Palette.muted).padding(.top, 12)
                HStack(spacing: 10) {
                    GhostButton(title: L("c.copy"), icon: "doc.on.doc") {
                        Actions.copy(Config.cardUrl(slug))
                        onClose()
                        model.say(L("c.copied"))
                    }
                    PrimaryButton(title: L("c.close"), action: onClose)
                }
                .padding(.top, 18)
            }
            .padding(22)
            .frame(maxWidth: .infinity)
        }
        .background(Palette.paper.ignoresSafeArea())
        .presentationDetents([.height(460), .large])
    }
}

private enum CardSheet: Identifiable {
    case qr
    case share(ShareItems)
    case contact(ContactDraft)

    var id: String {
        switch self {
        case .qr: return "qr"
        case .share(let items): return items.id.uuidString
        case .contact(let draft): return draft.id.uuidString
        }
    }
}

/// شاشة عرض بطاقة محفوظة، مع المشاركة والحفظ ورمز QR.
@MainActor
struct CardScreen: View {
    let cardId: String

    @EnvironmentObject private var model: AppModel
    @State private var lang: String?
    @State private var busy: String?
    @State private var sheet: CardSheet?
    @State private var confirmDelete = false

    var body: some View {
        Group {
            if let card = model.card(cardId) {
                content(card)
            } else {
                Palette.paper.ignoresSafeArea()
            }
        }
        .toolbar(.hidden, for: .tabBar)
    }

    private func run(_ key: String, _ work: @escaping () async throws -> Void) {
        guard busy == nil else { return }
        busy = key
        Task {
            do {
                try await work()
            } catch {
                model.report(error)
            }
            busy = nil
        }
    }

    private func saveContact(_ card: Card, _ l: String) {
        run("save-" + l) {
            let data = try await model.api.vcard(slug: card.slug, lang: l)
            if let draft = ContactDraft(vcard: data) {
                sheet = .contact(draft)
            } else if let file = Actions.tempFile(name: card.data.name.tr(l), ext: ".vcf", data: data) {
                // ملف لم يقرأه النظام: يُشارَك كما هو
                sheet = .share(ShareItems(items: [file]))
            } else {
                throw APIError("server_error")
            }
        }
    }

    private func shareCard(_ card: Card, _ l: String) {
        run("image") {
            let photo = await Images.load(model.api, card.data.photo)
            let logo = await Images.load(model.api, card.data.logo)
            guard let png = CardImage.png(data: card.data, lang: l, slug: card.slug, photo: photo, logo: logo),
                  let file = Actions.tempFile(name: card.data.name.tr(l), ext: ".png", data: png) else { throw APIError("server_error") }
            sheet = .share(ShareItems(items: [file, CardRules.cardText(card.data, l, Config.cardUrl(card.slug))]))
        }
    }

    private func shareLink(_ card: Card) {
        if let url = URL(string: Config.cardUrl(card.slug)) { sheet = .share(ShareItems(items: [url])) }
    }

    private func delete() {
        run("delete") {
            try await model.deleteCard(id: cardId)
            model.say(L("card.deleted"))
        }
    }

    private func content(_ card: Card) -> some View {
        let shown = lang ?? card.data.firstLang
        let name = card.data.name.tr(shown)
        let url = Config.cardUrl(card.slug)
        let actions = CardActions(
            saveContact: { saveContact(card, $0) },
            shareCard: { shareCard(card, $0) },
            shareLink: { shareLink(card) },
            showQr: { sheet = .qr },
            busy: busy
        )
        return ScrollView {
            VStack(spacing: 14) {
                LinkStrip(slug: card.slug)
                CardContent(data: card.data, lang: shown, onLang: { lang = $0 }, actions: actions)
            }
            .padding(.horizontal, 16)
            .padding(.top, 6)
            .padding(.bottom, 28)
        }
        .background(Palette.paper.ignoresSafeArea())
        .navigationTitle(name.isEmpty ? L("home.untitled") : name)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .navigationBarTrailing) {
                Button { model.editing = EditTarget(id: card.id) } label: { Image(systemName: "pencil") }
                    .accessibilityLabel(L("home.edit"))
                Menu {
                    Button {
                        Actions.copy(url)
                        model.say(L("c.copied"))
                    } label: { Label(L("card.copyLink"), systemImage: "doc.on.doc") }
                    Button {
                        Actions.open(url) { model.say(L("card.noApp")) }
                    } label: { Label(L("card.openWeb"), systemImage: "safari") }
                    Button(role: .destructive) { confirmDelete = true } label: { Label(L("card.delete"), systemImage: "trash") }
                } label: {
                    Image(systemName: "ellipsis.circle")
                }
                .accessibilityLabel(L("c.more"))
            }
        }
        .sheet(item: $sheet) { item in
            switch item {
            case .qr:
                QRSheet(slug: card.slug, lang: shown) { sheet = nil }.presented(model)
            case .share(let share):
                ShareSheet(items: share.items).presentationDetents([.medium, .large]).ignoresSafeArea()
            case .contact(let draft):
                NewContactSheet(contact: draft.contact) { sheet = nil }.ignoresSafeArea()
            }
        }
        .confirmationDialog(L("card.deleteAsk"), isPresented: $confirmDelete, titleVisibility: .visible) {
            Button(L("c.delete"), role: .destructive) { delete() }
            Button(L("c.cancel"), role: .cancel) {}
        } message: {
            Text(L("card.deleteBody"))
        }
    }
}
