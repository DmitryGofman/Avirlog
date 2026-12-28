// Renders the widget's SwiftUI views to PNGs, for design review without a phone.
//
// Built with the widget's own sources (-D WIDGET_SNAPSHOT drops the widget's
// @main) and run in an iOS Simulator by .github/workflows/widget-snapshots.yml:
//   swiftc -parse-as-library -D WIDGET_SNAPSHOT ... Snapshots.swift -o snapshots
//   xcrun simctl spawn booted ./snapshots <out-dir>
// Not part of the app or the widget extension.
import SwiftUI
import WidgetKit
import ImageIO
import UniformTypeIdentifiers

@main
struct SnapshotTool {
  @MainActor
  static func main() {
    let out = CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "."
    let now = Date()
    func ago(_ minutes: Double) -> Date { now.addingTimeInterval(-minutes * 60) }
    let day: [LogPoint] = [
      LogPoint(state: "right", at: ago(420)), LogPoint(state: "right", at: ago(330)),
      LogPoint(state: "both", at: ago(250)), LogPoint(state: "left", at: ago(170)),
      LogPoint(state: "left", at: ago(95)), LogPoint(state: "left", at: ago(25)),
    ]
    // Quick taps are one reading, and the last one counts.
    let noon = Calendar.current.date(bySettingHour: 12, minute: 0, second: 0, of: now)!
    let burst = (0..<30).map { LogPoint(state: $0 < 29 ? "left" : "right", at: noon.addingTimeInterval(Double($0))) }
    let apart = LogPoint(state: "left", at: noon.addingTimeInterval(61))
    let counted = BreathSummary(burst + [apart], at: noon.addingTimeInterval(120)).today.map(\.state)
    guard counted == ["right", "left"] else { print("quick taps counted wrongly: \(counted)"); exit(1) }
    let states: [(String, BreathEntry)] = [
      ("1-first-day", BreathEntry(date: now, due: false, justLogged: false, summary: BreathSummary([], at: now))),
      ("2-logged", BreathEntry(date: now, due: false, justLogged: false, summary: BreathSummary(day, at: now))),
      ("3-log-now", BreathEntry(date: now, due: true, justLogged: false, summary: BreathSummary(day, at: now))),
    ]
    let system: [(String, WidgetFamily, CGSize)] = [
      ("small", .systemSmall, CGSize(width: 170, height: 170)),
      ("medium", .systemMedium, CGSize(width: 364, height: 170)),
      ("large", .systemLarge, CGSize(width: 364, height: 382)),
    ]
    let accessory: [(String, WidgetFamily, CGSize)] = [
      ("lock-rectangle", .accessoryRectangular, CGSize(width: 172, height: 76)),
      ("lock-circle", .accessoryCircular, CGSize(width: 76, height: 76)),
      ("lock-inline", .accessoryInline, CGSize(width: 260, height: 26)),
    ]

    var looks: [(String, SkinLook)] = []
    for cloth in ["stitched", "linen", "silk"] {
      var l = SkinLook()
      l.skin = "flags"
      l.cloth = cloth
      looks.append((cloth, l))
    }
    var split = SkinLook()
    split.skin = "split"
    looks.append(("split", split))
    // A theme with pale colours, to check the lettering.
    var pale = split
    pale.split = SkinSides(left: "#8DB0F5", both: "#C3A0F0", right: "#F58E82")
    looks.append(("split-midnight", pale))

    for (id, base) in [("glass-split", split), ("glass-split-midnight", pale), ("glass-stitched", looks[0].1)] {
      var l = base
      l.glass = true
      looks.append((id, l))
    }

    WidgetSkin.forcedDay = WidgetSkin.SkyDay(sun: "↑6:35 ↓16:39", moon: "↑14:51 ↓4:52", phase: 0.44)
    let justNow = BreathEntry(date: now, due: false, justLogged: true,
                              summary: BreathSummary(day + [LogPoint(state: "right", at: ago(0.1))], at: now))
    for (id, look) in looks {
      WidgetSkin.forced = look
      let dir = "\(out)/\(id)"
      try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
      WidgetSkin.forcedTip = nil
      for (stateName, entry) in states + [("4-just-logged", justNow)] {
        // The longest line for the right side in src/lib/swara.ts.
        if stateName == "4-just-logged" { WidgetSkin.forcedTip = "Do the shopping, or sell what you no longer need." }
        for (name, family, size) in system {
          tile(AvirLogWidgetView(entry: entry, advanced: false, familyOverride: family), look, entry.due, family, size,
               "\(dir)/widget-\(name)-\(stateName).png")
        }
      }
      WidgetSkin.forcedTip = nil
      for (name, family, size) in system {
        tile(AvirLogWidgetView(entry: states[1].1, advanced: true, familyOverride: family), look, false, family, size,
             "\(dir)/blend-\(name).png")
      }
      for (kind, logged, advanced) in [("open", false, false), ("blend", false, true), ("logged", true, false)] {
        save(BreathActivityView(endsAt: now.addingTimeInterval(18 * 60 + 32), logged: logged, stale: false, advanced: advanced)
               .frame(width: 370)
               .background {
                 if look.isGlass {
                   // A bright wallpaper, blurred as iOS does it.
                   LinearGradient(colors: [.orange, .pink, .cyan], startPoint: .topLeading, endPoint: .bottomTrailing)
                   Color.black.opacity(0.42)
                 } else if look.isSplit { Color.white } else { look.nearColor }
               }
               .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
               .padding(12),
             "\(dir)/live-activity-\(kind).png")
      }
      // Lock Screen widgets: iOS draws them in one colour on the wallpaper.
      for (name, family, size) in accessory {
        for advanced in [false, true] where !advanced || family == .accessoryRectangular {
          save(AvirLogWidgetView(entry: states[1].1, advanced: advanced, familyOverride: family)
                 .frame(width: size.width, height: size.height)
                 .padding(14)
                 .background(LinearGradient(colors: [Color(white: 0.28), Color(white: 0.12)], startPoint: .top, endPoint: .bottom))
                 .environment(\.colorScheme, .dark),
               "\(dir)/\(name)\(advanced ? "-blend" : "").png")
        }
      }
    }
    print("snapshots written to \(out)")
  }

  // The renderer leaves out containerBackground, so it is drawn here.
  @MainActor
  static func tile<V: View>(_ view: V, _ look: SkinLook, _ due: Bool, _ family: WidgetFamily, _ size: CGSize, _ path: String) {
    save(view
           .frame(width: size.width, height: size.height)
           .background {
             if look.isSplit { SkinColor.hex(look.split.left) }
             else { SkinValley(look: look, due: due, ground: family == .systemLarge ? 74 : 12) }
           }
           .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
           .padding(12), path)
  }

  @MainActor
  static func save<V: View>(_ view: V, _ path: String) {
    let renderer = ImageRenderer(content: view)
    renderer.scale = 3
    guard let image = renderer.cgImage,
          let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: path) as CFURL, UTType.png.identifier as CFString, 1, nil)
    else { print("could not render \(path)"); return }
    CGImageDestinationAddImage(dest, image, nil)
    CGImageDestinationFinalize(dest)
  }
}
