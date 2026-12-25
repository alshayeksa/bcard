import Foundation

/// القناة الحيّة مع الخادم: اتصال WebSocket مفتوح ما دام التطبيق في الواجهة.
/// لا يحمل بيانات؛ الخادم يرسل إشارة «تغيّر» فقط فيقرأ التطبيق إعداداته ورسائله كالمعتاد.
/// نبضة "ping" كل 25 ثانية يجيبها الخادم بـ"pong". كل الاستدعاءات على الخيط الرئيسي.
final class LiveSocket: NSObject, URLSessionWebSocketDelegate {
    var onOpen: (() -> Void)?
    var onChanged: (() -> Void)?
    var onClose: (() -> Void)?

    private var session: URLSession?
    private var task: URLSessionWebSocketTask?
    private var pingTimer: Timer?
    private var finished = false

    func connect(to url: URL) {
        let session = URLSession(configuration: .ephemeral, delegate: self, delegateQueue: .main)
        self.session = session
        let task = session.webSocketTask(with: url)
        self.task = task
        task.resume()
        receive()
    }

    /// إغلاق مقصود من طرفنا: لا يستدعي onClose.
    func close() {
        finished = true
        cleanup()
    }

    private func receive() {
        task?.receive { [weak self] result in
            DispatchQueue.main.async {
                guard let self = self, !self.finished else { return }
                switch result {
                case .success(let message):
                    if case .string(let text) = message, text.contains("\"changed\"") { self.onChanged?() }
                    self.receive()
                case .failure:
                    self.closedByRemote()
                }
            }
        }
    }

    private func closedByRemote() {
        guard !finished else { return }
        finished = true
        cleanup()
        onClose?()
    }

    private func cleanup() {
        pingTimer?.invalidate()
        pingTimer = nil
        task?.cancel(with: .normalClosure, reason: nil)
        task = nil
        session?.invalidateAndCancel() // الجلسة تمسك المفوَّض بقوة، فيجب إبطالها
        session = nil
    }

    func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didOpenWithProtocol protocol: String?) {
        guard !finished else { return }
        pingTimer = Timer.scheduledTimer(withTimeInterval: 25, repeats: true) { [weak self] _ in
            self?.task?.send(.string("ping")) { _ in }
        }
        onOpen?()
    }

    func urlSession(_ session: URLSession, webSocketTask: URLSessionWebSocketTask, didCloseWith closeCode: URLSessionWebSocketTask.CloseCode, reason: Data?) {
        closedByRemote()
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        closedByRemote()
    }
}
