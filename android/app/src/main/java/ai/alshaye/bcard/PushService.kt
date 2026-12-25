package ai.alshaye.bcard

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage

/**
 * إشعارات Firebase (FCM): رسائل لوحة التحكم تصل والتطبيق مغلق، ويعرضها النظام نفسه.
 * والتطبيق مفتوح لا يُعرض إشعار؛ الرسالة تظهر داخل التطبيق ببطاقتها المعتادة.
 * بلا ملف إعداد Firebase (google-services.json) في البناء يعمل التطبيق بلا إشعارات.
 */
class PushService : FirebaseMessagingService() {
    private val main = Handler(Looper.getMainLooper())

    override fun onNewToken(token: String) {
        main.post { AppModel.current?.pushTokenChanged() }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        main.post { AppModel.current?.fromPush() }
    }

    companion object {
        private const val TAG = "BcardPush"
        const val CHANNEL = "messages"

        /** هل في هذا البناء إعداد Firebase؟ */
        fun available(context: Context): Boolean = runCatching { FirebaseApp.getApps(context).isNotEmpty() }.getOrDefault(false)

        /** قناة الإشعارات التي يذكرها الخادم في رسائله. */
        fun createChannel(context: Context, name: String) {
            val manager = context.getSystemService(NotificationManager::class.java) ?: return
            manager.createNotificationChannel(NotificationChannel(CHANNEL, name, NotificationManager.IMPORTANCE_DEFAULT))
        }

        fun notificationsAllowed(context: Context): Boolean =
            context.getSystemService(NotificationManager::class.java)?.areNotificationsEnabled() ?: false

        /** يطلب رمز هذا الجهاز. */
        fun requestToken(context: Context, onToken: (String) -> Unit) {
            if (!available(context)) return
            try {
                FirebaseMessaging.getInstance().token
                    .addOnSuccessListener { token ->
                        // السجل يذكر الطول فقط، لا الرمز نفسه
                        Log.i(TAG, "device token ready (${token?.length ?: 0} chars)")
                        if (!token.isNullOrEmpty()) onToken(token)
                    }
                    .addOnFailureListener { Log.w(TAG, "device token failed: ${it.message}") }
            } catch (e: Exception) {
                Log.w(TAG, "Firebase is not configured in this build: ${e.message}")
            }
        }
    }
}
