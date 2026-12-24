import SwiftUI
import UIKit
import CoreImage
import CoreImage.CIFilterBuiltins
import Contacts
import ContactsUI

/// صور البطاقات (/img/<id>) لا تتغير بعد رفعها، فتُحفظ في الذاكرة.
enum Images {
    private static let cache = NSCache<NSString, UIImage>()

    static func load(_ api: API, _ path: String) async -> UIImage? {
        guard !path.isEmpty else { return nil }
        if let hit = cache.object(forKey: path as NSString) { return hit }
        guard let data = try? await api.image(path), let image = UIImage(data: data) else { return nil }
        cache.setObject(image, forKey: path as NSString)
        return image
    }
}

enum QR {
    private static let context = CIContext()

    /// رمز QR بمقاس وحداته الأصلي (بكسل لكل مربع)، يُكبَّر عند الرسم بلا تنعيم.
    static func cgImage(_ text: String) -> CGImage? {
        let filter = CIFilter.qrCodeGenerator()
        filter.message = Data(text.utf8)
        filter.correctionLevel = "M"
        guard let output = filter.outputImage else { return nil }
        return context.createCGImage(output, from: output.extent)
    }

    static func image(_ text: String) -> UIImage? {
        cgImage(text).map { UIImage(cgImage: $0) }
    }
}

/// تجهيز الصورة المختارة للرفع: الخادم يقبل JPEG/PNG/WebP حتى 400KB في حقل dataUrl.
enum ImagePrep {
    private static let maxBytes = 380 * 1024

    private static func draw(_ image: UIImage, canvas: CGSize, rect: CGRect, opaque: Bool) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        format.opaque = opaque
        return UIGraphicsImageRenderer(size: canvas, format: format).image { ctx in
            if opaque {
                UIColor.white.setFill()
                ctx.fill(CGRect(origin: .zero, size: canvas))
            }
            image.draw(in: rect)
        }
    }

    private static func jpeg(_ image: UIImage) -> Data? {
        var quality: CGFloat = 0.88
        while true {
            guard let data = image.jpegData(compressionQuality: quality) else { return nil }
            if data.count <= maxBytes || quality <= 0.4 { return data }
            quality -= 0.12
        }
    }

    private static func dataUrl(_ mime: String, _ data: Data) -> String {
        "data:\(mime);base64," + data.base64EncodedString()
    }

    /// صورة شخصية: مربع 512 من الوسط بصيغة JPEG (الصيغة الوحيدة التي تُضمَّن في ملف جهة الاتصال).
    static func photo(_ data: Data) -> String? {
        guard let src = UIImage(data: data), src.size.width > 0, src.size.height > 0 else { return nil }
        let k = 512 / min(src.size.width, src.size.height)
        let w = src.size.width * k
        let h = src.size.height * k
        let square = draw(src, canvas: CGSize(width: 512, height: 512), rect: CGRect(x: (512 - w) / 2, y: (512 - h) / 2, width: w, height: h), opaque: true)
        return jpeg(square).map { dataUrl("image/jpeg", $0) }
    }

    /// شعار: يُحتوى داخل 480×240 بصيغة PNG للحفاظ على الشفافية.
    static func logo(_ data: Data) -> String? {
        guard let src = UIImage(data: data), src.size.width > 0, src.size.height > 0 else { return nil }
        let k = min(480 / src.size.width, 240 / src.size.height, 1)
        let size = CGSize(width: max(1, (src.size.width * k).rounded()), height: max(1, (src.size.height * k).rounded()))
        let scaled = draw(src, canvas: size, rect: CGRect(origin: .zero, size: size), opaque: false)
        if let png = scaled.pngData(), png.count <= maxBytes { return dataUrl("image/png", png) }
        let flat = draw(src, canvas: size, rect: CGRect(origin: .zero, size: size), opaque: true)
        return jpeg(flat).map { dataUrl("image/jpeg", $0) }
    }
}

/// فتح التطبيقات الأخرى والنسخ والملفات المؤقتة للمشاركة.
enum Actions {
    /// يفتح الرابط في تطبيقه (هاتف، بريد، متصفح)، وينادي onFail إن لم يفتحه النظام.
    @MainActor
    static func open(_ string: String, onFail: @escaping () -> Void) {
        guard let url = URL(string: string) else {
            onFail()
            return
        }
        UIApplication.shared.open(url, options: [:]) { ok in
            if !ok { onFail() }
        }
    }

    static func copy(_ text: String) {
        UIPasteboard.general.string = text
    }

    private static func fileName(_ name: String, _ ext: String) -> String {
        let clean = name.replacingOccurrences(of: "[\\\\/:*?\"<>|\\u0000-\\u001f]+", with: " ", options: .regularExpression)
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return (clean.isEmpty ? "card" : clean) + ext
    }

    /// يكتب ملفًا مؤقتًا باسم مقروء ليُشارَك أو يُعرض.
    static func tempFile(name: String, ext: String, data: Data) -> URL? {
        let dir = FileManager.default.temporaryDirectory.appendingPathComponent("shared", isDirectory: true)
        try? FileManager.default.removeItem(at: dir)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        let url = dir.appendingPathComponent(fileName(name, ext))
        do {
            try data.write(to: url, options: .atomic)
            return url
        } catch {
            return nil
        }
    }
}

/// جهة اتصال مقروءة من ملف vCard، جاهزة للعرض في نموذج «جهة اتصال جديدة».
struct ContactDraft: Identifiable {
    let id = UUID()
    let contact: CNContact

    init?(vcard: Data) {
        guard let first = (try? CNContactVCardSerialization.contacts(with: vcard))?.first else { return nil }
        contact = first
    }
}

/// نموذج النظام لإضافة جهة اتصال جديدة، معبّأ ببيانات البطاقة. الحفظ يقوم به النظام نفسه.
struct NewContactSheet: UIViewControllerRepresentable {
    let contact: CNContact
    let onDone: () -> Void

    func makeCoordinator() -> Coordinator { Coordinator(onDone: onDone) }

    func makeUIViewController(context: Context) -> UINavigationController {
        let form = CNContactViewController(forNewContact: contact)
        form.contactStore = CNContactStore()
        form.delegate = context.coordinator
        return UINavigationController(rootViewController: form)
    }

    func updateUIViewController(_ controller: UINavigationController, context: Context) {}

    final class Coordinator: NSObject, CNContactViewControllerDelegate {
        let onDone: () -> Void

        init(onDone: @escaping () -> Void) {
            self.onDone = onDone
        }

        func contactViewController(_ viewController: CNContactViewController, didCompleteWith contact: CNContact?) {
            onDone()
        }
    }
}

struct ShareItems: Identifiable {
    let id = UUID()
    let items: [Any]
}

/// نافذة المشاركة في النظام.
struct ShareSheet: UIViewControllerRepresentable {
    let items: [Any]

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: items, applicationActivities: nil)
    }

    func updateUIViewController(_ controller: UIActivityViewController, context: Context) {}
}
