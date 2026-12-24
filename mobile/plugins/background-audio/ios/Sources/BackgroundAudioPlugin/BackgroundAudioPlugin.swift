import Foundation
import AVFoundation
import Capacitor
import UIKit
import WebKit

/// Opt-in background audio for Xem (mobile spec §8.8). iOS keeps the
/// WKWebView's audio playing in the background only while the app's
/// AVAudioSession is active with the `.playback` category and Info.plist
/// declares `UIBackgroundModes: audio` (the app plist carries that key).
/// JS calls `start` only while Xem is playing with the setting on, and
/// `stop` on pause/end/mode change/leaving the Player/unmount. The
/// previous category is restored on stop so the default silent-switch
/// behaviour remains for everything else (lookup TTS, OS speech).
///
/// Over a video change with no sound, `hold` asks for background time.
/// `setDeadline` keeps **Hẹn giờ tắt** on the app's clock: it rings
/// `deadline`, and unanswered and out of sight it pauses the page's media.
@objc(BackgroundAudioPlugin)
public class BackgroundAudioPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BackgroundAudioPlugin"
    public let jsName = "BackgroundAudio"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestNotificationPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "hold", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setDeadline", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearDeadline", returnType: CAPPluginReturnPromise)
    ]

    private var active = false
    private var savedCategory: AVAudioSession.Category?
    private var savedMode: AVAudioSession.Mode?
    private var savedOptions: AVAudioSession.CategoryOptions?
    private var holdTask: UIBackgroundTaskIdentifier = .invalid
    private var deadline: DispatchWorkItem?
    /// The page waits 15 s at most for a sentence's end.
    private static let deadlineGrace: TimeInterval = 20

    private func endHold() {
        guard holdTask != .invalid else { return }
        UIApplication.shared.endBackgroundTask(holdTask)
        holdTask = .invalid
    }

    private func cancelDeadline() {
        deadline?.cancel()
        deadline = nil
    }

    /// Wall-clock time: it does not stand still while the device sleeps.
    private func schedule(after seconds: TimeInterval, _ run: @escaping () -> Void) {
        let item = DispatchWorkItem(block: run)
        deadline = item
        DispatchQueue.main.asyncAfter(wallDeadline: .now() + seconds, execute: item)
    }

    private func stopUnseen() {
        guard UIApplication.shared.applicationState != .active else { return }
        bridge?.webView?.pauseAllMediaPlayback(completionHandler: nil)
        restoreSession(AVAudioSession.sharedInstance())
        endHold()
    }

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

    @objc func hold(_ call: CAPPluginCall) {
        let on = call.getBool("on") ?? false
        DispatchQueue.main.async {
            if !on {
                self.endHold()
            } else if self.holdTask == .invalid {
                self.holdTask = UIApplication.shared.beginBackgroundTask(
                    withName: "riffecho.next-video"
                ) { [weak self] in self?.endHold() }
            }
            call.resolve()
        }
    }

    @objc func setDeadline(_ call: CAPPluginCall) {
        guard let at = call.getDouble("at") else {
            call.reject("at is required")
            return
        }
        DispatchQueue.main.async {
            self.cancelDeadline()
            let wait = max(0, at / 1000 - Date().timeIntervalSince1970)
            self.schedule(after: wait) { [weak self] in
                guard let self else { return }
                self.notifyListeners("deadline", data: [:])
                self.schedule(after: Self.deadlineGrace) { [weak self] in
                    self?.stopUnseen()
                }
            }
            call.resolve()
        }
    }

    @objc func clearDeadline(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.cancelDeadline()
            call.resolve()
        }
    }

    /// iOS background audio needs no runtime notification permission.
    @objc func requestNotificationPermission(_ call: CAPPluginCall) {
        call.resolve(["granted": true])
    }
}
