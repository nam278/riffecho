import Foundation
import UIKit
import Capacitor
import WebKit

/// Second native WebView for the Trình duyệt dịch article host
/// (#218, mobile spec §6.10). The bridge WebView is NEVER navigated
/// to an article URL: this view is created lazily by `open`, sized
/// into the React host container's frame (CSS px == points in the
/// bridge viewport), and layered above the bridge view while the
/// React header stays visible. `setVisible(false)` only flips
/// `isHidden` — the view stays in the hierarchy so page state and
/// scroll survive a lookup-sheet round-trip; only `close` removes
/// and releases it. Injected page scripts (pure TS builders in
/// `mobile/src/state/article-inject.ts`) arrive via `evaluate` and
/// post back through the `riffechoArticle` script-message handler.
@objc(ArticleBrowserPlugin)
public class ArticleBrowserPlugin: CAPPlugin, CAPBridgedPlugin, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    public let identifier = "ArticleBrowserPlugin"
    public let jsName = "ArticleBrowser"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "open", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "close", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "goBack", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "resize", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setVisible", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "captureSnapshot", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "evaluate", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSystemBrowser", returnType: CAPPluginReturnPromise)
    ]

    private var articleWebView: WKWebView?
    private var lastOpenedUrl = ""

    // MARK: - Frame

    private func number(_ object: JSObject, _ key: String) -> Double? {
        if let number = object[key] as? NSNumber {
            return number.doubleValue
        }
        if let double = object[key] as? Double {
            return double
        }
        if let int = object[key] as? Int {
            return Double(int)
        }
        return nil
    }

    private func frame(from call: CAPPluginCall) -> CGRect? {
        guard let frame = call.getObject("frame") else { return nil }
        guard let x = number(frame, "x"), let y = number(frame, "y"),
              let width = number(frame, "width"), let height = number(frame, "height")
        else { return nil }
        return CGRect(x: x, y: y, width: width, height: height)
    }

    private func containerView() -> UIView? {
        return self.bridge?.viewController?.view
    }

    private func ensureWebView() -> WKWebView? {
        if let existing = articleWebView { return existing }
        guard let container = containerView() else { return nil }
        let configuration = WKWebViewConfiguration()
        configuration.userContentController.add(self, name: "riffechoArticle")
        let webView = WKWebView(frame: container.bounds, configuration: configuration)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = false
        container.addSubview(webView)
        articleWebView = webView
        return webView
    }

    private func notifyCanGoBack(_ webView: WKWebView) {
        notifyListeners("canGoBackChanged", data: ["canGoBack": webView.canGoBack])
    }

    // MARK: - Plugin methods

    @objc func open(_ call: CAPPluginCall) {
        guard let urlString = call.getString("url"), let url = URL(string: urlString),
              url.scheme == "http" || url.scheme == "https"
        else {
            call.reject("A valid http(s) url is required")
            return
        }
        guard let frame = frame(from: call) else {
            call.reject("A frame {x,y,width,height} is required")
            return
        }
        DispatchQueue.main.async {
            guard let webView = self.ensureWebView() else {
                call.reject("Article WebView container unavailable")
                return
            }
            webView.frame = frame
            webView.isHidden = false
            if urlString != self.lastOpenedUrl || webView.url == nil {
                self.lastOpenedUrl = urlString
                webView.load(URLRequest(url: url))
            }
            call.resolve(["canGoBack": webView.canGoBack])
        }
    }

    @objc func close(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let webView = self.articleWebView else {
                call.resolve()
                return
            }
            webView.stopLoading()
            webView.navigationDelegate = nil
            webView.uiDelegate = nil
            webView.configuration.userContentController.removeScriptMessageHandler(forName: "riffechoArticle")
            webView.removeFromSuperview()
            self.articleWebView = nil
            self.lastOpenedUrl = ""
            call.resolve()
        }
    }

    @objc func goBack(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let webView = self.articleWebView else {
                call.resolve(["canGoBack": false])
                return
            }
            if webView.canGoBack {
                _ = webView.goBack()
            }
            call.resolve(["canGoBack": webView.canGoBack])
        }
    }

    @objc func resize(_ call: CAPPluginCall) {
        guard let frame = frame(from: call) else {
            call.reject("A frame {x,y,width,height} is required")
            return
        }
        DispatchQueue.main.async {
            self.articleWebView?.frame = frame
            call.resolve()
        }
    }

    @objc func setVisible(_ call: CAPPluginCall) {
        let visible = call.getBool("visible") ?? true
        let fadeMs = call.getDouble("fadeMs") ?? 0
        DispatchQueue.main.async {
            guard let webView = self.articleWebView else {
                call.resolve()
                return
            }
            // Hide only: the view stays in the hierarchy so the page
            // (state + scroll) survives the sheet round-trip (#218).
            // Cancel any in-flight fade first so a stale completion
            // can never hide a view the host just re-showed.
            webView.layer.removeAllAnimations()
            if visible {
                webView.isHidden = false
                webView.alpha = 1
            } else if fadeMs > 0 {
                // Crossfade out while the host fades the snapshot
                // in beneath: replacing the live page with the
                // static capture in one cut reads as a flash.
                UIView.animate(
                    withDuration: fadeMs / 1000, delay: 0,
                    options: [.curveEaseOut]
                ) {
                    webView.alpha = 0
                } completion: { _ in
                    webView.isHidden = true
                    webView.alpha = 1
                }
            } else {
                webView.isHidden = true
                webView.alpha = 1
            }
            call.resolve()
        }
    }

    /// JPEG snapshot of the article WebView's visible page, taken
    /// while it is still shown so the React host can paint it behind
    /// a sheet after `setVisible(false)` hides the native view (the
    /// native view sits above the React DOM, so a sheet cannot
    /// overlay it directly). Best-effort by contract: resolves
    /// `{dataUrl: ""}` on any failure (no view, snapshot error, JPEG
    /// encode failure) and never rejects — the host falls back to
    /// its plain container. Only the article WebView is captured;
    /// the bridge WebView is never touched.
    @objc func captureSnapshot(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.captureSnapshotAttempt(call, attempt: 0)
        }
    }

    private func captureSnapshotAttempt(_ call: CAPPluginCall, attempt: Int) {
            guard let webView = self.articleWebView else {
                call.resolve(["dataUrl": ""])
                return
            }
            webView.takeSnapshot(with: WKSnapshotConfiguration()) { image, error in
                guard error == nil, let image else {
                    call.resolve(["dataUrl": ""])
                    return
                }
                // Cap at 1080px wide + JPEG 0.5 (Android: 720px/q50):
                // the snapshot is only a blurred backdrop behind a
                // sheet, so a lighter encode keeps the tap instant
                // and the base64 payload small.
                let pixelWidth = image.size.width * image.scale
                var backdrop = image
                if pixelWidth > 1080 {
                    let targetSize = CGSize(
                        width: 1080,
                        height: image.size.height * image.scale * (1080 / pixelWidth))
                    let format = UIGraphicsImageRendererFormat()
                    format.scale = 1
                    let renderer = UIGraphicsImageRenderer(size: targetSize, format: format)
                    backdrop = renderer.image { _ in
                        image.draw(in: CGRect(origin: .zero, size: targetSize))
                    }
                }
                // Mostly-black guard: a capture taken right after a
                // scroll can catch tiles that have not rasterized
                // yet, which present as black placeholders. One
                // delayed retry lets raster catch up; a still-black
                // frame settles empty (plain container) instead of
                // flashing a black block behind the sheet.
                if self.isMostlyBlack(backdrop) {
                    if attempt == 0 {
                        DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) {
                            self.captureSnapshotAttempt(call, attempt: attempt + 1)
                        }
                    } else {
                        call.resolve(["dataUrl": ""])
                    }
                    return
                }
                guard let data = backdrop.jpegData(compressionQuality: 0.5) else {
                    call.resolve(["dataUrl": ""])
                    return
                }
                let dataUrl = "data:image/jpeg;base64,\(data.base64EncodedString())"
                call.resolve(["dataUrl": dataUrl])
            }
    }

    /// True when over 55% of a 24×24 thumbnail is near-black.
    private func isMostlyBlack(_ image: UIImage) -> Bool {
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let renderer = UIGraphicsImageRenderer(
            size: CGSize(width: 24, height: 24), format: format)
        let thumb = renderer.image { _ in
            image.draw(in: CGRect(x: 0, y: 0, width: 24, height: 24))
        }
        guard let cgImage = thumb.cgImage,
              let provider = cgImage.dataProvider,
              let cfData = provider.data
        else { return false }
        let byteCount = CFDataGetLength(cfData)
        guard byteCount > 0 else { return false }
        var buffer = [UInt8](repeating: 0, count: byteCount)
        CFDataGetBytes(cfData, CFRange(location: 0, length: byteCount), &buffer)
        var nearBlack = 0
        var samples = 0
        let bytesPerRow = cgImage.bytesPerRow
        let bytesPerPixel = max(1, bytesPerRow / max(1, cgImage.width))
        for y in 0..<cgImage.height {
            for x in 0..<cgImage.width {
                let offset = y * bytesPerRow + x * bytesPerPixel
                if offset + 2 < buffer.count,
                   buffer[offset] < 12,
                   buffer[offset + 1] < 12,
                   buffer[offset + 2] < 12 {
                    nearBlack += 1
                }
                samples += 1
            }
        }
        return samples > 0 && nearBlack > samples * 55 / 100
    }

    @objc func evaluate(_ call: CAPPluginCall) {
        guard let script = call.getString("script") else {
            call.reject("A script string is required")
            return
        }
        DispatchQueue.main.async {
            guard let webView = self.articleWebView else {
                call.resolve()
                return
            }
            webView.evaluateJavaScript(script) { _, error in
                if let error {
                    call.reject(error.localizedDescription)
                } else {
                    call.resolve()
                }
            }
        }
    }

    @objc func openSystemBrowser(_ call: CAPPluginCall) {
        guard let urlString = call.getString("url"), let url = URL(string: urlString) else {
            call.reject("A valid url is required")
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url) { opened in
                if opened {
                    call.resolve()
                } else {
                    call.reject("No external browser available")
                }
            }
        }
    }

    // MARK: - WKScriptMessageHandler (injected page -> plugin)

    public func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        guard let body = message.body as? [String: Any],
              let type = body["type"] as? String
        else { return }
        switch type {
        case "wordTap":
            notifyListeners("wordTap", data: ["word": body["word"] as? String ?? ""])
        case "paragraphs":
            notifyListeners("paragraphs", data: ["paragraphs": body["paragraphs"] ?? []])
        case "paragraphAction":
            // Per-paragraph Dịch button tap (#221): forward the probe
            // index + captured paragraph text; unknown types below
            // keep being dropped silently.
            let paragraphIndex = (body["index"] as? NSNumber)?.intValue ?? 0
            notifyListeners("paragraphAction", data: [
                "action": body["action"] as? String ?? "",
                "index": paragraphIndex,
                "text": body["text"] as? String ?? ""
            ])
        case "pageBackground":
            // Page background colour for the bottom clearance strip
            // (owner 2027-01-02).
            notifyListeners("pageBackground", data: [
                "color": body["color"] as? String ?? ""
            ])
        default:
            break
        }
    }

    // MARK: - WKNavigationDelegate

    public func webView(
        _ webView: WKWebView,
        decidePolicyFor navigationAction: WKNavigationAction,
        decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
    ) {
        if let url = navigationAction.request.url,
           let scheme = url.scheme,
           scheme != "http", scheme != "https", scheme != "about" {
            // mailto:/tel:/app-schemes leave to the OS instead of
            // wedging the article view on an unloadable load.
            UIApplication.shared.open(url)
            decisionHandler(.cancel)
            return
        }
        decisionHandler(.allow)
    }

    public func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        notifyCanGoBack(webView)
    }

    public func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        notifyCanGoBack(webView)
    }

    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        notifyPageLoaded(webView)
    }

    private func notifyPageLoaded(_ webView: WKWebView) {
        let url = webView.url?.absoluteString ?? ""
        let title = webView.title ?? ""
        notifyListeners("pageLoaded", data: ["url": url, "title": title])
        notifyListeners("urlChanged", data: ["url": url, "title": title])
        notifyCanGoBack(webView)
    }

    public func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        notifyLoadFailed(webView, error: error)
    }

    public func webView(
        _ webView: WKWebView,
        didFailProvisionalNavigation navigation: WKNavigation!,
        withError error: Error
    ) {
        notifyLoadFailed(webView, error: error)
    }

    private func notifyLoadFailed(_ webView: WKWebView, error: Error) {
        let failure = error as NSError
        if failure.domain == NSURLErrorDomain, failure.code == NSURLErrorCancelled {
            // A cut-off load is not a failed page: failing here would
            // close a page that is fine. While another navigation is
            // already under way (Back), that one reports for itself.
            if webView.isLoading {
                notifyCanGoBack(webView)
                return
            }
            // Nothing else is loading yet: a page restored by Back that
            // never finished (it gets this error instead of didFinish),
            // a stopped load, or a link or script that is about to
            // navigate. What is on screen counts as loaded.
            if webView.backForwardList.currentItem != nil {
                notifyPageLoaded(webView)
                return
            }
        }
        let url = webView.url?.absoluteString ?? lastOpenedUrl
        notifyListeners("loadFailed", data: [
            "url": url,
            "error": error.localizedDescription
        ])
        notifyCanGoBack(webView)
    }

    // MARK: - WKUIDelegate (target=_blank stays in this WebView)

    public func webView(
        _ webView: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for navigationAction: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = navigationAction.request.url {
            _ = webView.load(URLRequest(url: url))
        }
        return nil
    }
}
