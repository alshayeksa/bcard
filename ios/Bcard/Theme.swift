import SwiftUI
import UIKit

extension Color {
    init(hex: UInt32, alpha: Double = 1) {
        self.init(.sRGB, red: Double((hex >> 16) & 0xFF) / 255, green: Double((hex >> 8) & 0xFF) / 255, blue: Double(hex & 0xFF) / 255, opacity: alpha)
    }
}

extension UIColor {
    convenience init(hex: UInt32, alpha: CGFloat = 1) {
        self.init(red: CGFloat((hex >> 16) & 0xFF) / 255, green: CGFloat((hex >> 8) & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: alpha)
    }
}

enum Palette {
    static let paper = Color(hex: 0xF4F2EC)
    static let surface = Color.white
    static let ink = Color(hex: 0x101623)
    static let muted = Color(hex: 0x5E6778)
    static let line = Color(hex: 0xE4E0D6)
    static let field = Color(hex: 0xF8F7F3)
    static let emerald = Color(hex: 0x0A5C4C)
    static let emerald2 = Color(hex: 0x14A085)
    static let mint = Color(hex: 0xE3F2EE)
    static let danger = Color(hex: 0xB3261E)
    static let dangerSoft = Color(hex: 0xFBEAE8)
    static let gold = Color(hex: 0x8A6A1C)
    static let goldSoft = Color(hex: 0xFBF3DC)
    static let whatsApp = Color(hex: 0x1FA855)

    static let brand = LinearGradient(colors: [emerald, emerald2], startPoint: .topLeading, endPoint: .bottomTrailing)
}

/// خط العلامة: تجوال (Tajawal، ترخيص OFL) للعربية والإنجليزية. الملفات في مجلد Fonts.
enum Tajawal {
    static func name(_ weight: Font.Weight) -> String {
        switch weight {
        case .bold, .heavy, .black, .semibold: return "Tajawal-Bold"
        case .medium: return "Tajawal-Medium"
        case .light, .thin, .ultraLight: return "Tajawal-Light"
        default: return "Tajawal-Regular"
        }
    }

    static func ui(_ size: CGFloat, bold: Bool = false, medium: Bool = false) -> UIFont {
        let name = bold ? "Tajawal-Bold" : medium ? "Tajawal-Medium" : "Tajawal-Regular"
        return UIFont(name: name, size: size) ?? .systemFont(ofSize: size, weight: bold ? .bold : medium ? .medium : .regular)
    }

    /// أشرطة النظام (التنقل والتبويب) بخط تجوال وخلفية التطبيق.
    static func applyUIKitFonts() {
        let nav = UINavigationBarAppearance()
        nav.configureWithOpaqueBackground()
        nav.backgroundColor = UIColor(hex: 0xF4F2EC)
        nav.shadowColor = .clear
        nav.titleTextAttributes = [.font: ui(18, bold: true), .foregroundColor: UIColor(hex: 0x101623)]
        let item = UIBarButtonItemAppearance()
        item.normal.titleTextAttributes = [.font: ui(16, bold: true)]
        item.highlighted.titleTextAttributes = [.font: ui(16, bold: true)]
        item.disabled.titleTextAttributes = [.font: ui(16, bold: true)]
        nav.buttonAppearance = item
        nav.doneButtonAppearance = item
        UINavigationBar.appearance().standardAppearance = nav
        UINavigationBar.appearance().scrollEdgeAppearance = nav
        UINavigationBar.appearance().compactAppearance = nav
        UINavigationBar.appearance().tintColor = UIColor(hex: 0x0A5C4C)

        let tab = UITabBarAppearance()
        tab.configureWithOpaqueBackground()
        tab.backgroundColor = .white
        tab.shadowColor = UIColor(hex: 0xE4E0D6)
        for layout in [tab.stackedLayoutAppearance, tab.inlineLayoutAppearance, tab.compactInlineLayoutAppearance] {
            layout.normal.titleTextAttributes = [.font: ui(11, medium: true), .foregroundColor: UIColor(hex: 0x5E6778)]
            layout.selected.titleTextAttributes = [.font: ui(11, bold: true), .foregroundColor: UIColor(hex: 0x0A5C4C)]
            layout.normal.iconColor = UIColor(hex: 0x5E6778)
            layout.selected.iconColor = UIColor(hex: 0x0A5C4C)
        }
        UITabBar.appearance().standardAppearance = tab
        UITabBar.appearance().scrollEdgeAppearance = tab
    }
}

extension Font {
    static func tj(_ size: CGFloat, _ weight: Font.Weight = .regular) -> Font {
        .custom(Tajawal.name(weight), size: size)
    }
}

extension View {
    func tj(_ size: CGFloat, _ weight: Font.Weight = .regular) -> some View {
        font(.tj(size, weight))
    }
}

enum CardTheme {
    static func colors(_ theme: String) -> (Color, Color) {
        let c = CardRules.themes[theme] ?? (0x0A5C4C, 0x14A085)
        return (Color(hex: c.0), Color(hex: c.1))
    }

    static func gradient(_ theme: String) -> LinearGradient {
        let c = colors(theme)
        return LinearGradient(colors: [c.0, c.1], startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

/// أيقونة علامة (واتساب، لينكدإن…) مرسومة من مسارها في مربع 24×24.
struct BrandIcon: Shape {
    let key: String

    func path(in rect: CGRect) -> Path {
        let s = min(rect.width, rect.height) / 24
        let t = CGAffineTransform(translationX: rect.minX + (rect.width - 24 * s) / 2, y: rect.minY + (rect.height - 24 * s) / 2).scaledBy(x: s, y: s)
        return BrandPaths.path(key).applying(t)
    }
}

/// علامة التطبيق: مربع أخضر مدوّر بداخله رمز البطاقة.
struct BrandMark: View {
    let size: CGFloat

    var body: some View {
        let u = size / 64
        ZStack(alignment: .topLeading) {
            RoundedRectangle(cornerRadius: size * 0.28, style: .continuous).fill(Palette.brand)
            Circle().fill(Color.white).frame(width: 16 * u, height: 16 * u).offset(x: 15 * u, y: 17 * u)
            Capsule().fill(Color.white.opacity(0.9)).frame(width: 34 * u, height: 5.5 * u).offset(x: 15 * u, y: 43 * u)
            Capsule().fill(Color.white.opacity(0.55)).frame(width: 13 * u, height: 5.5 * u).offset(x: 36 * u, y: 22 * u)
        }
        .frame(width: size, height: size)
        // العلامة شكل ثابت لا ينعكس مع اتجاه اللغة
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityHidden(true)
    }
}
