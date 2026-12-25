import SwiftUI
import UIKit

@main
struct BcardApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var model = AppModel()
    @Environment(\.scenePhase) private var scenePhase

    init() {
        Tajawal.applyUIKitFonts()
    }

    var body: some Scene {
        WindowGroup {
            RootView()
                .dialogLayer()
                .presented(model)
                .task { model.start() }
                .onChange(of: scenePhase) { phase in
                    if phase == .active { model.activated() } else if phase == .background { model.paused() }
                }
        }
    }
}

/// أشرطة النظام (التنقل والتبويب) تتبع اتجاه لغة التطبيق، لا لغة الجهاز.
enum Direction {
    static func apply(_ lang: String) {
        UIView.appearance().semanticContentAttribute = lang == "ar" ? .forceRightToLeft : .forceLeftToRight
    }
}

@MainActor
struct RootView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        ZStack {
            Palette.paper.ignoresSafeArea()
            if let update = model.update {
                UpdateRequiredView(info: update)
            } else {
                switch model.phase {
                case .loading: SplashView()
                case .offline: OfflineView()
                case .signedOut: AuthView()
                case .signedIn:
                    // تغيير اللغة يعيد بناء الشاشات لتأخذ النصوص والاتجاه الجديدين
                    MainView().id(model.lang)
                }
            }
        }
    }
}

struct SplashView: View {
    var body: some View {
        VStack(spacing: 18) {
            BrandMark(size: 84)
            Text(verbatim: "bcard").tj(30, .bold).foregroundColor(Palette.ink)
            ProgressView().tint(Palette.emerald).padding(.top, 6)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

@MainActor
struct OfflineView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        VStack(spacing: 10) {
            Image(systemName: "wifi.slash")
                .font(.system(size: 30, weight: .semibold))
                .foregroundColor(Palette.emerald)
                .frame(width: 72, height: 72)
                .background(Palette.mint)
                .clipShape(Circle())
            Text(L("app.offline")).tj(22, .bold).foregroundColor(Palette.ink).padding(.top, 6)
            Text(L("app.offlineBody")).tj(15).foregroundColor(Palette.muted).multilineTextAlignment(.center)
            PrimaryButton(title: L("app.retry"), icon: "arrow.clockwise") { model.start() }
                .padding(.top, 14)
        }
        .padding(28)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

/// بعد الدخول: تبويب البطاقات وتبويب الإعدادات، والمحرّر يغطي الشاشة.
@MainActor
struct MainView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        TabView(selection: $model.tab) {
            NavigationStack(path: $model.path) {
                HomeView()
                    .navigationDestination(for: Route.self) { route in
                        switch route {
                        case .view(let id): CardScreen(cardId: id)
                        }
                    }
            }
            .tabItem { Label(L("tab.cards"), systemImage: "person.text.rectangle") }
            .tag(0)

            NavigationStack {
                SettingsView()
            }
            .tabItem { Label(L("tab.settings"), systemImage: "gearshape") }
            .tag(1)
        }
        .fullScreenCover(item: $model.editing) { target in
            Group {
                if let card = model.card(target.id) {
                    EditorView(card: card)
                } else {
                    Palette.paper.ignoresSafeArea().onAppear { model.editing = nil }
                }
            }
            .dialogLayer()
            .presented(model)
        }
    }
}

/// صفوف تلتف إلى سطر جديد عند امتلاء العرض (رقاقات، ألوان، حسابات).
struct FlowLayout: Layout {
    var spacing: CGFloat = 8
    var lineSpacing: CGFloat = 8
    var centered = false

    private struct Row {
        var items: [(index: Int, size: CGSize)] = []
        var width: CGFloat = 0
        var height: CGFloat = 0
    }

    private func rows(_ subviews: Subviews, _ maxWidth: CGFloat) -> [Row] {
        var out: [Row] = []
        var row = Row()
        for (i, view) in subviews.enumerated() {
            let size = view.sizeThatFits(ProposedViewSize(width: maxWidth, height: nil))
            let next = row.items.isEmpty ? size.width : row.width + spacing + size.width
            if !row.items.isEmpty && next > maxWidth {
                out.append(row)
                row = Row()
                row.items.append((i, size))
                row.width = size.width
                row.height = size.height
            } else {
                row.items.append((i, size))
                row.width = next
                row.height = max(row.height, size.height)
            }
        }
        if !row.items.isEmpty { out.append(row) }
        return out
    }

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let maxWidth = proposal.width ?? .greatestFiniteMagnitude
        let all = rows(subviews, maxWidth)
        let height = all.reduce(0) { $0 + $1.height } + CGFloat(max(0, all.count - 1)) * lineSpacing
        let widest = all.map { $0.width }.max() ?? 0
        return CGSize(width: proposal.width ?? widest, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var y = bounds.minY
        for row in rows(subviews, bounds.width) {
            var x = bounds.minX + (centered ? max(0, (bounds.width - row.width) / 2) : 0)
            for item in row.items {
                subviews[item.index].place(
                    at: CGPoint(x: x, y: y + (row.height - item.size.height) / 2),
                    anchor: .topLeading,
                    proposal: ProposedViewSize(width: item.size.width, height: item.size.height)
                )
                x += item.size.width + spacing
            }
            y += row.height + lineSpacing
        }
    }
}
