import ActivityKit
import SwiftUI
import UserNotifications

// Writes what the real app writes to the App Group, and shows what came back.
@main
struct Host: App {
  @State private var opened = "none"
  init() {
    let env = ProcessInfo.processInfo.environment
    guard let d = SharedStore.defaults else { return }
    if env["RESET"] == "1" {
      for k in ["pendingLogs", "recentLogs", "lastLogAt", "nextDueAt", "look"] { d.removeObject(forKey: k) }
      Task { await endAllActivities() }
    }
    var look = SkinLook()
    if let skin = env["SKIN"] { look.skin = skin }
    if env["GLASS"] == "1" { look.glass = true }
    if let data = try? JSONEncoder().encode(look) { d.set(String(data: data, encoding: .utf8), forKey: "look") }
    // Live only, shown when due, on a short interval.
    d.set(1.0, forKey: "remindersEnabled")
    d.set(0.0, forKey: "bookNotifications")
    d.set(1.0, forKey: "keepCard")
    d.set(0.0, forKey: "quietEnabled")
    d.set(Double(env["INTERVAL"] ?? "") ?? 60, forKey: "intervalSeconds")
    d.set(Double(env["LEAD"] ?? "") ?? 0, forKey: "liveLead")
  }
  var body: some Scene {
    WindowGroup {
      TimelineView(.periodic(from: .now, by: 1)) { _ in
        VStack(spacing: 24) {
          Text(SharedStore.defaults == nil ? "no app group" : SharedStore.defaults?.string(forKey: "pendingLogs") ?? "no logs")
            .accessibilityIdentifier("pending")
          Text(cards).accessibilityIdentifier("cards")
          Text(opened).accessibilityIdentifier("opened")
          Button("Book") {
            Task {
              await SharedStore.rebookReminders()
              await openBreathWindow()
            }
          }
        }.padding()
      }
      .onOpenURL { opened = $0.absoluteString }
      .task { _ = try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) }
    }
  }
  private var cards: String {
    "allowed \(ActivityAuthorizationInfo().areActivitiesEnabled) " +
      Activity<BreathActivityAttributes>.activities.map { a in
        "\(a.activityState) ends in \(Int(a.content.state.endsAt.timeIntervalSinceNow))s"
      }.joined(separator: "; ")
  }
}
