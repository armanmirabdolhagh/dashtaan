import XCTest

/// D2 of the iOS parity audit (2026-12-04): «پروفایل من» is its own page, as ProfileSettings.jsx and Android's
/// ProfileScreen are: a head with its title and ×, over the body. It was a disclosure inside Settings.
final class ProfilePageTests: DashtanUITestCase {
    /// The page's ×: its sign. (Its title is the same words as the Settings row, «پروفایل من».)
    private var close: XCUIElement { app.buttons[L("profileSettings.header.closeAriaLabel")].firstMatch }

    func testTheRowOpensAPageThatTheCrossCloses() {
        launch(args: ["-dashtanOpenPage", "settings"])
        let row = app.buttons[L("settings.profileRow.label")].firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 15), "no «پروفایل من» row")
        XCTAssertFalse(close.exists, "the profile page is open before the row is tapped")
        row.tap()
        XCTAssertTrue(close.waitForExistence(timeout: 10), "the row did not open the profile page (no ×)")
        XCTAssertTrue(app.staticTexts[L("profileSettings.header.title")].firstMatch.exists, "the profile page has no title")
        XCTAssertTrue(app.buttons[L("lifeStageOption.reproductive.label")].firstMatch.exists, "the page has no life-stage choices")
        // A page, not a card: Settings' other rows are not on screen under it.
        XCTAssertFalse(app.buttons[L("settings.lockRow.label")].firstMatch.isHittable, "Settings' rows are still on screen")
        close.tap()
        XCTAssertTrue(row.waitForExistence(timeout: 10), "× did not lead back to Settings")
        XCTAssertFalse(close.waitForExistence(timeout: 2), "the profile page is still open after ×")
    }

    /// The fast log's «تکمیل پروفایل من» and the notification centre ask Settings for the profile: it is the page.
    func testAskingForTheProfileOpensThePage() {
        launch(args: ["-dashtanOpenPage", "settings", "-dashtanSettingsCard", "profile"])
        XCTAssertTrue(close.waitForExistence(timeout: 15), "the profile was asked for and its page did not open")
    }
}
