import XCTest

/// Follow-up 1 of the 2026-12-03 simulator pass (the iOS parity audit): at the largest accessibility text size the
/// screen tour could not get past onboarding's first step or reach Settings › Lock and Privacy, so those screens were
/// never seen there. Each is opened directly here (the DEBUG `-dashtanOnboardingStep`, `-dashtanSettingsCard` and
/// `-dashtanOpenPage privacy` arguments), never by scrolling to it.
///
/// What is H, and so guarded: a new user who cannot get through onboarding, or who cannot set a PIN. Every step must
/// also keep its words on the screen (nothing cut at either edge). Run on the "Dashtan Audit SE" simulator for the
/// case that matters most; it holds anywhere.
final class BigTextFirstRunTests: DashtanUITestCase {
    private static let largest = ["-UIPreferredContentSizeCategoryName", "UICTContentSizeCategoryAccessibilityXXXL"]

    /// A first run: the seeded vault has no profile, so onboarding shows.
    private func launchFirstRun(_ args: [String]) {
        app = XCUIApplication()
        app.launchArguments = ["-dashtanToday", Self.today] + args + Self.largest
        var doc = Self.seedVault()
        doc["profile"] = NSNull()
        let data = try! JSONSerialization.data(withJSONObject: ["_rev": 1, "doc": doc])
        app.launchEnvironment["DASHTAN_UITEST_VAULT"] = String(decoding: data, as: UTF8.self)
        app.launch()
    }

    /// Every visible text and button that leaves the screen's width, from one snapshot (a query per element is slow).
    private func offScreen() throws -> [String] {
        let screen = app.windows.firstMatch.frame
        var off: [String] = []
        func walk(_ e: XCUIElementSnapshot) {
            let f = e.frame
            if e.elementType == .staticText || e.elementType == .button, !f.isEmpty, f.maxY > 0, f.minY < screen.maxY,
               f.minX < screen.minX - 1 || f.maxX > screen.maxX + 1 {
                off.append("\(e.label.prefix(30)) \(f)")
            }
            e.children.forEach(walk)
        }
        walk(try app.snapshot())
        return off
    }

    /// Scrolls up, as she would, until `e` can be tapped.
    @discardableResult
    private func reach(_ e: XCUIElement, _ what: String) -> Bool {
        XCTAssertTrue(e.waitForExistence(timeout: 20), "\(what) is not on the screen")
        for _ in 0..<12 where !e.isHittable { app.swipeUp(velocity: .slow) }
        XCTAssertTrue(e.isHittable, "\(what) cannot be reached by scrolling")
        return e.isHittable
    }

    private func card(_ key: String) -> XCUIElement {
        app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", L(key))).firstMatch
    }

    private var nextButton: XCUIElement { app.buttons[L("onboarding.footer.nextButton")].firstMatch }
    private var startButton: XCUIElement { app.buttons[L("onboarding.footer.startButton")].firstMatch }

    /// Each step, opened directly: its words stay on the screen and its forward button can be reached.
    func testEveryOnboardingStepFitsAtLargestText() throws {
        let steps = ["lifeStage", "menarcheMonth", "postpartumDetails", "contraception", "lastPeriod", "periodLength",
                     "cycleLength", "intent", "preventGate", "effort", "effortHormonal", "mrsOffer"]
        var failures: [String] = []
        for step in steps {
            launchFirstRun(["-dashtanOnboardingStep", step])
            let forward = app.buttons.matching(NSPredicate(format: "label == %@ OR label == %@",
                                                           L("onboarding.footer.nextButton"), L("onboarding.footer.startButton"))).firstMatch
            XCTAssertTrue(forward.waitForExistence(timeout: 30), "\(step): onboarding did not show")
            sleep(1)
            keepScreenshot("onboarding \(step) top")
            let off = try offScreen()
            if !off.isEmpty { failures.append("\(step): \(off.prefix(6).joined(separator: " | "))") }
            for _ in 0..<12 where !forward.isHittable { app.swipeUp(velocity: .slow) }
            if !forward.isHittable { failures.append("\(step): the forward button cannot be reached") }
            keepScreenshot("onboarding \(step) bottom")
            let offLow = try offScreen()
            if !offLow.isEmpty { failures.append("\(step) (scrolled): \(offLow.prefix(6).joined(separator: " | "))") }
            app.terminate()
        }
        XCTAssertTrue(failures.isEmpty, failures.joined(separator: "\n"))
    }

    /// S26 (2026-12-04): at accessibility sizes the card's 24pt inside, the gutter and the inner 4pt left the answers
    /// about three quarters of an SE wide (285 of 375pt), so each question took two or three screens. The answer cards
    /// must now take at least 82% of the screen's width (317 of 375pt on an SE).
    func testOnboardingColumnIsWideAtLargestText() {
        launchFirstRun(["-dashtanOnboardingStep", "lifeStage"])
        let answer = card("lifeStageOption.reproductive.label")
        XCTAssertTrue(answer.waitForExistence(timeout: 30), "onboarding did not show")
        let screen = app.windows.firstMatch.frame.width
        XCTAssertGreaterThanOrEqual(answer.frame.width, screen * 0.82,
                                    "the answers are \(answer.frame.width)pt wide on a \(screen)pt screen")
    }

    /// A new user on the shortest path, tapping as she would, reaches the app.
    func testNewUserGetsThroughOnboardingAtLargestText() {
        launchFirstRun([])
        let stage = card("lifeStageOption.reproductive.label")
        reach(stage, "the life-stage answer"); stage.tap()
        let none = card("onboarding.contraceptionOption.none")
        reach(none, "the contraception answer"); none.tap()
        let skip = app.buttons[L("onboarding.lastPeriod.skipButton")].firstMatch
        reach(skip, "the last-period skip"); skip.tap()
        let unknown = card("onboarding.cycleLength.unknownTitle")
        reach(unknown, "the cycle-length answer"); unknown.tap()
        // The intent step needs no tick: the last step, so it ends on «شروع کنیم».
        reach(startButton, "«شروع کنیم»"); startButton.tap()
        XCTAssertTrue(headerButton("settings").waitForExistence(timeout: 30), "onboarding did not lead into the app")
    }

    /// Settings › قفل برنامه at the largest size: she can set a PIN (fields, ذخیره, the confirm drawer's ذخیره).
    func testPinCanBeSetAtLargestText() throws {
        launch(args: ["-dashtanOpenPage", "settings", "-dashtanSettingsCard", "lock"] + Self.largest)
        let enable = button("lockSettings.panel.enableButton")
        reach(enable, "«فعال‌سازی قفل»")
        keepScreenshot("lock card")
        var off = try offScreen()
        enable.tap()
        type(Self.realPin, into: app.secureTextFields.element(boundBy: 0))
        type(Self.realPin, into: app.secureTextFields.element(boundBy: 1))
        let save = app.buttons.matching(NSPredicate(format: "label == %@", L("lockSettings.panel.saveButton"))).firstMatch
        reach(save, "«ذخیره»")
        keepScreenshot("lock fields")
        off += try offScreen()
        save.tap()
        let confirm = labelled(L("lockSettings.confirm.enable"))
        XCTAssertTrue(confirm.waitForExistence(timeout: 10), "the enable confirm did not appear")
        keepScreenshot("lock confirm")
        off += try offScreen()
        // At this size the question fills an SE and the drawer scrolls (PwaDrawer, past 90% of the screen): scroll to
        // its ذخیره as she would. The panel's ذخیره under the drawer is not hittable, so the hittable one is the drawer's.
        let saves = app.buttons.matching(NSPredicate(format: "label == %@", L("lockSettings.panel.saveButton")))
        func drawerSave() -> XCUIElement? { saves.allElementsBoundByIndex.first { $0.exists && $0.isHittable } }
        for _ in 0..<8 where drawerSave() == nil { app.swipeUp(velocity: .slow) }
        keepScreenshot("lock confirm scrolled")
        guard let save2 = drawerSave() else { return XCTFail("the confirm drawer's «ذخیره» cannot be reached") }
        save2.tap()
        // Saving the PIN locks the app at once; the PIN she set opens it again.
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 90), "the PIN was not saved (no lock screen)")
        keepScreenshot("lock on")
        unlock(Self.realPin)
        XCTAssertTrue(off.isEmpty, "text leaves the screen: \(off.prefix(8).joined(separator: " | "))")
    }

    /// The privacy page at the largest size: every line stays on the screen, top to bottom.
    func testPrivacyPageFitsAtLargestText() throws {
        launch(args: ["-dashtanOpenPage", "privacy"] + Self.largest)
        XCTAssertTrue(labelled(L("privacyPolicy.dialog.title")).waitForExistence(timeout: 15), "the privacy page did not open")
        var off: [String] = []
        for i in 0..<4 {
            keepScreenshot("privacy \(i)")
            off += try offScreen()
            app.swipeUp()
        }
        XCTAssertTrue(off.isEmpty, "text leaves the screen: \(off.prefix(8).joined(separator: " | "))")
    }
}
