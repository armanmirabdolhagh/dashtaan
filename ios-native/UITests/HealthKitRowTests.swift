import XCTest

/// Row E2 (2026-12-04): the Data tab's «همگام‌سازی از Apple Health» row is on her real Data tab and absent from the
/// decoy one. The refusal inside the action (HealthKitImport.classify, NativeHealthKitReader.read) is held by
/// HealthKitImportTests; the permission sheet and a real Health store are unverified, no device (the simulator's
/// store is empty, and a system permission sheet is not something this suite should tap through).
final class HealthKitRowTests: DashtanUITestCase {
    func testE2_appleHealthRowIsAbsentUnderDecoy() {
        launch()
        let rowTitle = app.staticTexts[L("dataTab.healthKit.title")]
        openTab("app.tabs.data")
        XCTAssertTrue(rowTitle.waitForExistence(timeout: 10), "control: her real Data tab has no Apple Health row")
        openTab("app.tabs.calendar")

        setUpRealAndDecoyPins()
        unlock(Self.decoyPin)
        XCTAssertTrue(app.staticTexts[L("calendar.legend.period")].waitForExistence(timeout: 10))
        openTab("app.tabs.data")
        XCTAssertTrue(app.staticTexts[L("dataTab.foreign.title")].waitForExistence(timeout: 10), "the decoy Data tab did not open")
        XCTAssertFalse(rowTitle.exists, "the decoy Data tab offers the Apple Health import")
    }

    /// BatchYTests.openTab's twin (it is that class's own).
    private func openTab(_ key: String) {
        let b = app.buttons[L(key)].firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 10), "no tab \(key)"); b.tap()
    }
}
