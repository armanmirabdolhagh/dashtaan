import XCTest

/// E6 of the iOS parity audit, the PIN vault's whole life, on the simulator:
/// set a PIN → kill → relaunch locked with nothing of hers behind the lock → unlock, her data back → set the decoy
/// PIN → log under decoy → unlock with the real PIN → the decoy edit merged, her hidden fields intact.
///
/// What the simulator CANNOT prove, and stays "unverified, no device" in E6: the Keychain's real behaviour
/// (the simulator's Keychain is a file on the Mac), `NSFileProtectionComplete` (not enforced on the simulator, so a
/// locked phone's unreadable files are not tested here), and background refresh from the 14-day plan (the system
/// decides when it runs; the simulator never schedules it on its own).
final class PinVaultLifecycleTests: DashtanUITestCase {

    func testE6_pinVaultLifecycle() {
        // Her real data, seen first as the control.
        launch()
        openTodaySheet()
        XCTAssertTrue(showing(Self.secretNote).waitForExistence(timeout: 10), "control: her note is not in her day sheet")
        dismissSheet()

        // 1. Set a PIN: it locks at once.
        setRealPin()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 20), "setting the PIN did not lock")

        // 2. Kill, relaunch from what is on disk (no seed): locked, and nothing of hers behind the lock.
        app.terminate()
        app.launchEnvironment.removeValue(forKey: "DASHTAN_UITEST_VAULT")
        app.launch()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 30), "the relaunch did not come up locked")
        assertNothingBehindTheLock("after the relaunch")
        keepScreenshot("E6 relaunched locked")

        // 3. Unlock: her data is back.
        unlock(Self.realPin)
        openTodaySheet()
        XCTAssertTrue(showing(Self.secretNote).waitForExistence(timeout: 10), "her note did not come back after the unlock")
        dismissSheet()

        // 4. The decoy PIN, then into the decoy.
        openSettingsLock()
        let set = button("lockSettings.decoy.setButton")
        XCTAssertTrue(set.waitForExistence(timeout: 10)); set.tap()
        type(Self.decoyPin, into: app.secureTextFields.element(boundBy: 0))
        type(Self.decoyPin, into: app.secureTextFields.element(boundBy: 1))
        button("lockSettings.panel.saveButton").tap()
        XCTAssertTrue(labelled(L("lockSettings.decoy.activeLabel")).waitForExistence(timeout: 90), "the decoy PIN was not saved")
        dismissSheet()
        headerButton("lock").tap()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 10))
        unlock(Self.decoyPin)

        // 5. Log under decoy: a headache today. Her note is not on this sheet (Y3 covers the strip).
        openTodaySheet()
        XCTAssertFalse(showing(Self.secretNote).exists, "her note is on the decoy day sheet")
        openSymptoms()
        let headache = symptom("symptom.label.headache")
        XCTAssertFalse(headache.isSelected, "control: a headache is already logged today")
        headache.tap()
        XCTAssertTrue(waitSelected(headache), "the decoy headache did not register")
        dismissSheet()

        // 6. Lock, unlock with the real PIN: the decoy's headache is there, and so is everything decoy hid.
        headerButton("lock").tap()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 10))
        unlock(Self.realPin)
        openTodaySheet()
        XCTAssertTrue(showing(Self.secretNote).waitForExistence(timeout: 10), "her note was lost when the decoy edit merged")
        openSymptoms()
        XCTAssertTrue(waitSelected(symptom("symptom.label.headache")), "the headache logged under decoy did not reach her real data")
        XCTAssertTrue(showing(Self.secretPainNote).waitForExistence(timeout: 5), "her pain note was lost when the decoy edit merged")
        keepScreenshot("E6 real day after the decoy edit")
        dismissSheet()

        // 7. Once more across a kill: the merged day is on disk, not only in memory.
        app.terminate()
        app.launch()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 30), "the second relaunch did not come up locked")
        assertNothingBehindTheLock("after the second relaunch")
        unlock(Self.realPin)
        openTodaySheet()
        XCTAssertTrue(showing(Self.secretNote).waitForExistence(timeout: 10), "her note did not survive the second relaunch")
        openSymptoms()
        XCTAssertTrue(waitSelected(symptom("symptom.label.headache")), "the merged headache did not survive the relaunch")
    }

    // MARK: Helpers

    /// The lock screen alone: no tabs, no header, no calendar cell, none of her words in the tree.
    private func assertNothingBehindTheLock(_ when: String) {
        XCTAssertFalse(headerButton("settings").exists, "the header is behind the lock \(when)")
        XCTAssertFalse(app.buttons[L("app.tabs.calendar")].exists, "the tabs are behind the lock \(when)")
        let cells = app.buttons.matching(NSPredicate(format: "identifier BEGINSWITH %@", "calendar.day."))
        XCTAssertEqual(cells.count, 0, "calendar cells are behind the lock \(when)")
        XCTAssertFalse(showing(Self.secretNote).exists, "her note is in the tree behind the lock \(when)")
        XCTAssertFalse(showing(Self.secretPainNote).exists, "her pain note is in the tree behind the lock \(when)")
    }

    private func openSymptoms() {
        let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", L("dayTab.label.symptoms"))).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 10), "no symptoms row")
        row.tap()
        sleep(1)
    }

    private func symptom(_ key: String) -> XCUIElement {
        let pill = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", L(key))).firstMatch
        XCTAssertTrue(pill.waitForExistence(timeout: 10), "no \(key) pill")
        return pill
    }

    private func waitSelected(_ e: XCUIElement) -> Bool {
        for _ in 0..<10 { if e.isSelected { return true }; usleep(500_000) }
        return e.isSelected
    }
}
