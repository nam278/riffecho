import Foundation
import AVFoundation
import Capacitor

/// Opt-in background audio for Xem (mobile spec §8.8). iOS keeps the
/// WKWebView's audio playing in the background only while the app's
/// AVAudioSession is active with the `.playback` category and Info.plist
/// declares `UIBackgroundModes: audio` (the app plist carries that key).
/// JS calls `start` only while Xem is playing with the setting on, and
/// `stop` on pause/end/mode change/leaving the Player/unmount. The
/// previous category is restored on stop so the default silent-switch
/// behaviour remains for everything else (lookup TTS, OS speech).
@objc(BackgroundAudioPlugin)
public class BackgroundAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BackgroundAudioPlugin"
    public let jsName = "BackgroundAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestNotificationPermission", returnType: CAPPluginReturnPromise)
    ]

    private var active = false
    private var savedCategory: AVAudioSession.Category?
    private var savedMode: AVAudioSession.Mode?
    private var savedOptions: AVAudioSession.CategoryOptions?

    private func restoreSession(_ session: AVAudioSession) {
        guard active else { return }
        try? session.setActive(false, options: [.notifyOthersOnDeactivation])
        if let category = savedCategory, let mode = savedMode, let options = savedOptions {
            try? session.setCategory(category, mode: mode, options: options)
        }
        savedCategory = nil
        savedMode = nil
        savedOptions = nil
        active = false
    }

    @objc func start(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let session = AVAudioSession.sharedInstance()
            do {
                if !self.active {
                    self.savedCategory = session.category
                    self.savedMode = session.mode
                    self.savedOptions = session.categoryOptions
                    try session.setCategory(.playback, mode: .default, options: [])
                    self.active = true
                }
                try session.setActive(true)
                call.resolve()
            } catch {
                self.restoreSession(session)
                call.reject("Could not activate background audio: \(error.localizedDescription)")
            }
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let session = AVAudioSession.sharedInstance()
            self.restoreSession(session)
            call.resolve()
        }
    }

    /// iOS background audio needs no runtime notification permission.
    @objc func requestNotificationPermission(_ call: CAPPluginCall) {
        call.resolve(["granted": true])
    }
}
