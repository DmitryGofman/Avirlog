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

    // One folder per paper: the widget takes the colours of the chosen paper.
    for paperId in ["Newsprint", "Prism", "Grove", "Blush", "Midnight"] {
      Palette.forcedPaper = paperId
      try? FileManager.default.createDirectory(atPath: "\(out)/\(paperId)", withIntermediateDirectories: true)
      for scheme in [ColorScheme.light, .dark] {
        let mode = scheme == .dark ? "dark" : "light"
        // Dark renders show Midnight, as the app does in dark mode.
        Palette.use(scheme)
        for (stateName, entry) in states {
          for (name, family, size) in system {
            save(AvirLogWidgetView(entry: entry, advanced: false, familyOverride: family)
                   .frame(width: size.width, height: size.height)
                   .background(Palette.ground(scheme))
                   .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                   .padding(12)
                   .environment(\.colorScheme, scheme),
                 "\(out)/\(paperId)/widget-\(name)-\(stateName)-\(mode).png")
          }
        }
        // Breath Blend (advanced) widget.
        for (name, family, size) in system {
          save(AvirLogWidgetView(entry: states[1].1, advanced: true, familyOverride: family)
                 .frame(width: size.width, height: size.height)
                 .background(Palette.ground(scheme))
                 .clipShape(RoundedRectangle(cornerRadius: 22, style: .continuous))
                 .padding(12)
                 .environment(\.colorScheme, scheme),
               "\(out)/\(paperId)/blend-\(name)-\(mode).png")
        }
        // Live Activity on the Lock Screen.
        for (stateName, logged) in [("open", false), ("logged", true)] {
          save(BreathActivityView(endsAt: now.addingTimeInterval(18 * 60 + 32), logged: logged, stale: false, advanced: false)
                 .frame(width: 370)
                 .background(Palette.ground(scheme))
                 .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
                 .padding(12)
                 .environment(\.colorScheme, scheme),
               "\(out)/\(paperId)/live-activity-\(stateName)-\(mode).png")
        }
      }
    }
    Palette.forcedPaper = "Newsprint"
    // Lock Screen widgets: iOS draws them in one colour on the wallpaper.
    for (name, family, size) in accessory {
      save(AvirLogWidgetView(entry: states[1].1, advanced: false, familyOverride: family)
             .frame(width: size.width, height: size.height)
             .padding(14)
             .background(LinearGradient(colors: [Color(white: 0.28), Color(white: 0.12)], startPoint: .top, endPoint: .bottom))
             .environment(\.colorScheme, .dark),
           "\(out)/\(name).png")
    }
    print("snapshots written to \(out)")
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
