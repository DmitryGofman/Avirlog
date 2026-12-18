import ExpoModulesCore
import ActivityKit

// Starts / ends the breath-logging Live Activity from the JS app. Starting an
// activity must happen in the app process (not the widget extension), which is
// why this lives here; the widget extension only *renders* it.
//
// IMPORTANT: BreathActivityAttributes must be the SAME type ActivityKit sees on
// the widget side. Keep this struct byte-for-byte identical to the one in
// targets/widget/index.swift, and see LIVEACTIVITY.md for how the two targets
// share it. If the Live Activity starts but never shows your widget UI, this
// mismatch is the first thing to check.
struct BreathActivityAttributes: ActivityAttributes {
  public struct ContentState: Codable, Hashable {
    var endsAt: Date
    var logged: Bool
  }
  var title: String
}

public class LiveActivityModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LiveActivity")

    // Whether the device/user allows Live Activities right now.
    Function("isSupported") { () -> Bool in
      if #available(iOS 16.2, *) {
        return ActivityAuthorizationInfo().areActivitiesEnabled
      }
      return false
    }

    // Whether a logging window is open right now. The app checks this on
    // foreground so it can reopen one that failed to start in the background.
    //
    // A window whose countdown has run out does NOT count: it lingers on the
    // Lock Screen (iOS keeps an un-ended activity for hours), and counting it
    // as running stopped the app from ever opening a fresh one. It is ended
    // here so the caller starts a new window in its place.
    Function("isRunning") { () -> Bool in
      if #available(iOS 16.2, *) {
        var live = false
        for activity in Activity<BreathActivityAttributes>.activities {
          if activity.content.state.endsAt > Date() && !activity.content.state.logged {
            live = true
          } else {
            Task { await activity.end(nil, dismissalPolicy: .immediate) }
          }
        }
        return live
      }
      return false
    }

    // Book the next logging card. It counts down to a reminder `windowSeconds`
    // away and appears `leadSeconds` before it, replacing any card already up
    // or booked. iOS 26 starts it at that time by itself, even with the app
    // closed; before iOS 26 it can only open at once. Returns whether a card
    // is now up or booked.
    //
    // ActivityKit only allows Activity.request() while the app is in the
    // FOREGROUND (or from a LiveActivityIntent), and throws otherwise. Then
    // nothing is booked, the reason is logged, and the app books the card the
    // next time it is opened. The old card is closed either way: a log should
    // take the card down, not leave it counting.
    Function("startWindow") { (windowSeconds: Double, leadSeconds: Double) -> Bool in
      guard #available(iOS 16.2, *) else { return false }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else {
        NSLog("[LiveActivity] not started — Live Activities are off for this app in iOS Settings")
        return false
      }
      let ends = Date().addingTimeInterval(max(30, windowSeconds))
      let state = BreathActivityAttributes.ContentState(endsAt: ends, logged: false)
      let attributes = BreathActivityAttributes(title: "Breath check")
      let start = ends.addingTimeInterval(-max(0, leadSeconds))
      // The card must not expire at the moment it starts: with "When due" the
      // start IS the due time, and iOS then takes a booked card straight from
      // pending to stale without ever showing it. Keep the expiry after the start.
      let content = ActivityContent(state: state, staleDate: max(ends, start.addingTimeInterval(20)))
      let old = Activity<BreathActivityAttributes>.activities
      var booked = false
      var freshId: String? = nil
      do {
        if start.timeIntervalSinceNow > 15, #available(iOS 26.0, *) {
          freshId = try Activity.request(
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
          ).id
        } else {
          freshId = try Activity.request(attributes: attributes, content: content, pushType: nil).id
        }
        booked = true
      } catch {
        NSLog("[LiveActivity] start failed: \(error.localizedDescription)")
      }
      for activity in old where activity.id != freshId {
        Task { await activity.end(nil, dismissalPolicy: .immediate) }
      }
      return booked
    }

    // For the in-app reminder check: what the card is doing right now.
    // "off" (Live Activities disabled in iOS Settings), "none", "waiting"
    // (booked to start later), "counting" or "due".
    Function("status") { () -> String in
      guard #available(iOS 16.2, *) else { return "unsupported" }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return "off" }
      var best = "none"
      for activity in Activity<BreathActivityAttributes>.activities {
        switch activity.activityState {
        case .active, .stale:
          best = activity.content.state.endsAt > Date() ? "counting" : "due"
        case .ended, .dismissed:
          continue
        default:
          // .pending (iOS 26): booked, not yet started.
          if best == "none" { best = "waiting" }
        }
      }
      return best
    }

    // Close any open window immediately (e.g. right after a log).
    Function("endAll") {
      if #available(iOS 16.2, *) {
        for activity in Activity<BreathActivityAttributes>.activities {
          Task { await activity.end(nil, dismissalPolicy: .immediate) }
        }
      }
    }
  }
}
