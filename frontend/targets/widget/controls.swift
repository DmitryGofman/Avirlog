import AppIntents
import SwiftUI
import WidgetKit

// MARK: - Controls (Control Center, Lock Screen corners, Action button)
//
// iOS 18 controls. Each is one button; add the ones you want from Control
// Center's "Add a Control" list (search "AvirLog"), or put them in the Lock
// Screen's bottom corners via Customize.
//
// The log buttons run LogBreathLiveIntent (in _shared), not the home-screen
// widget's LogBreathIntent: it runs in the app's process, so a log made here
// also closes an open breath-check Live Activity, exactly like its own buttons.
// Logs land in the App Group's pending list and the app imports them on open.

@available(iOS 18.0, *)
struct LogLeftControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.avirlog.app.control.left") {
      ControlWidgetButton(action: LogBreathLiveIntent(state: "left")) {
        Label("Left", systemImage: "moon.fill")
      }
    }
    .displayName("Log Left")
    .description("Log the left nostril (Ida) as open now.")
  }
}

@available(iOS 18.0, *)
struct LogBothControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.avirlog.app.control.both") {
      ControlWidgetButton(action: LogBreathLiveIntent(state: "both")) {
        Label("Both", systemImage: "circle.lefthalf.filled")
      }
    }
    .displayName("Log Both")
    .description("Log both nostrils (Sushumna) as open now.")
  }
}

@available(iOS 18.0, *)
struct LogRightControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.avirlog.app.control.right") {
      ControlWidgetButton(action: LogBreathLiveIntent(state: "right")) {
        Label("Right", systemImage: "sun.max.fill")
      }
    }
    .displayName("Log Right")
    .description("Log the right nostril (Pingala) as open now.")
  }
}

// Opens the Live Activity logging card, so its Left / Both / Right buttons are
// on the Lock Screen and in the Dynamic Island until you log.
@available(iOS 18.0, *)
struct BreathCheckControl: ControlWidget {
  var body: some ControlWidgetConfiguration {
    StaticControlConfiguration(kind: "com.avirlog.app.control.breathcheck") {
      ControlWidgetButton(action: StartBreathWindowIntent()) {
        Label("Breath check", systemImage: "wind")
      }
    }
    .displayName("Breath check")
    .description("Open the logging card on the Lock Screen and in the Dynamic Island.")
  }
}
