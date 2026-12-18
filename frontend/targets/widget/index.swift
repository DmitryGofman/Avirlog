import WidgetKit
import SwiftUI
import AppIntents
import UserNotifications
import ActivityKit

// MARK: - Frost and ember palette

extension Color {
  init(hex: UInt32) {
    self.init(red: Double((hex >> 16) & 0xFF) / 255,
              green: Double((hex >> 8) & 0xFF) / 255,
              blue: Double(hex & 0xFF) / 255)
  }
}

let BG_COLOR = Color(hex: 0x20232B)
let SURFACE_COLOR = Color(hex: 0x2C303A)
let TEXT_COLOR = Color(hex: 0xEEF0F3)
let MUTED_COLOR = Color(hex: 0xA4ABB8)
let LEFT_COLOR = Color(hex: 0xBFD6E6)   // moon, ice blue
let BOTH_COLOR = Color(hex: 0xB89C8C)   // taupe
let RIGHT_COLOR = Color(hex: 0xB5652F)  // sun, copper
let INK = Color(hex: 0x1B1E26)          // label ink on ice blue and taupe
let CREAM = Color(hex: 0xFFFDF4)        // label on copper

// Label colour for a side: -1 left, 0 both, 1 right.
func onColor(side: Int) -> Color { side > 0 ? CREAM : INK }
func sideColor(side: Int) -> Color { side < 0 ? LEFT_COLOR : (side == 0 ? BOTH_COLOR : RIGHT_COLOR) }

// MARK: - Logo lens geometry (copied from the watch app's PrismShape)

enum LensRegion { case left, both, right }

// Two overlapping ellipses, each centred on a side edge and 1.25x the width,
// so the overlap is the pointed-oval "both" region in the middle.
struct LensRegionShape: Shape {
  let region: LensRegion
  func path(in rect: CGRect) -> Path {
    let rx = rect.width * 0.625
    let l = Path(ellipseIn: CGRect(x: rect.minX - rx, y: rect.minY, width: rx * 2, height: rect.height))
    let r = Path(ellipseIn: CGRect(x: rect.maxX - rx, y: rect.minY, width: rx * 2, height: rect.height))
    switch region {
    case .left: return l.subtracting(r)
    case .right: return r.subtracting(l)
    case .both: return l.intersection(r)
    }
  }
}

// MARK: - App Intent (log from a widget button)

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
func blendSide(_ i: Int) -> Int { i < BLEND_MID ? -1 : (i == BLEND_MID ? 0 : 1) }
func blendPresetColor(_ i: Int, _ left: Color, _ both: Color, _ right: Color) -> Color {
  return i < BLEND_MID ? left : (i == BLEND_MID ? both : right)
}

// MARK: - Live Activity

@available(iOS 16.1, *)
struct BreathLiveActivity: Widget {
  private let leftColor = LEFT_COLOR
  private let rightColor = RIGHT_COLOR
  private let bothColor = BOTH_COLOR

  var body: some WidgetConfiguration {
    ActivityConfiguration(for: BreathActivityAttributes.self) { context in
      // Lock Screen / banner presentation.
      VStack(spacing: 9) {
        HStack {
          Text(context.state.logged ? "LOGGED" : "LOG YOUR BREATH")
            .font(.system(size: 11, weight: .heavy)).tracking(1.5)
          Spacer()
          if !context.state.logged {
            // Past the end the timer would sit on 0:00 indefinitely; say
            // what it means instead. iOS flips isStale at the staleDate the
            // app sets (= endsAt).
            if context.isStale || context.state.endsAt <= Date() {
              Text("DUE NOW")
                .font(.system(size: 11, weight: .heavy)).tracking(1.5)
            } else {
              Text(timerInterval: Date()...context.state.endsAt, countsDown: true)
                .font(.system(size: 13, weight: .semibold).monospacedDigit())
                .multilineTextAlignment(.trailing)
                .frame(maxWidth: 54)
            }
          }
        }
        .foregroundColor(TEXT_COLOR.opacity(0.85))
        if !context.state.logged {
          HStack(spacing: 7) {
            if SharedStore.advanced {
              ForEach(0..<BLEND_PRESETS.count, id: \.self) { i in
                laBlendButton(BLEND_PRESETS[i], blendPresetColor(i, leftColor, bothColor, rightColor), onColor(side: blendSide(i)))
              }
            } else {
              laButton("Left", "left", leftColor)
              laButton("Both", "both", bothColor)
              laButton("Right", "right", rightColor)
            }
          }
        }
      }
      .padding(14)
      .activityBackgroundTint(BG_COLOR.opacity(0.92))
      .activitySystemActionForegroundColor(TEXT_COLOR)
    } dynamicIsland: { context in
      DynamicIsland {
        DynamicIslandExpandedRegion(.center) {
          HStack(spacing: 7) {
            if SharedStore.advanced {
              ForEach(0..<BLEND_PRESETS.count, id: \.self) { i in
                laBlendButton(BLEND_PRESETS[i], blendPresetColor(i, leftColor, bothColor, rightColor), onColor(side: blendSide(i)))
              }
            } else {
              laButton("L", "left", leftColor)
              laButton("B", "both", bothColor)
              laButton("R", "right", rightColor)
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

  @ViewBuilder
  func laButton(_ label: String, _ state: String, _ color: Color) -> some View {
    let ink = state == "right" ? CREAM : INK
    Button(intent: LogBreathLiveIntent(state: state)) {
      Text(label)
        .font(.system(size: 15, weight: .heavy))
        .foregroundColor(ink)
        .frame(maxWidth: .infinity, minHeight: 34)
        .background(color)
        .clipShape(RoundedRectangle(cornerRadius: 9))
    }
    .buttonStyle(.plain)
  }

  // Seven presets fit one row here — the banner and the expanded island are
  // both wide and short, so a grid would waste the shape.
  func laBlendButton(_ preset: (label: String, right: Int), _ color: Color, _ ink: Color) -> some View {
    Button(intent: LogBlendLiveIntent(right: preset.right)) {
      Text(preset.right == 50 ? "50" : preset.label)
        .font(.system(size: 11, weight: .heavy))
        .minimumScaleFactor(0.55)
        .lineLimit(1)
        .foregroundColor(ink)
        .frame(maxWidth: .infinity, minHeight: 36)
        .background(color)
        .clipShape(RoundedRectangle(cornerRadius: 8))
    }
    .buttonStyle(.plain)
  }
}

// MARK: - Timeline

struct BreathEntry: TimelineEntry {
  let date: Date
  let due: Bool
  let justLogged: Bool
}

struct Provider: TimelineProvider {
  func placeholder(in context: Context) -> BreathEntry {
    BreathEntry(date: Date(), due: false, justLogged: false)
  }

  func getSnapshot(in context: Context, completion: @escaping (BreathEntry) -> Void) {
    completion(BreathEntry(date: Date(), due: SharedStore.isDueNow(), justLogged: SharedStore.justLogged()))
  }

  func getTimeline(in context: Context, completion: @escaping (Timeline<BreathEntry>) -> Void) {
    let now = Date()
    var entries: [BreathEntry] = []
    let due = SharedStore.nextDueAt
    entries.append(BreathEntry(date: now, due: (due != nil && now >= due!), justLogged: SharedStore.justLogged()))
    if let due = due, due > now {
      entries.append(BreathEntry(date: due, due: true, justLogged: false))
    }
    let refreshAt = (due != nil && due! > now) ? due! : now.addingTimeInterval(600)
    completion(Timeline(entries: entries, policy: .after(refreshAt)))
  }
}

// MARK: - View

// One view for every supported size.
//
// Layout rule: the buttons are the widget. Everything else (the title line, the
// large-size caption) takes its natural height and the button block stretches
// into ALL the space that is left, so the coloured targets — not the dark card —
// fill the tile at every size. Type size, corner radius and spacing scale with
// the family; nothing is a fixed pixel height.
struct AvirLogWidgetView: View {
  var entry: BreathEntry
  // Fixed per widget kind — the widget you added never changes mode by itself.
  var advanced: Bool
  @Environment(\.widgetFamily) private var family

  private let leftColor = LEFT_COLOR
  private let rightColor = RIGHT_COLOR
  private let bothColor = BOTH_COLOR

  // Lock-Screen accessory widgets are rendered monochrome/vibrant by iOS, so
  // they get no dark card and no coloured fills — just outlined buttons.
  private var isAccessory: Bool { family == .accessoryRectangular }
  private var isLarge: Bool { family == .systemLarge }
  private var isMedium: Bool { family == .systemMedium }

  private var pad: CGFloat { isAccessory ? 0 : (isLarge ? 14 : 10) }
  private var gap: CGFloat { isAccessory ? 3 : (isLarge ? 8 : 5) }
  private var corner: CGFloat { isAccessory ? 6 : (isLarge ? 16 : 11) }
  private var titleSize: CGFloat { isAccessory ? 9 : (isLarge ? 12 : 10) }
  private var stateSize: CGFloat { isAccessory ? 12 : (isLarge ? 34 : (isMedium ? 24 : 17)) }
  // Both reads one step quieter than the two sides, exactly as it does on the
  // Log screen — it's the answer you reach for least often.
  private var bothSize: CGFloat { isAccessory ? 11 : (isLarge ? 26 : (isMedium ? 19 : 14)) }
  private var blendSize: CGFloat { isAccessory ? 9 : (isLarge ? 21 : (isMedium ? 16 : 11)) }

  // The slim Both bar under the two side buttons (square shapes only).
  private var bothHeight: CGFloat { isLarge ? 62 : 34 }
  // The narrow Both column between them (wide-and-short shapes only).
  private var bothWidth: CGFloat { isAccessory ? 40 : 74 }
  // The Lock-Screen rectangle is ~72pt tall; in advanced mode its three button
  // rows need every one of them, so the title line is dropped there only.
  private var showsTitle: Bool { !(isAccessory && advanced) }

  var body: some View {
    if family == .systemSmall && !advanced {
      LogoSmallView(entry: entry)
    } else {
      standardBody
    }
  }

  private var standardBody: some View {
    VStack(spacing: isAccessory ? 3 : 6) {
      if showsTitle {
        Text(entry.justLogged ? "LOGGED ✓" : (entry.due ? "LOG NOW" : "BREATH"))
          .font(.system(size: titleSize, weight: .heavy))
          .tracking(2)
          .foregroundColor(isAccessory ? .primary : (entry.due ? TEXT_COLOR : MUTED_COLOR))
      }

      if advanced { blendGrid } else { stateBlock }

      // The large widget has room to spare — say what the buttons do.
      if isLarge {
        Text(advanced
             ? "Tap a blend — how open each nostril is"
             : "Tap the nostril that is open now")
          .font(.system(size: 11))
          .foregroundColor(MUTED_COLOR)
          .multilineTextAlignment(.center)
      }
    }
    .opacity(entry.justLogged ? 0.55 : 1)
    .padding(pad)
    // Expand AFTER padding, so the content grows into the whole tile instead of
    // sitting as a small island in the middle of the dark card.
    .frame(maxWidth: .infinity, maxHeight: .infinity)
    .widgetBackground(dark: !isAccessory, due: entry.due)
  }

  // Simple mode borrows the app's own arrangement — and the watch app's — so
  // the three screens read as one product: two big side buttons with a slim
  // Both bar beneath them.
  //
  // The wide-and-short shapes (medium, Lock Screen) can't take that stack
  // without turning into three squat strips, so they keep a single row and make
  // Both the narrow column instead. Either way Both sits between Left and
  // Right, and either way it is visibly the lesser of the three.
  @ViewBuilder
  private var stateBlock: some View {
    if isMedium || isAccessory {
      HStack(spacing: gap) {
        button(isAccessory ? "L" : "Left", "left", leftColor, INK, stateSize)
        button(isAccessory ? "B" : "Both", "both", bothColor, INK, bothSize)
          .frame(width: bothWidth)
        button(isAccessory ? "R" : "Right", "right", rightColor, CREAM, stateSize)
      }
    } else {
      VStack(spacing: gap) {
        HStack(spacing: gap) {
          button("Left", "left", leftColor, INK, stateSize)
          button("Right", "right", rightColor, CREAM, stateSize)
        }
        button("Both", "both", bothColor, INK, bothSize)
          .frame(height: bothHeight)
      }
    }
  }

  // The seven presets as three equal rows — Ida, even, Pingala — so every
  // target stays finger-sized instead of being one of seven slivers. The rows
  // are colour-coded by side and the labels carry the side letter, so there is
  // no guessing which end is which.
  private var blendGrid: some View {
    VStack(spacing: gap) {
      HStack(spacing: gap) {
        ForEach(Array(0..<BLEND_MID), id: \.self) { i in
          blendButton(BLEND_PRESETS[i], leftColor, INK)
        }
      }
      blendButton(BLEND_PRESETS[BLEND_MID], bothColor, INK)
      HStack(spacing: gap) {
        ForEach(Array((BLEND_MID + 1)..<BLEND_PRESETS.count), id: \.self) { i in
          blendButton(BLEND_PRESETS[i], rightColor, CREAM)
        }
      }
    }
  }

  func button(_ label: String, _ state: String, _ color: Color, _ ink: Color, _ size: CGFloat) -> some View {
    Button(intent: LogBreathIntent(state: state)) {
      Text(label)
        .font(.system(size: size, weight: .heavy))
        .minimumScaleFactor(0.5)
        .lineLimit(1)
        .foregroundColor(isAccessory ? .primary : ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(buttonFill(color))
        .clipShape(RoundedRectangle(cornerRadius: corner))
    }
    .buttonStyle(.plain)
  }

  func blendButton(_ preset: (label: String, right: Int), _ color: Color, _ ink: Color) -> some View {
    Button(intent: LogBlendIntent(right: preset.right)) {
      Text(preset.label)
        .font(.system(size: blendSize, weight: .heavy))
        .minimumScaleFactor(0.5)
        .lineLimit(1)
        .foregroundColor(isAccessory ? .primary : ink)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(buttonFill(color))
        .clipShape(RoundedRectangle(cornerRadius: corner))
    }
    .buttonStyle(.plain)
  }

  // Accessory widgets can't carry our palette (iOS tints them), so use a faint
  // wash there and the real cloth colour everywhere else.
  @ViewBuilder
  func buttonFill(_ color: Color) -> some View {
    if isAccessory {
      RoundedRectangle(cornerRadius: 6).fill(Color.white.opacity(0.22))
    } else {
      color
    }
  }
}

private extension View {
  // The dark card + LOG-NOW border, skipped for Lock-Screen accessory widgets.
  @ViewBuilder
  func widgetBackground(dark: Bool, due: Bool) -> some View {
    if dark {
      self
        .containerBackground(for: .widget) { BG_COLOR }
        // ContainerRelativeShape follows the tile's own corner radius, so the
        // LOG-NOW border traces the widget edge instead of a guessed rectangle.
        .overlay(
          ContainerRelativeShape()
            .stroke(due ? TEXT_COLOR : TEXT_COLOR.opacity(0.12), lineWidth: due ? 3 : 1)
        )
    } else {
      self.containerBackground(for: .widget) { Color.clear }
    }
  }
}

// MARK: - Small widget = the app logo

// The lens mark fills the widget; each of its three regions is a Button wired to
// the existing log intent and is hit-tested by its own shape.
struct LogoSmallView: View {
  var entry: BreathEntry
  @Environment(\.widgetRenderingMode) private var mode

  private var fullColor: Bool { mode == .fullColor }

  var body: some View {
    GeometryReader { geo in
      let w = geo.size.width, h = geo.size.height
      ZStack {
        regionButton(.left, "left", "Left", centerX: w * 0.1875, w: w, h: h)
        regionButton(.right, "right", "Right", centerX: w * 0.8125, w: w, h: h)
        regionButton(.both, "both", "Both", centerX: w * 0.5, w: w, h: h)
        if entry.justLogged {
          Image(systemName: "checkmark.circle.fill")
            .font(.system(size: 15, weight: .bold))
            .foregroundStyle(fullColor ? INK : Color.primary)
            .position(x: w / 2, y: h * 0.16)
            .allowsHitTesting(false)
        }
      }
      .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
      .overlay(
        RoundedRectangle(cornerRadius: 22, style: .continuous)
          .stroke(TEXT_COLOR, lineWidth: entry.due ? 2 : 0)
          .allowsHitTesting(false)
      )
    }
    .padding(8)
    // Grow into the content margins so the mark fills the tile.
    .ignoresSafeArea()
    .containerBackground(for: .widget) { BG_COLOR }
  }

  // Fill + label for a region. In tinted/accented mode colour is stripped, so
  // the three lenses are told apart by opacity instead (left bright, both
  // mid, right dim), with left and right accentable and both kept neutral.
  private func fill(_ region: LensRegion) -> Color {
    if fullColor {
      switch region {
      case .left: return LEFT_COLOR
      case .both: return BOTH_COLOR
      case .right: return RIGHT_COLOR
      }
    }
    switch region {
    case .left: return Color.white
    case .both: return Color.white.opacity(0.6)
    case .right: return Color.white.opacity(0.3)
    }
  }

  private func labelColor(_ region: LensRegion) -> Color {
    if fullColor { return region == .right ? CREAM : INK }
    return region == .right ? Color.white : INK
  }

  private func regionButton(_ region: LensRegion, _ state: String, _ label: String,
                            centerX: CGFloat, w: CGFloat, h: CGFloat) -> some View {
    Button(intent: LogBreathIntent(state: state)) {
      ZStack {
        LensRegionShape(region: region)
          .fill(fill(region))
          .widgetAccentable(region != .both)
        Text(label)
          .font(.system(size: region == .both ? 12 : 15, weight: .heavy, design: .rounded))
          .minimumScaleFactor(0.6)
          .lineLimit(1)
          .foregroundStyle(labelColor(region))
          .frame(width: w * (region == .both ? 0.22 : 0.34))
          .position(x: centerX, y: h / 2)
      }
      .frame(width: w, height: h)
      .contentShape(LensRegionShape(region: region))
    }
    .buttonStyle(.plain)
    .accessibilityLabel("Log \(label)")
  }
}

// MARK: - Widget

// Two separate widgets rather than one that changes mode on its own: you pick
// which to add, and the one on your screen stays as you chose it. Both offer
// every practical size, so you can add whichever size you want (iOS has no
// resize — remove and re-add at another size).
struct AvirLogWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "AvirLogWidget", provider: Provider()) { entry in
      AvirLogWidgetView(entry: entry, advanced: false)
    }
    .configurationDisplayName("Breath Log")
    .description("Tap Left, Both or Right. Lights up when it's time to log.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
  }
}

// The advanced counterpart: same widget, preset-blend buttons instead of
// Left/Both/Right. Shown as its own choice in the widget gallery.
struct AvirLogBlendWidget: Widget {
  var body: some WidgetConfiguration {
    StaticConfiguration(kind: "AvirLogBlendWidget", provider: Provider()) { entry in
      AvirLogWidgetView(entry: entry, advanced: true)
    }
    .configurationDisplayName("Breath Blend")
    .description("Tap a preset blend — how open each nostril is. Lights up when it's time to log.")
    .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular])
  }
}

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
