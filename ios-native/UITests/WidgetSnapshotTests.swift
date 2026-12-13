import XCTest

/// Row E1 (2026-12-04), end to end: the App Group file the home-screen widget reads, as the app leaves it after
/// each thing she does. The prebuilt XCTest runner gets no App Group entitlement on the simulator, so the test finds
/// the group's folder on the simulator's disk (the one whose container metadata names the group) and reads exactly
/// the file the widget would. WidgetShareTests holds each rule in isolation; this holds the
/// wiring: that the lock really deletes the file and the decoy unlock really writes the generic line only.
///
/// Negative control (2026-12-04): with `NativeWidgetStore.clearShared()` removed from `isLocked`'s didSet in
/// ContentView.swift, the "a lock must delete" assertion fails.
final class WidgetSnapshotTests: DashtanUITestCase {
    private static let groupId = "group.app.dashtaan"
    /// <device>/data/Containers/Shared/AppGroup/<uuid>/, found from the runner's own home
    /// (<device>/data/Containers/Data/Application/<uuid>).
    /// Looked up each time: the group's folder appears only once the app has run with its entitlement.
    private static var file: URL? {
        let fm = FileManager.default
        let groups = URL(fileURLWithPath: NSHomeDirectory()).deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().appendingPathComponent("Shared/AppGroup")
        for dir in (try? fm.contentsOfDirectory(at: groups, includingPropertiesForKeys: nil)) ?? [] {
            let meta = dir.appendingPathComponent(".com.apple.mobile_container_manager.metadata.plist")
            guard let d = try? Data(contentsOf: meta),
                  let p = try? PropertyListSerialization.propertyList(from: d, format: nil) as? [String: Any],
                  p["MCMMetadataIdentifier"] as? String == groupId else { continue }
            return dir.appendingPathComponent("widget-snapshot.json")
        }
        return nil
    }
    private func snapshot() -> [String: Any]? {
        guard let f = Self.file, let d = try? Data(contentsOf: f) else { return nil }
        return try? JSONSerialization.jsonObject(with: d) as? [String: Any]
    }
    private func waitFor(_ what: String, timeout: TimeInterval = 15, _ ok: () -> Bool) -> Bool {
        let end = Date().addingTimeInterval(timeout)
        while Date() < end { if ok() { return true }; usleep(300_000) }
        NSLog("DASHTAN-WIDGET waited out: %@", what)
        return ok()
    }

    func testE1_lockDeletesTheFileAndDecoyWritesOnlyTheGenericLine() throws {
        // She chose the cycle line and turned «hide content» off: the one state in which her cycle leaves the app.
        var doc = Self.seedVault()
        var native = doc["native"] as! [String: Any]
        native["widgetDetail"] = true
        native["notifSettings"] = ["hideContent": false]
        doc["native"] = native
        launch(doc)
        XCTAssertTrue(waitFor("the App Group folder") { Self.file != nil }, "no App Group folder for \(Self.groupId) on this simulator: the app's entitlement is missing")

        XCTAssertTrue(waitFor("her cycle line") { !((snapshot()?["line1"] as? String) ?? "").isEmpty },
                      "control: unlocked, with the line chosen, the widget file must carry her cycle line (\(String(describing: snapshot())))")

        setUpRealAndDecoyPins()   // ends on the lock screen, locked from the header
        XCTAssertTrue(waitFor("the file to go") { Self.file.map { !FileManager.default.fileExists(atPath: $0.path) } ?? false },
                      "a lock must delete the widget's file: \(String(describing: snapshot()))")

        unlock(Self.decoyPin)
        XCTAssertTrue(waitFor("the decoy's file") { snapshot() != nil }, "the decoy unlock wrote no widget file")
        let s = try XCTUnwrap(snapshot())
        XCTAssertEqual(s["line1"] as? String, "", "a cycle line under decoy: \(s)")
        XCTAssertEqual(s["line2"] as? String, "", "a cycle line under decoy: \(s)")
        XCTAssertEqual(s["prompt"] as? String, L("widget.log.button"))
    }

    /// The quick-log widget's queue (Dashtan/Widget/WidgetQueue.swift), where the widget's App Intent writes a tap.
    private static var queueFile: URL? { file?.deletingLastPathComponent().appendingPathComponent("widget-pending.json") }
    private func queued() -> [String] {
        guard let f = Self.queueFile, let d = try? Data(contentsOf: f),
              let o = try? JSONSerialization.jsonObject(with: d) as? [String: Any] else { return [] }
        return o["pending"] as? [String] ?? []
    }

    /// A quick-log tap made while she is PIN-locked is QUEUED, never written: it survives a return to the app while
    /// locked and the decoy view, and reaches her days only after the real unlock (Android drains on the same keys).
    ///
    /// Negative control (2026-12-04): with `!isLocked &&` removed from `drainPendingWidgetLogsIfSafe`'s guard in
    /// ContentView.swift, the "still queued while locked" assertion fails.
    func testE1_quickLogTapWhileLockedIsQueuedNotWritten() throws {
        var doc = Self.seedVault()
        var native = doc["native"] as! [String: Any]
        native["widgetDetail"] = true
        native["notifSettings"] = ["hideContent": false]
        doc["native"] = native
        launch(doc)
        XCTAssertTrue(waitFor("the App Group folder") { Self.file != nil }, "no App Group folder for \(Self.groupId) on this simulator")
        XCTAssertTrue(waitFor("her cycle line") { !((snapshot()?["line1"] as? String) ?? "").isEmpty })
        let before = snapshot()?["line1"] as? String

        setUpRealAndDecoyPins()   // locked from the header
        // The tap, as LogTodayIntent writes it: yesterday (today is logged already, and a logged day is never touched).
        let iso = Self.addDays(Self.today, -1)
        let entry = "\(iso)|period"
        try JSONSerialization.data(withJSONObject: ["pending": [entry]]).write(to: XCTUnwrap(Self.queueFile))

        // Back to the app while still locked: the return drains only when it is safe.
        XCUIDevice.shared.press(.home)
        sleep(2)
        app.activate()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 10), "the app should still be locked")
        sleep(2)
        XCTAssertEqual(queued(), [entry], "a tap made while locked must stay queued, not reach her days")

        unlock(Self.decoyPin)
        sleep(2)
        XCTAssertEqual(queued(), [entry], "the decoy view must leave the queue for the real one")

        headerButton("lock").tap()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 10))
        unlock(Self.realPin)
        XCTAssertTrue(waitFor("the queue to drain") { queued().isEmpty }, "the real unlock left the tap queued: \(queued())")
        XCTAssertTrue(waitFor("the logged day to show") { (snapshot()?["line1"] as? String).map { $0 != before } ?? false },
                      "the queued day did not reach her days (cycle line still \(String(describing: before)))")
    }
}
