import ExpoModulesCore
import WatchConnectivity

// Receives breath logs pressed in the AvirLog watch app.
//
// The session is activated from an app-delegate subscriber rather than from JS
// because iOS launches the app in the BACKGROUND to deliver a queued log from
// the watch, and the log must be stored even if the JS never finishes loading.
//
// Storing a log, clearing the answered reminder and re-booking the reminder
// batch all live in the app target's shared Swift (targets/widget/_shared/
// SharedLogging.swift), which a pod cannot import — so the log is handed over
// by name through the Objective-C runtime. If that class is missing (a build
// without the widget target) the log is dropped, and NSLog says so.

public class WatchBridgeModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WatchBridge")

    // Whether an Apple Watch with the AvirLog watch app is paired.
    Function("isWatchAppInstalled") { () -> Bool in
      guard WCSession.isSupported() else { return false }
      return WCSession.default.isPaired && WCSession.default.isWatchAppInstalled
    }

    // The reminder cadence and how the watch reminder should feel. Application
    // context keeps only the latest value and delivers it when the watch app
    // next runs, which is exactly what a setting needs.
    Function("setContext") { (context: [String: Any]) in
      WatchBridgeAppDelegate.send(context)
    }
  }
}

public class WatchBridgeAppDelegate: ExpoAppDelegateSubscriber, WCSessionDelegate {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    if WCSession.isSupported() {
      WCSession.default.delegate = self
      WCSession.default.activate()
    }
    return true
  }

  // A context set before the session finished activating.
  private static var waiting: [String: Any]?

  static func send(_ context: [String: Any]) {
    guard WCSession.isSupported() else { return }
    guard WCSession.default.activationState == .activated else {
      waiting = context
      return
    }
    do {
      try WCSession.default.updateApplicationContext(context)
    } catch {
      NSLog("[AvirLog] watch settings not sent: \(error.localizedDescription)")
    }
  }

  public func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    if let error { NSLog("[AvirLog] watch session did not activate: \(error.localizedDescription)") }
    if state == .activated, let context = Self.waiting {
      Self.waiting = nil
      Self.send(context)
    }
  }

  public func sessionDidBecomeInactive(_ session: WCSession) {}

  // Fired when the user switches to another watch: reconnect to the new one.
  public func sessionDidDeactivate(_ session: WCSession) {
    WCSession.default.activate()
  }

  public func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    guard userInfo["kind"] as? String == "log" else { return }
    let selector = NSSelectorFromString("logged:")
    guard let hook = NSClassFromString("AvirLogWatchHook") as? NSObject.Type, hook.responds(to: selector) else {
      NSLog("[AvirLog] watch log dropped — shared logging code is not in this build")
      return
    }
    hook.perform(selector, with: userInfo as NSDictionary)
  }
}
