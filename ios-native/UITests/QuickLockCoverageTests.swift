import XCTest

/// The rule behind Y8: EVERY surface that covers the header carries its own quick-lock, because
/// the header's lock is out of reach under it. The help guide showed that a list of "the sheets we know" goes stale,
/// so the list comes from the code:
///
/// 1. `testEveryPresenterHasAnOpener` reads the app's Swift sources and finds every `.sheet` / `.fullScreenCover` /
///    `.pwaDrawer` / `.popover` presenter, keyed by its file and the state it is bound to. Each must appear in
///    `openers` below, either with a way to open it or with a stated reason it needs no lock. A new presenter fails
///    here, naming its file and line, until someone adds it.
/// 2. `testEveryPresenterShowsTheQuickLock` opens each one, with a PIN set, and asserts the lock is on screen and
///    hittable, then presses it and checks the lock screen comes up alone.
///
/// The wiki page and the tour cover the header without a presenter (they are drawn in the root ZStack and as an
/// overlay); they are checked too, by name, at the end of the second test.
final class QuickLockCoverageTests: DashtanUITestCase {

    // MARK: The presenters in the code

    private struct Presenter: Hashable { let key: String; let file: String; let line: Int }

    private static let appSources: URL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("Dashtan")

    /// Every presenter in Dashtan/, keyed "File.swift: binding.path" (the first dotted path in what it is bound to,
    /// leaving out the `!isLocked` gate), so a key survives the presenter moving lines.
    private static func presentersInCode() -> [Presenter] {
        let fm = FileManager.default
        guard let walk = fm.enumerator(at: appSources, includingPropertiesForKeys: nil) else { return [] }
        let call = try! NSRegularExpression(pattern: #"\.(sheet|fullScreenCover|pwaDrawer|popover)\(\s*(isPresented|item):"#)
        let path = try! NSRegularExpression(pattern: #"[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)+"#)
        var out: [Presenter] = []
        for case let url as URL in walk where url.pathExtension == "swift" {
            guard let text = try? String(contentsOf: url, encoding: .utf8) else { continue }
            let lines = text.components(separatedBy: "\n")
            for (i, line) in lines.enumerated() {
                let t = line.trimmingCharacters(in: .whitespaces)
                if t.hasPrefix("//") || t.hasPrefix("*") || t.hasPrefix("/*") { continue }
                let ns = line as NSString
                guard let m = call.firstMatch(in: line, range: NSRange(location: 0, length: ns.length)) else { continue }
                // What it is bound to may run onto the next lines (`Binding(` then `get: {...}`).
                var rest = ns.substring(from: m.range.location + m.range.length)
                for k in (i + 1)..<min(i + 4, lines.count) { rest += " " + lines[k] }
                if let end = rest.range(of: ") {") { rest = String(rest[..<end.lowerBound]) }
                rest = rest.replacingOccurrences(of: "navigationState.isLocked", with: "")
                let rs = rest as NSString
                let bound = path.firstMatch(in: rest, range: NSRange(location: 0, length: rs.length)).map { rs.substring(with: $0.range) }
                    ?? "isPresented"
                out.append(Presenter(key: "\(url.lastPathComponent): \(bound)", file: url.lastPathComponent, line: i + 1))
            }
        }
        return out
    }

    private enum Opener {
        /// Opens the surface from the tabs, with her unlocked.
        case open((QuickLockCoverageTests) -> Void)
        /// Needs no lock of its own, with the reason.
        case exempt(String)
    }

    private static let openers: [String: Opener] = [
        "ContentView.swift: navigationState.headerPage": .open { t in
            t.headerButton("settings").tap()
        },
        "ContentView.swift: navigationState.selectedDateISO": .open { t in
            t.tapTab("app.tabs.calendar")
            t.openTodaySheet()
        },
        "ContentView.swift: navigationState.helpGuideScreen": .open { t in
            t.headerButton("help").tap()
            // The link is on the tour card, which floats over the tab bar: since the reminders card (68b13544) pushed
            // the spotlit headline down, the card sits at the foot of the screen, over the dimmed bar. XCUITest still
            // calls the bar hittable under the scrim, so tapLabelled's "clear of the bar" rule failed, and its swipe
            // landed on the scrim and closed the tour. Nothing scrolls here: tap the link where it is.
            t.tapOnOverlay("helpGuide.tour.openCatalog")
        },
        "InsightsScreen.swift: state.briefYear": .open { t in
            t.tapTab("app.tabs.insights")
            t.tapLabelled("insights.annualReports.viewReport")
        },
        "InsightsScreen.swift: state.confirmDeleteYear": .open { t in
            t.tapTab("app.tabs.insights")
            let prefix = String(t.L("insights.annualReports.deleteYearAria").prefix(while: { $0 != "{" }))
            t.tapButton(beginningWith: prefix)
        },
        "SettingsScreen.swift: s.confirmPrevent": .open { t in
            t.headerButton("settings").tap()
            t.tapLabelled("settings.profileRow.label")
            t.tapLabelled("profileSettings.goal.prevent")
        },
        // «شروع دوباره» asks first since 2026-12-23 (P7); a pwaDrawer, so it already draws the quick-lock.
        "SettingsScreen.swift: s.confirmRestart": .open { t in
            t.headerButton("settings").tap()
            t.tapLabelled("settings.restartRow.button")
        },
        "SettingsScreen.swift: s.confirmEnable": .exempt(
            "asks to turn the PIN ON: it is shown only while no PIN exists, so there is nothing to lock yet"),
        "SettingsScreen.swift: s.confirmRemoveDecoy": .open { t in
            t.headerButton("settings").tap()
            t.tapLabelled("settings.lockRow.label")
            let set = t.button("lockSettings.decoy.setButton")
            XCTAssertTrue(set.waitForExistence(timeout: 10)); set.tap()
            t.type(QuickLockCoverageTests.decoyPin, into: t.app.secureTextFields.element(boundBy: 0))
            t.type(QuickLockCoverageTests.decoyPin, into: t.app.secureTextFields.element(boundBy: 1))
            t.button("lockSettings.panel.saveButton").tap()
            XCTAssertTrue(t.labelled(t.L("lockSettings.decoy.activeLabel")).waitForExistence(timeout: 90), "the decoy PIN was not saved")
            t.tapLabelled("lockSettings.decoy.removeButton")
        },
        "SettingsScreen.swift: ui.askPass": .open { t in
            // «پشتیبان خودکار ماهانه», off: «انتخاب پوشه» asks the passphrase first (encrypted is the default choice).
            t.headerButton("settings").tap()
            t.tapLabelled("settings.autoBackup.title")
            t.tapLabelled("settings.autoBackup.chooseFolder")
        },
        "NativeScreens.swift: s.editing": .open { t in
            // A second tap on a logged symptom opens its level drawer; cramps is seeded on today.
            t.tapTab("app.tabs.calendar")
            t.openTodaySheet()
            t.tapButton(beginningWith: t.L("dayTab.label.symptoms"))
            t.tapButton(beginningWith: t.L("symptom.label.cramps"))
        },
        "NativeScreens.swift: s.askExport": .open { t in
            // The Data rows start closed.
            t.tapTab("app.tabs.data")
            t.tapButton(beginningWith: t.L("dataTab.encrypted.title"))
            t.tapLabelled("dataTab.encrypted.exportButton")
        },
        "DataScreen.swift: s.confirmWipe": .open { t in
            t.tapTab("app.tabs.data")
            t.tapButton(beginningWith: t.L("dataTab.wipe.title"))
            t.tapLabelled("dataTab.wipe.button")
        },
        "RestScreen.swift: s.confirmReset": .open { t in
            // Seeded with a score, so «ریست امتیازها» is there.
            t.tapTab("app.tabs.games")
            t.tapLabelled("gamesHub.resetScores.button")
        },
        "DrawerControls.swift: isPresented": .exempt(
            "DrawerHost, the mechanism every .pwaDrawer above goes through; it draws the quick-lock itself"),
    ]

    func testEveryPresenterHasAnOpener() {
        let found = Self.presentersInCode()
        XCTAssertFalse(found.isEmpty, "read no presenters from \(Self.appSources.path)")
        for p in found where Self.openers[p.key] == nil {
            XCTFail("\(p.file):\(p.line) presents a surface over the header (\"\(p.key)\") that this test cannot open. " +
                    "Give it the quick-lock (pwaDrawer draws one; a plain sheet adds .quickLockBar(lock, background:)) and add it to openers.")
        }
        let keys = Set(found.map(\.key))
        for k in Self.openers.keys where !keys.contains(k) {
            XCTFail("openers lists \"\(k)\", which is no longer in the code: remove it")
        }
    }

    // MARK: Each one, on screen

    func testEveryPresenterShowsTheQuickLock() {
        var doc = Self.seedVault()
        var days = doc["days"] as! [String: Any]
        var todayEntry = days[Self.today] as! [String: Any]
        todayEntry["symptoms"] = ["cramps"]; todayEntry["sympLevels"] = ["cramps": 2]
        days[Self.today] = todayEntry; doc["days"] = days
        var native = doc["native"] as! [String: Any]
        native["games"] = #"{"simon":{"best":5}}"#
        doc["native"] = native
        launchLocked(doc)
        unlock(Self.realPin)

        for p in Self.presentersInCode().sorted(by: { $0.key < $1.key }) {
            guard case .open(let open)? = Self.openers[p.key] else { continue }
            open(self)
            lockFromHere(p.key)
        }
        // Not presenters, but over the header all the same.
        tapTab("app.tabs.insights")
        tapLabelled("wikiEntry.insights.placeholder")   // the search box opens the wiki page
        lockFromHere("the wiki page")
        headerButton("help").tap()
        lockFromHere("the tour")
    }

    /// The proof is the tap, not XCUITest's `isHittable`: a drawer is presented in a window of its own, where the
    /// lock reports not hittable while it is drawn on top and works. So the test taps the point where the topmost
    /// lock is drawn and requires the lock screen. If anything covered that point, the tap would land on it instead
    /// and no lock screen would come up.
    private func lockFromHere(_ what: String) {
        // A drawer's lock ("drawer.lock") sits above any sheet's ("sheet.lock") under its dim: the drawer's is the
        // one on top whenever both exist.
        let any = app.buttons.matching(NSPredicate(format: "identifier IN %@", ["sheet.lock", "drawer.lock"]))
        let found = any.firstMatch.waitForExistence(timeout: 10)
        keepScreenshot("lock in \(what)")
        XCTAssertTrue(found, "no quick-lock on screen in \(what)")
        let drawerLock = app.buttons["drawer.lock"].firstMatch
        let top = drawerLock.exists ? drawerLock : app.buttons["sheet.lock"].firstMatch
        XCTAssertTrue(app.frame.intersects(top.frame), "the quick-lock in \(what) is off screen")
        app.coordinate(withNormalizedOffset: .zero)
            .withOffset(CGVector(dx: top.frame.midX, dy: top.frame.midY)).tap()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 10), "the quick-lock in \(what) did not lock (covered, or not wired)")
        unlock(Self.realPin)
        sleep(1)
    }

    // MARK: Taps

    func tapTab(_ key: String) {
        let b = app.buttons[L(key)].firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 10), "no tab \(key)"); b.tap()
    }

    /// The element labelled with `key`'s words, scrolled to if it is below the fold.
    func tapLabelled(_ key: String) {
        tapElement(labelled(L(key)), key)
    }

    /// A control on an overlay drawn above the tab bar (the tour card): no scrolling, no tab-bar check.
    func tapOnOverlay(_ key: String) {
        let e = labelled(L(key))
        XCTAssertTrue(e.waitForExistence(timeout: 10) && e.isHittable, "nothing labelled \(key) on the overlay")
        e.tap()
    }

    func tapButton(beginningWith prefix: String) {
        tapElement(app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", prefix)).firstMatch, prefix)
    }

    private func tapElement(_ e: XCUIElement, _ what: String) {
        // A control below the fold is not in the tree until the page scrolls to it: scroll until it is there AND
        // hittable, as she would.
        // XCUITest also calls a control under the floating tab bar hittable, and its tap then lands on a tab: from
        // 617e2bb7 (the encrypted-backup row, drawn with a PIN) «حذف همه داده‌هام» sat under the bar after one swipe,
        // the tap opened the Rest tab and the wipe drawer never came up. So it must also be clear of the bar, while
        // the bar is uncovered (a sheet over it is the case where the bar does not matter).
        _ = e.waitForExistence(timeout: 5)
        let bar = app.buttons[L("app.tabs.calendar")].firstMatch
        func underBar() -> Bool { bar.exists && bar.isHittable && e.frame.maxY > bar.frame.minY - 8 }
        var tries = 0
        while !(e.exists && e.isHittable && !underBar()) && tries < 12 { app.swipeUp(velocity: .slow); tries += 1 }
        XCTAssertTrue(e.exists && e.isHittable && !underBar(), "nothing labelled \(what) clear of the tab bar")
        e.tap()
    }
}
