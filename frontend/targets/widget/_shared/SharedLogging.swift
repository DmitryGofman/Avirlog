import Foundation
import UserNotifications
import WidgetKit
import ActivityKit
import AppIntents

// Code shared by the app and the widget extension. Linked into BOTH targets by
// @bacons/apple-targets (re-run `expo prebuild` after adding or renaming files here).
// The app deployment target is lower than the widget's, so mind availability.

// Shared App Group container. Keep this identifier in sync with
// app.config.js, expo-target.config.js, and modules/app-group-storage.
let APP_GROUP = "group.com.avirlog.app"

// How many upcoming reminders are booked at once. Keep in sync with
// REMINDER_BATCH in src/lib/notifications.ts.
let REMINDER_BATCH = 48

// ActivityKit ends a Live Activity after 8 hours at most. Keep in sync with
// LIVE_WINDOW_SECONDS in src/lib/notifications.ts.
let LIVE_WINDOW_SECONDS: Double = 8 * 3600

// MARK: - Shared store

enum SharedStore {
  static var defaults: UserDefaults? { UserDefaults(suiteName: APP_GROUP) }

  static var nextDueAt: Date? {
    guard let t = defaults?.double(forKey: "nextDueAt"), t > 0 else { return nil }
    return Date(timeIntervalSince1970: t)
  }

  static var intervalSeconds: Double {
    let v = defaults?.double(forKey: "intervalSeconds") ?? 0
    return v > 0 ? v : 600
  }

  // Mirrors the app's Advanced-logging setting: when on, the widget + Live
  // Activity offer preset-blend buttons instead of Left/Right/Both.
  static var advanced: Bool { (defaults?.double(forKey: "advanced") ?? 0) > 0.5 }

  // Mirrors "Buzz on widget taps". Default ON when the key was never written.
  // (`double(forKey:)` returns 0 for a missing key, so test presence first.)
  static var tapFeedback: Bool {
    guard defaults?.object(forKey: "tapFeedback") != nil else { return true }
    return (defaults?.double(forKey: "tapFeedback") ?? 1) > 0.5
  }

  // Mirrors the reminder style: true for "Both" and "Live Activity", whose
  // countdown card stays up between reminders. Missing (app not opened since
  // the update) reads as false, which keeps the old close-after-a-log behaviour.
  static var keepCard: Bool { (defaults?.double(forKey: "keepCard") ?? 0) > 0.5 }

  // How long before a reminder the countdown card appears, in seconds (Settings
  // → Reminders → Show the card). Missing reads as five minutes.
  static var liveLead: Double {
    guard defaults?.object(forKey: "liveLead") != nil else { return 300 }
    return max(0, defaults?.double(forKey: "liveLead") ?? 300)
  }

  private static func appendPending(_ entry: [String: Any]) {
    guard let d = defaults else { return }
    var arr: [[String: Any]] = []
    if let raw = d.string(forKey: "pendingLogs"),
       let data = raw.data(using: .utf8),
       let parsed = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
      arr = parsed
    }
    arr.append(entry)
    if let out = try? JSONSerialization.data(withJSONObject: arr),
       let s = String(data: out, encoding: .utf8) {
      d.set(s, forKey: "pendingLogs")
    }
  }

  static func appendPendingLog(_ state: String) {
    appendPending(["state": state, "at": Date().timeIntervalSince1970])
  }

  // A log pressed on the watch: it carries its own time and id, because it may
  // reach the phone long after it was made. Returns false for a repeat of one
  // already queued (Watch Connectivity may deliver a transfer more than once).
  static func appendPendingWatchLog(_ state: String, at: Double, id: String) -> Bool {
    if let raw = defaults?.string(forKey: "pendingLogs"), raw.contains("\"\(id)\"") { return false }
    appendPending(["state": state, "at": at, "id": id])
    return true
  }

  // A preset-blend tap: `right` is the right-nostril %, `state` its dominant side.
  static func appendPendingBlend(_ state: String, _ right: Int) {
    appendPending(["state": state, "blend": right, "at": Date().timeIntervalSince1970])
  }

  // (How long the widget shows it: LOGGED_SHOW_SECONDS, below.)
  // Timestamp of the most recent widget tap, so the next render can show a
  // short "LOGGED" confirmation — widget buttons give no press animation of
  // their own, so without this a tap looked like nothing happened.
  static var lastLogAt: Date? {
    guard let t = defaults?.double(forKey: "lastLogAt"), t > 0 else { return nil }
    return Date(timeIntervalSince1970: t)
  }
  static func markLogged() {
    defaults?.set(Date().timeIntervalSince1970, forKey: "lastLogAt")
  }
  static func justLogged(within seconds: Double = LOGGED_SHOW_SECONDS) -> Bool {
    guard let t = lastLogAt else { return false }
    return Date().timeIntervalSince(t) < seconds
  }

  // Reminder settings mirrored from the app (setWidgetReminderConfig in
  // src/lib/widgetBridge.ts).
  static var remindersEnabled: Bool { (defaults?.double(forKey: "remindersEnabled") ?? 0) > 0.5 }
  static var bookNotifications: Bool { (defaults?.double(forKey: "bookNotifications") ?? 1) > 0.5 }
  static var reminderSound: Bool { (defaults?.double(forKey: "reminderSound") ?? 1) > 0.5 }
  static var quietEnabled: Bool { (defaults?.double(forKey: "quietEnabled") ?? 0) > 0.5 }
  static var quietStart: Int { Int(defaults?.double(forKey: "quietStart") ?? 0) }
  static var quietEnd: Int { Int(defaults?.double(forKey: "quietEnd") ?? 0) }
  // When the next reminder will really fire. `nextDueAt` is only the FIRST slot
  // of the batch: once that passes unanswered the later slots still fire, so
  // read the soonest one still booked (its time is in the request id).
  static func nextReminderDate() async -> Date? {
    if let due = nextDueAt, due > Date() { return due }
    let pending = await UNUserNotificationCenter.current().pendingNotificationRequests()
    let now = Date().timeIntervalSince1970
    let times = pending.compactMap { r -> Double? in
      guard r.identifier.hasPrefix("breath-"),
            let t = Double(r.identifier.dropFirst("breath-".count)), t > now else { return nil }
      return t
    }
    return times.min().map { Date(timeIntervalSince1970: $0) }
  }

  // A log was made on the widget or the Live Activity: restart the reminder
  // cadence from now, exactly as the app does after a log.
  //
  // This used to remove every pending reminder and book nothing in its place,
  // so each widget / Live Activity log silently switched reminders off until
  // the app was next opened.
  static func rebookReminders(from start: Date = Date()) async {
    let center = UNUserNotificationCenter.current()
    // The app mirrors its reminder settings here on every launch. Until it has
    // done so once (an update installed but the app not yet opened), we do not
    // know whether reminders are on — so leave whatever is booked alone rather
    // than wiping it, which is the failure this function exists to prevent.
    guard defaults?.object(forKey: "remindersEnabled") != nil else { return }
    center.removeAllPendingNotificationRequests()
    guard remindersEnabled else { return }
    // `start` is when the log was made. A watch log can arrive late, so drop
    // any slot that has already passed rather than firing it at once.
    let slots = reminderSlots(from: start, count: bookNotifications ? REMINDER_BATCH : 1)
      .filter { $0.timeIntervalSinceNow > 1 }
    if let first = slots.first {
      defaults?.set(first.timeIntervalSince1970, forKey: "nextDueAt")
    }
    guard bookNotifications else { return }
    let content = UNMutableNotificationContent()
    content.title = "Breath check"
    content.body = advanced
      ? "How open is each nostril? Hold to log a blend"
      : "Which nostril is active? Hold to log · Left / Both / Right"
    content.categoryIdentifier = advanced ? "breath-blend" : "breath-log"
    if reminderSound { content.sound = .default }
    // Order doesn't matter to iOS, so add them concurrently.
    let failures = await withTaskGroup(of: Bool.self) { group -> Int in
      for at in slots {
        group.addTask {
          let trigger = UNTimeIntervalNotificationTrigger(
            timeInterval: max(1, at.timeIntervalSinceNow), repeats: false)
          let id = "breath-\(Int(at.timeIntervalSince1970.rounded()))"
          do {
            try await center.add(UNNotificationRequest(identifier: id, content: content, trigger: trigger))
            return true
          } catch {
            NSLog("[AvirLog] could not book reminder \(id): \(error.localizedDescription)")
            return false
          }
        }
      }
      var failed = 0
      for await ok in group where !ok { failed += 1 }
      return failed
    }
    if failures > 0 {
      NSLog("[AvirLog] re-booked %d of %d reminders", slots.count - failures, slots.count)
    }
  }

  // Keep in sync with reminderSlots() in src/lib/reminderSlots.ts (tested by tests/reminderSlots.test.ts).
  static func reminderSlots(from start: Date, count: Int) -> [Date] {
    let step = max(5, intervalSeconds)
    var out: [Date] = []
    var t = start
    for _ in 0..<count {
      var next = t.addingTimeInterval(step)
      if quietEnabled && inQuiet(next) { next = quietEndAfter(next) }
      t = next
      out.append(next)
    }
    return out
  }

  private static func minutesOfDay(_ d: Date) -> Int {
    let c = Calendar.current.dateComponents([.hour, .minute], from: d)
    return (c.hour ?? 0) * 60 + (c.minute ?? 0)
  }

  private static func inQuiet(_ d: Date) -> Bool {
    let m = minutesOfDay(d), s = quietStart, e = quietEnd
    if s == e { return false }
    return s < e ? (m >= s && m < e) : (m >= s || m < e)
  }

  private static func quietEndAfter(_ d: Date) -> Date {
    var end = Calendar.current.date(
      bySettingHour: quietEnd / 60, minute: quietEnd % 60, second: 0, of: d) ?? d
    if end <= d { end = Calendar.current.date(byAdding: .day, value: 1, to: end) ?? end }
    return end
  }

  static func isDueNow() -> Bool {
    guard let due = nextDueAt else { return false }
    return Date() >= due
  }

  // The last 7 days of logs, for the widget's "Last · Left · 9:41" line,
  // today's counts and beads. The app mirrors its own logs under "recentLogs"
  // (refreshWidgetSummary in src/lib/widgetBridge.ts); logs made on the widget
  // that the app has not imported yet are still in "pendingLogs", so both count.
  static func recentLogs() -> [LogPoint] {
    func parse(_ key: String) -> [LogPoint] {
      guard let raw = defaults?.string(forKey: key),
            let data = raw.data(using: .utf8),
            let arr = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]]
      else { return [] }
      return arr.compactMap { d in
        guard let s = d["state"] as? String, let t = (d["at"] as? NSNumber)?.doubleValue else { return nil }
        return LogPoint(state: s, at: Date(timeIntervalSince1970: t))
      }
    }
    return (parse("recentLogs") + parse("pendingLogs")).sorted { $0.at < $1.at }
  }
}

// One log, as the widget needs it.
struct LogPoint: Hashable {
  let state: String  // "left" | "right" | "both"
  let at: Date
}

// Taps within a minute of each other are one reading: the last one counts. The
// minute runs from the first tap. Same rule as `settle` in the app
// (src/lib/insightsStats.ts); every tap is still saved.
func settledLogs(_ logs: [LogPoint]) -> [LogPoint] {
  var out: [LogPoint] = []
  var first = Date.distantPast
  for l in logs {
    if !out.isEmpty && l.at.timeIntervalSince(first) < 60 {
      out[out.count - 1] = l
    } else {
      first = l.at
      out.append(l)
    }
  }
  return out
}

// What the widget shows about the record at a given moment.
struct BreathSummary {
  let last: LogPoint?
  let today: [LogPoint]

  init(_ logs: [LogPoint], at now: Date) {
    let past = logs.filter { $0.at <= now }
    last = past.last
    today = settledLogs(past.filter { Calendar.current.isDate($0.at, inSameDayAs: now) })
  }

  func count(_ state: String) -> Int { today.filter { $0.state == state }.count }
}

// True inside the widget extension (an .appex), false in the app. ActivityKit
// shows the extension no Live Activities and refuses to start one there.
let runsInExtension = Bundle.main.bundlePath.hasSuffix(".appex")

// Everything that follows a log made on the widget or the Live Activity.
//
// Order matters for how the tap FEELS: repaint the tile and buzz first, and do
// the reminder bookkeeping alongside rather than before. Booking the batch used
// to sit ahead of the repaint, so the tile changed — and the phone buzzed —
// only after every reminder was re-booked.
@available(iOS 16.2, *)
func completeLog(label: String, at: Date = Date()) async {
  // The reminder that asked is answered; take it down.
  UNUserNotificationCenter.current().removeAllDeliveredNotifications()
  // Restart the cadence from now, concurrently with the feedback below.
  async let rebooked: Void = SharedStore.rebookReminders(from: at)
  // Repaint to LOGGED ✓ first, then buzz — so the tile has already changed by
  // the time you feel the tap land.
  WidgetCenter.shared.reloadAllTimelines()
  await postTapConfirmation(label)
  // From the Home Screen / Lock Screen widget the card is out of reach (see
  // runsInExtension), so finish as soon as the reminders are booked: iOS
  // ignores taps on the widget until this returns. The app rolls the card
  // over the next time it opens.
  if runsInExtension {
    await rebooked
    WidgetCenter.shared.reloadAllTimelines()
    Task.detached {
      try? await Task.sleep(nanoseconds: 900_000_000)
      clearTapConfirmation()
    }
    return
  }
  await showLoggedOnActivities()
  // The batch must be fully booked before this process may be suspended, and
  // the tile needs one more repaint to pick up the new due time.
  await rebooked
  // Then either roll the card over to the next countdown, or close it.
  //
  // Closing it used to be the only option, and with "Live Activity" or "Both"
  // chosen that left you with no card until you next opened the app: iOS lets
  // an app start a Live Activity in the background only from a
  // LiveActivityIntent like this one, so this is the one moment it can come
  // back on its own.
  if SharedStore.remindersEnabled && SharedStore.keepCard {
    await openBreathWindow()
  } else {
    await endAllActivities()
  }
  WidgetCenter.shared.reloadAllTimelines()
  // Take the "Logged" banner down a moment later WITHOUT holding the intent
  // open for it. iOS treats the widget as busy, and ignores taps on it (the
  // buttons and the tap that opens the app alike), until perform() returns, so
  // every extra second here was a second the widget did nothing when pressed.
  // If iOS suspends the process first, the next log clears it instead (see the
  // removeAllDeliveredNotifications above).
  Task.detached {
    try? await Task.sleep(nanoseconds: 900_000_000)
    clearTapConfirmation()
  }
}

// MARK: - Watch

// Entry point for modules/watch-bridge, which cannot import this file (it is a
// pod; this is app-target code) and so looks the class up by name. Keep the
// Objective-C name and the `logged:` selector in step with WatchBridgeModule.swift.
@objc(AvirLogWatchHook)
final class AvirLogWatchHook: NSObject {
  @objc static func logged(_ info: NSDictionary) {
    guard let state = info["state"] as? String, ["left", "right", "both"].contains(state) else { return }
    let at = info["at"] as? Double ?? Date().timeIntervalSince1970
    let id = info["id"] as? String ?? "watch_\(Int(at * 1000))"
    guard SharedStore.appendPendingWatchLog(state, at: at, id: id) else { return }
    SharedStore.markLogged()
    if #available(iOS 16.2, *) {
      // The watch restarts its own cadence from `at`; using the same moment
      // here gives both devices the same reminder ids.
      Task { await completeLog(label: logLabel(state: state), at: Date(timeIntervalSince1970: at)) }
    }
  }
}

// MARK: - Tap feedback

// Physical feedback for a widget / Live Activity tap.
//
// There is no haptic API available here: these buttons run their App Intent in
// the widget EXTENSION process, and UIFeedbackGenerator only fires for an app
// that is foreground-active. The one thing an extension CAN do that reaches the
// Taptic Engine is post a local notification — iOS plays the alert sound and
// its haptic on delivery.
//
// So: post a confirmation with a sound, wait long enough for the buzz to land,
// then remove it again by identifier. You feel the tap and see a brief banner,
// and Notification Centre isn't left with a row per log.
let TAP_FEEDBACK_ID = "avirlog.tap.confirm"

func postTapConfirmation(_ label: String) async {
  guard SharedStore.tapFeedback else { return }
  let content = UNMutableNotificationContent()
  // Sound only, no title or body: iOS plays the alert tone and its haptic but
  // has nothing to show, so no "Logged" banner drops down. The card and the
  // widget tile already say Logged.
  content.sound = .default
  let request = UNNotificationRequest(identifier: TAP_FEEDBACK_ID, content: content, trigger: nil)
  try? await UNUserNotificationCenter.current().add(request)
}

func clearTapConfirmation() {
  UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [TAP_FEEDBACK_ID])
}

// Human-readable name for what was logged, for the confirmation above.
func logLabel(state: String, right: Int? = nil) -> String {
  let side = state == "left" ? "Left" : (state == "right" ? "Right" : "Both")
  guard let r = right else { return side }
  if r == 50 { return "Both · 50 · 50" }
  return r < 50 ? "Left \(100 - r)%" : "Right \(r)%"
}

// Show "LOGGED" on the Live Activity so the tap visibly registers, before it
// is closed or rolled over to the next countdown.
@available(iOS 16.2, *)
func showLoggedOnActivities() async {
  let running = Activity<BreathActivityAttributes>.activities
  guard !running.isEmpty else { return }
  for activity in running {
    let done = BreathActivityAttributes.ContentState(endsAt: Date(), logged: true)
    await activity.update(ActivityContent(state: done, staleDate: nil))
  }
  try? await Task.sleep(nanoseconds: 900_000_000)
}

@available(iOS 16.2, *)
func endAllActivities() async {
  for activity in Activity<BreathActivityAttributes>.activities {
    await activity.end(nil, dismissalPolicy: .immediate)
  }
}

// Close the card and book the next one. The next card counts down to the next
// reminder and appears `liveLead` seconds before it: iOS 26 can start a Live
// Activity at a set time, by itself, even with the app closed. So a log closes
// the card and it comes back when the next check is near, not straight away.
//
// `now: true` opens it immediately (the "Breath check" control).
// Before iOS 26 there is no way to start a card later, so it opens at once and
// counts down the whole interval, as it used to.
//
// Works from the app's process — the app itself, or a LiveActivityIntent even
// while the app is in the background. In the widget extension iOS refuses the
// request, which is logged and otherwise harmless.
@available(iOS 16.2, *)
func openBreathWindow(now: Bool = false) async {
  guard ActivityAuthorizationInfo().areActivitiesEnabled else {
    NSLog("[AvirLog] breath check not opened — Live Activities are off for this app in iOS Settings")
    return
  }
  await endAllActivities()
  var seconds = SharedStore.intervalSeconds
  if let due = SharedStore.nextDueAt, due.timeIntervalSinceNow >= 60 {
    seconds = due.timeIntervalSinceNow
  }
  // Same bounds as the app: at least 30 s, at most 8 h (ActivityKit's limit).
  let ends = Date().addingTimeInterval(min(LIVE_WINDOW_SECONDS, max(30, seconds)))
  let attributes = BreathActivityAttributes(title: "Breath check")
  let start = ends.addingTimeInterval(-SharedStore.liveLead)
  var booking = false
  if #available(iOS 26.0, *) { booking = !now && start.timeIntervalSinceNow > 15 }
  // iOS starts a booked card late, and never shows one that has expired by
  // then. See startWindow in modules/live-activity/ios/LiveActivityModule.swift.
  let whenDue = booking && SharedStore.liveLead < 60
  let state = BreathActivityAttributes.ContentState(endsAt: whenDue ? Date() : ends, logged: false)
  let content = ActivityContent(state: state, staleDate: whenDue ? nil : max(ends, start.addingTimeInterval(120)))
  do {
    if booking, #available(iOS 26.0, *) {
      _ = try Activity.request(
        attributes: attributes,
        content: content,
        pushType: nil,
        style: .standard,
        alertConfiguration: AlertConfiguration(
          title: "Breath check",
          body: "Which nostril is active?",
          sound: .default
        ),
        start: start
      )
    } else {
      _ = try Activity.request(attributes: attributes, content: content, pushType: nil)
    }
  } catch {
    NSLog("[AvirLog] breath check could not open: \(error.localizedDescription)")
  }
}

// How long the widget shows its "Logged ✓" look after a tap.
let LOGGED_SHOW_SECONDS: TimeInterval = 8

// MARK: - Live Activity

// Attributes shared with the app's LiveActivityModule. ActivityKit matches the
// app's Activity<BreathActivityAttributes> to this widget by TYPE, so this
// struct must stay byte-for-byte identical to the one in
// modules/live-activity/ios/LiveActivityModule.swift (see LIVEACTIVITY.md).
@available(iOS 16.1, *)
struct BreathActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var endsAt: Date   // when this logging window closes
    var logged: Bool   // set true after a log, for a brief confirmation
  }
  var title: String
}


// MARK: - Live Activity buttons

// The buttons on the Live Activity run these, NOT the intents the home-screen
// widget uses. A LiveActivityIntent runs in the APP's process, which is the only
// place ActivityKit lets you see, update and end the activity: the widget
// extension process reports zero live activities, so the old intents could never
// show LOGGED or close the card, and it sat on the Lock Screen with live buttons
// until the app was next opened.
//
// Because the app runs them, this file is linked into both the app and the
// widget target (targets/widget/_shared).
@available(iOS 17.0, *)
struct LogBreathLiveIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Log breath"
  static var authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed
  static var openAppWhenRun: Bool = false

  @Parameter(title: "State")
  var state: String

  init() {}
  init(state: String) { self.state = state }

  func perform() async throws -> some IntentResult {
    SharedStore.appendPendingLog(state)
    SharedStore.markLogged()
    await completeLog(label: logLabel(state: state))
    return .result()
  }
}

// Opens the breath-check Live Activity on demand (the "Breath check" control in
// Control Center / on the Lock Screen). It counts down to the next booked
// reminder, or one interval from now when none is booked. A LiveActivityIntent
// for the same reason as above: only the app's process may start an activity,
// and it may do so from this intent even while the app is in the background.
@available(iOS 17.0, *)
struct StartBreathWindowIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Open breath check"
  static var description = IntentDescription("Shows the Left / Both / Right logging card on the Lock Screen and in the Dynamic Island.")
  static var authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed
  static var openAppWhenRun: Bool = false

  init() {}

  func perform() async throws -> some IntentResult {
    await openBreathWindow(now: true)
    return .result()
  }
}

@available(iOS 17.0, *)
struct LogBlendLiveIntent: LiveActivityIntent {
  static var title: LocalizedStringResource = "Log breath blend"
  static var authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed
  static var openAppWhenRun: Bool = false

  @Parameter(title: "Right percent")
  var right: Int

  init() {}
  init(right: Int) { self.right = right }

  func perform() async throws -> some IntentResult {
    let state = right >= 55 ? "right" : (right <= 45 ? "left" : "both")
    SharedStore.appendPendingBlend(state, right)
    SharedStore.markLogged()
    await completeLog(label: logLabel(state: state, right: right))
    return .result()
  }
}
