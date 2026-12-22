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

private let testTitle = "Breath check (test)"
private let cardErrorKey = "avirlog.card.error"

@available(iOS 16.2, *)
private func isTest(_ activity: Activity<BreathActivityAttributes>) -> Bool { activity.attributes.title == testTitle }

@available(iOS 16.2, *)
private func endTestCards() {
  for activity in Activity<BreathActivityAttributes>.activities where isTest(activity) {
    Task { await activity.end(nil, dismissalPolicy: .immediate) }
  }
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

    // Whether a card is up or booked. See the note inside.
    Function("isRunning") { () -> Bool in
      // True while there is a card that still asks for a log: booked and
      // waiting, counting down, or showing "Due now". Has NO side effects.
      // This used to end every card whose time had passed, and it is called
      // whenever the app becomes active, so a due card was closed the moment
      // the app woke: unlocking, locking, returning from another app.
      if #available(iOS 16.2, *) {
        for activity in Activity<BreathActivityAttributes>.activities {
          switch activity.activityState {
          case .ended, .dismissed:
            continue
          default:
            if !activity.content.state.logged && !isTest(activity) { return true }
          }
        }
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
      let attributes = BreathActivityAttributes(title: "Breath check")
      let start = ends.addingTimeInterval(-max(0, leadSeconds))
      var booking = false
      if #available(iOS 26.0, *) { booking = start.timeIntervalSinceNow > 15 }
      // iOS starts a booked card late (up to 11 s in the simulator). A card whose
      // expiry has passed by then goes straight from pending to stale and is
      // never shown. So "When due" has no expiry and says "Due now" from the
      // start; with a lead, the expiry (which turns the countdown into "Due
      // now") stays well after the start. Keep in step with openBreathWindow
      // in targets/widget/_shared/SharedLogging.swift.
      let whenDue = booking && leadSeconds < 60
      let state = BreathActivityAttributes.ContentState(endsAt: whenDue ? Date() : ends, logged: false)
      let content = ActivityContent(state: state, staleDate: whenDue ? nil : max(ends, start.addingTimeInterval(120)))
      let old = Activity<BreathActivityAttributes>.activities
      var booked = false
      var freshId: String? = nil
      do {
        if booking, #available(iOS 26.0, *) {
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
        UserDefaults.standard.set(error.localizedDescription, forKey: cardErrorKey)
      }
      if booked { UserDefaults.standard.removeObject(forKey: cardErrorKey) }
      for activity in old where activity.id != freshId {
        Task { await activity.end(nil, dismissalPolicy: .immediate) }
      }
      return booked
    }

    // "Send a test" in Settings: a card on the Lock Screen now, beside the booked
    // one, which stays booked. Returns "" when it is up, or iOS's own reason.
    Function("showTest") { () -> String in
      guard #available(iOS 16.2, *) else { return "This iPhone needs iOS 16.2 or later." }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else {
        return "Live Activities are off for AvirLog in iOS Settings."
      }
      endTestCards()
      do {
        _ = try Activity.request(
          attributes: BreathActivityAttributes(title: testTitle),
          content: ActivityContent(state: BreathActivityAttributes.ContentState(endsAt: Date(), logged: false), staleDate: nil),
          pushType: nil
        )
        return ""
      } catch {
        return error.localizedDescription
      }
    }

    // Close the test card, once the app is open again.
    Function("endTest") {
      if #available(iOS 16.2, *) { endTestCards() }
    }

    // Why the last card could not be booked, or "".
    Function("lastError") { () -> String in
      UserDefaults.standard.string(forKey: cardErrorKey) ?? ""
    }

    // For the in-app reminder check: what the card is doing right now.
    // "off" (Live Activities disabled in iOS Settings), "none", "waiting"
    // (booked to start later), "counting" or "due".
    Function("status") { () -> String in
      guard #available(iOS 16.2, *) else { return "unsupported" }
      guard ActivityAuthorizationInfo().areActivitiesEnabled else { return "off" }
      var best = "none"
      for activity in Activity<BreathActivityAttributes>.activities where !isTest(activity) {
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
