import SwiftUI
import UIKit
import Capacitor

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
