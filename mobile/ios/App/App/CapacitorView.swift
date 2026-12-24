import SwiftUI
import UIKit
import Capacitor
#if targetEnvironment(simulator)
import WebKit
#endif

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        AppBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// The app's bridge controller: registers the app-local `AppAppearance`
/// plugin and keeps the chosen appearance on itself and its window.
class AppBridgeViewController: CAPBridgeViewController {
    var appearance: UIUserInterfaceStyle = .unspecified {
        didSet { applyAppearance() }
    }

    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppAppearancePlugin())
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
        CAPPluginMethod(name: "setStyle", returnType: CAPPluginReturnPromise)
    ]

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
            call.resolve()
        }
    }
}
