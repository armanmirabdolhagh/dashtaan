import XCTest

/// Row S1 of the iOS parity audit (simulator pass, 2026-12-03): the doctor's report must keep to the screen.
/// The pain log is a ten-column table whose longest words alone are wider than a phone; until the fix it widened
/// the whole page, so the title, the intro, the options and the export hint were cut off at BOTH edges.
/// The seed's today carries a pain entry, so the pain table is drawn.
final class ReportLayoutTests: DashtanUITestCase {

    func testReportTextStaysOnScreen() { check(largestText: false) }

    /// The largest accessibility size widens every word: the case most likely to overflow.
    func testReportTextStaysOnScreenAtLargestText() { check(largestText: true) }

    private func check(largestText: Bool) {
        launch(args: ["-dashtanOpenPage", "report"]
               + (largestText ? ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"] : []))
        let screen = app.windows.firstMatch.frame
        for key in ["reportPreview.header.title", "reportPreview.header.intro", "dataTab.pdf.sensitiveTitle"] {
            let e = labelled(L(key))
            XCTAssertTrue(e.waitForExistence(timeout: 15), "\(key) is not on the report page")
            keepScreenshot("report \(largestText ? "largest text" : "default")")
            XCTAssertGreaterThanOrEqual(e.frame.minX, screen.minX - 0.5, "\(key) starts off the screen: \(e.frame) in \(screen)")
            XCTAssertLessThanOrEqual(e.frame.maxX, screen.maxX + 0.5, "\(key) runs off the screen: \(e.frame) in \(screen)")
        }
    }
}
