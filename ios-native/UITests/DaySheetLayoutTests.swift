import XCTest

/// Row S2 of the iOS parity audit (simulator pass, 2026-12-03): at the largest accessibility text size the day
/// sheet must keep to the screen with every row open. Before the fix the sheet came out wider than an SE: the × went
/// off the edge and every line was cut on both sides.
/// Run on the "Dashtan Audit SE" simulator (the narrowest screen) for the case that matters most; it holds anywhere.
final class DaySheetLayoutTests: DashtanUITestCase {
    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    func testEveryRowKeepsTheSheetOnScreenAtLargestText() throws {
        for row in ["clinical", "bleed", "discharge", "energy", "symptoms", "sex"] {
            launch(args: ["-dashtanOpenDay", "-dashtanSheetLarge", "-dashtanOpenRow", row] + Self.largest)
            sleep(2)
            let screen = app.windows.firstMatch.frame
            // One snapshot of the whole tree (a query per element took minutes a row). Every visible text and
            // button must lie inside the screen's width.
            var off: [String] = []
            func walk(_ e: XCUIElementSnapshot) {
                let f = e.frame
                if (e.elementType == .staticText || e.elementType == .button), !f.isEmpty, f.maxY > 0, f.minY < screen.maxY,
                   f.minX < screen.minX - 1 || f.maxX > screen.maxX + 1 {
                    off.append("\(e.label.prefix(30)) \(f)")
                }
                e.children.forEach(walk)
            }
            walk(try app.snapshot())
            if !off.isEmpty { keepScreenshot("day sheet \(row) off screen") }
            XCTAssertTrue(off.isEmpty, "row \(row): \(off.count) elements leave the screen (\(screen)): \(off.prefix(12).joined(separator: " | "))")
        }
    }
}
