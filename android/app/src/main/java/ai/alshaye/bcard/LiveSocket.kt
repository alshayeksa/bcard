package ai.alshaye.bcard

import android.os.Handler
import android.os.Looper
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import java.util.concurrent.TimeUnit

/**
 * القناة الحيّة مع الخادم: اتصال WebSocket مفتوح ما دام التطبيق في الواجهة.
 * لا يحمل بيانات؛ الخادم يرسل إشارة «تغيّر» فقط فيقرأ التطبيق إعداداته ورسائله كالمعتاد.
 * نبضة "ping" كل 25 ثانية يجيبها الخادم بـ"pong". كل الاستدعاءات على الخيط الرئيسي.
 */
class LiveSocket {
    var onOpen: (() -> Unit)? = null
    var onChanged: (() -> Unit)? = null
    var onClose: (() -> Unit)? = null

    private var socket: WebSocket? = null
    private var finished = false
    private val main = Handler(Looper.getMainLooper())
    private val ping = object : Runnable {
        override fun run() {
            socket?.send("ping")
            main.postDelayed(this, PING_MS)
        }
    }

    fun connect(url: String) {
        socket = client.newWebSocket(Request.Builder().url(url).build(), object : WebSocketListener() {
            override fun onOpen(webSocket: WebSocket, response: Response) = onMain {
                main.postDelayed(ping, PING_MS)
                this@LiveSocket.onOpen?.invoke()
            }

            override fun onMessage(webSocket: WebSocket, text: String) = onMain {
                if (text.contains("\"changed\"")) onChanged?.invoke()
            }

            override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                webSocket.close(1000, null)
                onMain { closedByRemote() }
            }

            override fun onClosed(webSocket: WebSocket, code: Int, reason: String) = onMain { closedByRemote() }
            override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) = onMain { closedByRemote() }
        })
    }

    /** إغلاق مقصود من طرفنا: لا يستدعي onClose. */
    fun close() {
        finished = true
        cleanup()
    }

    private fun onMain(block: () -> Unit) {
        main.post { if (!finished) block() }
    }

    private fun closedByRemote() {
        if (finished) return
        finished = true
        cleanup()
        onClose?.invoke()
    }

    private fun cleanup() {
        main.removeCallbacks(ping)
        socket?.cancel()
        socket = null
    }

    private companion object {
        const val PING_MS = 25_000L
        val client: OkHttpClient by lazy {
            OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(0, TimeUnit.MILLISECONDS) // القناة تبقى مفتوحة
                .build()
        }
    }
}
