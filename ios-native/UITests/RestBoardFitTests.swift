import XCTest

/// Row S4 of the iOS parity audit (simulator pass, 2026-12-03): opening the versus game on an iPhone 17 started a
/// layout loop that never settled. The panel's measured frame changed by a fraction of a point on every redraw and each
/// change was written back, so the app never went idle and every UI query against it timed out. The SE's rounding
/// happened to settle, which is why the check needs the full scheme's own simulator ("Dashtan Audit", an iPhone 17).
final class RestBoardFitTests: DashtanUITestCase {
    func testVersusSettlesAndAnswers() {
        launch(args: ["-dashtanOpenGame", "versus"])
        // A query only answers once the app goes idle: during the loop this timed out.
        let ttt = labelled(L("versus.mode.ttt"))
        XCTAssertTrue(ttt.waitForExistence(timeout: 30), "the versus game never settled: its mode switch did not answer")
        ttt.tap()
        XCTAssertTrue(labelled(L("ticTacToe.board.ariaLabel")).waitForExistence(timeout: 30), "tic-tac-toe did not open")
    }

    /// S17 (2026-12-04): at first view the yoga flow's «بعدی» sat under the floating bottom bar. It must be above the
    /// bar's top without scrolling, on an iPhone 17 and on an SE.
    func testYogaNextIsAboveTheBottomBarAtFirstView() {
        launch(args: ["-dashtanOpenGame", "yoga"])
        let next = app.buttons[L("yogaFlow.nav.next")].firstMatch
        XCTAssertTrue(next.waitForExistence(timeout: 20), "the yoga flow did not open")
        let bar = app.buttons[L("app.tabs.games")].firstMatch
        XCTAssertTrue(bar.exists, "no bottom bar")
        XCTAssertLessThan(next.frame.maxY, bar.frame.minY - 4, "«بعدی» ends at \(next.frame.maxY), the bar starts at \(bar.frame.minY)")
    }
}
