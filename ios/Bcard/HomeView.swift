import SwiftUI

private struct QRTarget: Identifiable {
    let id: String
    let slug: String
}

/// تبويب البطاقات: قائمة بطاقات المستخدم وزر بطاقة جديدة.
@MainActor
struct HomeView: View {
    @EnvironmentObject private var model: AppModel
    @State private var creating = false
    @State private var qr: QRTarget?
    @State private var share: ShareItems?

    private func create() {
        guard !creating else { return }
        if model.cards.count >= CardRules.maxCards {
            model.say(LError("card_limit"), .error)
            return
        }
        creating = true
        Task {
            do {
                let card = try await model.createCard()
                model.editing = EditTarget(id: card.id)
            } catch {
                model.report(error)
            }
            creating = false
        }
    }

    private var hello: String {
        let first = model.user?.name.split(separator: " ").first.map(String.init) ?? ""
        return first.isEmpty ? L("home.hello") : L("home.hello") + " " + first
    }

    var body: some View {
        ScrollView {
            LazyVStack(spacing: 14) {
                header
                if model.cards.isEmpty { empty }
                ForEach(model.cards) { card in
                    CardTile(
                        card: card,
                        onOpen: { model.path.append(.view(card.id)) },
                        onShare: {
                            if let url = URL(string: Config.cardUrl(card.slug)) { share = ShareItems(items: [url]) }
                        },
                        onEdit: { model.editing = EditTarget(id: card.id) },
                        onQr: { qr = QRTarget(id: card.id, slug: card.slug) }
                    )
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 14)
            .padding(.bottom, 24)
        }
        .refreshable { await model.refresh() }
        .background(Palette.paper.ignoresSafeArea())
        .toolbar(.hidden, for: .navigationBar)
        .onAppear {
            // وضع العرض: نافذة الرمز مفتوحة لتصوير الشاشة
            if model.demo == "qr", qr == nil, let c = model.cards.first { qr = QRTarget(id: c.id, slug: c.slug) }
        }
        .sheet(item: $qr) { target in
            QRSheet(slug: target.slug, lang: model.lang) { qr = nil }.presented(model)
        }
        .sheet(item: $share) { item in
            ShareSheet(items: item.items).presentationDetents([.medium, .large]).ignoresSafeArea()
        }
    }

    private var header: some View {
        HStack(spacing: 12) {
            BrandMark(size: 42)
            VStack(alignment: .leading, spacing: 0) {
                Text(hello).tj(14).foregroundColor(Palette.muted).lineLimit(1)
                Text(L("tab.cards")).tj(24, .bold).foregroundColor(Palette.ink).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            newButton
        }
        .padding(.bottom, 2)
    }

    private var newButton: some View {
        Button(action: create) {
            HStack(spacing: 7) {
                if creating {
                    ProgressView().tint(.white)
                } else {
                    Image(systemName: "plus").font(.system(size: 15, weight: .bold))
                    Text(L("home.new")).tj(15, .bold).lineLimit(1)
                }
            }
            .foregroundColor(.white)
            .padding(.horizontal, 16)
            .frame(minWidth: 52, minHeight: 46)
            .background(Palette.brand)
            .clipShape(RoundedRectangle(cornerRadius: 15, style: .continuous))
        }
        .buttonStyle(.plain)
        .disabled(creating)
    }

    private var empty: some View {
        SectionCard {
            VStack(spacing: 0) {
                Image(systemName: "person.text.rectangle")
                    .font(.system(size: 26, weight: .semibold))
                    .foregroundColor(Palette.emerald)
                    .frame(width: 64, height: 64)
                    .background(Palette.mint)
                    .clipShape(Circle())
                Text(L("home.empty")).tj(21, .bold).foregroundColor(Palette.ink).padding(.top, 12)
                Text(L("home.emptyBody")).tj(14).foregroundColor(Palette.muted).multilineTextAlignment(.center).padding(.top, 4).padding(.bottom, 16)
                PrimaryButton(title: L("home.new"), icon: "plus", loading: creating, action: create)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 18)
        }
        .padding(.top, 30)
    }
}

/// بطاقة في القائمة: رأس بلون السمة، الاسم، الرابط، الإحصاءات، وأزرار المشاركة والتعديل والرمز.
private struct CardTile: View {
    let card: Card
    let onOpen: () -> Void
    let onShare: () -> Void
    let onEdit: () -> Void
    let onQr: () -> Void

    var body: some View {
        let data = card.data
        let lang = AppLang.current
        let name = data.name.tr(lang)
        let sub = [data.title.tr(lang), data.company.tr(lang)].filter { !$0.isEmpty }.joined(separator: " · ")
        VStack(spacing: 0) {
            Button(action: onOpen) {
                VStack(alignment: .leading, spacing: 0) {
                    ZStack(alignment: .topLeading) {
                        CardTheme.gradient(data.theme)
                            .frame(height: 68)
                            .overlay(alignment: .topTrailing) {
                                Circle().fill(Color.white.opacity(0.1)).frame(width: 130, height: 130).offset(x: AppLang.isArabic ? -30 : 30, y: -50)
                            }
                            .clipped()
                        AvatarView(data: data, lang: lang, size: 72, ring: 3).padding(.leading, 16).padding(.top, 28)
                    }
                    .frame(height: 104, alignment: .top)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(name.isEmpty ? L("home.untitled") : name)
                            .tj(21, .bold)
                            .foregroundColor(name.isEmpty ? Palette.muted : Palette.ink)
                            .lineLimit(1)
                        if !sub.isEmpty {
                            Text(sub).tj(14).foregroundColor(Palette.muted).lineLimit(1)
                        }
                        HStack(spacing: 12) {
                            LtrText(text: Config.cardLabel(card.slug), size: 14, weight: .medium, color: Palette.emerald)
                                .frame(maxWidth: .infinity, alignment: .leading)
                            Stat(icon: "eye", value: card.views, label: L("home.views"))
                            Stat(icon: "bookmark", value: card.saves, label: L("home.saves"))
                        }
                        .padding(.top, 8)
                    }
                    .padding(.horizontal, 16)
                    .padding(.top, 6)
                    .padding(.bottom, 12)
                }
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityIdentifier("cardTile")

            HStack(spacing: 8) {
                PrimaryButton(title: L("home.share"), icon: "square.and.arrow.up", gradient: CardTheme.gradient(data.theme), action: onShare)
                GhostButton(title: L("home.edit"), icon: "pencil", action: onEdit)
                Button(action: onQr) {
                    Image(systemName: "qrcode")
                        .font(.system(size: 20, weight: .medium))
                        .foregroundColor(Palette.ink)
                        .frame(width: 52, height: 52)
                        .background(Palette.surface)
                        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
                        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Palette.line, lineWidth: 1))
                        .contentShape(Rectangle())
                }
                .buttonStyle(.plain)
                .accessibilityLabel(L("card.qr"))
            }
            .padding(.horizontal, 16)
            .padding(.bottom, 14)
        }
        .background(Palette.surface)
        .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        .shadow(color: Palette.ink.opacity(0.1), radius: 10, x: 0, y: 5)
    }
}

private struct Stat: View {
    let icon: String
    let value: Int
    let label: String

    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: icon).font(.system(size: 12, weight: .medium))
            Text(verbatim: String(value)).tj(13, .medium)
        }
        .foregroundColor(Palette.muted)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(value) \(label)")
    }
}
