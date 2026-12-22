import WidgetKit
import SwiftUI
import AppIntents
import UserNotifications
import ActivityKit

// MARK: - App Intent (log from a widget button)
//
// The Home Screen and Lock Screen widget buttons run these intents, which run
// in the widget extension itself. The Live intents (LogBreathLiveIntent /
// LogBlendLiveIntent in _shared/SharedLogging.swift) run in the APP's process
// instead, so iOS had to start the whole app in the background before a widget
// tap could be handled. That took seconds when the app was not running, and
// iOS ignores taps on a widget until its intent finishes, so the widget often
// did nothing when pressed.
//
// The cost: the extension cannot see or update the Live Activity, so a log made
// here leaves an open breath-check card as it is until the app is next opened
// (the app then rolls it over). The card's own buttons and the Control Center
// controls still use the Live intents.

struct LogBreathIntent: AppIntent {
  static var title: LocalizedStringResource = "Log breath"

  // Run straight from the Lock Screen without unlocking first. iOS otherwise
  // defaults to requiring authentication, which is why taps on the Lock-Screen
  // widget appeared to do nothing. Safe here: logging a nostril writes one row
  // to our own App Group container and reveals no personal data on screen.
  static var authenticationPolicy: IntentAuthenticationPolicy = .alwaysAllowed
  // Never bounce the user into the app — the whole point is logging in place.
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

// Log a blend from an advanced preset button. `right` is the right-nostril %.
struct LogBlendIntent: AppIntent {
  static var title: LocalizedStringResource = "Log breath blend"

  // Same as LogBreathIntent: usable while the device is locked.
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

// The seven preset blends shown in advanced mode, symmetric around even:
// 100/80/60 Ida · 50 even (Sushumna) · 60/80/100 Pingala. The Int is the
// RIGHT-nostril share, so 100L is 0 and 100R is 100.
let BLEND_PRESETS: [(label: String, right: Int)] = [
  ("100L", 0),
  ("80L", 20),
  ("60L", 40),
  ("50 · 50", 50),
  ("60R", 60),
  ("80R", 80),
  ("100R", 100),
]

// Index of the even preset — everything before it leans Ida, after it Pingala.
let BLEND_MID = 3

func sideName(_ state: String) -> String {
  state == "left" ? "Left" : (state == "right" ? "Right" : "Both")
}

// "9:41", or "Tue 9:41" when the log was not today.
func clockText(_ date: Date, now: Date) -> String {
  if Calendar.current.isDate(date, inSameDayAs: now) {
    return date.formatted(date: .omitted, time: .shortened)
  }
  return date.formatted(.dateTime.weekday(.abbreviated).hour().minute())
}

// MARK: - Live Activity

@available(iOS 16.1, *)
struct BreathLiveActivity: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: BreathActivityAttributes.self) { context in
      BreathActivityView(
        endsAt: context.state.endsAt,
        logged: context.state.logged,
        stale: context.isStale,
        advanced: SharedStore.advanced
      )
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.center) {
          activityPad(WidgetSkin.look, advanced: SharedStore.advanced)
            .frame(height: 88)
            .padding(.horizontal, 6)
            .padding(.vertical, 4)
        }
      } compactLeading: {
        SkinGlyph(look: WidgetSkin.look, state: nil)
          .frame(width: WidgetSkin.look.isSplit ? 30 : 24, height: 20)
          .clipShape(RoundedRectangle(cornerRadius: WidgetSkin.look.isSplit ? 7 : 0, style: .continuous))
      } compactTrailing: {
        if context.isStale || context.state.endsAt <= Date() {
          Image(systemName: "bell.fill")
        } else {
          Text(timerInterval: Date()...context.state.endsAt, countsDown: true)
            .font(.system(size: 12, weight: .semibold).monospacedDigit())
            .frame(maxWidth: 44)
        }
      } minimal: {
        SkinGlyph(look: WidgetSkin.look, state: nil)
          .frame(width: 20, height: 18)
          .clipShape(RoundedRectangle(cornerRadius: WidgetSkin.look.isSplit ? 6 : 0, style: .continuous))
      }
    }
  }
}

// The buttons on the card and in the opened island.
@available(iOS 16.1, *)
@ViewBuilder
func activityPad(_ look: SkinLook, advanced: Bool) -> some View {
  if advanced {
    BlendPad(look: look, live: true, textSize: 15)
  } else if look.isSplit {
    TapPad(look: look, live: true, nameSize: 23, emblems: false)
      .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
  } else {
    TapPad(look: look, live: true, nameSize: 21, emblems: false)
  }
}

// The Live Activity's Lock Screen card. A view of its own (not inline in the
// ActivityConfiguration) so the snapshot tool can render it.
@available(iOS 16.1, *)
struct BreathActivityView: View {
  var endsAt: Date
  var logged: Bool
  var stale: Bool
  var advanced: Bool

  var body: some View {
    let look = WidgetSkin.look
    // Split sits on white like its widgets, Flags on the valley's near ground.
    // In glass the wallpaper shows through, smoked so that white letters read.
    let ground = look.isGlass ? Color.black.opacity(0.42) : (look.isSplit ? Color.white : look.nearColor)
    let ink = look.isSplit && !look.isGlass ? SkinColor.ink : Color.white
    VStack(spacing: 12) {
      HStack {
        if logged { LoggedMark(size: 24).overlay(Circle().stroke(ink.opacity(0.25), lineWidth: 1)) }
        Text(logged ? "Logged" : "Notice your breath")
          .font(.system(size: 18, weight: .semibold))
        Spacer()
        if !logged {
          // Past the end the timer would sit on 0:00; say what it means.
          if stale || endsAt <= Date() {
            Text("Due now").font(.system(size: 16, weight: .semibold))
          } else {
            Text(timerInterval: Date()...endsAt, countsDown: true)
              .font(.system(size: 16, weight: .semibold).monospacedDigit())
              .multilineTextAlignment(.trailing)
              .frame(maxWidth: 70)
          }
        }
      }
      .foregroundColor(ink)
      if !logged {
        // iOS gives the card at most 160 points of height.
        activityPad(look, advanced: advanced).frame(height: 92).padding(.horizontal, look.isSplit ? 0 : 5)
      }
    }
    .padding(16)
    .activityBackgroundTint(ground)
    .activitySystemActionForegroundColor(ink)
  }
}

// MARK: - Timeline

struct BreathEntry: TimelineEntry {
  let date: Date
  let due: Bool
  let justLogged: Bool
  let summary: BreathSummary
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> BreathEntry {
    BreathEntry(date: Date(), due: false, justLogged: false, summary: BreathSummary([], at: Date()))
  }

  func getSnapshot(in context: Context, completion: @escaping (BreathEntry) -> Void) {
    let now = Date()
    completion(BreathEntry(date: now, due: SharedStore.isDueNow(), justLogged: SharedStore.justLogged(),
                           summary: BreathSummary(SharedStore.recentLogs(), at: now)))
  }

  // Entries now, when the next reminder falls due ("Log now"), and at midnight
  // (today's counts start again).
  func getTimeline(in context: Context, completion: @escaping (Timeline<BreathEntry>) -> Void) {
    let now = Date()
    let logs = SharedStore.recentLogs()
    let due = SharedStore.nextDueAt
    let midnight = Calendar.current.startOfDay(for: now.addingTimeInterval(86400))
    var entries = [BreathEntry(date: now, due: (due != nil && now >= due!), justLogged: SharedStore.justLogged(),
                               summary: BreathSummary(logs, at: now))]
    var moments: [Date] = [midnight.addingTimeInterval(1)]
    // End the "Logged ✓" confirmation on time. Without this entry the tile
    // stayed in its logged look until the next refresh, up to 30 min later,
    // and looked stuck.
    if let t = SharedStore.lastLogAt {
      let back = t.addingTimeInterval(LOGGED_SHOW_SECONDS)
      if back > now { moments.append(back) }
    }
    // And take the large size's suggestion away again.
    if let last = logs.last?.at.addingTimeInterval(TIP_SHOW_SECONDS), last > now { moments.append(last) }
    if let due = due, due > now { moments.append(due) }
    for at in moments.sorted() {
      entries.append(BreathEntry(date: at, due: due != nil && at >= due!, justLogged: false,
                                 summary: BreathSummary(logs, at: at)))
    }
    let refreshAt = (due != nil && due! > now) ? min(due!, midnight) : now.addingTimeInterval(1800)
    completion(Timeline(entries: entries, policy: .after(refreshAt)))
  }
}

// MARK: - View

// One view for every supported size, in the skin chosen in the app.
//
// Layout rule: the buttons are the widget. A line of text (last log, or "Log
// now" when a reminder is due) sits at the foot, and the flags or the split fill
// all the space above it. Medium and large also show today's count on each side;
// large adds the sun and moon times, a suggestion after a log, and the day's
// strip. Tapping outside the buttons opens History.
struct AvirLogWidgetView: View {
  var entry: BreathEntry
  // Fixed per widget kind — the widget you added never changes mode by itself.
  var advanced: Bool
  // Lets the snapshot tool pick the size; a placed widget reads it from iOS.
  var familyOverride: WidgetFamily? = nil
  @Environment(\.widgetFamily) private var envFamily
  @Environment(\.widgetRenderingMode) private var mode

  private var look: SkinLook { WidgetSkin.look }
  private var family: WidgetFamily { familyOverride ?? envFamily }
  private var isRect: Bool { family == .accessoryRectangular }
  private var isLarge: Bool { family == .systemLarge }
  private var isMedium: Bool { family == .systemMedium }
  private var isSmall: Bool { family == .systemSmall }
  // A tinted or clear Home Screen (iOS 18) flattens colour: draw in one there,
  // as on the Lock Screen.
  private var mono: Bool { isRect || mode != .fullColor }

  var body: some View {
    Group {
      switch family {
      case .accessoryInline: inlineView
      case .accessoryCircular: circleView
      case .accessoryRectangular: rectView
      default: tileView
      }
    }
    .widgetURL(URL(string: "avirlog://history"))
  }

  // MARK: Home Screen

  private var footHeight: CGFloat { isLarge ? 104 : 32 }

  private var tileView: some View {
    VStack(spacing: 0) {
      pad.frame(maxWidth: .infinity, maxHeight: .infinity)
      foot
        .padding(.horizontal, isLarge ? 16 : 14)
        .frame(height: footHeight)
        .frame(maxWidth: .infinity)
        .background { footGround }
        .foregroundColor(footInk)
    }
    .containerBackground(for: .widget) {
      if look.isSplit {
        SkinColor.hex(look.split.left)
      } else {
        SkinValley(look: look, due: entry.due, ground: isLarge ? 74 : 12)
      }
    }
  }

  private var glass: Bool { look.isGlass && !mono }
  private var footInk: Color {
    guard look.isSplit && !mono else { return .white }
    return glass && look.isDeep && !entry.due ? .white : SkinColor.ink
  }

  // Glass: the picture goes on behind the foot, frosted.
  @ViewBuilder
  private var footGround: some View {
    if glass {
      ZStack {
        if look.isSplit { SkinFrost(look: look, share: advanced ? 0.5 : skinShare(entry.summary.last?.state), soft: 0.14) }
        SkinGlass(shape: Rectangle(), wash: look.isSplit
          ? (entry.due ? SkinColor.dueStrip.opacity(0.8) : (look.isDeep ? .black.opacity(0.22) : .white.opacity(0.5)))
          : (entry.due ? SkinColor.hex("#C9733A").opacity(0.55) : .black.opacity(0.2)))
      }
    } else if look.isSplit && !mono {
      entry.due ? SkinColor.dueStrip : Color.white
    }
  }

  @ViewBuilder
  private var pad: some View {
    if advanced {
      BlendPad(look: look, mono: mono, textSize: isLarge ? 19 : (isMedium ? 16 : 13), twoRows: isSmall)
        .padding(.horizontal, isSmall ? 11 : 12)
        .padding(.top, look.isSplit ? 12 : 10)
        .padding(.bottom, look.isSplit ? 10 : 2)
        .background(look.isSplit && !mono ? SkinColor.mix(look.split.left, "#000000", 0.25) : .clear)
    } else if look.isSplit {
      TapPad(look: look, mono: mono, nameSize: isLarge ? 32 : (isMedium ? 24 : 15), open: entry.summary.last?.state,
             justLogged: justLogged, counts: isSmall ? nil : count)
    } else {
      TapPad(look: look, mono: mono, nameSize: isLarge ? 28 : (isMedium ? 21 : 15), open: entry.summary.last?.state,
             justLogged: justLogged, counts: isSmall ? nil : count, namesBoth: !isSmall)
        .padding(.horizontal, isLarge ? 16 : 13)
        .padding(.top, isLarge ? 14 : 10)
    }
  }

  private var justLogged: String? { entry.justLogged ? entry.summary.last?.state : nil }
  private func count(_ state: String) -> String { "\(entry.summary.count(state)) today" }

  private var foot: some View {
    VStack(alignment: .leading, spacing: 6) {
      if isLarge { extras.frame(height: 36, alignment: .leading) }
      HStack(spacing: 6) {
        if entry.due && !entry.justLogged {
          Image(systemName: "bell.fill").font(.system(size: isLarge ? 14 : 12, weight: .semibold))
        }
        Text(headline)
          .font(.system(size: isLarge ? 17 : 14, weight: .semibold))
          .lineLimit(1)
          .minimumScaleFactor(0.7)
        Spacer(minLength: 0)
        if !isSmall {
          Text(advanced && isMedium ? "Left to right" : "\(entry.summary.today.count) today")
            .font(.system(size: 14))
            .lineLimit(1)
        }
      }
      if isLarge { strip }
    }
  }

  private var headline: String {
    if entry.justLogged, let last = entry.summary.last { return "Logged \(sideName(last.state))" }
    if entry.justLogged { return "Logged" }
    if entry.due { return "Log now" }
    guard let last = entry.summary.last else { return "Which side is open?" }
    let when = clockText(last.at, now: entry.date)
    return isSmall ? "\(sideName(last.state)) \(when)" : "Last: \(sideName(last.state)), \(when)"
  }

  // Large: a suggestion for ten minutes after a log, the sky's times otherwise.
  @ViewBuilder
  private var extras: some View {
    if let last = entry.summary.last, entry.date.timeIntervalSince(last.at) < TIP_SHOW_SECONDS, let tip = WidgetSkin.tip(last) {
      Text(tip).font(.system(size: 14, weight: .medium)).lineLimit(2).minimumScaleFactor(0.85)
        .frame(maxWidth: .infinity, alignment: .leading)
    } else if let day = WidgetSkin.sky(on: entry.date) {
      HStack(spacing: 14) {
        if let sun = day.sun { Label(sun, systemImage: "sun.max.fill") }
        if let moon = day.moon { Label(moon, systemImage: "moon.fill") }
        Spacer(minLength: 0)
        if let phase = day.phase { MoonPhase(phase: phase, size: 22) }
      }
      .labelStyle(TightLabel())
      .font(.system(size: 14, weight: .medium).monospacedDigit())
      .lineLimit(1)
      .minimumScaleFactor(0.7)
    } else {
      Text("Tap the side that feels more open.").font(.system(size: 14, weight: .medium))
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  // Today's logs in order as one strip of colour, as under the app's Log screen.
  private var strip: some View {
    let shown = entry.summary.today
    return HStack(spacing: shown.count > 60 ? 0 : 1.5) {
      ForEach(0..<shown.count, id: \.self) { i in
        mono ? Color.white.opacity(shown[i].state == "left" ? 0.45 : (shown[i].state == "right" ? 1 : 0.7)) : (glass && look.isSplit ? SkinColor.mix(look.split[shown[i].state], "#FFFFFF", 0.32) : look.color(shown[i].state))
      }
      if shown.isEmpty { Color.clear }
    }
    .frame(height: 12)
    .background(look.isSplit && !mono ? SkinColor.ink.opacity(0.12) : Color.white.opacity(0.18))
    .clipShape(Capsule())
  }

  // MARK: Lock Screen (iOS draws it in one colour)

  private var rectView: some View {
    Group {
      if advanced {
        BlendPad(look: look, mono: true, textSize: 13, twoRows: true)
      } else {
        TapPad(look: look, mono: true, nameSize: look.isSplit ? 15 : 14, open: entry.summary.last?.state,
               justLogged: justLogged, emblems: false, namesBoth: look.isSplit)
          .clipShape(RoundedRectangle(cornerRadius: look.isSplit ? 12 : 0, style: .continuous))
          .padding(.horizontal, look.isSplit ? 0 : 5)
      }
    }
    .containerBackground(for: .widget) { Color.clear }
  }

  // Lock Screen circle: the side last logged.
  private var circleView: some View {
    ZStack {
      AccessoryWidgetBackground()
      if look.isSplit {
        SkinField(look: look, share: skinShare(entry.summary.last?.state), mono: true)
      }
      VStack(spacing: 2) {
        if !look.isSplit {
          SkinGlyph(look: look, state: entry.summary.last?.state, mono: true).frame(width: 24, height: 32)
        }
        Text(entry.summary.last.map { sideName($0.state) } ?? "—")
          .font(.system(size: look.isSplit ? 16 : 13, weight: .bold))
          .minimumScaleFactor(0.6)
          .lineLimit(1)
      }
      .padding(4)
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .clipShape(Circle())
    .containerBackground(for: .widget) { Color.clear }
  }

  // Lock Screen line above the clock.
  private var inlineView: some View {
    Group {
      if let last = entry.summary.last {
        Text("Breath: \(sideName(last.state)), \(clockText(last.at, now: entry.date))")
      } else {
        Text("Breath: no log yet")
      }
    }
    .containerBackground(for: .widget) { Color.clear }
  }
}

private struct TightLabel: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(spacing: 4) {
      configuration.icon.font(.system(size: 11, weight: .semibold))
      configuration.title
    }
  }
}

// MARK: - Widget

// Two separate widgets rather than one that changes mode on its own: you pick
// which to add, and the one on your screen stays as you chose it.
struct AvirLogWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "AvirLogWidget", provider: Provider()) { entry in
      AvirLogWidgetView(entry: entry, advanced: false)
    }
    // The widget sets its own margins, so the picture can reach the edges.
    .contentMarginsDisabled()
    .configurationDisplayName("Breath Log")
    .description("Tap Left, Both or Right. Shows your last log and today's count; tap elsewhere for History.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge,
                        .accessoryRectangular, .accessoryCircular, .accessoryInline])
  }
}

// The advanced counterpart: preset-blend buttons instead of Left/Both/Right.
struct AvirLogBlendWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "AvirLogBlendWidget", provider: Provider()) { entry in
      AvirLogWidgetView(entry: entry, advanced: true)
    }
    .contentMarginsDisabled()
    .configurationDisplayName("Breath Blend")
    .description("Tap a preset blend — how open each nostril is. Lights up when it's time to log.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
  }
}

// The snapshot tool (tools/widget-snapshots) brings its own entry point.
#if !WIDGET_SNAPSHOT
@main
struct AvirLogWidgetBundle: WidgetBundle {
  var body: some Widget {
    AvirLogWidget()
    AvirLogBlendWidget()
    if #available(iOS 16.1, *) {
      BreathLiveActivity()
    }
    // Control Center / Lock Screen / Action button controls (controls.swift).
    if #available(iOS 18.0, *) {
      LogLeftControl()
      LogBothControl()
      LogRightControl()
      BreathCheckControl()
    }
  }
}
#endif
