import SwiftUI
import UIKit
import Capacitor
#if targetEnvironment(simulator)
import WebKit
#endif

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        let controller = AppBridgeViewController()
        // Loading the view creates the web view, which shows nothing until
        // the page has painted: paper under it, the launch screen over it.
        controller.loadViewIfNeeded()
        let paper = UIColor(named: "LaunchPaper") ?? .systemBackground
        controller.webView?.backgroundColor = paper
        controller.webView?.scrollView.backgroundColor = paper
        controller.coverUntilLoaded()
        return controller
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// The app's bridge controller: registers the app-local `AppAppearance`
/// plugin, keeps the chosen appearance on itself and its window, and keeps
/// the launch screen up while the page loads.
class AppBridgeViewController: CAPBridgeViewController {
    /// The cover never outlives this, whatever happens to the page.
    private static let launchLimit: TimeInterval = 10
    /// From a frame of the page to the same frame on the screen.
    private static let drawTime: TimeInterval = 0.1

    private let appAppearance = AppAppearancePlugin()
    private var launchCover: UIView?
    private var loading: NSKeyValueObservation?

    var appearance: UIUserInterfaceStyle = .unspecified {
        didSet { applyAppearance() }
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(appAppearance)
        #if targetEnvironment(simulator)
        hideBrokenSimulatorAV1()
        #endif
    }

    #if targetEnvironment(simulator)
    /// The simulator says it can play AV1 but never decodes a frame, so YouTube
    /// stays black. Say "no" for AV1 there; a real iPhone answers correctly.
    private func hideBrokenSimulatorAV1() {
        let source = """
        (() => {
          const isAV1 = (type) => /av01/i.test(String(type));
          for (const name of ['MediaSource', 'ManagedMediaSource', 'WebKitMediaSource']) {
            const ctor = window[name];
            if (!ctor || !ctor.isTypeSupported) continue;
            const original = ctor.isTypeSupported.bind(ctor);
            ctor.isTypeSupported = (type) => !isAV1(type) && original(type);
          }
          const canPlay = HTMLMediaElement.prototype.canPlayType;
          HTMLMediaElement.prototype.canPlayType = function (type) {
            return isAV1(type) ? '' : canPlay.call(this, type);
          };
        })();
        """
        webView?.configuration.userContentController.addUserScript(
            WKUserScript(source: source, injectionTime: .atDocumentStart, forMainFrameOnly: false)
        )
    }
    #endif

    /// The page has asked for its own bar style: its paper follows the app
    /// again, not the launch screen's cream.
    func pageTookOver() {
        webView?.backgroundColor = .systemBackground
        webView?.scrollView.backgroundColor = .systemBackground
    }

    /// Puts the launch storyboard's view over the web view, so that nothing
    /// changes until the page has loaded and drawn. Call with the view loaded.
    func coverUntilLoaded() {
        guard let webView, launchCover == nil,
              let cover = UIStoryboard(name: "LaunchScreen", bundle: nil)
                  .instantiateInitialViewController()?.view
        else {
            appAppearance.setUncovered()
            return
        }
        cover.translatesAutoresizingMaskIntoConstraints = false
        webView.addSubview(cover)
        NSLayoutConstraint.activate([
            cover.topAnchor.constraint(equalTo: webView.topAnchor),
            cover.bottomAnchor.constraint(equalTo: webView.bottomAnchor),
            cover.leadingAnchor.constraint(equalTo: webView.leadingAnchor),
            cover.trailingAnchor.constraint(equalTo: webView.trailingAnchor),
        ])
        launchCover = cover

        let uncover = { [weak self] in
            guard let self, let cover = self.launchCover else { return }
            self.launchCover = nil
            self.loading = nil
            cover.removeFromSuperview()
            self.appAppearance.setUncovered()
        }
        // Capacitor owns the navigation delegate, so the web view is watched.
        loading = webView.observe(\.isLoading, options: [.new]) { webView, change in
            guard change.newValue == false else { return }
            // Loaded is not yet drawn: the mark would blink. The page answers
            // once it has drawn two frames.
            webView.callAsyncJavaScript(
                "await new Promise((drawn) => requestAnimationFrame(() => requestAnimationFrame(drawn)))",
                in: nil, in: .defaultClient
            ) { _ in
                DispatchQueue.main.asyncAfter(deadline: .now() + Self.drawTime, execute: uncover)
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + Self.launchLimit, execute: uncover)
    }

    // There is no window yet while the bridge loads; apply again once there is.
    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        applyAppearance()
    }

    private func applyAppearance() {
        overrideUserInterfaceStyle = appearance
        viewIfLoaded?.window?.overrideUserInterfaceStyle = appearance
    }
}

/// The app theme, not the device one, decides the keyboard, scroll-edge
/// effect and safe areas (mobile spec §8.8). `system` clears the override.
@objc(AppAppearancePlugin)
class AppAppearancePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "AppAppearancePlugin"
    let jsName = "AppAppearance"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "setStyle", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "whenUncovered", returnType: CAPPluginReturnPromise)
    ]

    private var waiting: [CAPPluginCall] = []
    private var uncovered = false

    /// The launch cover is gone. On the main thread.
    func setUncovered() {
        uncovered = true
        waiting.forEach { $0.resolve() }
        waiting = []
    }

    /// Answers once nothing native covers the page.
    @objc func whenUncovered(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.uncovered {
                call.resolve()
            } else {
                self.waiting.append(call)
            }
        }
    }

    @objc func setStyle(_ call: CAPPluginCall) {
        let style: UIUserInterfaceStyle
        switch call.getString("style") {
        case "light": style = .light
        case "dark": style = .dark
        case "system": style = .unspecified
        default:
            call.reject("Unknown appearance style")
            return
        }
        DispatchQueue.main.async {
            guard let controller = self.bridge?.viewController as? AppBridgeViewController else {
                call.reject("No app view controller")
                return
            }
            controller.appearance = style
            controller.pageTookOver()
            call.resolve()
        }
    }
}
