import SwiftUI
import PhotosUI

private struct NameRequestTarget: Identifiable {
    let id: String // الرابط المطلوب
    let phone: String
}

/// محرّر البطاقة: كل الحقول باللغتين، الصور، الأرقام، الروابط، المظهر، ورابط البطاقة مع فحصه.
@MainActor
struct EditorView: View {
    let cardId: String

    @EnvironmentObject private var model: AppModel
    @State private var data: CardData
    @State private var slug: String
    @State private var savedData: CardData
    @State private var savedSlug: String
    @State private var fieldLang: String
    @State private var errors: [String: String] = [:]
    @State private var slugError: String?
    @State private var check: SlugCheck?
    @State private var checking = false
    @State private var saving = false
    @State private var uploading: String?
    @State private var photoItem: PhotosPickerItem?
    @State private var logoItem: PhotosPickerItem?
    @State private var preview = false
    @State private var confirmDiscard = false
    @State private var request: NameRequestTarget?

    init(card: Card) {
        cardId = card.id
        _data = State(initialValue: card.data)
        _slug = State(initialValue: card.slug)
        _savedData = State(initialValue: card.data)
        _savedSlug = State(initialValue: card.slug)
        _fieldLang = State(initialValue: AppLang.current)
    }

    private var dirty: Bool { data != savedData || slug != savedSlug }

    private func close() {
        model.editing = nil
    }

    private func back() {
        if dirty { confirmDiscard = true } else { close() }
    }

    private func err(_ field: String) -> String? {
        errors[field].map { LError($0) }
    }

    /// يزيل خطأ الحقل بعد تعديله.
    private func touched(_ field: String) {
        guard !errors.isEmpty else { return }
        errors = errors.filter { $0.key != field && !$0.key.hasPrefix(field + ".") }
    }

    // MARK: الحفظ والرفع

    private func save() {
        guard !saving else { return }
        let clean = CardRules.sanitize(data)
        let local = CardRules.validate(clean)
        if let first = local.first {
            data = clean
            errors = Dictionary(local.map { ($0.field, $0.code) }, uniquingKeysWith: { a, _ in a })
            model.say(LError(first.code))
            return
        }
        if !CardRules.slugValid(slug) {
            slugError = "slug_invalid"
            model.say(LError("slug_invalid"))
            return
        }
        saving = true
        let wanted = slug
        Task {
            do {
                _ = try await model.saveCard(id: cardId, data: clean, slug: wanted)
                model.say(L("ed.saved"))
                close()
            } catch {
                let e = error as? APIError ?? APIError("server_error")
                if e.code == "invalid_card" {
                    data = clean
                    errors = Dictionary(e.fields.map { ($0.field, $0.code) }, uniquingKeysWith: { a, _ in a })
                    model.say(LError(e.fields.first?.code ?? e.code))
                } else if e.code.hasPrefix("slug_") {
                    slugError = e.code
                    model.say(LError(e.code))
                } else {
                    model.report(e)
                }
            }
            saving = false
        }
    }

    private func upload(_ kind: String, _ item: PhotosPickerItem?) {
        guard let item = item, uploading == nil else { return }
        uploading = kind
        Task {
            do {
                guard let raw = try? await item.loadTransferable(type: Data.self),
                      let dataUrl = kind == "photo" ? ImagePrep.photo(raw) : ImagePrep.logo(raw) else { throw APIError("image_invalid") }
                let url = try await model.api.uploadImage(cardId: cardId, kind: kind, dataUrl: dataUrl)
                if kind == "photo" { data.photo = url } else { data.logo = url }
            } catch {
                model.report(error)
            }
            uploading = nil
            photoItem = nil
            logoItem = nil
        }
    }

    /// فحص الرابط بعد توقف الكتابة.
    private func checkSlug() async {
        check = nil
        slugError = nil
        if slug == savedSlug || slug.isEmpty {
            checking = false
            return
        }
        if !CardRules.slugValid(slug) {
            checking = false
            check = SlugCheck(ok: false, reason: "slug_invalid")
            return
        }
        checking = true
        try? await Task.sleep(nanoseconds: 450_000_000)
        if Task.isCancelled { return }
        let result = try? await model.api.slugCheck(slug: slug, cardId: cardId)
        if Task.isCancelled { return }
        check = result
        checking = false
    }

    // MARK: الواجهة

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 14) {
                    basic
                    images
                    phones
                    emails
                    links
                    socials
                    look
                    PrimaryButton(title: L("c.save"), icon: "checkmark", loading: saving, action: save)
                }
                .padding(.horizontal, 16)
                .padding(.top, 8)
                .padding(.bottom, 28)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Palette.paper.ignoresSafeArea())
            .navigationTitle(L("ed.title"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button(L("c.cancel"), action: back).disabled(saving)
                }
                ToolbarItemGroup(placement: .navigationBarTrailing) {
                    Button { preview = true } label: { Image(systemName: "eye") }
                        .accessibilityLabel(L("card.preview"))
                    if saving {
                        ProgressView().tint(Palette.emerald)
                    } else {
                        Button(L("c.save"), action: save)
                    }
                }
            }
        }
        .task(id: slug) { await checkSlug() }
        .onChange(of: photoItem) { item in upload("photo", item) }
        .onChange(of: logoItem) { item in upload("logo", item) }
        .sheet(isPresented: $preview) {
            PreviewSheet(data: CardRules.sanitize(data), first: fieldLang) { preview = false }.presented(model)
        }
        .sheet(item: $request) { target in
            NameRequestSheet(slug: target.id, phone: target.phone) { request = nil }.presented(model)
        }
        .confirmationDialog(L("ed.discardAsk"), isPresented: $confirmDiscard, titleVisibility: .visible) {
            Button(L("ed.discard"), role: .destructive) { close() }
            Button(L("ed.keep"), role: .cancel) {}
        } message: {
            Text(L("ed.discardBody"))
        }
    }

    private func bi(_ path: WritableKeyPath<CardData, Bi>, _ field: String? = nil, max: Int = 0) -> Binding<String> {
        Binding(
            get: { data[keyPath: path][fieldLang] },
            set: { value in
                data[keyPath: path][fieldLang] = max > 0 ? String(value.prefix(max)) : value
                if let field = field { touched(field) }
            }
        )
    }

    private var basic: some View {
        let ltr = fieldLang == "en"
        return SectionCard(title: L("ed.sBasic")) {
            Segmented(options: [("ar", "العربية"), ("en", "English")], selected: fieldLang) { fieldLang = $0 }
            Text(L("ed.langNote")).tj(12).foregroundColor(Palette.muted).fixedSize(horizontal: false, vertical: true)
            Field(label: L("ed.name"), text: bi(\.name, "name"), error: err("name"), ltr: ltr)
            Field(label: L("ed.jobTitle"), text: bi(\.title), ltr: ltr)
            Field(label: L("ed.company"), text: bi(\.company), ltr: ltr)
            Field(label: L("ed.dept"), text: bi(\.dept), ltr: ltr)
            Field(label: L("ed.bio"), text: bi(\.bio, max: 500), ltr: ltr, lines: 3)
            Field(label: L("ed.address"), text: bi(\.address), ltr: ltr)
            Field(label: L("ed.map"), text: Binding(get: { data.map }, set: { data.map = $0; touched("map") }), error: err("map"), kind: .url, ltr: true)
        }
    }

    private var images: some View {
        SectionCard(title: L("ed.sImages")) {
            ImageSlot(title: L("ed.photo"), hint: L("ed.photoHint"), path: data.photo, round: true, busy: uploading == "photo",
                      locked: uploading != nil, item: $photoItem) { data.photo = "" }
            ImageSlot(title: L("ed.logo"), hint: L("ed.logoHint"), path: data.logo, round: false, busy: uploading == "logo",
                      locked: uploading != nil, item: $logoItem) { data.logo = "" }
        }
    }

    // الصفوف تُعرَّف بمعرّفها لا بترتيبها، فلا يتعطل شيء عند حذف صف أثناء الكتابة فيه
    private func phone(_ id: UUID) -> Binding<Phone> {
        Binding(
            get: { data.phones.first { $0.id == id } ?? Phone() },
            set: { value in
                if let i = data.phones.firstIndex(where: { $0.id == id }) { data.phones[i] = value }
                touched("phones")
            }
        )
    }

    private func email(_ id: UUID) -> Binding<Email> {
        Binding(
            get: { data.emails.first { $0.id == id } ?? Email() },
            set: { value in
                if let i = data.emails.firstIndex(where: { $0.id == id }) { data.emails[i] = value }
                touched("emails")
            }
        )
    }

    private func link(_ id: UUID) -> Binding<Link> {
        Binding(
            get: { data.links.first { $0.id == id } ?? Link() },
            set: { value in
                if let i = data.links.firstIndex(where: { $0.id == id }) { data.links[i] = value }
                touched("links")
            }
        )
    }

    private var phones: some View {
        SectionCard(title: L("ed.sPhones")) {
            ForEach(Array(data.phones.enumerated()), id: \.element.id) { i, p in
                let b = phone(p.id)
                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .top, spacing: 4) {
                        Field(label: L("ed.phone"), text: b.v, error: err("phones.\(i)"), kind: .phone, ltr: true)
                        RemoveButton {
                            data.phones.removeAll { $0.id == p.id }
                            touched("phones")
                        }
                    }
                    FlowLayout(spacing: 8, lineSpacing: 8) {
                        ForEach(CardRules.phoneTypes, id: \.self) { t in
                            Pill(text: L("t." + t), selected: p.type == t) { b.wrappedValue.type = t }
                        }
                        Pill(text: L("card.whatsapp"), selected: p.wa, brand: "whatsapp", tint: Palette.whatsApp) { b.wrappedValue.wa.toggle() }
                    }
                }
            }
            AddRow(title: L("ed.addPhone"), enabled: data.phones.count < CardRules.maxPhones) {
                data.phones.append(Phone(wa: data.phones.isEmpty))
            }
        }
    }

    private var emails: some View {
        SectionCard(title: L("ed.sEmails")) {
            ForEach(Array(data.emails.enumerated()), id: \.element.id) { i, e in
                let b = email(e.id)
                VStack(alignment: .leading, spacing: 8) {
                    HStack(alignment: .top, spacing: 4) {
                        Field(label: L("auth.email"), text: b.v, error: err("emails.\(i)"), kind: .email, ltr: true)
                        RemoveButton {
                            data.emails.removeAll { $0.id == e.id }
                            touched("emails")
                        }
                    }
                    HStack(spacing: 8) {
                        ForEach(CardRules.emailTypes, id: \.self) { t in
                            Pill(text: L("t." + t), selected: e.type == t) { b.wrappedValue.type = t }
                        }
                    }
                }
            }
            AddRow(title: L("ed.addEmail"), enabled: data.emails.count < CardRules.maxEmails) {
                data.emails.append(Email())
            }
        }
    }

    private var links: some View {
        SectionCard(title: L("ed.sLinks")) {
            ForEach(Array(data.links.enumerated()), id: \.element.id) { i, l in
                let b = link(l.id)
                HStack(alignment: .top, spacing: 4) {
                    VStack(spacing: 8) {
                        Field(label: L("ed.link"), text: b.v, error: err("links.\(i)"), kind: .url, ltr: true)
                        Field(label: L("ed.linkLabel"), text: Binding(get: { b.wrappedValue.label }, set: { b.wrappedValue.label = String($0.prefix(40)) }))
                    }
                    RemoveButton {
                        data.links.removeAll { $0.id == l.id }
                        touched("links")
                    }
                }
            }
            AddRow(title: L("ed.addLink"), enabled: data.links.count < CardRules.maxLinks) {
                data.links.append(Link())
            }
        }
    }

    private func social(_ key: String) -> Binding<String> {
        Binding(
            get: { data.socials[key] ?? "" },
            set: { value in
                data.socials[key] = value.isEmpty ? nil : value
                touched("socials." + key)
            }
        )
    }

    private var socials: some View {
        SectionCard(title: L("ed.sSocials")) {
            Text(L("ed.socialHint")).tj(12).foregroundColor(Palette.muted)
            ForEach(CardRules.socialKeys, id: \.self) { key in
                Field(label: CardRules.socials[key]?.0 ?? key, text: social(key), error: err("socials." + key), kind: .url, ltr: true)
            }
        }
    }

    private var slugProblem: String? {
        if let e = slugError { return e }
        if let c = check, !c.ok, c.reason == "slug_taken" || c.reason == "slug_invalid" { return c.reason }
        return nil
    }

    private var look: some View {
        SectionCard(title: L("ed.sLook")) {
            Text(L("ed.theme")).tj(13, .medium).foregroundColor(Palette.muted)
            FlowLayout(spacing: 12, lineSpacing: 12) {
                ForEach(CardRules.themeKeys, id: \.self) { t in
                    ThemeDot(theme: t, selected: data.theme == t) { data.theme = t }
                }
            }
            Text(L("ed.defLang")).tj(13, .medium).foregroundColor(Palette.muted).padding(.top, 4)
            Segmented(options: [("ar", "العربية"), ("en", "English")], selected: data.defLang) { data.defLang = $0 }
            Field(label: L("ed.slug"), text: Binding(get: { slug }, set: { slug = CardRules.slugInput($0) }),
                  error: slugProblem.map { LError($0) }, hint: L("ed.slugHint"), kind: .ascii, ltr: true, prefix: Config.host + "/", submit: .done)
                .padding(.top, 2)
            slugStatus
        }
    }

    @ViewBuilder private var slugStatus: some View {
        if checking {
            HStack(spacing: 8) {
                ProgressView().controlSize(.small)
                Text(L("ed.slugChecking")).tj(12).foregroundColor(Palette.muted)
            }
        } else if let c = check {
            if c.ok {
                HStack(spacing: 6) {
                    Image(systemName: "checkmark.circle.fill").font(.system(size: 14)).foregroundColor(Palette.emerald2)
                    Text(L("ed.slugOk")).tj(12).foregroundColor(Palette.emerald)
                }
            } else if c.reason == "slug_premium" || c.reason == "slug_blocked" {
                PremiumBox(check: c, onUse: { slug = $0 }, onRequest: {
                    request = NameRequestTarget(id: slug, phone: data.phones.first?.v ?? "")
                })
            }
        }
    }
}

private struct RemoveButton: View {
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            Image(systemName: "trash").font(.system(size: 16, weight: .medium)).foregroundColor(Palette.danger)
                .frame(width: 40, height: 52).contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .padding(.top, 23) // بمحاذاة مربع الحقل تحت عنوانه
        .accessibilityLabel(L("ed.remove"))
    }
}

private struct AddRow: View {
    let title: String
    let enabled: Bool
    let action: () -> Void

    var body: some View {
        GhostButton(title: enabled ? title : L("ed.max"), icon: enabled ? "plus" : nil, color: Palette.emerald, action: action)
            .disabled(!enabled)
    }
}

private struct ThemeDot: View {
    let theme: String
    let selected: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack {
                Circle().fill(CardTheme.gradient(theme)).frame(width: 36, height: 36)
                if selected {
                    Image(systemName: "checkmark").font(.system(size: 14, weight: .bold)).foregroundColor(.white)
                }
            }
            .frame(width: 46, height: 46)
            .overlay(Circle().stroke(selected ? Palette.ink : Color.clear, lineWidth: 2))
            .contentShape(Circle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel(theme)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// خانة صورة: معاينة، اختيار من الصور، وإزالة.
private struct ImageSlot: View {
    let title: String
    let hint: String
    let path: String
    let round: Bool
    let busy: Bool
    let locked: Bool
    @Binding var item: PhotosPickerItem?
    let onRemove: () -> Void

    var body: some View {
        HStack(spacing: 14) {
            PhotosPicker(selection: $item, matching: .images) {
                thumb
            }
            .buttonStyle(.plain)
            .disabled(locked)
            .accessibilityLabel(L("ed.choose"))
            VStack(alignment: .leading, spacing: 3) {
                Text(title).tj(15, .bold).foregroundColor(Palette.ink)
                Text(busy ? L("ed.uploading") : hint).tj(12).foregroundColor(Palette.muted).fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 18) {
                    PhotosPicker(selection: $item, matching: .images) {
                        Text(L(path.isEmpty ? "ed.choose" : "ed.change")).tj(14, .bold).foregroundColor(Palette.emerald).frame(minHeight: 36)
                    }
                    .buttonStyle(.plain)
                    if !path.isEmpty {
                        Button(action: onRemove) {
                            Text(L("ed.remove")).tj(14, .bold).foregroundColor(Palette.danger).frame(minHeight: 36)
                        }
                        .buttonStyle(.plain)
                    }
                }
                .disabled(locked)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }

    private var thumb: some View {
        ZStack {
            Palette.field
            if busy {
                ProgressView().tint(Palette.emerald)
            } else {
                RemoteImage(path: path, fill: round) {
                    Image(systemName: "photo").font(.system(size: 22)).foregroundColor(Palette.muted)
                }
                .padding(round || path.isEmpty ? 0 : 8)
            }
        }
        .frame(width: round ? 72 : 96, height: 72)
        .clipShape(RoundedRectangle(cornerRadius: round ? 36 : 14, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: round ? 36 : 14, style: .continuous).stroke(Palette.line, lineWidth: 1))
        .contentShape(Rectangle())
    }
}

/// ملاحظة الرابط المميز: السعر، زر الطلب، واقتراح متاح.
private struct PremiumBox: View {
    let check: SlugCheck
    let onUse: (String) -> Void
    let onRequest: () -> Void

    var body: some View {
        let blocked = check.reason == "slug_blocked"
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                Image(systemName: "star.fill").font(.system(size: 14)).foregroundColor(Palette.gold)
                Text(L(blocked ? "pr.blocked" : "pr.premium")).tj(15, .bold).foregroundColor(Palette.gold)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if !blocked {
                Text(check.price.isEmpty ? L("pr.onRequest") : L("pr.price") + ": " + check.price + " " + L("pr.sar"))
                    .tj(14).foregroundColor(Palette.ink)
                PrimaryButton(title: L("pr.request"), action: onRequest)
            }
            if !check.suggest.isEmpty {
                HStack(spacing: 6) {
                    Text(L("pr.suggest")).tj(14).foregroundColor(Palette.muted)
                    LtrText(text: check.suggest, size: 14, weight: .medium).frame(maxWidth: .infinity, alignment: .leading)
                    Button { onUse(check.suggest) } label: {
                        Text(L("pr.use")).tj(15, .bold).foregroundColor(Palette.emerald).frame(minHeight: 36)
                    }
                    .buttonStyle(.plain)
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Palette.goldSoft)
        .clipShape(RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 16, style: .continuous).stroke(Palette.gold.opacity(0.35), lineWidth: 1))
    }
}

/// معاينة البطاقة قبل الحفظ.
private struct PreviewSheet: View {
    let data: CardData
    let onClose: () -> Void
    @State private var lang: String

    init(data: CardData, first: String, onClose: @escaping () -> Void) {
        self.data = data
        self.onClose = onClose
        _lang = State(initialValue: data.hasLang(first) ? first : (first == "ar" ? "en" : "ar"))
    }

    var body: some View {
        NavigationStack {
            ScrollView {
                CardContent(data: data, lang: lang, onLang: { lang = $0 }, actions: nil)
                    .padding(.horizontal, 16)
                    .padding(.top, 8)
                    .padding(.bottom, 28)
            }
            .background(Palette.paper.ignoresSafeArea())
            .navigationTitle(L("card.previewNote"))
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) {
                    Button(L("c.close"), action: onClose)
                }
            }
        }
    }
}

/// طلب شراء رابط مميز.
@MainActor
private struct NameRequestSheet: View {
    let slug: String
    let onClose: () -> Void

    @EnvironmentObject private var model: AppModel
    @State private var phone: String
    @State private var note = ""
    @State private var error: String?
    @State private var loading = false

    init(slug: String, phone: String, onClose: @escaping () -> Void) {
        self.slug = slug
        self.onClose = onClose
        _phone = State(initialValue: phone)
    }

    private func send() {
        guard !loading else { return }
        loading = true
        let number = CardRules.toLatinDigits(phone.trimmingCharacters(in: .whitespacesAndNewlines))
        let text = note.trimmingCharacters(in: .whitespacesAndNewlines)
        Task {
            do {
                try await model.api.requestName(slug: slug, phone: number, note: text)
                onClose()
                model.say(L("pr.sent"))
            } catch {
                if (error as? APIError)?.code == "phone_invalid" {
                    self.error = LError("phone_invalid")
                } else {
                    onClose()
                    model.report(error)
                }
            }
            loading = false
        }
    }

    var body: some View {
        FormSheet(title: L("pr.reqTitle"), confirm: L("c.send"), loading: loading, onConfirm: send, onCancel: onClose) {
            LtrText(text: Config.cardLabel(slug), size: 17, weight: .bold, color: Palette.emerald)
            Text(L("pr.reqBody")).tj(14).foregroundColor(Palette.muted).fixedSize(horizontal: false, vertical: true)
            Field(label: L("pr.phone"), text: $phone, error: error, kind: .phone, ltr: true)
            Field(label: L("pr.note"), text: Binding(get: { note }, set: { note = String($0.prefix(300)) }), lines: 2)
        }
        .onChange(of: phone) { _ in error = nil }
    }
}
