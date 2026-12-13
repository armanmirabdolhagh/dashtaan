import XCTest

/// Batch Y of the iOS parity audit: decoy and PIN, asserted on SCREEN (an element present or absent), never on
/// model state. Every test seeds its own vault through the DEBUG `DASHTAN_UITEST_VAULT` hook and pins today with
/// `-dashtanToday` (Dashtan/Core/UITestLaunchHooks.swift), so no test depends on another or on the clock.
///
/// Elements are found by the words she sees (fa.json, bundled into this target), or by the identifiers the app sets
/// for this suite (`header.*`). Run on the "Dashtan Audit" simulator, never a personal one.
class DashtanUITestCase: XCTestCase {
    var app: XCUIApplication!

    static let today = "2026-10-03"
    static let realPin = "135790"
    static let decoyPin = "246802"
    /// Seeded into her real data; none may ever be drawn under decoy.
    static let secretNote = "YNOTE-SECRET"
    static let secretPainNote = "YPAIN-SECRET"

    override func setUp() {
        super.setUp()
        continueAfterFailure = false
    }

    override func tearDown() {
        app?.terminate()
        super.tearDown()
    }

    // MARK: Words

    private static let strings: [String: String] = {
        guard let url = Bundle(for: DashtanUITestCase.self).url(forResource: "fa", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: String] else { return [:] }
        return obj
    }()

    /// The Persian string for a key, as the app draws it.
    func L(_ key: String) -> String {
        guard let s = Self.strings[key] else { XCTFail("fa.json has no \(key)"); return key }
        return s
    }

    // MARK: Seeds

    /// Three 28-day cycles before today, and today carrying every field decoy must hide.
    static func seedDays(starts: [String] = ["2026-07-10", "2026-08-07", "2026-09-04"]) -> [String: Any] {
        var d: [String: Any] = [:]
        for start in starts {
            for i in 0..<5 { d[addDays(start, i)] = ["flow": i == 0 || i == 1 ? "heavy" : "medium"] }
        }
        d[today] = [
            "sex": ["happened": true, "protected": false],
            "notes": secretNote,
            "drsp": ["1": 4, "2": 5],
            "pain": ["severity": 2, "location": "pelvic", "note": secretPainNote],
        ]
        return d
    }

    /// A plain, onboarded vault (no PIN). `pregnant` adds `pregnantSince`, for the pregnancy card.
    static func seedVault(pregnant: Bool = false, starts: [String]? = nil) -> [String: Any] {
        var doc: [String: Any] = [
            "days": starts.map { seedDays(starts: $0) } ?? seedDays(),
            "profile": ["lifeStage": "reproductive", "intents": ["patterns"], "completedAt": "2026-06-01"],
            "native": [
                "locale": "fa", "theme": "dark", "calSystem": "jalali", "drspEnabled": true,
                "defaultDoctorsSeeded": true,
                "seenTours": ["calendar", "insights", "data", "games", "screening"],
            ] as [String: Any],
        ]
        if pregnant { doc["pregnantSince"] = "2026-09-04" }
        return doc
    }

    static func addDays(_ iso: String, _ n: Int) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian); f.timeZone = TimeZone(identifier: "UTC"); f.dateFormat = "yyyy-MM-dd"
        return f.string(from: f.date(from: iso)!.addingTimeInterval(Double(n) * 86_400))
    }

    /// `doc` with `realPin` already set, as a vault from before the PIN layer stores it (`native.pinHash`/`pinSalt`,
    /// PBKDF2-SHA256 at 600,000 iterations, precomputed). The app opens on the lock screen and the first unlock runs
    /// the same `PinVault` enable that setting the PIN in Settings runs (its legacy-migration path). For tests whose
    /// subject is not setting the PIN: typing it in Settings costs each of them a set-up of their own. Setting it
    /// through the UI stays covered by `setRealPin()` in Y1, Y8, PinVaultLifecycleTests and the stress tests.
    static func withRealPin(_ doc: [String: Any]) -> [String: Any] {
        var d = doc
        var native = d["native"] as? [String: Any] ?? [:]
        native["pinSalt"] = "ZGFzaHRhbi11aXRlc3QtcmVhbC1zYWx0"             // "dashtan-uitest-real-salt"
        native["pinHash"] = "9YuAQFCojpL9B+E9C7D4JxtiasP349nW//BmDWBRAEY="  // PBKDF2(realPin)
        d["native"] = native
        return d
    }

    /// The test-only re-lock limit (UITestLaunchHooks `-dashtanRelockAfterMs`, DEBUG only): with it, a few seconds
    /// in the background re-lock instead of a minute. `relockByBackgrounding(realMinute: false)` needs it.
    static let shortRelockArgs = ["-dashtanRelockAfterMs", "2000"]

    /// Launch with `realPin` seeded and `decoyPin` set by the APP at the first real unlock (UITestLaunchHooks
    /// `-dashtanSeedDecoyPin`: Settings' own `LockModel.setDecoy` + `updateVaultState`, so the decoy copy is the
    /// app's). Ends unlocked in her real vault. For tests whose subject is not setting the decoy PIN; Y6 sets it in
    /// Settings (`addDecoyPin`), as do Y4, HealthKitRowTests and WidgetSnapshotTests (`setUpRealAndDecoyPins`).
    func launchWithBothPins(_ doc: [String: Any] = seedVault(), args: [String] = []) {
        launchLocked(doc, args: args + ["-dashtanSeedDecoyPin", Self.decoyPin])
        unlock(Self.realPin)
    }

    func lockFromHeader() {
        headerButton("lock").tap()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 10), "the header's lock did not lock")
    }

    /// Launch with `realPin` set (`withRealPin`): the app opens on the lock screen.
    func launchLocked(_ doc: [String: Any] = seedVault(), args: [String] = []) {
        app = XCUIApplication()
        app.launchArguments = ["-dashtanToday", Self.today] + args
        let data = try! JSONSerialization.data(withJSONObject: ["_rev": 1, "doc": Self.withRealPin(doc)])
        app.launchEnvironment["DASHTAN_UITEST_VAULT"] = String(decoding: data, as: UTF8.self)
        app.launch()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 30), "a seeded PIN did not open on the lock screen")
    }

    // MARK: Launch

    func launch(_ doc: [String: Any] = seedVault(), args: [String] = []) {
        app = XCUIApplication()
        app.launchArguments = ["-dashtanToday", Self.today] + args
        let data = try! JSONSerialization.data(withJSONObject: ["_rev": 1, "doc": doc])
        app.launchEnvironment["DASHTAN_UITEST_VAULT"] = String(decoding: data, as: UTF8.self)
        app.launch()
        XCTAssertTrue(headerButton("settings").waitForExistence(timeout: 30), "the app did not reach its tabs")
    }

    // MARK: Finding things

    func headerButton(_ name: String) -> XCUIElement { app.buttons["header.\(name)"] }

    /// Any element whose label is exactly `text`.
    func labelled(_ text: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label == %@", text)).firstMatch
    }

    /// Any element whose label or value contains `text` (a typed note shows as a field's value).
    func showing(_ text: String) -> XCUIElement {
        app.descendants(matching: .any).matching(NSPredicate(format: "label CONTAINS %@ OR value CONTAINS %@", text, text)).firstMatch
    }

    func button(_ key: String) -> XCUIElement { app.buttons[L(key)].firstMatch }

    var lockTitle: XCUIElement { labelled(L("lockScreen.dialog.title")) }

    func waitGone(_ e: XCUIElement, timeout: TimeInterval = 10, _ message: String) {
        let gone = expectation(for: NSPredicate(format: "exists == false"), evaluatedWith: e)
        if XCTWaiter.wait(for: [gone], timeout: timeout) != .completed { XCTFail(message) }
    }

    /// Attaches a screenshot to the result (kept on success), for the maintainers.
    func keepScreenshot(_ name: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = name; a.lifetime = .keepAlways
        add(a)
    }

    // MARK: PIN flows (driven exactly as she would)

    func type(_ text: String, into field: XCUIElement) {
        XCTAssertTrue(field.waitForExistence(timeout: 10), "no PIN field")
        // A field low in Settings sits under the keyboard the previous field raised: scroll it up, as she would.
        var tries = 0
        while (!field.isHittable || field.frame.maxY > app.frame.height * 0.55) && tries < 4 {
            app.swipeUp(velocity: .slow); tries += 1
        }
        // Under a full run's load the keyboard can come up after the tap returns; typing then fails with "no keyboard
        // focus". Wait for focus, and tap again if it never came, as she would.
        let focused = NSPredicate(format: "hasKeyboardFocus == true")
        for _ in 0..<3 {
            field.tap()
            if XCTWaiter.wait(for: [expectation(for: focused, evaluatedWith: field)], timeout: 8) == .completed { break }
        }
        field.typeText(text)
    }

    func openSettingsLock() {
        headerButton("settings").tap()
        let row = labelled(L("settings.lockRow.label"))
        XCTAssertTrue(row.waitForExistence(timeout: 10), "Settings did not open")
        row.tap()
    }

    /// Settings › قفل برنامه › فعال‌سازی قفل: two fields, ذخیره, then the confirm drawer's ذخیره.
    func setRealPin() {
        openSettingsLock()
        let enable = button("lockSettings.panel.enableButton")
        XCTAssertTrue(enable.waitForExistence(timeout: 10)); enable.tap()
        type(Self.realPin, into: app.secureTextFields.element(boundBy: 0))
        type(Self.realPin, into: app.secureTextFields.element(boundBy: 1))
        app.buttons.matching(NSPredicate(format: "label == %@", L("lockSettings.panel.saveButton"))).firstMatch.tap()
        // The confirm drawer: its ذخیره is the lowest one on screen.
        let confirm = labelled(L("lockSettings.confirm.enable"))
        XCTAssertTrue(confirm.waitForExistence(timeout: 10), "the enable confirm did not appear")
        lowest(app.buttons.matching(NSPredicate(format: "label == %@", L("lockSettings.panel.saveButton")))).tap()
    }

    /// The hittable match lowest on screen (a drawer's button under a panel's button with the same words).
    func lowest(_ q: XCUIElementQuery) -> XCUIElement {
        let all = q.allElementsBoundByIndex.filter { $0.exists && $0.isHittable }
        return all.max(by: { $0.frame.minY < $1.frame.minY }) ?? q.firstMatch
    }

    func unlock(_ pin: String) {
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 20), "not on the lock screen")
        type(pin, into: app.secureTextFields.firstMatch)
        XCTAssertTrue(tapUnlock(until: headerButton("settings"), timeout: 90), "unlock did not reach the tabs")
    }

    /// Taps «باز کردن برنامه» and waits for `done`.
    ///
    /// A miss is excused ONLY when the button moved between aiming and the check: the tap goes to the centre of the
    /// frame read just before it, and if `done` does not come while the screen is still locked with the button enabled
    /// (an unlock in flight disables it), the button's frame now is compared with the one aimed at. Moved: the tap
    /// landed where the button had been, so it taps again (at most twice, a screenshot each). Not moved: the app
    /// ignored a tap on a button that stayed put, which is the bug she would hit, and the test fails.
    ///
    /// Why it exists (stress pass 5, 2026-12-02): XCTest types through a virtual hardware
    /// keyboard, iOS minimized the on-screen one, the lock screen re-centred, and the touch went to y 564.7 while the
    /// button was drawn at 404 to 457. The lock screen no longer moves with the keyboard, so this should not fire.
    @discardableResult
    func tapUnlock(until done: XCUIElement, timeout: TimeInterval) -> Bool {
        let unlockButton = button("lockScreen.dialog.unlockButton")
        XCTAssertTrue(unlockButton.waitForExistence(timeout: 10), "no unlock button")
        func tapAimed() -> CGRect {
            let aim = unlockButton.frame
            app.coordinate(withNormalizedOffset: .zero).withOffset(CGVector(dx: aim.midX, dy: aim.midY)).tap()
            return aim
        }
        var aim = tapAimed()
        let deadline = Date().addingTimeInterval(timeout)
        var retaps = 0
        while Date() < deadline {
            if done.waitForExistence(timeout: min(8, max(1, deadline.timeIntervalSinceNow))) { return true }
            guard lockTitle.exists, unlockButton.exists, unlockButton.isEnabled else { continue }   // pending: wait it out
            let now = unlockButton.frame
            guard now != aim else {
                keepScreenshot("unlock tap ignored")
                XCTFail("the unlock button stayed at \(aim) and a tap on it did nothing (enabled, nothing pending)")
                return false
            }
            guard retaps < 2 else { break }
            retaps += 1
            NSLog("DASHTAN-UNLOCK MISSED TAP %d: the button moved from %@ to %@", retaps, "\(aim)", "\(now)")
            keepScreenshot("missed unlock tap \(retaps)")
            aim = tapAimed()
        }
        return done.exists
    }

    /// A PIN, then the decoy PIN, then locked: the state every decoy test starts from.
    func setUpRealAndDecoyPins() {
        setRealPin()
        unlock(Self.realPin)
        addDecoyPin()
    }

    /// From the unlocked real vault: set `decoyPin` in Settings, then lock from the header.
    func addDecoyPin() {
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
    }

    /// Swipes the open sheet away, as she would.
    func dismissSheet() {
        // The header exists under a sheet too; it is HITTABLE only once the sheet is down. A raised keyboard can eat
        // the first swipe, so try a few times.
        let header = headerButton("settings")
        for _ in 0..<6 where !header.isHittable {
            let start = app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.12))
            start.press(forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.98)))
            sleep(2)
        }
        XCTAssertTrue(header.isHittable, "the sheet did not go down")
        sleep(1)
    }

    func openTodaySheet() {
        // The calendar's today cell: open it with the DEBUG argument's twin, tapping is covered by the day-sheet tests.
        let cell = app.buttons.matching(NSPredicate(format: "identifier == %@", "calendar.day.\(Self.today)")).firstMatch
        XCTAssertTrue(cell.waitForExistence(timeout: 10), "no calendar cell for today")
        cell.tap()
    }
}
