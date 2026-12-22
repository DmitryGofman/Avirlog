import XCTest

final class PhoneTests: XCTestCase {
  let app = XCUIApplication()
  let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")

  override func setUp() { continueAfterFailure = true }

  func shot(_ name: String) {
    let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    a.name = name
    a.lifetime = .keepAlways
    add(a)
  }
  func say(_ s: String) { print("CHECK \(s)") }

  func start(_ env: [String: String]) {
    app.launchEnvironment = env
    app.launch()
    let allow = home.buttons["Allow"]
    if allow.waitForExistence(timeout: 4) { allow.tap() }
    say("cards \(app.staticTexts["cards"].label)")
    say("pending \(app.staticTexts["pending"].label)")
  }

  func openGallery() {
    XCUIDevice.shared.press(.home)
    sleep(2)
    home.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.72)).press(forDuration: 2.5)
    sleep(1)
    shot("add-1")
    if home.buttons["Edit"].waitForExistence(timeout: 3) { home.buttons["Edit"].tap() }
    sleep(1)
    let add = home.buttons["Add Widget"]
    if add.waitForExistence(timeout: 3) { add.tap() }
    sleep(2)
    shot("add-2")
  }

  func addWidget() {
    // A fresh simulator needs a while before it lists our widget, and an open
    // gallery keeps the list it started with: leave it and open it again.
    sleep(20)
    let found = NSPredicate(format: "label CONTAINS 'AvirLog'")
    var row = home.collectionViews.cells.matching(found).firstMatch
    for i in 0..<8 {
      openGallery()
      let search = home.searchFields.firstMatch
      if search.waitForExistence(timeout: 5) { search.tap(); search.typeText("AvirLog") }
      sleep(3)
      row = home.collectionViews.cells.matching(found).firstMatch
      if row.exists { break }
      say("gallery try \(i): not listed yet")
      XCUIDevice.shared.press(.home)
      sleep(1)
      XCUIDevice.shared.press(.home)
      app.activate()
      sleep(12)
    }
    shot("add-3")
    if !row.exists { print(home.debugDescription); XCTFail("AvirLog is not in the widget gallery"); return }
    row.tap()
    sleep(3)
    shot("add-4")
    // The second page is the medium size.
    home.swipeLeft()
    sleep(1)
    let place = home.buttons.matching(NSPredicate(format: "label CONTAINS 'Add Widget'")).firstMatch
    if place.waitForExistence(timeout: 4) { place.tap() }
    sleep(2)
    if home.buttons["Done"].exists { home.buttons["Done"].tap() } else { XCUIDevice.shared.press(.home) }
    sleep(2)
    shot("add-5")
  }

  func tapWidget(_ label: String, _ name: String) {
    let side = label.replacingOccurrences(of: "Log ", with: "")
    let b = home.buttons.matching(NSPredicate(format: "label == %@ OR label BEGINSWITH %@", label, side)).firstMatch
    guard b.waitForExistence(timeout: 5) else {
      say("\(name): no button \(label)")
      print(home.debugDescription)
      shot("missing")
      XCTFail("no \(label) on the widget")
      return
    }
    say("\(name): \(label) at \(b.frame)")
    b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
    for i in 1...3 { usleep(700_000); shot("\(name)-\(i)") }
    sleep(1)
    let opened = app.state == .runningForeground
    say("\(name): app opened = \(opened)")
    XCTAssertFalse(opened, "the tap opened the app")
  }

  func test1WidgetTap() { widget("split") }
  func test7WidgetTapGlass() { widget("split", glass: true) }
  func test5WidgetTapFlags() { widget("flags") }
  func widget(_ skin: String, glass: Bool = false) {
    start(["RESET": "1", "SKIN": skin, "GLASS": glass ? "1" : "0"])
    addWidget()
    for (i, side) in ["Log Left", "Log Right", "Log Both"].enumerated() {
      tapWidget(side, "tap-\(i)")
      // On the Home Screen already, the home button would change the page.
      if app.state == .runningForeground { XCUIDevice.shared.press(.home) }
      sleep(9) // until "Logged" has gone again
    }
    app.activate()
    sleep(2)
    say("pending after taps \(app.staticTexts["pending"].label)")
    say("cards after taps \(app.staticTexts["cards"].label)")
    for side in ["left", "right", "both"] {
      XCTAssertTrue(app.staticTexts["pending"].label.contains(side), "\(side) was not logged")
    }
  }

  func live(_ env: [String: String], _ name: String, wait: Int, close: Bool = false) {
    start(env.merging(["RESET": "1"]) { a, _ in a })
    sleep(2)
    app.buttons["Book"].tap()
    sleep(2)
    say("\(name) booked: \(app.staticTexts["cards"].label)")
    XCUIDevice.shared.press(.home)
    if close { sleep(1); app.terminate() }
    for i in 1...(wait / 6) { sleep(6); if i % 2 == 0 { shot("\(name)-\(i * 6)s") } }
    XCUIDevice.shared.perform(NSSelectorFromString("pressLockButton"))
    sleep(2)
    XCUIDevice.shared.press(.home)
    sleep(2)
    shot("\(name)-lock")
    let b = home.buttons["Log Left"].firstMatch
    say("\(name) card on Lock Screen: \(b.exists)")
    XCTAssertTrue(b.exists, "no card")
    if b.exists {
      for n in ["Allow", "Always Allow"] where home.buttons[n].exists { home.buttons[n].tap(); sleep(2) }
      say("\(name): Left at \(b.frame), hittable \(b.isHittable)")
      b.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6)).tap()
      for i in 1...3 { usleep(700_000); shot("\(name)-pressed-\(i)") }
      sleep(4)
      let opened = app.state == .runningForeground
      say("\(name): app opened = \(opened)")
      XCTAssertFalse(opened, "pressing the card opened the app")
    }
    XCUIDevice.shared.press(.home)
    sleep(1)
    app.activate()
    sleep(2)
    say("\(name) after: \(app.staticTexts["cards"].label)")
    say("\(name) logs: \(app.staticTexts["pending"].label)")
    XCTAssertTrue(app.staticTexts["pending"].label.contains("left"), "the press was not logged")
  }
  func test2LiveWhenDue() { live(["INTERVAL": "60", "LEAD": "0"], "due", wait: 78) }
  func test4LiveAppClosed() { live(["INTERVAL": "60", "LEAD": "0"], "closed", wait: 78, close: true) }
  func test6LiveFlags() { live(["INTERVAL": "60", "LEAD": "0", "SKIN": "flags"], "flags", wait: 78) }
  func test8LiveGlass() { live(["INTERVAL": "60", "LEAD": "0", "GLASS": "1"], "glass", wait: 78) }
  func test3LiveBefore() { live(["INTERVAL": "90", "LEAD": "60"], "before", wait: 60) }
}
