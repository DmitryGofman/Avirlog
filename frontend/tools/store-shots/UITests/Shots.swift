import XCTest

// Opens the real app, already filled with logs by seed.ts, and takes the App
// Store pictures. Also tries the bottom bar and a switcher at the top of a
// screen: hold it, slide, let go.
final class Shots: XCTestCase {
  let app = XCUIApplication(bundleIdentifier: "com.avirlog.app")

  func shot(_ name: String) {
    let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    a.name = name
    a.lifetime = .keepAlways
    add(a)
  }
  func el(_ id: String) -> XCUIElement { app.descendants(matching: .any).matching(identifier: id).firstMatch }
  func at(_ e: XCUIElement) -> XCUICoordinate { e.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)) }

  func open() {
    app.launch()
    XCTAssertTrue(el("tab-log").waitForExistence(timeout: 60), "the app did not open on the Log screen")
    sleep(4)
  }
  func go(_ tab: String, _ name: String) {
    at(el("tab-\(tab)")).tap()
    sleep(3)
    shot(name)
  }

  func testSplit() {
    open()
    shot("1-log")
    go("history", "3-today")
    go("insights", "2-insights")
    app.swipeUp()
    sleep(2)
    let low = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.84))
    let high = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.34))
    low.press(forDuration: 0.05, thenDragTo: high, withVelocity: 500, thenHoldForDuration: 0.4)
    sleep(2)
    shot("4-clock")
    at(el("tab-history")).tap()
    sleep(1)
    at(el("history-view-all")).tap()
    sleep(2)
    shot("extra-history")
    go("settings", "extra-settings")
    at(el("settings-page-widgets")).tap()
    sleep(2)
    shot("extra-widgets-page")
    at(el("tab-log")).tap()
    sleep(1)
    at(el("log-learn-button")).tap()
    sleep(3)
    shot("7-notes")
  }

  func testFlags() {
    open()
    shot("5-flags")
  }

  func testGlass() {
    open()
    shot("6-glass")
    // Hold Log, slide to History, stay there a moment, let go.
    at(el("tab-log")).press(forDuration: 0.6, thenDragTo: at(el("tab-history")), withVelocity: 140, thenHoldForDuration: 1.5)
    sleep(3)
    shot("extra-after-slide")
    XCTAssertTrue(el("history-order-toggle").exists, "sliding the bar to History did not open it")
    // Sliding away and back changes nothing; a tap still works.
    at(el("tab-history")).press(forDuration: 0.4, thenDragTo: at(el("tab-history")), withVelocity: 140, thenHoldForDuration: 0.3)
    XCTAssertTrue(el("history-order-toggle").exists)
    // The switcher at the top slides in the same way.
    XCTAssertTrue(el("day-summary-card").waitForExistence(timeout: 5), "History did not open on today")
    at(el("history-view-today")).press(forDuration: 0.4, thenDragTo: at(el("history-view-all")), withVelocity: 140, thenHoldForDuration: 0.6)
    sleep(2)
    shot("extra-top-slide")
    XCTAssertFalse(el("day-summary-card").exists, "sliding the switcher to All days did not open it")
    go("tips", "extra-tips")
    at(el("tips-sources")).tap()
    sleep(1)
    shot("extra-tips-sources")
    XCTAssertTrue(el("tips-source").exists, "Sources did not show the books")
    at(el("tab-log")).tap()
    XCTAssertTrue(el("log-today").waitForExistence(timeout: 5), "a tap on Log did not open it")
  }
}
