import UIKit
import UserNotifications

extension Notification.Name {
    /// رمز الإشعارات من النظام (نص سداسي عشري)، أو nil إن تعذّر التسجيل.
    static let pushToken = Notification.Name("bcard.pushToken")
    /// وصل إشعار والتطبيق مفتوح، أو فُتح التطبيق بالضغط على إشعار.
    static let pushArrived = Notification.Name("bcard.pushArrived")
}

/// يستقبل من النظام رمز الإشعارات والإشعارات نفسها، ويسلّمها للتطبيق.
/// الإشعار رسالة من لوحة التحكم؛ نصها يُعرض داخل التطبيق ببطاقته المعتادة.
final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        NotificationCenter.default.post(name: .pushToken, object: hex)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .pushToken, object: nil)
    }

    /// والتطبيق مفتوح: لا شريط إشعار، فالرسالة تظهر داخل التطبيق.
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        NotificationCenter.default.post(name: .pushArrived, object: nil)
        completionHandler([])
    }

    /// ضغط المستخدم على الإشعار: يفتح التطبيق ويعرض الرسالة.
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        NotificationCenter.default.post(name: .pushArrived, object: nil)
        completionHandler()
    }
}
