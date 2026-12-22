import SwiftUI

// The app's two skins, Flags and Split, drawn in SwiftUI. Linked into every
// target (targets/_shared), so the widgets, the Live Activity, the Dynamic
// Island and the watch app all draw the same pictures.
//
// Colours are worked out by the phone app (src/lib/skins.ts) and arrive as one
// JSON string, "look": nothing here knows about themes.

// MARK: - Look

struct SkinHue: Codable, Equatable {
  var top: String
  var hem: String
  var ink: String
  var edge: String
}

struct SkinSides<T: Codable & Equatable>: Codable, Equatable {
  var left: T
  var both: T
  var right: T
  subscript(_ state: String) -> T { state == "left" ? left : (state == "right" ? right : both) }
}

struct SkinLook: Codable, Equatable {
  var skin = "split"
  var cloth = "stitched"
  var flags = SkinSides(
    left: SkinHue(top: "#4A509A", hem: "#282250", ink: "#EFEBF8", edge: "#8E93C4"),
    both: SkinHue(top: "#625E70", hem: "#363240", ink: "#EFEBF8", edge: "#C9C4D4"),
    right: SkinHue(top: "#9A5040", hem: "#5A2824", ink: "#F5E3BE", edge: "#E0A88F"))
  var split = SkinSides(left: "#23507C", both: "#C9C4D4", right: "#B04F28")
  // The valley behind the flags (the watch is not sent these and keeps the originals).
  var day: [String]? = nil
  var due: [String]? = nil
  var far: String? = nil
  var near: String? = nil
  var rod: String? = nil
  /// The glass finish (Settings, Look). Missing from older versions of the app.
  var glass: Bool? = nil

  /// The original skin until the app has sent one, or if it cannot be read.
  static func parse(_ raw: String?) -> SkinLook {
    guard let data = raw?.data(using: .utf8),
          let look = try? JSONDecoder().decode(SkinLook.self, from: data) else { return SkinLook() }
    return look
  }

  var isSplit: Bool { skin == "split" }
  var isGlass: Bool { glass == true }
  /// Both sides are deep enough for white letters.
  var isDeep: Bool { SkinColor.isDark(split.left) && SkinColor.isDark(split.right) }
  var sky: [Color] { (day ?? ["#5B7187", "#9FB2B8"]).map(SkinColor.hex) }
  var sunset: [Color] { (due ?? ["#C9733A", "#F2C27C"]).map(SkinColor.hex) }
  var farColor: Color { SkinColor.hex(far ?? "#6E818C") }
  var nearColor: Color { SkinColor.hex(near ?? "#2F3541") }
  var rodColor: Color { SkinColor.hex(rod ?? "#6A4527") }

  /// One flat colour for a side: the day's strip, small marks.
  func color(_ state: String) -> Color {
    isSplit ? SkinColor.hex(split[state]) : SkinColor.mix(flags[state].top, "#FFFFFF", 0.18)
  }
}

enum SkinColor {
  static let ink = hex("#1D2733")
  static let dueStrip = hex("#FBE3B5")

  static func rgb(_ s: String) -> (Double, Double, Double) {
    let h = s.hasPrefix("#") ? String(s.dropFirst()) : s
    guard h.count == 6, let v = UInt32(h, radix: 16) else { return (0.5, 0.5, 0.5) }
    return (Double((v >> 16) & 0xFF) / 255, Double((v >> 8) & 0xFF) / 255, Double(v & 0xFF) / 255)
  }
  static func hex(_ s: String) -> Color {
    let c = rgb(s)
    return Color(red: c.0, green: c.1, blue: c.2)
  }
  static func mix(_ a: String, _ b: String, _ t: Double) -> Color {
    let (x, y) = (rgb(a), rgb(b))
    return Color(red: x.0 + (y.0 - x.0) * t, green: x.1 + (y.1 - x.1) * t, blue: x.2 + (y.2 - x.2) * t)
  }
  private static func luminance(_ s: String) -> Double {
    func f(_ v: Double) -> Double { v <= 0.03928 ? v / 12.92 : pow((v + 0.055) / 1.055, 2.4) }
    let c = rgb(s)
    return 0.2126 * f(c.0) + 0.7152 * f(c.1) + 0.0722 * f(c.2)
  }
  static func isDark(_ s: String) -> Bool {
    let l = luminance(s)
    return 1.05 / (l + 0.05) >= (l + 0.05) / (luminance("#1D2733") + 0.05)
  }
  /// Text on a fill: white or ink, whichever stands out more.
  static func on(_ s: String) -> Color { isDark(s) ? .white : ink }
}

func skinSideName(_ state: String) -> String {
  state == "left" ? "Left" : (state == "right" ? "Right" : "Both")
}

// MARK: - Glass

/// A pane of glass, drawn: a sheen from above and a bright rim. A widget cannot
/// see what lies behind it, so Apple's own effect has nothing to bend there.
struct SkinGlass<S: InsettableShape>: View {
  var shape: S
  var wash: Color = .clear
  var rim: CGFloat = 1
  var body: some View {
    ZStack {
      shape.fill(wash)
      shape.fill(LinearGradient(stops: [
        .init(color: .white.opacity(0.36), location: 0), .init(color: .white.opacity(0.08), location: 0.42),
        .init(color: .clear, location: 0.7), .init(color: .white.opacity(0.14), location: 1),
      ], startPoint: .top, endPoint: .bottom))
      shape.strokeBorder(LinearGradient(colors: [.white.opacity(0.9), .white.opacity(0.18), .white.opacity(0.55)],
                                        startPoint: .topLeading, endPoint: .bottomTrailing), lineWidth: rim)
    }
    .allowsHitTesting(false)
  }
}

/// The two sides as they look through frosted glass: the edge between them soft.
struct SkinFrost: View {
  var look: SkinLook
  var share: CGFloat
  var soft: CGFloat
  var body: some View {
    LinearGradient(stops: [
      .init(color: SkinColor.hex(look.split.left), location: max(0, share - soft)),
      .init(color: SkinColor.hex(look.split.right), location: min(1, share + soft)),
    ], startPoint: .leading, endPoint: .trailing)
  }
}

// MARK: - Emblems

/// A disc with a smaller one taken out of it. Drawn as two arcs, because
/// `Path.subtracting` needs iOS 17 and this file is in the app target too.
struct SkinMoon: Shape {
  func path(in rect: CGRect) -> Path {
    let r = min(rect.width, rect.height) / 2
    let c = CGPoint(x: rect.midX, y: rect.midY)
    let bite = r * 0.82
    let dx = r * 0.42
    let dy = r * -0.16
    let away = Double((dx * dx + dy * dy).squareRoot())
    guard away > 0 else { return Path() }
    let (R, B) = (Double(r), Double(bite))
    let toward = atan2(Double(dy), Double(dx))
    // Half the angle between the two horns, seen from each centre.
    let outer = acos((R * R + away * away - B * B) / (2 * R * away))
    let inner = acos((B * B + away * away - R * R) / (2 * B * away))
    var p = Path()
    p.addRelativeArc(center: c, radius: r, startAngle: .radians(toward + outer), delta: .radians(2 * .pi - 2 * outer))
    p.addRelativeArc(
      center: CGPoint(x: c.x + dx, y: c.y + dy), radius: bite,
      startAngle: .radians(toward + .pi + inner), delta: .radians(-2 * inner))
    p.closeSubpath()
    return p
  }
}

struct SkinSun: Shape {
  func path(in rect: CGRect) -> Path {
    let r = min(rect.width, rect.height) / 2
    let c = CGPoint(x: rect.midX, y: rect.midY)
    var p = Path(ellipseIn: CGRect(x: c.x - r * 0.58, y: c.y - r * 0.58, width: r * 1.16, height: r * 1.16))
    for i in 0..<8 {
      let a = Double(i) * .pi / 4
      func at(_ x: Double, _ y: Double) -> CGPoint {
        CGPoint(x: c.x + CGFloat(x * cos(a) - y * sin(a)) * r, y: c.y + CGFloat(x * sin(a) + y * cos(a)) * r)
      }
      p.move(to: at(-0.12, -0.72))
      p.addLine(to: at(0.12, -0.72))
      p.addLine(to: at(0, -1))
      p.closeSubpath()
    }
    return p
  }
}

struct SkinEmblem: View {
  var state: String
  var color: Color
  var inner: Color
  var body: some View {
    switch state {
    case "left": SkinMoon().fill(color)
    case "right": SkinSun().fill(color)
    default:
      ZStack {
        Circle().fill(color)
        Circle().trim(from: 0, to: 0.5).rotation(.degrees(-90)).fill(inner).padding(2)
      }
    }
  }
}

// MARK: - Flag

// A hanging flag's outline, caught mid-sway: still at the rod, drifting more
// toward the hem. `phase` keeps neighbours from hanging alike.
struct SkinFlagShape: Shape {
  var cloth: String
  var phase: Double
  var inset: CGFloat = 0

  func path(in rect: CGRect) -> Path {
    let w = rect.width, h = rect.height
    let sway = min(2.6, w * 0.035)
    let point = min(w * 0.28, h * 0.13)
    func dx(_ y: CGFloat) -> CGFloat { sway * CGFloat(sin(Double(y / h) * 5.2 + phase)) * (y / h) }
    let body = cloth == "stitched" ? h - point : (cloth == "linen" ? h * 0.93 : h)
    let steps = 14
    var p = Path()
    for i in 0...steps {
      let y = inset + (body - inset * (cloth == "stitched" ? 1.6 : 2)) * CGFloat(i) / CGFloat(steps)
      let pt = CGPoint(x: rect.minX + sway + inset + dx(y), y: rect.minY + y)
      if i == 0 { p.move(to: pt) } else { p.addLine(to: pt) }
    }
    if cloth == "stitched" { p.addLine(to: CGPoint(x: rect.midX + dx(h), y: rect.minY + h - inset * 1.2)) }
    if cloth == "silk" { p.addLine(to: CGPoint(x: rect.midX + dx(h), y: rect.minY + h - point * 1.3 - inset)) }
    for i in stride(from: steps, through: 0, by: -1) {
      let y = inset + (body - inset * (cloth == "stitched" ? 1.6 : 2)) * CGFloat(i) / CGFloat(steps)
      p.addLine(to: CGPoint(x: rect.maxX - sway - inset + dx(y), y: rect.minY + y))
    }
    p.closeSubpath()
    return p
  }
}

struct SkinFringe: Shape {
  func path(in rect: CGRect) -> Path {
    var p = Path()
    var x = rect.minX + 3.5
    while x < rect.maxX - 2.5 {
      p.move(to: CGPoint(x: x, y: rect.maxY - rect.height * 0.075))
      p.addLine(to: CGPoint(x: x, y: rect.maxY))
      x += 3
    }
    return p
  }
}

struct SkinFlag: View {
  var state: String
  var look: SkinLook
  /// Drawn in one colour, for the Lock Screen and tinted Home Screens.
  var mono = false
  var name: String? = nil
  var nameSize: CGFloat = 16
  var detail: String? = nil
  var emblem = true
  var phase: Double = 0
  /// Brighter when it was just logged, dimmer beside one that was.
  var light: Double = 0

  var body: some View {
    let hue = look.flags[state]
    let shape = SkinFlagShape(cloth: look.cloth, phase: phase)
    let ink = mono ? Color.white : SkinColor.hex(hue.ink)
    GeometryReader { g in
      let w = g.size.width, h = g.size.height
      let mark = min(w * 0.42, h * 0.27)
      // Nearly upright folds, whatever the flag's proportions.
      let lean = 0.14 * w / max(h, 1) * min(1, w / max(h, 1))
      ZStack {
        if look.cloth == "linen" {
          SkinFringe().stroke(mono ? Color.white.opacity(0.7) : SkinColor.hex(hue.hem), lineWidth: 1.2)
        }
        if mono {
          shape.fill(Color.white.opacity(0.26))
          shape.stroke(Color.white.opacity(0.85), lineWidth: 1)
        } else {
          shape.fill(LinearGradient(colors: [SkinColor.hex(hue.top), SkinColor.hex(hue.hem)], startPoint: .top, endPoint: .bottom))
          // Folds: light and shade across the cloth, a little on the slant.
          shape.fill(LinearGradient(stops: Self.folds, startPoint: UnitPoint(x: 0, y: 0.5 - lean), endPoint: UnitPoint(x: 1, y: 0.5 + lean)))
          if look.cloth == "stitched" {
            shape.stroke(SkinColor.hex(hue.edge).opacity(0.8), lineWidth: 0.8)
            if w > 34 {
              SkinFlagShape(cloth: look.cloth, phase: phase, inset: min(5, w * 0.08))
                .stroke(SkinColor.hex(hue.edge).opacity(0.5), style: StrokeStyle(lineWidth: 0.8, dash: [3, 3]))
            }
          }
          if look.cloth == "linen" && h > 60 {
            VStack(spacing: 2) {
              Rectangle().frame(height: max(2, h * 0.018))
              Rectangle().frame(height: max(1, h * 0.008))
            }
            .foregroundColor(ink)
            .frame(maxHeight: .infinity, alignment: .bottom)
            .padding(.bottom, h * 0.15)
            .padding(.horizontal, 3)
          }
        }
        VStack(spacing: h * 0.045) {
          if emblem {
            SkinEmblem(state: state, color: ink, inner: mono ? .black.opacity(0.6) : SkinColor.hex(hue.hem))
              .frame(width: mark, height: mark)
          }
          if let name {
            VStack(spacing: 0) {
              Text(name).font(.system(size: nameSize, weight: .semibold))
              if let detail { Text(detail).font(.system(size: max(11, nameSize * 0.55), weight: .medium)) }
            }
            .lineLimit(1)
            .minimumScaleFactor(0.55)
            .foregroundColor(ink)
          }
        }
        .padding(.horizontal, 3)
        .frame(width: w, height: h * (look.cloth == "stitched" ? 0.9 : 0.86))
        .frame(maxHeight: .infinity, alignment: .top)
      }
      .brightness(mono ? 0 : light)
    }
  }

  private static let folds: [Gradient.Stop] = [
    .init(color: .white.opacity(0.16), location: 0), .init(color: .black.opacity(0.18), location: 0.22),
    .init(color: .white.opacity(0.18), location: 0.42), .init(color: .black.opacity(0.15), location: 0.62),
    .init(color: .white.opacity(0.15), location: 0.82), .init(color: .black.opacity(0.2), location: 1),
  ]
}

struct SkinRod: View {
  var look: SkinLook
  var mono = false
  var body: some View {
    Capsule()
      .fill(mono ? AnyShapeStyle(Color.white.opacity(0.8))
              : AnyShapeStyle(LinearGradient(colors: [look.rodColor.opacity(0.9), look.rodColor], startPoint: .top, endPoint: .bottom)))
      .frame(height: 5)
  }
}

// MARK: - Valley

private struct SkinRidge: Shape {
  var points: [(CGFloat, CGFloat)]
  func path(in r: CGRect) -> Path {
    var p = Path()
    p.move(to: CGPoint(x: r.minX, y: r.maxY))
    for (x, y) in points { p.addLine(to: CGPoint(x: r.minX + x * r.width, y: r.minY + y * r.height)) }
    p.addLine(to: CGPoint(x: r.maxX, y: r.maxY))
    p.closeSubpath()
    return p
  }
}

/// The flags' background. `ground` is how much of the foot is solid near ground,
/// where the text goes. The sky turns to sunset when a reminder is due.
struct SkinValley: View {
  var look: SkinLook
  var due: Bool
  var ground: CGFloat
  var body: some View {
    ZStack(alignment: .bottom) {
      LinearGradient(colors: due ? look.sunset : look.sky, startPoint: .top, endPoint: .bottom)
      VStack(spacing: 0) {
        ZStack(alignment: .bottom) {
          SkinRidge(points: [(0, 0.55), (0.2, 0.1), (0.38, 0.5), (0.62, 0.02), (0.82, 0.46), (1, 0.2)]).fill(look.farColor)
          SkinRidge(points: [(0, 0.78), (0.14, 0.66), (0.28, 0.64), (0.5, 0.74), (0.72, 0.78), (1, 0.6)]).fill(look.nearColor)
        }
        .frame(height: 56)
        look.nearColor.frame(height: ground)
      }
    }
  }
}

// MARK: - Split

/// The right-hand field with its wavy edge. `share` is Left's part, 0–1, and
/// slides when it changes.
struct SkinWave: Shape {
  var share: CGFloat
  var animatableData: CGFloat {
    get { share }
    set { share = newValue }
  }
  func path(in r: CGRect) -> Path {
    let x = r.minX + r.width * share, h = r.height
    let a = min(15, r.width * 0.045)
    var p = Path()
    p.move(to: CGPoint(x: x, y: r.minY - 2))
    p.addCurve(to: CGPoint(x: x, y: r.minY + h * 0.5),
               control1: CGPoint(x: x + a, y: r.minY + h * 0.18), control2: CGPoint(x: x - a, y: r.minY + h * 0.34))
    p.addCurve(to: CGPoint(x: x, y: r.maxY + 2),
               control1: CGPoint(x: x + a, y: r.minY + h * 0.66), control2: CGPoint(x: x - a, y: r.minY + h * 0.82))
    p.addLine(to: CGPoint(x: r.maxX + 40, y: r.maxY + 2))
    p.addLine(to: CGPoint(x: r.maxX + 40, y: r.minY - 2))
    p.closeSubpath()
    return p
  }
}

struct SkinField: View {
  var look: SkinLook
  var share: CGFloat
  var mono = false
  var body: some View {
    ZStack {
      if mono {
        // Left has a ground of its own, so both sides read as buttons.
        Color.white.opacity(0.12)
        SkinWave(share: share).fill(Color.white.opacity(0.34))
        SkinWave(share: share).stroke(Color.white, lineWidth: 1.5)
      } else {
        SkinColor.hex(look.split.left)
        SkinWave(share: share).fill(SkinColor.hex(look.split.right))
      }
    }
    .clipped()
  }
}

/// Where the edge rests: the side open now has more room (as in the app).
func skinShare(_ state: String?) -> CGFloat {
  state == "left" ? 0.66 : (state == "right" ? 0.34 : 0.5)
}

// MARK: - Small mark

/// The skin at icon size: the open side's flag, or a tiny split.
struct SkinGlyph: View {
  var look: SkinLook
  var state: String?
  var mono = false
  var body: some View {
    if look.isSplit {
      SkinField(look: look, share: skinShare(state), mono: mono)
    } else if let state {
      SkinFlag(state: state, look: look, mono: mono, emblem: false)
    } else {
      HStack(spacing: 2) {
        SkinFlag(state: "left", look: look, mono: mono, emblem: false)
        SkinFlag(state: "right", look: look, mono: mono, emblem: false, phase: 1)
      }
    }
  }
}
