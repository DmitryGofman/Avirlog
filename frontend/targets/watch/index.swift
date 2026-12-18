import SwiftUI
import UserNotifications
import WatchConnectivity
import WatchKit

// AvirLog on the wrist: one screen, three lenses — press the side that is open.
//
// Logging. The watch keeps no log data. A press is handed to the iPhone app
// over Watch Connectivity (queued by the system, so it arrives even if the
// phone is out of reach at that moment); the phone stores it with the time it
// was pressed.
//
// Reminders. The watch books its OWN notifications. A reminder mirrored from
// the iPhone only reaches the wrist while the phone is locked, which is not
// "a tap every 15 minutes". The phone sends the cadence (interval, sleep
// hours, the moment it last restarted) and how the reminder should feel; the
// watch computes the same slots the phone does and gives them the same ids
// ("breath-<epoch seconds>"), so a reminder the phone also mirrors is the
// same notification rather than a second one.
//
// The reminder itself is the lenses: press one on the notification and it is
// logged and dismissed, with nothing to read.

// The lens colours follow the colour theme chosen on the phone, which sends
// them with the reminder settings. Until it has, the watch uses the app's
// default theme (Frost and ember: ice-blue moon on the left, copper sun on the
// right — src/theme/theme.ts → papers.Prism).
final class WatchTheme: ObservableObject {
  static let shared = WatchTheme()
  private static let fallback = ["left": "#BFD6E6", "both": "#B89C8C", "right": "#B5652F"]

  @Published private var hex: [String: String]

  private init() {
    var h = WatchTheme.fallback
    for key in h.keys {
      if let saved = UserDefaults.standard.string(forKey: "theme_" + key), WatchTheme.rgb(saved) != nil {
        h[key] = saved
      }
    }
    hex = h
  }

  // Colours arrive as "#RRGGBB" under themeLeft / themeBoth / themeRight.
  func store(_ context: [String: Any]) {
    var next = hex
    for (key, field) in [("left", "themeLeft"), ("both", "themeBoth"), ("right", "themeRight")] {
      if let v = context[field] as? String, WatchTheme.rgb(v) != nil {
        next[key] = v
        UserDefaults.standard.set(v, forKey: "theme_" + key)
      }
    }
    if next != hex { DispatchQueue.main.async { self.hex = next } }
  }

  func color(_ state: String) -> Color {
    let c = WatchTheme.rgb(hex[state] ?? "") ?? (0.5, 0.5, 0.5)
    return Color(red: c.0, green: c.1, blue: c.2)
  }

  // Dark ink on a pale lens, cream on a deep one — the same rule as the phone.
  func label(_ state: String) -> Color {
    let c = WatchTheme.rgb(hex[state] ?? "") ?? (0.5, 0.5, 0.5)
    let luma = (0.299 * c.0 + 0.587 * c.1 + 0.114 * c.2) * 255
    return luma > 150
      ? Color(red: 0.106, green: 0.118, blue: 0.149)
      : Color(red: 1.0, green: 0.992, blue: 0.957)
  }

  private static func rgb(_ s: String) -> (Double, Double, Double)? {
    let h = s.hasPrefix("#") ? String(s.dropFirst()) : s
    guard h.count == 6, let v = UInt32(h, radix: 16) else { return nil }
    return (Double((v >> 16) & 0xFF) / 255, Double((v >> 8) & 0xFF) / 255, Double(v & 0xFF) / 255)
  }
}

// Category of the watch's own reminders. It has no action buttons — the
// lenses in the notification are the buttons.
let WATCH_CATEGORY = "breath-watch"
// How many reminders are booked ahead. watchOS keeps at most 64 pending.
let WATCH_BATCH = 48

// MARK: - Settings mirrored from the phone

enum WatchSettings {
  private static let d = UserDefaults.standard

  static func store(_ context: [String: Any]) {
    for key in ["enabled", "interval", "quietEnabled", "quietStart", "quietEnd", "from", "sound", "haptic", "buzzes"] {
      if let v = context[key] as? Double { d.set(v, forKey: key) }
      else if let v = context[key] as? Int { d.set(Double(v), forKey: key) }
    }
  }

  static var enabled: Bool { d.double(forKey: "enabled") > 0.5 }
  static var interval: Double { max(60, d.double(forKey: "interval")) }
  static var quietEnabled: Bool { d.double(forKey: "quietEnabled") > 0.5 }
  static var quietStart: Int { Int(d.double(forKey: "quietStart")) }
  static var quietEnd: Int { Int(d.double(forKey: "quietEnd")) }
  static var sound: Bool { d.double(forKey: "sound") > 0.5 }
  static var buzzes: Int { min(3, max(1, Int(d.double(forKey: "buzzes")))) }
  static var haptic: WKHapticType {
    switch Int(d.double(forKey: "haptic")) {
    case 0: return .click
    case 2: return .notification
    default: return .start
    }
  }

  // The cadence restarts from the later of: when the phone last restarted it,
  // and the last press made on this watch.
  static var cadenceStart: Date {
    Date(timeIntervalSince1970: max(d.double(forKey: "from"), d.double(forKey: "watchLogAt")))
  }
  static func markLogged(at: Date) { d.set(at.timeIntervalSince1970, forKey: "watchLogAt") }
}

// MARK: - Reminders

enum Reminders {
  // Same rule as reminderSlots() in src/lib/reminderSlots.ts and
  // SharedStore.reminderSlots in targets/widget/_shared/SharedLogging.swift:
  // each slot is one interval after the last; one that lands in the sleep
  // window moves to the moment the window ends.
  static func slots(from start: Date, count: Int) -> [Date] {
    var out: [Date] = []
    var t = start
    for _ in 0..<count {
      var next = t.addingTimeInterval(WatchSettings.interval)
      if WatchSettings.quietEnabled && inQuiet(next) { next = quietEndAfter(next) }
      t = next
      out.append(next)
    }
    return out
  }

  private static func inQuiet(_ d: Date) -> Bool {
    let c = Calendar.current.dateComponents([.hour, .minute], from: d)
    let m = (c.hour ?? 0) * 60 + (c.minute ?? 0), s = WatchSettings.quietStart, e = WatchSettings.quietEnd
    if s == e { return false }
    return s < e ? (m >= s && m < e) : (m >= s || m < e)
  }

  private static func quietEndAfter(_ d: Date) -> Date {
    let e = WatchSettings.quietEnd
    var end = Calendar.current.date(bySettingHour: e / 60, minute: e % 60, second: 0, of: d) ?? d
    if end <= d { end = Calendar.current.date(byAdding: .day, value: 1, to: end) ?? end }
    return end
  }

  // Replace whatever is booked with a fresh batch from the cadence start.
  static func rebook() async {
    let center = UNUserNotificationCenter.current()
    center.removeAllPendingNotificationRequests()
    guard WatchSettings.enabled else { return }
    let settings = await center.notificationSettings()
    guard settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional else {
      NSLog("[AvirLog] watch reminders not booked: notifications are not allowed (status %d)", settings.authorizationStatus.rawValue)
      return
    }

    let content = UNMutableNotificationContent()
    content.title = "Breath check"
    content.body = "Which side is open?"
    content.categoryIdentifier = WATCH_CATEGORY
    // The watch always taps the wrist for a notification (subject to its own
    // Sounds & Haptics settings); `sound` only adds the tone.
    if WatchSettings.sound { content.sound = .default }

    // Slots already in the past are skipped but still counted, so the series
    // stays in step with the phone's.
    let upcoming = slots(from: WatchSettings.cadenceStart, count: WATCH_BATCH * 4)
      .filter { $0.timeIntervalSinceNow > 1 }
      .prefix(WATCH_BATCH)
    for at in upcoming {
      let trigger = UNTimeIntervalNotificationTrigger(timeInterval: at.timeIntervalSinceNow, repeats: false)
      let id = "breath-\(Int(at.timeIntervalSince1970.rounded()))"
      do {
        try await center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
      } catch {
        NSLog("[AvirLog] watch reminder \(id) not booked: \(error.localizedDescription)")
      }
    }
    NSLog("[AvirLog] watch booked %d reminders, first in %.0f s", upcoming.count, upcoming.first?.timeIntervalSinceNow ?? -1)
  }

  // The reminder's own feel: the chosen tap, one to three times.
  static func buzz() {
    let type = WatchSettings.haptic
    for i in 0..<WatchSettings.buzzes {
      DispatchQueue.main.asyncAfter(deadline: .now() + Double(i) * 0.55) {
        WKInterfaceDevice.current().play(type)
      }
    }
  }
}

// MARK: - Link to the phone

final class PhoneLink: NSObject, WCSessionDelegate, UNUserNotificationCenterDelegate {
  static let shared = PhoneLink()
  // Presses made before the session finished activating.
  private var waiting: [[String: Any]] = []

  func start() {
    UNUserNotificationCenter.current().delegate = self
    UNUserNotificationCenter.current().setNotificationCategories([
      UNNotificationCategory(identifier: WATCH_CATEGORY, actions: [], intentIdentifiers: [])
    ])
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  // Asked once, the first time the watch app is opened.
  func askToNotify() {
    UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in
      Task { await Reminders.rebook() }
    }
  }

  func log(_ state: String) {
    let now = Date()
    let entry: [String: Any] = [
      "kind": "log",
      "state": state,
      "at": now.timeIntervalSince1970,
      // Lets the phone recognise a press it has already stored.
      "id": "watch_\(UUID().uuidString.lowercased())",
    ]
    if WCSession.default.activationState == .activated {
      WCSession.default.transferUserInfo(entry)
    } else {
      waiting.append(entry)
      start()
    }
    // The reminder is answered: take it down and restart the cadence from now.
    WatchSettings.markLogged(at: now)
    UNUserNotificationCenter.current().removeAllDeliveredNotifications()
    Task { await Reminders.rebook() }
  }

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    guard state == .activated else { return }
    // Settings the phone sent while the watch app was not running.
    apply(session.receivedApplicationContext)
    DispatchQueue.main.async {
      self.waiting.forEach { session.transferUserInfo($0) }
      self.waiting.removeAll()
    }
  }

  func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
    apply(applicationContext)
  }

  private func apply(_ context: [String: Any]) {
    guard !context.isEmpty else { return }
    WatchSettings.store(context)
    WatchTheme.shared.store(context)
    // A new cadence start from the phone means a log was made there.
    UNUserNotificationCenter.current().removeAllDeliveredNotifications()
    Task { await Reminders.rebook() }
  }

  // A reminder coming due while the watch app is already on screen: the lenses
  // are right there, so tap the wrist and show no banner over them.
  func userNotificationCenter(
    _ center: UNUserNotificationCenter, willPresent notification: UNNotification
  ) async -> UNNotificationPresentationOptions {
    Reminders.buzz()
    return []
  }
}

// MARK: - The lenses

// Two wide ellipses that overlap in the middle, as on the phone's Log screen.
struct PrismShape: View {
  @ObservedObject private var theme = WatchTheme.shared
  var body: some View {
    let (leftColor, bothColor, rightColor) = (theme.color("left"), theme.color("both"), theme.color("right"))
    Canvas { context, size in
      let rx = size.width * 0.625
      let left = Path(ellipseIn: CGRect(x: -rx, y: 0, width: rx * 2, height: size.height))
      let right = Path(ellipseIn: CGRect(x: size.width - rx, y: 0, width: rx * 2, height: size.height))
      context.fill(left, with: .color(leftColor))
      context.fill(right, with: .color(rightColor))
      var overlap = context
      overlap.clip(to: left)
      overlap.fill(right, with: .color(bothColor))
    }
    .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
  }
}

struct LogPad: View {
  // Called a moment after a press, once "Logged" has been seen.
  var onLogged: (() -> Void)? = nil
  @State private var logged: String?
  @ObservedObject private var theme = WatchTheme.shared

  var body: some View {
    GeometryReader { geo in
      ZStack {
        PrismShape()
        HStack(spacing: 0) {
          zone("Left", "left").frame(width: geo.size.width * 0.375)
          zone("Both", "both").frame(width: geo.size.width * 0.25)
          zone("Right", "right").frame(width: geo.size.width * 0.375)
        }
        if let logged {
          RoundedRectangle(cornerRadius: 22, style: .continuous).fill(.black.opacity(0.72))
          VStack(spacing: 4) {
            Image(systemName: "checkmark.circle.fill").font(.title2)
            Text("Logged · \(logged)").font(.system(.footnote, design: .rounded).weight(.semibold))
          }
          .foregroundStyle(.white)
          .transition(.opacity)
        }
      }
    }
    .animation(.easeOut(duration: 0.2), value: logged)
  }

  private func zone(_ label: String, _ state: String) -> some View {
    Button {
      guard logged == nil else { return }
      PhoneLink.shared.log(state)
      WKInterfaceDevice.current().play(.success)
      logged = label
      DispatchQueue.main.asyncAfter(deadline: .now() + (onLogged == nil ? 1.6 : 0.9)) {
        if let onLogged { onLogged() } else { logged = nil }
      }
    } label: {
      Text(label)
        .font(.system(size: label == "Both" ? 13 : 16, weight: .semibold, design: .rounded))
        .foregroundStyle(theme.label(state))
        .minimumScaleFactor(0.7)
        .lineLimit(1)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Log \(label)")
  }
}

struct ContentView: View {
  var body: some View {
    VStack(spacing: 6) {
      Text("Which side is open?")
        .font(.system(.footnote, design: .rounded))
        .foregroundStyle(.secondary)
      LogPad()
    }
    .padding(.horizontal, 4)
    .padding(.bottom, 4)
    .onAppear { PhoneLink.shared.askToNotify() }
  }
}

// MARK: - Reminder notification

// What the reminder shows on the wrist: just the lenses. Pressing one logs it
// and dismisses the notification.
struct ReminderView: View {
  var dismiss: () -> Void
  var body: some View {
    LogPad(onLogged: dismiss).frame(height: 120)
  }
}

final class ReminderController: WKUserNotificationHostingController<ReminderView> {
  // Lets the lenses be pressed inside the notification itself.
  override class var isInteractive: Bool { true }

  override var body: ReminderView {
    ReminderView(dismiss: { [weak self] in self?.performDismissAction() })
  }

  override func didReceive(_ notification: UNNotification) {
    Reminders.buzz()
  }
}

// MARK: - App

@main
struct AvirLogWatchApp: App {
  init() { PhoneLink.shared.start() }

  var body: some Scene {
    WindowGroup { ContentView() }
    WKNotificationScene(controller: ReminderController.self, category: WATCH_CATEGORY)
    // Reminders mirrored from the iPhone (BREATH_CATEGORY / BREATH_BLEND_CATEGORY
    // in src/lib/notifications.ts) get the same lenses.
    WKNotificationScene(controller: ReminderController.self, category: "breath-log")
    WKNotificationScene(controller: ReminderController.self, category: "breath-blend")
  }
}
