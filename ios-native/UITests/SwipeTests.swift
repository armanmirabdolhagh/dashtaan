import XCTest

/// B1/B2 of the iOS parity audit (2026-12-04): a swipe steps the calendar's month and the yoga poses, as
/// SwipeArea.jsx does. In RTL a rightward drag is next. The buttons stay.
final class SwipeTests: DashtanUITestCase {
    /// A month's title: «مهر ۱۴۰۵» for the pinned today (2026-10-03).
    private func month(_ n: Int) -> XCUIElement {
        app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", L("month.jalali.\(n)"))).firstMatch
    }

    private func drag(_ dx: CGFloat, _ dy: CGFloat = 0, at y: CGFloat = 0.45) {
        let w = app.windows.firstMatch
        let start = w.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: y))
        start.press(forDuration: 0.05, thenDragTo: start.withOffset(CGVector(dx: dx, dy: dy)))
    }

    /// From a day in the second week of the month on screen.
    private func dragGrid(_ dx: CGFloat, _ dy: CGFloat = 0) {
        let day = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH 'calendar.day.'")).element(boundBy: 10)
        let start = day.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        start.press(forDuration: 0.05, thenDragTo: start.withOffset(CGVector(dx: dx, dy: dy)))
    }

    func testTheMonthFollowsASwipe() {
        launch()
        XCTAssertTrue(month(7).waitForExistence(timeout: 15), "the calendar is not on مهر")
        // Rightward from a day in the grid (most of the month is Buttons; the drag must still reach the swipe).
        let day = app.buttons["calendar.day.2026-09-27"]
        XCTAssertTrue(day.waitForExistence(timeout: 5), "no day in the grid")
        // Up until the grid's second week is clear of the floating bottom bar (on an SE it starts under it).
        let floor = app.windows.firstMatch.frame.maxY - 140
        for _ in 0..<6 where day.frame.maxY > floor {
            let from = app.windows.firstMatch.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.6))
            from.press(forDuration: 0.05, thenDragTo: from.withOffset(CGVector(dx: 0, dy: -120)))
        }
        let start = day.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        start.press(forDuration: 0.05, thenDragTo: start.withOffset(CGVector(dx: 160, dy: 0)))
        XCTAssertTrue(month(8).waitForExistence(timeout: 5), "a rightward swipe on the grid did not show the next month")
        XCTAssertFalse(app.buttons[L("calendar.daySheet.closeAriaLabel")].firstMatch.exists, "the swipe opened the day it started on")
        dragGrid(-160)                                // leftward: the month before
        XCTAssertTrue(month(7).waitForExistence(timeout: 5), "a leftward swipe did not show the month before")
        dragGrid(-160)
        XCTAssertTrue(month(6).waitForExistence(timeout: 5), "a second leftward swipe did not step again")
        dragGrid(30)                                  // too short: no step
        dragGrid(60, -140)                            // more up than across: a scroll, not a step
        XCTAssertTrue(month(6).waitForExistence(timeout: 2), "a short or upward drag changed the month")
        XCTAssertTrue(app.buttons[L("calendar.nav.nextMonth")].firstMatch.exists, "the month's buttons are gone")
    }

    /// L7 of the iOS parity audit (2026-12-16): an upward drag that starts on the month scrolls the page, as on the
    /// PWA and Android. Before the fix nothing moved: the month's drag took the touch from the page's scroll.
    func testAnUpwardDragOnTheMonthScrollsThePage() {
        launch()
        XCTAssertTrue(month(7).waitForExistence(timeout: 15), "the calendar is not on مهر")
        let day = app.buttons["calendar.day.2026-09-27"]
        XCTAssertTrue(day.waitForExistence(timeout: 5), "no day in the grid")
        let before = day.frame.minY
        let start = day.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5))
        start.press(forDuration: 0.05, thenDragTo: start.withOffset(CGVector(dx: 0, dy: -200)))
        XCTAssertLessThan(day.frame.minY, before - 40, "an upward drag that began on the grid did not scroll the page")
        XCTAssertTrue(month(7).exists, "the upward drag changed the month")
        XCTAssertFalse(app.buttons[L("calendar.daySheet.closeAriaLabel")].firstMatch.exists, "the drag opened the day it started on")
    }

    func testThePosesFollowASwipe() {
        launch(args: ["-dashtanOpenGame", "yoga"])
        let previous = app.buttons[L("yogaFlow.nav.previous")].firstMatch
        XCTAssertTrue(app.buttons[L("yogaFlow.nav.next")].firstMatch.waitForExistence(timeout: 20), "the yoga flow did not open")
        XCTAssertFalse(previous.exists, "the first pose has «قبلی»")
        drag(-160, 0, at: 0.35)                       // leftward on the first pose: nothing before it
        XCTAssertFalse(previous.waitForExistence(timeout: 2), "a swipe went before the first pose")
        drag(160, 0, at: 0.35)                        // rightward: the next pose
        XCTAssertTrue(previous.waitForExistence(timeout: 5), "a rightward swipe did not show the next pose")
        drag(-160, 0, at: 0.35)
        XCTAssertFalse(previous.waitForExistence(timeout: 2) && previous.isHittable, "a leftward swipe did not go back")
    }
}
