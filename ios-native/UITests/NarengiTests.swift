import XCTest

/// Batch A of the iOS parity audit (2026-12-04): Narengi on iOS. The drawings are decorative and hidden from
/// VoiceOver; the DEBUG `-dashtanExposeDecorations` argument puts them in the tree with an identifier and her look as
/// the value (UITestLaunchHooks), so these tests see what is drawn.
final class NarengiTests: DashtanUITestCase {
    private let expose = ["-dashtanExposeDecorations"]

    /// One period only: Insights has fewer than two to work from and shows its empty card.
    private static func onePeriodVault() -> [String: Any] {
        var doc = seedVault()
        var days: [String: Any] = [:]
        for i in 0..<5 { days[addDays("2026-09-20", i)] = ["flow": "medium"] }
        doc["days"] = days
        return doc
    }

    /// Kept on success too: the screenshots are the evidence for the gap rows (the iOS parity audit batch A).
    private func shot(_ name: String) {
        let a = XCTAttachment(screenshot: app.screenshot()); a.name = name; a.lifetime = .keepAlways; add(a)
    }

    private func figure(_ id: String) -> XCUIElement { app.descendants(matching: .any)[id].firstMatch }

    /// A1: the «thinking» look beside the empty text (Insights.jsx StillCharacter, Android NarengiStill).
    func testNarengiIsOnScreenInInsightsEmptyState() {
        launch(Self.onePeriodVault(), args: expose)
        let tab = app.buttons[L("app.tabs.insights")].firstMatch
        XCTAssertTrue(tab.waitForExistence(timeout: 10), "no Insights tab"); tab.tap()
        XCTAssertTrue(showing(L("insights.empty.eyebrow")).waitForExistence(timeout: 10), "Insights is not showing its empty card")
        let still = figure("narengi-still")
        XCTAssertTrue(still.waitForExistence(timeout: 10), "no Narengi in the Insights empty state")
        XCTAssertEqual(still.value as? String, "thinking")
        // On screen, at the size the PWA draws her (96 tall), not a zero-size or off-screen frame.
        XCTAssertEqual(still.frame.height, 96, accuracy: 1)
        XCTAssertTrue(app.windows.firstMatch.frame.contains(still.frame), "Narengi is drawn off screen: \(still.frame)")
        shot("insights-empty")
    }

    /// The Calendar mascot is 112 tall, 96 up to 380 wide (index.css `@media(max-width:380px){.narengi{height:96px}}`,
    /// Android's narengiHeight). Run on "Dashtan Audit SE" for the narrow case and "Dashtan Audit" for the wide one.
    func testCalendarNarengiTakesTheNarrowScreenHeight() {
        launch(args: expose)
        let mascot = figure("narengi-mascot")
        XCTAssertTrue(mascot.waitForExistence(timeout: 10), "no Narengi on the Calendar")
        let width = app.windows.firstMatch.frame.width
        XCTAssertEqual(mascot.frame.height, width <= 380 ? 96 : 112, accuracy: 1, "on a \(width)pt-wide screen")
    }

    /// A2: tap 3 of a run sits her down (every look but «blanket», which is already lying down, has a seated drawing).
    func testTheThirdTapSitsHerDown() {
        var doc = Self.seedVault()
        var days = doc["days"] as! [String: Any]
        days[Self.today] = nil // nothing logged today: no comfort day, so no «blanket»
        doc["days"] = days
        launch(doc, args: expose)
        let mascot = figure("narengi-mascot")
        XCTAssertTrue(mascot.waitForExistence(timeout: 10), "no Narengi on the Calendar")
        let before = (mascot.value as? String ?? "").replacingOccurrences(of: "-blink", with: "")
        XCTAssertFalse(before.isEmpty)
        shot("calendar")
        for _ in 0..<3 { mascot.tap() }
        let seated = NSPredicate(format: "value BEGINSWITH 'sit'")
        if before != "blanket" {
            XCTAssertEqual(XCTWaiter.wait(for: [expectation(for: seated, evaluatedWith: mascot)], timeout: 3), .completed,
                           "three taps on \(before) did not sit her down (now \(mascot.value as? String ?? "?"))")
        }
    }
}
