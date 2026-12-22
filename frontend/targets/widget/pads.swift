import AppIntents
import SwiftUI
import WidgetKit

// The logging buttons of both skins, for the Home and Lock Screen widgets, the
// Live Activity card and the Dynamic Island.

// What the app has written for the widgets: the skin (src/lib/widgetBridge.ts,
// setWidgetLook) and the extras on the large size (setWidgetExtras).
enum WidgetSkin {
  /// Set only by the snapshot tool.
  static var forced: SkinLook? = nil
  static var forcedDay: SkyDay? = nil
  static var forcedTip: String? = nil

  static var look: SkinLook { forced ?? SkinLook.parse(SharedStore.defaults?.string(forKey: "look")) }

  struct SkyDay: Codable {
    var sun: String?
    var moon: String?
    var phase: Double?
  }

  /// Sunrise, sunset, moonrise, moonset and the phase on a date, if the app has
  /// sent them and they are switched on.
  static func sky(on date: Date) -> SkyDay? {
    if let forcedDay { return forcedDay }
    guard let data = SharedStore.defaults?.string(forKey: "skyDays")?.data(using: .utf8),
          let days = try? JSONDecoder().decode([String: SkyDay].self, from: data) else { return nil }
    let c = Calendar(identifier: .gregorian).dateComponents([.year, .month, .day], from: date)
    return days[String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)]
  }

  /// A suggestion for a log: the same one for as long as that log is the last.
  static func tip(_ log: LogPoint) -> String? {
    if let forcedTip { return forcedTip }
    guard let data = SharedStore.defaults?.string(forKey: "tips")?.data(using: .utf8),
          let tips = try? JSONDecoder().decode([String: [String]].self, from: data),
          let lines = tips[log.state], !lines.isEmpty else { return nil }
    return lines[abs(Int(log.at.timeIntervalSince1970)) % lines.count]
  }
}

/// How long the large widget shows the suggestion after a log.
let TIP_SHOW_SECONDS: TimeInterval = 600

// A log button. `live` picks the intent that runs in the app's process, which
// the Live Activity needs (see the note at the top of index.swift).
struct SideButton<Label: View>: View {
  var state: String
  var live: Bool
  @ViewBuilder var label: () -> Label
  var body: some View {
    Group {
      if live {
        Button(intent: LogBreathLiveIntent(state: state)) { face }
      } else {
        Button(intent: LogBreathIntent(state: state)) { face }
      }
    }
    .buttonStyle(.plain)
  }
  private var face: some View {
    label()
      .frame(maxWidth: .infinity, maxHeight: .infinity)
      .contentShape(Rectangle())
      // No .invalidatableContent() here: with it iOS no longer sees a button, and
      // every press opens the app instead (tools/phone-check catches this).
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Log \(skinSideName(state))")
  }
}

struct BlendButton<Label: View>: View {
  var right: Int
  var live: Bool
  @ViewBuilder var label: () -> Label
  var body: some View {
    Group {
      if live {
        Button(intent: LogBlendLiveIntent(right: right)) { face }
      } else {
        Button(intent: LogBlendIntent(right: right)) { face }
      }
    }
    .buttonStyle(.plain)
  }
  private var face: some View {
    label().frame(maxWidth: .infinity, maxHeight: .infinity).contentShape(Rectangle())
      .accessibilityElement(children: .ignore)
      .accessibilityLabel(right == 50 ? "Log Both, 50 / 50" : "Log \(right > 50 ? "Right" : "Left") \(max(right, 100 - right))%")
  }
}

struct LoggedMark: View {
  var size: CGFloat
  var body: some View {
    Image(systemName: "checkmark")
      .font(.system(size: size * 0.5, weight: .heavy))
      .foregroundColor(SkinColor.ink)
      .frame(width: size, height: size)
      .background(Circle().fill(.white))
      .transition(.scale.combined(with: .opacity))
  }
}

// Left, Both and Right.
struct TapPad: View {
  var look: SkinLook
  var live = false
  var mono = false
  var nameSize: CGFloat
  /// The side logged last, and whether that was a moment ago.
  var open: String? = nil
  var justLogged: String? = nil
  /// Today's count on each side, where there is room for it.
  var counts: ((String) -> String)? = nil
  var emblems = true
  var namesBoth = true

  var body: some View {
    if look.isSplit { splitPad } else { flagPad }
  }

  private var flagPad: some View {
    GeometryReader { g in
      let w = g.size.width, h = g.size.height
      let side = w * 0.365, mid = w * 0.15
      ZStack(alignment: .top) {
        HStack(alignment: .top, spacing: 0) {
          flag("left", h, phase: 0).frame(width: side, height: h - 2)
          Spacer(minLength: 0)
          flag("both", h, phase: 0.6).frame(width: mid, height: (h - 2) * 0.94)
          Spacer(minLength: 0)
          flag("right", h, phase: 1).frame(width: side, height: h - 2)
        }
        .padding(.top, 2)
        SkinRod(look: look, mono: mono).padding(.horizontal, -5)
      }
    }
  }

  private func flag(_ state: String, _ h: CGFloat, phase: Double) -> some View {
    let both = state == "both"
    return SideButton(state: state, live: live) {
      SkinFlag(state: state, look: look, mono: mono,
               name: both && !namesBoth ? nil : skinSideName(state),
               nameSize: both ? max(9, nameSize * 0.55) : nameSize,
               // On short flags the check mark takes the emblem's and the count's place.
               detail: both || (justLogged == state && h < 150) ? nil : counts?(state),
               emblem: (emblems && !(justLogged == state && counts != nil && h < 150)) || (both && !namesBoth), phase: phase,
               light: justLogged == nil ? 0 : (justLogged == state ? 0.08 : -0.07))
        .overlay(alignment: .bottom) {
          if justLogged == state { LoggedMark(size: both ? 20 : max(22, nameSize)).padding(.bottom, both ? 22 : 20) }
        }
    }
  }

  private var glass: Bool { look.isGlass && !mono }
  private var discInk: Color { mono || (glass && look.isDeep) ? .white : SkinColor.ink }

  private var splitPad: some View {
    GeometryReader { g in
      let w = g.size.width, h = g.size.height
      let share = skinShare(open)
      // The Lock Screen is only about 60 points high: a bigger disc there, so
      // "Both" is not cut short.
      let low = h < 80
      let disc = low ? min(h * 0.62, w * 0.3) : min(92, h * 0.46, w * 0.34)
      ZStack {
        SkinField(look: look, share: share, mono: mono).animation(.spring(duration: 0.6, bounce: 0.25), value: share)
        HStack(spacing: 0) {
          half("left", h).frame(width: w * share)
          half("right", h).frame(width: w * (1 - share))
        }
        SideButton(state: "both", live: live) {
          ZStack {
            if glass {
              SkinFrost(look: look, share: 0.5, soft: 0.3).clipShape(Circle())
                .shadow(color: .black.opacity(0.32), radius: 6, y: 3)
              SkinGlass(shape: Circle(), wash: look.isDeep ? .black.opacity(0.12) : .white.opacity(0.5), rim: 1.5)
            } else {
              Circle()
                .fill(mono ? Color.black.opacity(0.55) : .white)
                .overlay(Circle().stroke(.white, lineWidth: mono ? 1.5 : 0))
                .shadow(color: .black.opacity(mono ? 0 : 0.28), radius: 5, y: 3)
            }
            if justLogged == "both" {
              Image(systemName: "checkmark").font(.system(size: disc * 0.34, weight: .heavy)).foregroundColor(discInk)
            } else {
              Text("Both").font(.system(size: max(12, min(19, disc * 0.27)), weight: .semibold))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .padding(.horizontal, 2)
                .foregroundColor(discInk)
            }
          }
        }
        .frame(width: disc, height: disc)
        .position(x: w * share, y: h * (emblems && h > 150 ? 0.74 : (low ? 0.66 : 0.62)))
      }
    }
  }

  private func half(_ state: String, _ h: CGFloat) -> some View {
    let left = state == "left"
    let ink = mono ? Color.white : SkinColor.on(look.split[state])
    return SideButton(state: state, live: live) {
      VStack(alignment: left ? .leading : .trailing, spacing: 2) {
        if emblems && h > 150 {
          SkinEmblem(state: state, color: ink.opacity(0.9), inner: .clear).frame(width: 46, height: 46).padding(.bottom, 6)
        }
        Text(skinSideName(state)).font(.system(size: nameSize, weight: .semibold))
        if let counts { Text(counts(state)).font(.system(size: 13, weight: .medium)) }
        if justLogged == state { LoggedMark(size: 24).padding(.top, 3) }
      }
      .lineLimit(1)
      .minimumScaleFactor(0.6)
      .foregroundColor(ink)
      .padding(left ? .leading : .trailing, h > 150 ? 18 : (h < 90 ? 10 : 13))
      .padding(.top, h > 150 ? 18 : (h < 90 ? 7 : 12))
      .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: left ? .topLeading : .topTrailing)
    }
  }
}

// The seven balances, 100 Left to 100 Right. Small squares are too narrow for
// one row, so there they hang in two.
struct BlendPad: View {
  var look: SkinLook
  var live = false
  var mono = false
  var textSize: CGFloat
  var twoRows = false

  var body: some View {
    if twoRows {
      VStack(spacing: 6) {
        row(Array(0...BLEND_MID))
        row(Array((BLEND_MID + 1)..<BLEND_PRESETS.count))
      }
    } else {
      row(Array(0..<BLEND_PRESETS.count))
    }
  }

  private func row(_ items: [Int]) -> some View {
    ZStack(alignment: .top) {
      HStack(alignment: .top, spacing: look.isSplit ? 5 : 4) {
        ForEach(items, id: \.self) { i in cell(BLEND_PRESETS[i].right, i) }
      }
      .padding(.top, look.isSplit ? 0 : 2)
      if !look.isSplit { SkinRod(look: look, mono: mono).padding(.horizontal, -4) }
    }
  }

  @ViewBuilder
  private func cell(_ right: Int, _ i: Int) -> some View {
    let state = right > 50 ? "right" : (right < 50 ? "left" : "both")
    let most = max(right, 100 - right)
    BlendButton(right: right, live: live) {
      if look.isSplit {
        GeometryReader { g in
          ZStack {
            if mono {
              Color.white.opacity(0.16)
              HStack(spacing: 0) {
                Spacer(minLength: 0)
                Color.white.opacity(0.34).frame(width: g.size.width * CGFloat(right) / 100)
              }
            } else {
              HStack(spacing: 0) {
                SkinColor.hex(look.split.left).frame(width: g.size.width * CGFloat(100 - right) / 100)
                SkinColor.hex(look.split.right)
              }
            }
            Text("\(most)")
              .font(.system(size: textSize, weight: .semibold).monospacedDigit())
              .minimumScaleFactor(0.6)
              .foregroundColor(mono ? .white : SkinColor.on(look.split[state == "both" ? "left" : state]))
          }
        }
        .clipShape(RoundedRectangle(cornerRadius: 12, style: .continuous))
        .overlay {
          if look.isGlass && !mono {
            SkinGlass(shape: RoundedRectangle(cornerRadius: 12, style: .continuous))
          } else {
            RoundedRectangle(cornerRadius: 12, style: .continuous).stroke(.white.opacity(0.5), lineWidth: 1)
          }
        }
      } else {
        // The longer the flag, the more open that side.
        GeometryReader { g in
          SkinFlag(state: state, look: look, mono: mono, name: "\(most)", nameSize: textSize, emblem: false, phase: Double(i) * 0.5)
            .frame(height: g.size.height * (0.5 + 0.5 * CGFloat(most) / 100))
        }
      }
    }
  }
}

// The lit part of the moon, as in the app's moonLitPath.
struct MoonPhase: View {
  var phase: Double
  var size: CGFloat
  var body: some View {
    ZStack {
      Circle().fill(Color(red: 0.165, green: 0.176, blue: 0.227))
      Path { p in
        let r = Double(size) / 2 - 0.5, c = Double(size) / 2
        let k = cos(2 * .pi * phase), dir = phase < 0.5 ? 1.0 : -1.0
        for i in 0...20 {
          let a = -Double.pi / 2 + Double.pi * Double(i) / 20
          let pt = CGPoint(x: c + dir * r * cos(a), y: c + r * sin(a))
          if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
        }
        for i in stride(from: 20, through: 0, by: -1) {
          let a = -Double.pi / 2 + Double.pi * Double(i) / 20
          p.addLine(to: CGPoint(x: c + dir * r * k * cos(a), y: c + r * sin(a)))
        }
        p.closeSubpath()
      }
      .fill(Color(red: 0.945, green: 0.925, blue: 0.847))
    }
    .frame(width: size, height: size)
  }
}
