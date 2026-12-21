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

// Colour a preset by which side it leans.
func blendPresetColor(_ i: Int, _ left: Color, _ both: Color, _ right: Color) -> Color {
  return i < BLEND_MID ? left : (i == BLEND_MID ? both : right)
}

// MARK: - Palette

// The widget takes the colours of the paper chosen in the app (Settings →
// Color theme), which the app writes to the App Group as "paper" (default
// Prism, the Frost and ember colours).
// Keep these in step with `papers` in src/theme/theme.ts.
enum Palette {
  struct Paper {
    let surface: UInt32, ink: UInt32, muted: UInt32
    let left: UInt32, both: UInt32, right: UInt32
    let label: UInt32
  }

  // `label` is unused now: text on a side's fill is picked per colour, dark
  // on a light fill and light on a dark one (see `on`), as in the app.
  static let papers: [String: Paper] = [
    // Frost and ember: an ice-blue moon lens and a copper sun lens on charcoal.
    "Prism": Paper(surface: 0x20232B, ink: 0xEEF0F3, muted: 0xA4ABB8,
                   left: 0xBFD6E6, both: 0xB89C8C, right: 0xB5652F, label: 0xFFFDF4),
    "Newsprint": Paper(surface: 0xF6F4EE, ink: 0x2A2A27, muted: 0x6A6964,
                       left: 0x4A6185, both: 0x77738A, right: 0xB5594C, label: 0xFFFDF4),
    "Grove": Paper(surface: 0xEAF3DF, ink: 0x1F3A30, muted: 0x5A6F5E,
                   left: 0x3E8571, both: 0x4F7C99, right: 0xB8654E, label: 0xFFFDF4),
    "Blush": Paper(surface: 0xFBEAE8, ink: 0x4A2A3A, muted: 0x7C5867,
                   left: 0x7A5CC0, both: 0xB0508A, right: 0xD9654F, label: 0xFFFDF4),
    "Midnight": Paper(surface: 0x171A2E, ink: 0xEFE9D8, muted: 0xA9AEC6,
                      left: 0x8DB0F5, both: 0xC3A0F0, right: 0xF58E82, label: 0x171A2E),
  ]

  /// Set only by the snapshot tool, to render each paper.
  static var forcedPaper: String? = nil

  /// Whether the view being drawn is in dark mode. Each root view sets it from
  /// its colour scheme at the top of `body`, before any child reads a colour.
  private static var dark = false
  static func use(_ scheme: ColorScheme) { dark = scheme == .dark }

  static var paper: Paper {
    let store = SharedStore.defaults
    let chosen = forcedPaper ?? store?.string(forKey: "paper") ?? "Prism"
    // The app no longer swaps to Midnight in dark mode, so this is off unless
    // an older build of the app wrote it.
    let midnightInDark = ((store?.object(forKey: "paperDark") as? NSNumber)?.doubleValue ?? 0) > 0.5
    let id = dark && midnightInDark ? "Midnight" : chosen
    return papers[id] ?? papers["Prism"]!
  }

  static func hex(_ v: UInt32) -> Color {
    Color(red: Double((v >> 16) & 0xFF) / 255, green: Double((v >> 8) & 0xFF) / 255, blue: Double(v & 0xFF) / 255)
  }

  static var left: Color { hex(paper.left) }
  static var right: Color { hex(paper.right) }
  static var both: Color { hex(paper.both) }

  static func ground(_ s: ColorScheme) -> Color { hex(paper.surface) }
  static func text(_ s: ColorScheme) -> Color { hex(paper.ink) }
  static func secondary(_ s: ColorScheme) -> Color { hex(paper.muted) }
  static func color(_ state: String) -> Color {
    state == "left" ? left : (state == "right" ? right : both)
  }
  /// Text on a side's fill.
  static func on(_ state: String) -> Color {
    ink(on: state == "left" ? paper.left : (state == "right" ? paper.right : paper.both))
  }
  static func on(fill color: Color) -> Color {
    for v in [paper.left, paper.both, paper.right] where hex(v) == color { return ink(on: v) }
    return hex(paper.label)
  }
  // Same rule as the app's theme: dark ink on a light fill, light on a dark one.
  private static func ink(on v: UInt32) -> Color {
    let r = Double((v >> 16) & 0xFF), g = Double((v >> 8) & 0xFF), b = Double(v & 0xFF)
    return hex(0.299 * r + 0.587 * g + 0.114 * b > 150 ? 0x1B1E26 : 0xFFFDF4)
  }
}

// The app's Prism: two ovals, Left from the left edge and Right from the
// right, each 1.25 x the width; where they overlap is Both.
struct PrismShape: View {
  var body: some View {
    GeometryReader { g in
      let w = g.size.width, h = g.size.height
      let leftOval = Path(ellipseIn: CGRect(x: -0.625 * w, y: 0, width: 1.25 * w, height: h))
      let rightOval = Path(ellipseIn: CGRect(x: 0.375 * w, y: 0, width: 1.25 * w, height: h))
      ZStack {
        leftOval.fill(Palette.left)
        rightOval.fill(Palette.right)
        leftOval.fill(Palette.both).mask { rightOval }
      }
    }
    .clipped()
  }
}

func sideName(_ state: String) -> String {
  state == "left" ? "Left" : (state == "right" ? "Right" : "Both")
}

func nadiName(_ state: String) -> String {
  state == "left" ? "Ida" : (state == "right" ? "Pingala" : "Sushumna")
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
          // The island is always black.
          let _ = Palette.use(.dark)
          HStack(spacing: 7) {
            if SharedStore.advanced {
              ForEach(0..<BLEND_PRESETS.count, id: \.self) { i in
                activityBlendButton(BLEND_PRESETS[i], blendPresetColor(i, Palette.left, Palette.both, Palette.right))
              }
            } else {
              activityButton("L", "left")
              activityButton("B", "both")
              activityButton("R", "right")
            }
          }
          .padding(.vertical, 4)
        }
      } compactLeading: {
        Image(systemName: "wind")
      } compactTrailing: {
        if context.isStale || context.state.endsAt <= Date() {
          Image(systemName: "bell.fill")
        } else {
          Text(timerInterval: Date()...context.state.endsAt, countsDown: true)
            .font(.system(size: 12, weight: .semibold).monospacedDigit())
            .frame(maxWidth: 44)
        }
      } minimal: {
        Image(systemName: "wind")
      }
    }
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
  @Environment(\.colorScheme) private var scheme

  var body: some View {
    let _ = Palette.use(scheme)
    VStack(spacing: 10) {
      HStack {
        Text(logged ? "Logged ✓" : "Notice your breath")
          .font(.system(size: 17, weight: .black))
          .tracking(-0.5)
        Spacer()
        if !logged {
          // Past the end the timer would sit on 0:00; say what it means.
          if stale || endsAt <= Date() {
            Text("Due now").font(.system(size: 15, weight: .semibold))
          } else {
            Text(timerInterval: Date()...endsAt, countsDown: true)
              .font(.system(size: 15, weight: .semibold).monospacedDigit())
              .multilineTextAlignment(.trailing)
              .frame(maxWidth: 64)
          }
        }
      }
      .foregroundColor(Palette.text(scheme))
      if !logged {
        HStack(spacing: 8) {
          if advanced {
            ForEach(0..<BLEND_PRESETS.count, id: \.self) { i in
              activityBlendButton(BLEND_PRESETS[i], blendPresetColor(i, Palette.left, Palette.both, Palette.right))
            }
          } else {
            ActivityPrism().frame(height: 64)
          }
        }
      }
    }
    .padding(14)
    .activityBackgroundTint(Palette.ground(scheme))
    .activitySystemActionForegroundColor(Palette.text(scheme))
  }
}

@available(iOS 16.1, *)
func activityButton(_ label: String, _ state: String) -> some View {
  Button(intent: LogBreathLiveIntent(state: state)) {
    Text(label)
      .font(.system(size: 16, weight: .bold))
      .foregroundColor(Palette.on(state))
      .frame(maxWidth: .infinity, minHeight: 40)
      .background(Palette.color(state))
      .clipShape(RoundedRectangle(cornerRadius: 2))
  }
  .buttonStyle(.plain)
}

// The Live Activity's three targets on the Prism, as in the app.
@available(iOS 16.1, *)
struct ActivityPrism: View {
  var body: some View {
    ZStack {
      PrismShape()
      HStack(spacing: 0) {
        target("Left", "left").frame(maxWidth: .infinity).layoutPriority(3)
        target("Both", "both").frame(width: 72)
        target("Right", "right").frame(maxWidth: .infinity).layoutPriority(3)
      }
    }
  }

  func target(_ label: String, _ state: String) -> some View {
    Button(intent: LogBreathLiveIntent(state: state)) {
      Text(label)
        .font(.system(size: state == "both" ? 15 : 19, weight: .bold))
        .tracking(-0.5)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .foregroundColor(Palette.on(state))
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .contentShape(Rectangle())
    }
    .buttonStyle(.plain)
  }
}

// Seven presets fit one row: the card and the expanded island are wide and short.
@available(iOS 16.1, *)
func activityBlendButton(_ preset: (label: String, right: Int), _ color: Color) -> some View {
  Button(intent: LogBlendLiveIntent(right: preset.right)) {
    Text(preset.right == 50 ? "50" : preset.label)
      .font(.system(size: 12, weight: .bold))
      .minimumScaleFactor(0.55)
      .lineLimit(1)
      .foregroundColor(Palette.on(fill: color))
      .frame(maxWidth: .infinity, minHeight: 40)
      .background(color)
      .clipShape(RoundedRectangle(cornerRadius: 2))
  }
  .buttonStyle(.plain)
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

// One view for every supported size.
//
// Layout rule: the buttons are the widget. The header line (last log, or
// "Log now" when a reminder is due) and the large size's row of today's logs
// take their natural height, and the buttons stretch into all the space left,
// so the coloured targets fill the tile at every size. Medium and large also
// show today's count on each button. Tapping outside the buttons opens History.
struct AvirLogWidgetView: View {
  var entry: BreathEntry
  // Fixed per widget kind — the widget you added never changes mode by itself.
  var advanced: Bool
  // Lets the snapshot tool pick the size; a placed widget reads it from iOS.
  var familyOverride: WidgetFamily? = nil
  @Environment(\.widgetFamily) private var envFamily
  @Environment(\.colorScheme) private var scheme

  private var family: WidgetFamily { familyOverride ?? envFamily }
  private var isRect: Bool { family == .accessoryRectangular }
  private var isAccessory: Bool {
    family == .accessoryRectangular || family == .accessoryCircular || family == .accessoryInline
  }
  private var isLarge: Bool { family == .systemLarge }
  private var isMedium: Bool { family == .systemMedium }

  private var pad: CGFloat { isAccessory ? 0 : 16 }
  private var gap: CGFloat { isRect ? 3 : (isLarge ? 8 : 6) }
  // Prism is flat and square-cornered, like the app's rules and blocks.
  private var corner: CGFloat { isRect ? 6 : 2 }
  private var titleSize: CGFloat { isRect ? 12 : (isLarge ? 17 : (isMedium ? 15 : 13)) }
  private var stateSize: CGFloat { isRect ? 12 : (isLarge ? 34 : (isMedium ? 26 : 16)) }
  // Both reads one step quieter than the two sides, as on the Log screen.
  private var bothSize: CGFloat { isRect ? 11 : (isLarge ? 24 : (isMedium ? 18 : 12)) }
  private var countSize: CGFloat { isLarge ? 14 : 12 }
  private var blendSize: CGFloat { isRect ? 9 : (isLarge ? 21 : (isMedium ? 16 : 11)) }
  // The slim Both bar under the two side buttons (square shapes only).
  private var bothHeight: CGFloat { isLarge ? 56 : 32 }
  // The narrow Both column between them (wide-and-short shapes only).
  private var bothWidth: CGFloat { isRect ? 40 : 76 }
  // The Lock-Screen rectangle is ~72pt tall; in advanced mode its three button
  // rows need every one of them, so the header is dropped there only.
  private var showsHeader: Bool { !(isRect && advanced) }
  private var showsCounts: Bool { (isMedium || isLarge) && !advanced }
  private var textColor: Color { isAccessory ? .primary : Palette.text(scheme) }

  var body: some View {
    let _ = Palette.use(scheme)
    Group {
      switch family {
      case .accessoryInline: inlineView
      case .accessoryCircular: circleView
      default: mainView
      }
    }
    .widgetURL(URL(string: "avirlog://history"))
  }

  private var mainView: some View {
    VStack(spacing: isRect ? 3 : (isLarge ? 10 : 8)) {
      if showsHeader { header }
      if isLarge && !advanced { beads }
      if advanced {
        blendGrid
      } else if isRect {
        stateBlock
      } else {
        // As on the Log screen, the Prism runs to the tile's sides and bottom.
        stateBlock.padding(.horizontal, -pad).padding(.bottom, -pad)
      }
    }
    .padding(pad)
    // Expand AFTER padding, so the buttons grow into the whole tile.
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .widgetBackground(ground: isAccessory ? nil : Palette.ground(scheme), due: entry.due, ink: Palette.text(scheme))
  }

  private var headerText: String {
    if entry.justLogged, let last = entry.summary.last { return "Logged ✓ · \(sideName(last.state))" }
    if entry.justLogged { return "Logged ✓" }
    if entry.due { return "Log now" }
    guard let last = entry.summary.last else { return "Breath" }
    let when = clockText(last.at, now: entry.date)
    if isLarge || isMedium { return "Last · \(sideName(last.state)) · \(when)" }
    return "\(sideName(last.state)) · \(when)"
  }

  private var header: some View {
    HStack(spacing: 6) {
      if entry.due && !entry.justLogged {
        Image(systemName: "bell.fill").font(.system(size: titleSize - 2, weight: .semibold))
      }
      Text(headerText)
        .font(.system(size: titleSize, weight: entry.due ? .heavy : .semibold))
        .lineLimit(1)
        .minimumScaleFactor(0.7)
      Spacer(minLength: 0)
      if isLarge || isMedium {
        Text("\(entry.summary.today.count) today")
          .font(.system(size: titleSize))
          .foregroundColor(isAccessory ? .secondary : Palette.secondary(scheme))
          .lineLimit(1)
      }
    }
    .foregroundColor(textColor)
  }

  // Today's logs in order as one strip of colour, as under the app's Log
  // screen ("N logs today"); empty until the first log.
  private var beads: some View {
    let shown = entry.summary.today
    return HStack(spacing: 0) {
      ForEach(0..<shown.count, id: \.self) { i in
        Rectangle().fill(Palette.color(shown[i].state))
          .overlay(alignment: .trailing) {
            Rectangle().fill(Palette.ground(scheme)).frame(width: shown.count > 60 ? 0 : 1)
          }
      }
      if shown.isEmpty { Color.clear }
    }
    .frame(height: 18)
    .frame(maxWidth: .infinity)
    .overlay(Rectangle().stroke(Palette.text(scheme), lineWidth: 1))
  }

  // Two big side buttons with a slim Both bar beneath (small, large) or a
  // narrow Both column between them (medium, Lock Screen): the app's layout.
  // The app's Prism, with Left, Both and Right as tap targets in the
  // proportions of the Log screen (3 : 2 : 3). The Lock Screen rectangle keeps
  // three plain buttons, since iOS draws it in one colour.
  @ViewBuilder
  private var stateBlock: some View {
    if isRect {
      HStack(spacing: gap) {
        button("L", "left", stateSize)
        button("B", "both", bothSize).frame(width: bothWidth)
        button("R", "right", stateSize)
      }
    } else {
      GeometryReader { g in
        ZStack {
          PrismShape()
          HStack(spacing: 0) {
            prismTarget("Left", "left").frame(width: g.size.width * 0.375)
            prismTarget("Both", "both").frame(width: g.size.width * 0.25)
            prismTarget("Right", "right").frame(width: g.size.width * 0.375)
          }
        }
      }
    }
  }

  // One Prism target: the side's name in heavy type, and today's count under
  // it in medium and large (with the nadi's name in large).
  func prismTarget(_ label: String, _ state: String) -> some View {
    let n = entry.summary.count(state)
    let size = state == "both" ? bothSize : stateSize
    let marked = justLoggedHere(state)
    return Button(intent: LogBreathIntent(state: state)) {
      VStack(spacing: 2) {
        if marked {
          Image(systemName: "checkmark.circle.fill")
            .font(.system(size: size * 0.9, weight: .bold))
            .transition(.scale.combined(with: .opacity))
        }
        Text(label).font(.system(size: size, weight: .bold)).tracking(-size * 0.02)
        if showsCounts {
          Text(isLarge ? "\(nadiName(state)) · \(n)" : "\(n) today")
            .font(.system(size: countSize, weight: .semibold))
            .opacity(0.85)
        }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .foregroundColor(Palette.on(state))
      .padding(.horizontal, 2)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .contentShape(Rectangle())
      // Shows iOS's "working" shimmer from the moment of the tap until the
      // log is saved, so a press is visible straight away.
      .invalidatableContent()
    }
    .buttonStyle(.plain)
  }

  // The side just logged gets a check mark for a few seconds.
  func justLoggedHere(_ state: String) -> Bool {
    entry.justLogged && entry.summary.last?.state == state
  }

  // The seven presets as three equal rows — Ida, even, Pingala.
  private var blendGrid: some View {
    VStack(spacing: gap) {
      HStack(spacing: gap) {
        ForEach(Array(0..<BLEND_MID), id: \.self) { i in blendButton(BLEND_PRESETS[i], Palette.left) }
      }
      blendButton(BLEND_PRESETS[BLEND_MID], Palette.both)
      HStack(spacing: gap) {
        ForEach(Array((BLEND_MID + 1)..<BLEND_PRESETS.count), id: \.self) { i in blendButton(BLEND_PRESETS[i], Palette.right) }
      }
    }
  }

  // A side button: its name, and in medium / large today's count (with the
  // nadi's name in large). `inline` puts the count beside the name, for the
  // short Both bar.
  func button(_ label: String, _ state: String, _ size: CGFloat, inline: Bool = false) -> some View {
    let n = entry.summary.count(state)
    let detail = isLarge ? "\(nadiName(state)) · \(n) today" : "\(n) today"
    return Button(intent: LogBreathIntent(state: state)) {
      Group {
        if inline {
          HStack(spacing: 8) {
            Text(label).font(.system(size: size, weight: .bold))
            if showsCounts { Text(detail).font(.system(size: countSize, weight: .medium)).opacity(0.72) }
          }
        } else {
          VStack(spacing: 2) {
            if justLoggedHere(state) && !isRect {
              Image(systemName: "checkmark.circle.fill")
                .font(.system(size: size * 0.8, weight: .bold))
                .transition(.scale.combined(with: .opacity))
            }
            Text(justLoggedHere(state) && isRect ? "✓" : label).font(.system(size: size, weight: .bold))
            if showsCounts {
              Text(detail).font(.system(size: countSize, weight: .medium)).opacity(0.72)
            }
          }
        }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.5)
      .foregroundColor(isAccessory ? .primary : Palette.on(state))
      .padding(.horizontal, 4)
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .background(buttonFill(Palette.color(state)))
      .clipShape(RoundedRectangle(cornerRadius: corner))
      .invalidatableContent()
    }
    .buttonStyle(.plain)
  }

  func blendButton(_ preset: (label: String, right: Int), _ color: Color) -> some View {
    Button(intent: LogBlendIntent(right: preset.right)) {
      Text(preset.label)
        .font(.system(size: blendSize, weight: .bold))
        .minimumScaleFactor(0.5)
        .lineLimit(1)
        .foregroundColor(isAccessory ? .primary : Palette.on(fill: color))
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(buttonFill(color))
        .clipShape(RoundedRectangle(cornerRadius: corner))
        .invalidatableContent()
    }
    .buttonStyle(.plain)
  }

  // Lock-Screen widgets can't carry our palette (iOS tints them), so a faint
  // wash there and the real colour everywhere else.
  @ViewBuilder
  func buttonFill(_ color: Color) -> some View {
    if isAccessory {
      RoundedRectangle(cornerRadius: 6).fill(Color.white.opacity(0.22))
    } else {
      color
    }
  }

  // Lock Screen circle: the side last logged, under the word "Breath".
  private var circleView: some View {
    ZStack {
      AccessoryWidgetBackground()
      VStack(spacing: 0) {
        Text("Breath").font(.system(size: 11)).foregroundColor(.secondary)
        Text(entry.summary.last.map { sideName($0.state) } ?? "—")
          .font(.system(size: 16, weight: .bold))
          .minimumScaleFactor(0.6)
          .lineLimit(1)
      }
      .padding(4)
    }
    .widgetBackground(ground: nil, due: false, ink: .primary)
  }

  // Lock Screen line above the clock.
  private var inlineView: some View {
    Group {
      if let last = entry.summary.last {
        Text("Breath \(sideName(last.state)) · \(clockText(last.at, now: entry.date))")
      } else {
        Text("Breath: no log yet")
      }
    }
    .widgetBackground(ground: nil, due: false, ink: .primary)
  }
}

private extension View {
  // The paper / ink card with the "Log now" border; clear for Lock-Screen
  // accessory widgets, which iOS draws on the wallpaper.
  @ViewBuilder
  func widgetBackground(ground: Color?, due: Bool, ink: Color) -> some View {
    if let ground = ground {
      self
        .containerBackground(for: .widget) { ground }
        // ContainerRelativeShape follows the tile's own corner radius.
        .overlay(
          ContainerRelativeShape()
            .stroke(due ? ink : ink.opacity(0.08), lineWidth: due ? 4 : 1)
        )
    } else {
      self.containerBackground(for: .widget) { Color.clear }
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
    // The widget sets its own margins (`pad`), so the Prism can reach the edges.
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
