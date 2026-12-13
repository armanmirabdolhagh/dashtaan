import XCTest

/// The lock screen's unlock button does not move under her finger (2026-12-02).
///
/// It used to: the column was centred in the space above the keyboard, so it jumped as the keyboard rose, again when a
/// hardware keyboard minimized the on-screen one, and again when the wrong-PIN line was inserted above the button. A
/// stress-test tap once landed 134pt below where the button had moved to.
final class LockScreenLayoutTests: DashtanUITestCase {

    func testUnlockButtonStaysPut() { checkLockScreen(largestText: false) }

    /// The largest accessibility text size (2026-12-02: the smallest phone at the largest size). Run it on an
    /// iPhone SE simulator too: on the SE this size froze the app at launch (ContentView's screen-size feedback loop),
    /// so `launch()` reaching the tabs is itself the check for that.
    func testUnlockButtonAtLargestTextSize() { checkLockScreen(largestText: true) }

    private func checkLockScreen(largestText: Bool) {
        launch(args: largestText ? ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"] : [])
        setRealPin()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 20), "setting the PIN did not lock")
        let unlockButton = button("lockScreen.dialog.unlockButton")
        XCTAssertTrue(unlockButton.waitForExistence(timeout: 10))
        let field = app.secureTextFields.firstMatch

        // 1. The keyboard up (the field takes focus at once).
        XCTAssertTrue(app.keyboards.firstMatch.waitForExistence(timeout: 10), "the keyboard did not come up on the lock screen")
        sleep(1)
        let keyboardUp = unlockButton.frame
        let keyboardTop = app.keyboards.firstMatch.frame.minY
        keepScreenshot("lock screen, keyboard up")
        XCTAssertLessThanOrEqual(keyboardUp.maxY, keyboardTop, "the unlock button is under the keyboard")
        XCTAssertTrue(app.frame.contains(keyboardUp), "the unlock button is not wholly on screen: \(keyboardUp)")
        XCTAssertTrue(app.frame.contains(field.frame), "the PIN field is not wholly on screen: \(field.frame)")
        keepScreenshot("lock screen, keyboard up")

        // 2. Six digits typed: the dots change the field (it measured 51pt empty, 52pt full), and XCTest types through
        //    a hardware keyboard, which SOMETIMES minimizes the on-screen one a few seconds later. That case cannot be
        //    forced from here; the stress test (UnlockStressTests), which fails on a missed tap at a stable button,
        //    is its check. With the old layout it missed twice in a pass.
        field.typeText("000000")
        sleep(4)
        XCTAssertEqual(unlockButton.frame, keyboardUp, "the unlock button moved after typing")

        // 3. A wrong PIN: the error line shows, the button stays.
        app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: keyboardUp.midX, dy: keyboardUp.midY)).tap()
        XCTAssertTrue(labelled(L("lockScreen.dialog.errorText")).waitForExistence(timeout: 20), "a wrong PIN was not refused")
        sleep(1)
        XCTAssertEqual(unlockButton.frame, keyboardUp, "the unlock button moved when the wrong-PIN line appeared")
        keepScreenshot("lock screen, wrong PIN")

        unlock(Self.realPin)
    }
}
