import XCTest

/// Row S3 of the iOS parity audit (simulator pass, 2026-12-03): at the largest accessibility text size the calendar
/// choice in Settings («شمسی / میلادی / قمری») shared its line with the row's head and was squeezed until each label's
/// letters stood one under another, unreadable. Each option must now read as a word: wider than tall, on the screen.
/// Run on the "Dashtan Audit SE" simulator for the case that matters most; it holds anywhere.
final class SettingsLayoutTests: DashtanUITestCase {
    func testCalendarChoiceStaysReadableAtLargestText() {
        launch(args: ["-dashtanOpenPage", "settings", "-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"])
        let screen = app.windows.firstMatch.frame
        for key in ["settings.calendar.jalali", "settings.calendar.gregorian"] {
            let e = app.buttons[L(key)]
            XCTAssertTrue(e.waitForExistence(timeout: 15), "\(key) is not on the settings page")
            let f = e.frame
            if f.height >= f.width { keepScreenshot("settings calendar choice squeezed") }
            XCTAssertGreaterThan(f.width, f.height, "\(key) is squeezed into a column: \(f)")
            XCTAssertGreaterThanOrEqual(f.minX, screen.minX - 1, "\(key) starts off the screen: \(f)")
            XCTAssertLessThanOrEqual(f.maxX, screen.maxX + 1, "\(key) runs off the screen: \(f)")
        }
    }
}
