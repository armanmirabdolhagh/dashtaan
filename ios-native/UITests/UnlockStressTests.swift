import XCTest

/// The unlock that never finished: a correct PIN, and the lock screen stays
/// as it was, button disabled, no error. Seen twice in about 85 unlocks, always in a FULL run and never in a test run
/// alone, so it likely depends on what an earlier test leaves behind. This test causes those conditions on purpose,
/// in one app, hundreds of times:
///
/// - the header's quick-lock, and the lock inside a sheet (the day sheet);
/// - a short trip to the background and back (the hidden-at stamp, no re-lock);
/// - the 60 s background re-lock (every 20th cycle: it costs a real minute);
/// - backgrounding the app right after tapping «باز کردن برنامه» (an unlock in flight while the scene goes away);
/// - force-quitting mid-unlock and relaunching WITHOUT reseeding (what a test ending in teardown does to the next);
/// - a wrong PIN, then the right one.
///
/// Every unlock waits up to `stallAfter` (a normal one takes under 5 s). On a stall the app is left as it is for a
/// while so an outside sampler can take its threads, then the test fails naming the cycle and its kind. The step log
/// (Security/UnlockTrace.swift, DEBUG) is in the app's Application Support: its last line is the step it hangs on.
///
/// It skips itself in the normal suite (it takes the better part of an hour). Run it on its own:
/// `TEST_RUNNER_DASHTAN_STRESS=1 xcodebuild … test -only-testing:DashtanUITests/UnlockStressTests`.
final class UnlockStressTests: DashtanUITestCase {
    static let cycles = 210
    static let stallAfter: TimeInterval = 30

    private enum Kind: Int, CaseIterable {
        case headerLock, sheetLock, briefBackground, backgroundMidUnlock, killMidUnlock, wrongThenRight, relockAfterMinute
    }

    func testLockUnlockStress() throws {
        guard ProcessInfo.processInfo.environment["DASHTAN_STRESS"] == "1" else {
            throw XCTSkip("the unlock stress test runs only on request: TEST_RUNNER_DASHTAN_STRESS=1 xcodebuild … -only-testing:DashtanUITests/UnlockStressTests")
        }
        launch()
        setRealPin()
        XCTAssertTrue(unlockOrStall(Self.realPin, cycle: 0, kind: "first unlock after setting the PIN"))

        for i in 1...Self.cycles {
            let kind: Kind = i % 20 == 0 ? .relockAfterMinute : Kind(rawValue: i % 6)!
            let name = "\(kind)"
            switch kind {
            case .headerLock:
                headerButton("lock").tap()
                XCTAssertTrue(lockTitle.waitForExistence(timeout: 10), "cycle \(i): the header lock did not lock")
                guard unlockOrStall(Self.realPin, cycle: i, kind: name) else { return }

            case .sheetLock:
                openTodaySheet()
                let lock = app.buttons["sheet.lock"].firstMatch
                XCTAssertTrue(lock.waitForExistence(timeout: 10), "cycle \(i): no lock in the day sheet")
                lock.tap()
                XCTAssertTrue(lockTitle.waitForExistence(timeout: 10), "cycle \(i): the sheet lock did not lock")
                guard unlockOrStall(Self.realPin, cycle: i, kind: name) else { return }

            case .briefBackground:
                XCUIDevice.shared.press(.home)
                sleep(2)
                app.activate()
                // Under a minute: still unlocked. Lock from the header so the cycle ends with an unlock.
                XCTAssertTrue(headerButton("lock").waitForExistence(timeout: 15), "cycle \(i): did not come back to the tabs")
                headerButton("lock").tap()
                XCTAssertTrue(lockTitle.waitForExistence(timeout: 10))
                guard unlockOrStall(Self.realPin, cycle: i, kind: name) else { return }

            case .backgroundMidUnlock:
                headerButton("lock").tap()
                XCTAssertTrue(lockTitle.waitForExistence(timeout: 10))
                enterPin(Self.realPin)
                button("lockScreen.dialog.unlockButton").tap()
                XCUIDevice.shared.press(.home)
                sleep(2)
                app.activate()
                // The unlock was in flight: it either finished (tabs) or the screen is still locked.
                if !headerButton("settings").waitForExistence(timeout: Self.stallAfter) {
                    guard unlockOrStall(Self.realPin, cycle: i, kind: name + " (after the in-flight one)") else { return }
                }

            case .killMidUnlock:
                headerButton("lock").tap()
                XCTAssertTrue(lockTitle.waitForExistence(timeout: 10))
                enterPin(Self.realPin)
                button("lockScreen.dialog.unlockButton").tap()
                app.terminate()
                relaunchKeepingTheVault()
                guard unlockOrStall(Self.realPin, cycle: i, kind: name) else { return }

            case .wrongThenRight:
                headerButton("lock").tap()
                XCTAssertTrue(lockTitle.waitForExistence(timeout: 10))
                enterPin("000000")
                XCTAssertTrue(tapUnlock(until: labelled(L("lockScreen.dialog.errorText")), timeout: Self.stallAfter),
                              "cycle \(i): a wrong PIN showed no error (the check itself stalled?)")
                guard unlockOrStall(Self.realPin, cycle: i, kind: name) else { return }

            case .relockAfterMinute:
                XCUIDevice.shared.press(.home)
                // 70, not 63: the app counts from .background to .active, and a busy simulator delivers those seconds
                // after the Home press and the activate. Stress pass 4 (2026-12-02) measured 58.3 s inside the app for a
                // 63.8 s gap outside it, so it correctly stayed unlocked and the test failed.
                sleep(70)
                app.activate()
                XCTAssertTrue(lockTitle.waitForExistence(timeout: 20), "cycle \(i): a minute away did not re-lock")
                guard unlockOrStall(Self.realPin, cycle: i, kind: name) else { return }
            }
        }
    }

    // MARK: Helpers

    private func enterPin(_ pin: String) {
        let field = app.secureTextFields.firstMatch
        XCTAssertTrue(field.waitForExistence(timeout: 10), "no PIN field")
        type(pin, into: field)
    }

    /// Unlocks; on a stall, holds the app still for the outside sampler, attaches the screen, and fails.
    private func unlockOrStall(_ pin: String, cycle: Int, kind: String) -> Bool {
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 20), "cycle \(cycle): not on the lock screen")
        enterPin(pin)
        if tapUnlock(until: headerButton("settings"), timeout: Self.stallAfter) { return true }
        NSLog("DASHTAN-STRESS STALL cycle=%d kind=%@", cycle, kind)
        sleep(25)   // the sampler outside the test takes its stacks now
        keepScreenshot("STALL cycle \(cycle) \(kind)")
        add(XCTAttachment(string: app.debugDescription))
        XCTFail("STALL: cycle \(cycle) (\(kind)): a correct PIN did not unlock within \(Int(Self.stallAfter)) s, with the " +
                "button disabled (an unlock pending) or after two re-taps. The last line of " +
                "Application Support/unlock-trace.log is the step it hangs on.")
        return false
    }

    /// A relaunch that keeps what is on disk: no seed, so the vault, the PIN layer and the step log stay.
    private func relaunchKeepingTheVault() {
        app.launchEnvironment.removeValue(forKey: "DASHTAN_UITEST_VAULT")
        app.launch()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 30), "the relaunch did not come up locked")
    }
}
