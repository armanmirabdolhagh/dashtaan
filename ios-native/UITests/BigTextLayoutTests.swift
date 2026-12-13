import XCTest

/// The M rows of the 2026-12-03 simulator pass (the iOS parity audit S5–S17, S23–S26) at the largest accessibility
/// text size. Run on "Dashtan Audit SE" for the case that matters; they hold on any iPhone.
///
/// The shared cause (2026-12-04): every size scaled as body text does, ×3.1 at the largest size, so a 34pt title came
/// out over 100pt. `Font.dashtan` now scales each size with the system style nearest it, and the whole scale stops at
/// `ContentView.maxTypeSize` (accessibility2, about twice the default, Android's ceiling).
final class BigTextLayoutTests: DashtanUITestCase {
    static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    /// S5: the wordmark kept one line of the largest size's ~100pt: «د…», and a header a third of the screen tall.
    /// One line of it is now at most 48pt type (75pt of line). Fails without the ceiling (60pt, 94pt of line) and
    /// without the per-size curve (66pt, 103pt of line).
    func testWordmarkStaysOneModestLine() {
        launch(args: Self.largest)
        let wordmark = app.staticTexts["دشتان"].firstMatch
        XCTAssertTrue(wordmark.waitForExistence(timeout: 10), "no wordmark")
        XCTAssertLessThanOrEqual(wordmark.frame.height, 80, "the wordmark is \(wordmark.frame.height)pt tall")
        let screen = app.windows.firstMatch.frame
        XCTAssertLessThan(headerButton("settings").frame.maxY, screen.height * 0.25, "the header takes over a quarter of the screen")
    }

    /// S6's leftover: at the largest size on an SE the calendar legend kept its one row and three of its four labels
    /// ended in «…» («پ…», «P…», «بازه بارو…»). On a screen up to 380pt wide they now go two to a row. (A truncated
    /// label still reports its whole text, so the row is what can be asserted.) Holds vacuously on wider screens.
    func testCalendarLegendGoesTwoToARowOnANarrowScreen() {
        launch(args: Self.largest)
        let period = app.staticTexts[L("calendar.legend.period")].firstMatch
        XCTAssertTrue(period.waitForExistence(timeout: 10), "no legend")
        guard app.windows.firstMatch.frame.width <= 380 else { return }
        let pms = app.staticTexts[L("calendar.legend.pms")].firstMatch
        XCTAssertTrue(pms.exists, "no PMS legend")
        XCTAssertGreaterThan(pms.frame.minY, period.frame.maxY - 2,
                             "the legend is one row at the largest size on a narrow screen: \(period.frame) \(pms.frame)")
    }

    /// The lock card's status line at the largest size on an SE (2026-12-04): beside «فعال‌سازی قفل» it was a word
    /// wide, and «غیرفعاله» broke as «غیرف/عاله» down two lines. Every «غیرفعاله» on the page now reads as a word:
    /// wider than tall.
    func testLockStatusReadsAsAWordAtLargestText() {
        launch(args: ["-dashtanOpenPage", "settings", "-dashtanSettingsCard", "lock"] + Self.largest)
        let lines = app.staticTexts.matching(NSPredicate(format: "label == %@", L("settings.lockRow.inactive")))
        XCTAssertTrue(lines.firstMatch.waitForExistence(timeout: 15), "no lock status")
        for e in lines.allElementsBoundByIndex where e.exists {
            XCTAssertGreaterThan(e.frame.width, e.frame.height, "the lock status is squeezed into a column: \(e.frame)")
        }
    }

    /// Long reading text is exempt from the ceiling: at the largest size the privacy page's prose
    /// is drawn larger than at accessibility2, the ceiling, while its title (layout) is not.
    func testReadingTextGrowsPastTheCeiling() {
        func measure(_ size: String) -> (title: CGFloat, intro: CGFloat) {
            launch(args: ["-dashtanOpenPage", "privacy", "-UIPreferredContentSizeCategoryName", size])
            let title = app.staticTexts[L("privacyPolicy.dialog.title")].firstMatch
            let intro = app.staticTexts[L("privacyPolicy.dialog.introNative")].firstMatch
            XCTAssertTrue(intro.waitForExistence(timeout: 15), "no privacy intro at \(size)")
            let r = (title.frame.height, intro.frame.height)
            app.terminate()
            return r
        }
        let ceiling = measure("UICTContentSizeCategoryAccessibilityL")
        let largest = measure("UICTContentSizeCategoryAccessibilityXXXL")
        XCTAssertGreaterThan(largest.intro, ceiling.intro * 1.15, "the privacy prose stopped at the ceiling: \(ceiling.intro) → \(largest.intro)")
        XCTAssertEqual(largest.title, ceiling.title, accuracy: 1, "the page title grew past the ceiling")
    }
}
