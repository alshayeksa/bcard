import Foundation

/// لغة الواجهة الحالية ("ar" أو "en"). يضبطها AppModel، والواجهة تُعاد بناؤها عند تغيّرها.
enum AppLang {
    static var current = "ar"
    static var isArabic: Bool { current != "en" }
}

/// نص الواجهة باللغة الحالية: L("home.new")
func L(_ key: String) -> String { LL(key, AppLang.current) }

/// نص الواجهة بلغة محددة (نصوص البطاقة تتبع لغة البطاقة لا لغة التطبيق).
func LL(_ key: String, _ lang: String) -> String {
    guard let v = l10nTable[key], v.count == 2 else { return key }
    return v[lang == "en" ? 1 : 0]
}

/// رسالة خطأ الخادم برمزه، أو رسالة عامة للرموز غير المعروفة.
func LError(_ code: String) -> String {
    // لا ذكر للبيع داخل تطبيق الآيفون: الرابط المميز يظهر محجوزًا فقط
    if code == "slug_premium" { return L("pr.reserved") }
    return l10nTable["e." + code] != nil ? L("e." + code) : L("e.server_error")
}
