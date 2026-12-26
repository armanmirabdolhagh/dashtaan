import XCTest

/// the iOS parity audit batch Y, one test per row. Each asserts what is ON SCREEN. Where a row's claim is an
/// absence under decoy, the same element is first asserted PRESENT in her real view of the same seed, so a test
/// cannot pass because the element was never going to be drawn (the positive control inside each test).
final class BatchYTests: DashtanUITestCase {

    // MARK: Screens, by words only they draw (the header button «تنظیمات» is a Button, these are text)

    var settingsPage: XCUIElement { app.staticTexts[L("settings.page.title")] }
    var notifCentre: XCUIElement { app.staticTexts[L("notifCenter.header.title")] }
    var daySheet: XCUIElement { app.staticTexts[L("dayEditor.notes.title")] }

    func assertNoSheet(_ when: String) {
        XCTAssertFalse(settingsPage.exists, "Settings is on screen \(when)")
        XCTAssertFalse(notifCentre.exists, "the notification centre is on screen \(when)")
        XCTAssertFalse(daySheet.exists, "the day sheet is on screen \(when)")
        XCTAssertFalse(showing(Self.secretNote).exists, "her note is on screen \(when)")
    }

    /// Background the app past the re-lock limit and bring it back (App.jsx's re-lock, RelockPolicy). With
    /// `realMinute` it is the shipped 60 s; otherwise the app must have been launched with `shortRelockArgs` (2 s),
    /// and 10 s outside covers it with the same margin as below.
    func relockByBackgrounding(realMinute: Bool = false) {
        XCUIDevice.shared.press(.home)
        // 70, not 63: the app counts from .background to .active, and a busy simulator delivers those seconds
        // after the Home press and the activate. Stress pass 4 (2026-12-02) measured 58.3 s inside the app for a
        // 63.8 s gap outside it, so it correctly stayed unlocked and the test failed.
        sleep(realMinute ? 70 : 10)
        app.activate()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 20), "a minute in the background did not re-lock")
        sleep(2)
        let tree = XCTAttachment(string: app.debugDescription); tree.name = "TREE after relock"; tree.lifetime = .keepAlways; add(tree)
    }

    func openTab(_ key: String) {
        let b = app.buttons[L(key)].firstMatch
        XCTAssertTrue(b.waitForExistence(timeout: 10), "no tab \(key)"); b.tap()
    }

    /// Opens a day-sheet row by its label (the rows start closed).
    func openRow(_ key: String) {
        let row = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", L(key))).firstMatch
        XCTAssertTrue(row.waitForExistence(timeout: 10), "no day-sheet row \(key)")
        row.tap()
        sleep(1)
    }

    // MARK: Y1

    /// Y1: setting a PIN locks at once (Android D1), and the lock screen shows the PWA's title, the PIN field and the
    /// unlock button, with nothing of her data, Settings or the tabs over or behind it (Android D2).
    func testY1_settingPinLocksAtOnce() {
        launch()
        setRealPin()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 20), "setting a PIN did not lock the app")
        XCTAssertTrue(app.staticTexts[L("lockScreen.dialog.subtitle")].exists)
        XCTAssertTrue(app.secureTextFields.firstMatch.exists, "no PIN field on the lock screen")
        XCTAssertTrue(button("lockScreen.dialog.unlockButton").exists, "the unlock button is not named «باز کردن برنامه»")
        XCTAssertFalse(headerButton("settings").exists, "the header is drawn with the lock screen")
        assertNoSheet("over the lock screen")
        XCTAssertFalse(app.staticTexts[L("lockSettings.panel.desc")].exists, "the lock panel survived the lock")
        keepScreenshot("Y1 lock screen")
        // A wrong PIN is refused on screen; the right one opens the tabs, and Settings is not brought back.
        type("000000", into: app.secureTextFields.firstMatch)
        XCTAssertTrue(tapUnlock(until: app.staticTexts[L("lockScreen.dialog.errorText")], timeout: 20), "a wrong PIN was not refused")
        unlock(Self.realPin)
        sleep(1)
        assertNoSheet("after unlocking")
    }

    // MARK: Y2

    /// Y2: under decoy the Calendar shows no pregnancy card and no headline in its place (P3, 2026-12-23). (Narengi is drawn
    /// accessibility-hidden, so XCUITest cannot see which look she has; her decoy input is pinned by
    /// `narengiDisplay(isDecoy:)` in the unit suite, not here.)
    func testY2_decoyCalendarHidesPregnancy() {
        launchWithBothPins(Self.seedVault(pregnant: true))
        let eyebrow = app.staticTexts[L("calendar.pregnantActive.eyebrow")]
        XCTAssertTrue(eyebrow.waitForExistence(timeout: 10), "control: her real Calendar does not show the pregnancy card")
        lockFromHeader()
        unlock(Self.decoyPin)
        XCTAssertTrue(app.staticTexts[L("calendar.legend.period")].waitForExistence(timeout: 10), "the decoy Calendar did not open")
        XCTAssertFalse(eyebrow.exists, "the pregnancy card is on the decoy Calendar")
        XCTAssertFalse(app.staticTexts.matching(NSPredicate(format: "label BEGINSWITH %@", String(L("calendar.pregnantActive.text").prefix(40)))).firstMatch.exists, "the pregnancy text is on the decoy Calendar")
        keepScreenshot("Y2 decoy Calendar")
    }

    // MARK: Y3

    /// Y3: the decoy day sheet draws no sex record, note, DRSP rating or pain note. Each is first seen in her real
    /// sheet for the same day.
    func testY3_decoyDaySheetStripsHiddenFields() {
        launchWithBothPins()
        openTodaySheet()
        XCTAssertTrue(daySheet.waitForExistence(timeout: 10))
        let sexLogged = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@ AND label CONTAINS %@",
                                                         L("dayTab.label.sex"), L("dayEditor.rows.loggedAriaLabel"))).firstMatch
        XCTAssertTrue(showing(Self.secretNote).waitForExistence(timeout: 5), "control: her note is not in her real sheet")
        XCTAssertTrue(sexLogged.exists, "control: her real sex row is not marked logged")
        openRow("dayTab.label.sex")
        XCTAssertTrue(app.buttons[L("sexControl.protection.unprotected")].exists, "control: no protection choice in her real sex row")
        openRow("dayTab.label.symptoms")
        XCTAssertTrue(showing(Self.secretPainNote).waitForExistence(timeout: 5), "control: her pain note is not in her real sheet")
        openRow("dayTab.label.energy")
        XCTAssertTrue(ratedDrsp.waitForExistence(timeout: 5), "control: her DRSP ratings are not marked in her real sheet")
        dismissSheet()

        lockFromHeader()
        unlock(Self.decoyPin)
        openTodaySheet()
        XCTAssertTrue(daySheet.waitForExistence(timeout: 10))
        XCTAssertFalse(showing(Self.secretNote).exists, "her note is on the decoy day sheet")
        XCTAssertFalse(sexLogged.exists, "the decoy sex row is marked logged")
        keepScreenshot("Y3 decoy day sheet")
        openRow("dayTab.label.sex")
        XCTAssertFalse(app.buttons[L("sexControl.protection.unprotected")].exists, "the decoy sex row shows her protection choice")
        XCTAssertFalse(app.staticTexts[L("sexControl.ecNudge.label")].exists, "the decoy sex row shows the unprotected-sex nudge")
        openRow("dayTab.label.symptoms")
        XCTAssertFalse(showing(Self.secretPainNote).exists, "her pain note is on the decoy day sheet")
        openRow("dayTab.label.energy")
        XCTAssertFalse(ratedDrsp.exists, "a DRSP rating is marked on the decoy day sheet")
    }

    /// Her seeded DRSP ratings (4 «متوسط» and 5 «شدید»), drawn as selected scale buttons.
    var ratedDrsp: XCUIElement {
        app.buttons.matching(NSPredicate(format: "selected == true AND (label BEGINSWITH %@ OR label BEGINSWITH %@)",
                                         L("drspScale.v4.label") + " —", L("drspScale.v5.label") + " —")).firstMatch
    }

    // MARK: Y4

    /// Y4: under decoy the year reports have no delete, and no way into the wiki is drawn (the long-cycle
    /// card's link in the notification centre, Insights' «سؤال داری؟»).
    func testY4_decoyHasNoYearDeleteAndNoWikiOpeners() {
        // Today on cycle day 58: only an unusually long cycle has the card.
        launch(Self.seedVault(starts: ["2026-06-12", "2026-07-10", "2026-08-07"]))
        let deletePrefix = L("insights.annualReports.deleteYearAria").components(separatedBy: "{year}")[0]
        let yearDelete = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", deletePrefix)).firstMatch
        let lateLink = app.buttons[L("wikiMoment.late.pregnancyLink")].firstMatch
        let wikiSearch = app.staticTexts[L("wikiEntry.insights.title")]
        headerButton("bell").tap()
        XCTAssertTrue(lateLink.waitForExistence(timeout: 10), "control: her real notification centre has no wiki link")
        // The bell's page is a sheet over the tabs: put it down first, or Insights is never on screen (2026-12-26).
        dismissSheet()
        openTab("app.tabs.insights")
        XCTAssertTrue(wikiSearch.waitForExistence(timeout: 10), "control: her real Insights has no wiki search")
        // A button below the fold may not be in the tree yet: scroll to it here, and scroll the whole page under
        // decoy so its absence there means something.
        scrollTo(yearDelete)
        XCTAssertTrue(yearDelete.waitForExistence(timeout: 10), "control: her real year reports have no delete")
        openTab("app.tabs.calendar")

        setUpRealAndDecoyPins()
        unlock(Self.decoyPin)
        XCTAssertTrue(app.staticTexts[L("calendar.legend.period")].waitForExistence(timeout: 10))
        headerButton("bell").tap()
        XCTAssertTrue(notifCentre.waitForExistence(timeout: 10))
        XCTAssertFalse(lateLink.exists, "the long-cycle card's wiki link is in the decoy notification centre")
        // As above. With the sheet still up, the absence checks below passed whatever Insights drew.
        dismissSheet()
        openTab("app.tabs.insights")
        XCTAssertTrue(app.staticTexts[L("insights.hero.title")].waitForExistence(timeout: 10),
                      "Insights is not on screen under decoy, so the checks below would prove nothing")
        XCTAssertFalse(wikiSearch.exists, "Insights offers the wiki under decoy")
        scrollTo(yearDelete)   // absent, so this swipes to the end of the page
        XCTAssertFalse(yearDelete.exists, "a year report can be deleted under decoy")
        openTab("app.tabs.data")
        sleep(1)
        let dataDelete = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", deletePrefix)).firstMatch
        scrollTo(dataDelete)   // the whole tab, as above
        XCTAssertFalse(dataDelete.exists, "the Data tab offers a year delete under decoy")
    }

    // MARK: Y5

    /// Y5: the decoy notification centre draws none of the safety alerts. Seeded so two of the four fire in her real
    /// centre (pregnancy danger sign: pregnant with pain today; injectable late: a shot since May); the other two
    /// (pregnancySignalWithIud, recentPregnancyEnd) need a state exclusive with pregnancy and are masked on the
    /// same line of FeedModel.centreCards / by the decoy's empty pregnancy history.
    func testY5_decoyNotificationCentreSuppressesSafetyAlerts() {
        var seed = Self.seedVault(pregnant: true)
        seed["contraception"] = ["method": "injectable", "since": "2026-05-01"]
        launchWithBothPins(seed)
        let danger = app.staticTexts[L("pregnancyWarning.card.title")]
        let late = app.staticTexts[L("feed.alert.injectableLate.title")]
        headerButton("bell").tap()
        XCTAssertTrue(notifCentre.waitForExistence(timeout: 10))
        XCTAssertTrue(danger.waitForExistence(timeout: 5), "control: her real centre has no pregnancy danger card")
        XCTAssertTrue(late.exists, "control: her real centre has no late-injection card")
        dismissSheet()

        lockFromHeader()
        unlock(Self.decoyPin)
        headerButton("bell").tap()
        XCTAssertTrue(notifCentre.waitForExistence(timeout: 10))
        XCTAssertFalse(danger.exists, "the pregnancy danger card is in the decoy centre")
        XCTAssertFalse(late.exists, "the late-injection card is in the decoy centre")
        keepScreenshot("Y5 decoy notification centre")
    }

    // MARK: Y6

    /// Y6: with a decoy PIN set, no biometric unlock is offered: not on the lock screen, not in the lock settings,
    /// and no system Face ID prompt. (On 2026-12-01 the iOS app has no biometric unlock at all and no
    /// NSFaceIDUsageDescription; this test keeps it that way while a decoy PIN exists.)
    /// Y6 is batch Y's test that sets the decoy PIN through Settings (`addDecoyPin`); Y2, Y3, Y5 and Y9 have the app
    /// set it at unlock (`launchWithBothPins`), so do not move this one to the seed.
    func testY6_noBiometricsWhileDecoyPinExists() {
        launchLocked()
        unlock(Self.realPin)
        addDecoyPin()
        let biometric = app.descendants(matching: .any).matching(NSPredicate(
            format: "label CONTAINS[c] 'face id' OR label CONTAINS[c] 'touch id' OR label CONTAINS[c] 'biometric' OR label CONTAINS 'اثر انگشت' OR label CONTAINS 'تشخیص چهره' OR label CONTAINS 'بیومتریک'")).firstMatch
        XCTAssertFalse(biometric.exists, "a biometric unlock is offered on the lock screen")
        let springboard = XCUIApplication(bundleIdentifier: "com.apple.springboard")
        XCTAssertFalse(springboard.alerts.firstMatch.waitForExistence(timeout: 3), "a system prompt (Face ID?) appeared over the lock screen")
        unlock(Self.realPin)
        openSettingsLock()
        XCTAssertTrue(labelled(L("lockSettings.decoy.activeLabel")).waitForExistence(timeout: 10))
        XCTAssertFalse(biometric.exists, "the lock settings offer biometrics while a decoy PIN exists")
    }

    // MARK: Y7 (D1 condition)

    /// Y7: the 60 s re-lock takes every sheet down: nothing she had open is drawn with the lock screen, and the
    /// unlock lands on a tab, not on a restored sheet. Run for a header page (Settings) and for the day sheet.
    /// The Settings half is the suite's one wait on the REAL minute (no `-dashtanRelockAfterMs`): the shipped limit
    /// stays checked end to end while every other re-lock waits seconds.
    func testY7_relockDismissesSheets() {
        launchLocked()
        unlock(Self.realPin)

        headerButton("settings").tap()
        XCTAssertTrue(settingsPage.waitForExistence(timeout: 10))
        relockByBackgrounding(realMinute: true)
        assertNoSheet("over the re-lock screen")
        keepScreenshot("Y7 re-lock screen")
        unlock(Self.realPin)
        sleep(2)
        assertNoSheet("after unlocking from a re-lock with Settings open")
    }

    func testY7_relockDismissesTheDaySheet() {
        launchLocked(args: Self.shortRelockArgs)
        unlock(Self.realPin)
        openTodaySheet()
        XCTAssertTrue(daySheet.waitForExistence(timeout: 10))
        relockByBackgrounding()
        assertNoSheet("over the re-lock screen")
        unlock(Self.realPin)
        sleep(2)
        assertNoSheet("after unlocking from a re-lock with the day sheet open")
    }

    // MARK: Y8 (D1 condition)

    /// Y8: quick-conceal leaves no sheet behind, and she can quick-lock from INSIDE a sheet. Every sheet covers the
    /// header and its quick-lock, so Settings, the notification centre and the day sheet each carry the same lock
    /// (`SheetQuickLockButton`, the maintainers 2026-12-01). From each, the lock screen comes up alone.
    func testY8_quickConcealLeavesNoSheet() {
        launch()
        // Without a PIN there is nothing to lock: no lock in a sheet, as there is none in the header.
        openTodaySheet()
        XCTAssertTrue(daySheet.waitForExistence(timeout: 10))
        XCTAssertFalse(sheetLock.exists, "a quick-lock shows in the day sheet with no PIN set")
        dismissSheet()

        setRealPin()
        unlock(Self.realPin)
        // From the tabs.
        headerButton("lock").tap()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 10), "quick-lock did not conceal")
        assertNoSheet("over the concealed screen")
        unlock(Self.realPin)

        // From inside each sheet.
        openTodaySheet()
        XCTAssertTrue(daySheet.waitForExistence(timeout: 10))
        lockFromSheet("the day sheet")
        headerButton("bell").tap()
        XCTAssertTrue(notifCentre.waitForExistence(timeout: 10))
        lockFromSheet("the notification centre")
        headerButton("settings").tap()
        XCTAssertTrue(settingsPage.waitForExistence(timeout: 10))
        lockFromSheet("Settings")
        sleep(2)
        assertNoSheet("after unlocking from a quick-lock")
    }

    private var sheetLock: XCUIElement { app.buttons["sheet.lock"].firstMatch }

    private func lockFromSheet(_ which: String) {
        XCTAssertTrue(sheetLock.waitForExistence(timeout: 10) && sheetLock.isHittable, "no quick-lock in \(which)")
        keepScreenshot("Y8 \(which), with its quick-lock")
        sheetLock.tap()
        XCTAssertTrue(lockTitle.waitForExistence(timeout: 10), "the quick-lock in \(which) did not lock")
        assertNoSheet("over the lock screen, locked from \(which)")
        unlock(Self.realPin)
        sleep(1)
        assertNoSheet("after unlocking, locked from \(which)")
    }

    // MARK: Y9 (D1 condition)

    /// Y9: switching to decoy takes every sheet down: a day sheet built from her real data (her note in it) open at
    /// the re-lock is not there after the decoy PIN, and neither is her note.
    func testY9_decoyUnlockDismissesSheets() {
        launchWithBothPins(args: Self.shortRelockArgs)
        openTodaySheet()
        XCTAssertTrue(showing(Self.secretNote).waitForExistence(timeout: 10), "control: her note is not in her real sheet")
        relockByBackgrounding()
        unlock(Self.decoyPin)
        sleep(2)
        assertNoSheet("after the decoy PIN, with her real day sheet open at the lock")
        XCTAssertTrue(app.staticTexts[L("calendar.legend.period")].exists, "the decoy unlock did not land on the Calendar")

        // And a header page: Settings open at the lock does not come back under decoy either.
        unlockToRealWithSettingsOpenThenDecoy()
    }

    private func unlockToRealWithSettingsOpenThenDecoy() {
        // Leave decoy through the PIN screen only (ios-native/AGENTS.md).
        relockByBackgrounding()
        unlock(Self.realPin)
        headerButton("settings").tap()
        XCTAssertTrue(settingsPage.waitForExistence(timeout: 10))
        relockByBackgrounding()
        unlock(Self.decoyPin)
        sleep(2)
        assertNoSheet("after the decoy PIN, with Settings open at the lock")
    }

    // MARK: Y10 (D1 condition)

    /// Y10: a notification-centre action that changes tab takes the centre down first, so the tab it opens is on
    /// screen. On iOS the one such action is the backup card's («پشتیبان بگیر» → the Data tab); the others open a
    /// header page inside the same sheet. Her reminder window is seeded to start at 06:00 so the card is due.
    func testY10_centreActionChangesTabWithSheetDown() throws {
        let hour = Calendar.current.component(.hour, from: Date())
        try XCTSkipIf(hour < 6, "the backup card is shown only from her reminder start (06:00 at the earliest)")
        var seed = Self.seedVault()
        var native = seed["native"] as! [String: Any]
        native["notifSettings"] = ["reminderFrom": 6, "reminderUntil": 24]
        seed["native"] = native
        launch(seed)
        headerButton("bell").tap()
        XCTAssertTrue(notifCentre.waitForExistence(timeout: 10))
        let action = app.buttons[L("feed.alert.backupNudgeAlert.actionLabel")].firstMatch
        XCTAssertTrue(action.waitForExistence(timeout: 10), "control: the backup card's action is not in the centre")
        action.tap()
        sleep(2)
        XCTAssertFalse(notifCentre.exists, "the centre stayed over the tab its action opened")
        let dataTab = app.buttons[L("app.tabs.data")].firstMatch
        XCTAssertTrue(dataTab.isSelected, "the action did not open the Data tab")
        XCTAssertTrue(headerButton("settings").isHittable, "the header is still covered after the action")
    }

    // MARK: C1 (2026-12-18)

    /// Scrolls the Data tab until `e` can be tapped.
    private func scrollTo(_ e: XCUIElement) {
        for _ in 0..<8 where !(e.exists && e.isHittable) { app.swipeUp() }
    }

    /// C1 of the iOS parity audit (2026-12-18): DataTab.jsx's two backup rows. «پشتیبان آفلاین» always, and
    /// its export asks the plaintext warning first; «پشتیبان رمزنگاری‌شده» only once a PIN is set; under decoy that row
    /// has no restore (an encrypted restore is a replace).
    func testC1_plainBackupRowAlwaysEncryptedRowOnlyWithPin() {
        launch()
        openTab("app.tabs.data")
        let plainRow = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", L("dataTab.backup.title"))).firstMatch
        let encryptedRow = app.buttons.matching(NSPredicate(format: "label BEGINSWITH %@", L("dataTab.encrypted.title"))).firstMatch
        scrollTo(plainRow)
        XCTAssertTrue(plainRow.waitForExistence(timeout: 10), "no plain backup row without a PIN")
        XCTAssertFalse(encryptedRow.exists, "the encrypted backup row shows with no PIN set")
        plainRow.tap()
        let export = button("dataTab.backup.exportButton")
        scrollTo(export)
        export.tap()
        XCTAssertTrue(showing(L("dataTab.backup.confirmPlaintext")).waitForExistence(timeout: 5), "the plain export did not warn first")
        button("confirmDialog.button.cancel").tap()
        app.terminate()

        launchWithBothPins()
        openTab("app.tabs.data")
        scrollTo(encryptedRow)
        XCTAssertTrue(encryptedRow.waitForExistence(timeout: 10), "no encrypted backup row with a PIN set")
        encryptedRow.tap()
        let restore = button("dataTab.encrypted.restoreButton")
        scrollTo(restore)
        XCTAssertTrue(restore.exists, "control: her real encrypted row has no restore")

        lockFromHeader()
        unlock(Self.decoyPin)
        openTab("app.tabs.data")
        scrollTo(encryptedRow)
        XCTAssertTrue(encryptedRow.waitForExistence(timeout: 10), "no encrypted row under decoy (the PIN is set)")
        encryptedRow.tap()
        sleep(1)
        XCTAssertFalse(button("dataTab.encrypted.restoreButton").exists, "the encrypted row offers a restore under decoy")
        XCTAssertTrue(plainRow.exists, "no plain backup row under decoy")
    }

    /// «پشتیبان خودکار ماهانه» (2026-12-18): the Settings row is there for her and ABSENT under decoy, and
    /// with it on, the wipe question says a copy may remain in her folder.
    func testAutoBackupRowAbsentUnderDecoy() {
        launchWithBothPins()
        var row = labelled(L("settings.autoBackup.title"))
        lockFromHeader()
        unlock(Self.decoyPin)
        headerButton("settings").tap()
        for _ in 0..<6 { app.swipeUp() }
        XCTAssertFalse(row.exists, "the monthly-backup row is in the decoy Settings")
        app.terminate()

        launchWithBothPins()
        row = labelled(L("settings.autoBackup.title"))
        headerButton("settings").tap()
        scrollTo(row)
        XCTAssertTrue(row.waitForExistence(timeout: 10), "control: no monthly-backup row in her Settings")
    }
}
