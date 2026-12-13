import XCTest

/// 🔴 OPEN (H), 2026-12: once, in stress pass 1, the app stopped answering (main thread, most
/// likely) right after going to the background with her data unlocked: an unlock had finished and Home was pressed one
/// second later. This test repeats that neighbourhood on purpose: unlocked, then the app backgrounded and brought back
/// many times with short random gaps (all under the 60 s re-lock), opening her day sheet now and then so her data is in
/// use, and every tenth cycle the exact pass-1 order: an unlock, then Home a second later.
///
/// A freeze shows as XCUITest failing to read the app ("Timed out while evaluating UI query" / "main thread busy");
/// the step log (Security/UnlockTrace.swift, DEBUG) then holds the last `scene.*` / `plan.*` step reached.
///
/// It skips itself in the normal suite. Run it on its own:
/// `TEST_RUNNER_DASHTAN_STRESS=1 xcodebuild … test -only-testing:DashtanUITests/BackgroundFreezeTests`.
final class BackgroundFreezeTests: DashtanUITestCase {
    static let cycles = 50

    func testBackgroundAndReturnWithDataUnlocked() throws {
        guard ProcessInfo.processInfo.environment["DASHTAN_STRESS"] == "1" else {
            throw XCTSkip("runs only on request: TEST_RUNNER_DASHTAN_STRESS=1 xcodebuild … -only-testing:DashtanUITests/BackgroundFreezeTests")
        }
        launch()
        setRealPin()
        unlock(Self.realPin)

        for i in 1...Self.cycles {
            if i % 10 == 0 {
                // Pass 1's order: an unlock finishes, Home a second later.
                headerButton("lock").tap()
                XCTAssertTrue(lockTitle.waitForExistence(timeout: 10), "cycle \(i): the header lock did not lock")
                unlock(Self.realPin)
                sleep(1)
            } else if i % 5 == 0 {
                openTodaySheet()
                XCTAssertTrue(showing(Self.secretNote).waitForExistence(timeout: 10), "cycle \(i): her day sheet did not open")
                dismissSheet()
            }
            let gap = Double.random(in: 0.3...5)
            NSLog("DASHTAN-BGFG cycle=%d gap=%.1f", i, gap)
            XCUIDevice.shared.press(.home)
            usleep(useconds_t(gap * 1_000_000))
            app.activate()
            // Back within the minute: still unlocked, on her tabs, and answering.
            guard headerButton("settings").waitForExistence(timeout: 20) else {
                NSLog("DASHTAN-BGFG FREEZE? cycle=%d", i)
                keepScreenshot("cycle \(i): not back on the tabs")
                XCTFail("cycle \(i) (gap \(String(format: "%.1f", gap)) s): the app did not come back to her tabs within 20 s. " +
                        "The last line of Application Support/unlock-trace.log is the step it stopped on.")
                return
            }
            XCTAssertFalse(lockTitle.exists, "cycle \(i): locked after only \(gap) s away")
        }
    }
}
