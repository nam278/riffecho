import Foundation
import Network

/// Serves the bundled Capacitor `public` directory over loopback HTTP.
///
/// The YouTube IFrame API rejects Capacitor's default
/// `capacitor://localhost` scheme with error 153, so the WebView must run
/// from a real http origin. This server binds **only** to 127.0.0.1:51823
/// (see `LOCAL_SERVER_ORIGIN` in `capacitor.config.ts`); it is never
/// reachable from the LAN.
final class LocalServer {
    static let shared = LocalServer()
    static let port: UInt16 = 51823
    /// Derived from `port` so the two literals cannot drift; must match
    /// `LOCAL_SERVER_ORIGIN` in `capacitor.config.ts`.
    static var origin: String { "http://127.0.0.1:\(port)" }

    private var listener: NWListener?
    private let queue = DispatchQueue(label: "riffecho.localserver")
    private let readyCondition = NSCondition()
    private var isReady = false
    private var startupFailed = false
    private var failureRetries = 0

    private lazy var publicDir: URL = {
        guard let url = Bundle.main.url(forResource: "public", withExtension: nil) else {
            fatalError("Bundled web assets (public) missing from app bundle")
        }
        return url.standardizedFileURL
    }()

    func start() {
        guard listener == nil, !isReady else { return }
        readyCondition.lock()
        isReady = false
        startupFailed = false
        readyCondition.unlock()
        startListener()
        // The WebView loads `server.url` as soon as the scene appears, so
        // wait (bounded) until the socket is bound; a slow start must not
        // blank the first load.
        readyCondition.lock()
        let deadline = Date().addingTimeInterval(2)
        while !isReady && !startupFailed && Date() < deadline {
            _ = readyCondition.wait(until: deadline)
        }
        readyCondition.unlock()
    }

    private func startListener() {
        let params = NWParameters.tcp
        params.allowLocalEndpointReuse = true
        params.requiredLocalEndpoint = NWEndpoint.hostPort(
            host: NWEndpoint.Host("127.0.0.1"),
            port: NWEndpoint.Port(rawValue: Self.port)!
        )

        do {
            listener = try NWListener(using: params)
        } catch {
            NSLog("[LocalServer] failed to create listener: %@", String(describing: error))
            scheduleRetry()
            return
        }

        listener?.newConnectionHandler = { [weak self] connection in
            self?.handle(connection)
        }
        listener?.stateUpdateHandler = { [weak self] state in
            guard let self else { return }
            switch state {
            case .ready:
                self.failureRetries = 0
                self.readyCondition.lock()
                self.isReady = true
                self.readyCondition.broadcast()
                self.readyCondition.unlock()
                NSLog("[LocalServer] serving %@ on %@", Self.origin, self.publicDir.path)
            case .failed(let error):
                NSLog("[LocalServer] listener failed: %@", String(describing: error))
                self.listener = nil
                self.scheduleRetry()
            default:
                break
            }
        }
        listener?.start(queue: queue)
    }

    private func scheduleRetry() {
        guard failureRetries < 3 else {
            NSLog("[LocalServer] giving up after %d retries", failureRetries)
            readyCondition.lock()
            startupFailed = true
            readyCondition.broadcast()
            readyCondition.unlock()
            return
        }
        failureRetries += 1
        queue.asyncAfter(deadline: .now() + 0.5) { [weak self] in
            guard let self, self.listener == nil else { return }
            self.startListener()
        }
    }

    // MARK: - Request handling

    private func handle(_ connection: NWConnection) {
        connection.start(queue: queue)
        receive(connection, accumulated: Data())
    }

    /// Accumulates until the header terminator arrives (or the peer closes /
    /// the size cap hits), so a split request line cannot mis-serve.
    private func receive(_ connection: NWConnection, accumulated: Data) {
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { [weak self] data, _, isComplete, error in
            guard let self else {
                connection.cancel()
                return
            }
            if let error {
                NSLog("[LocalServer] receive failed: %@", String(describing: error))
                connection.cancel()
                return
            }
            var buffer = accumulated
            if let data {
                buffer.append(data)
            }
            let headerEnd = Data("\r\n\r\n".utf8)
            if buffer.range(of: headerEnd) != nil || isComplete || buffer.count >= 1_048_576 {
                let request = String(data: buffer, encoding: .utf8) ?? ""
                let response = self.response(for: request)
                connection.send(content: response, contentContext: .finalMessage, isComplete: true, completion: .contentProcessed { _ in
                    connection.cancel()
                })
                return
            }
            self.receive(connection, accumulated: buffer)
        }
    }

    private func response(for request: String) -> Data {
        let firstLine = request.components(separatedBy: "\r\n").first ?? ""
        let parts = firstLine.split(separator: " ")
        guard parts.count >= 2 else { return Self.error(status: 400, reason: "Bad Request") }

        let method = String(parts[0])
        guard method == "GET" || method == "HEAD" else {
            return Self.error(status: 405, reason: "Method Not Allowed")
        }

        let rawPath = String(parts[1])
        let path = rawPath.split(separator: "?").first.map(String.init) ?? rawPath
        let decoded = path.removingPercentEncoding ?? path

        guard let fileURL = resolve(decoded) else {
            return Self.error(status: 404, reason: "Not Found")
        }

        do {
            let body = try Data(contentsOf: fileURL)
            let isIndex = fileURL.lastPathComponent == "index.html"
            let cache = isIndex
                ? "no-cache"
                : (decoded.hasPrefix("/assets/") ? "public, max-age=31536000, immutable" : "public, max-age=3600")
            var head = "HTTP/1.1 200 OK\r\n"
            head += "Content-Type: \(Self.mimeType(for: fileURL.pathExtension))\r\n"
            head += "Content-Length: \(body.count)\r\n"
            head += "Cache-Control: \(cache)\r\n"
            head += "Connection: close\r\n\r\n"
            var data = Data(head.utf8)
            if method == "GET" {
                data.append(body)
            }
            return data
        } catch {
            return Self.error(status: 404, reason: "Not Found")
        }
    }

    /// Maps a request path to a file inside `public`, with an SPA fallback
    /// to `index.html` for extensionless paths. Returns nil outside `public`.
    private func resolve(_ decodedPath: String) -> URL? {
        let relative = decodedPath.hasPrefix("/") ? String(decodedPath.dropFirst()) : decodedPath
        let candidate = relative.isEmpty
            ? publicDir.appendingPathComponent("index.html")
            : publicDir.appendingPathComponent(relative)
        let standardized = candidate.standardizedFileURL
        guard standardized.path.hasPrefix(publicDir.path + "/") else { return nil }

        if FileManager.default.fileExists(atPath: standardized.path) {
            return standardized
        }
        if (decodedPath as NSString).pathExtension.isEmpty {
            return publicDir.appendingPathComponent("index.html")
        }
        return nil
    }

    private static func error(status: Int, reason: String) -> Data {
        let body = reason
        let head = "HTTP/1.1 \(status) \(reason)\r\n"
            + "Content-Type: text/plain\r\n"
            + "Content-Length: \(body.utf8.count)\r\n"
            + "Connection: close\r\n\r\n"
        return Data((head + body).utf8)
    }

    private static func mimeType(for ext: String) -> String {
        switch ext.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js", "mjs": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "json", "map": return "application/json; charset=utf-8"
        case "png": return "image/png"
        case "jpg", "jpeg": return "image/jpeg"
        case "gif": return "image/gif"
        case "svg": return "image/svg+xml"
        case "ico": return "image/x-icon"
        case "wasm": return "application/wasm"
        case "woff": return "font/woff"
        case "woff2": return "font/woff2"
        case "txt": return "text/plain; charset=utf-8"
        case "mp4": return "video/mp4"
        case "webm": return "video/webm"
        case "mp3": return "audio/mpeg"
        case "wav": return "audio/wav"
        default: return "application/octet-stream"
        }
    }
}
