import XCTest

/// Follow-up 3 of the 2026-12-03 simulator pass (the iOS parity audit): the day sheet's BBT field takes 36.45 in
/// each way she may type it (Persian digits and «٫», Arabic-Indic digits, a comma) and stores 36.45. Stored is checked
/// as she would see it: the app is relaunched on the same vault and the field shows the value back, in her digits.
final class BbtFieldTests: DashtanUITestCase {
    private static let day = "2026-10-02" // a past day: no fast log above the rows, only the clinical row's field

    private var field: XCUIElement { app.textFields[L("dayEditor.clinical.bbtLabel")].firstMatch }

    private func openClinical(_ doc: [String: Any]?) {
        let args = ["-dashtanOpenDay", Self.day, "-dashtanSheetLarge", "-dashtanOpenRow", "clinical"]
        if let doc { launch(doc, args: args); return }
        // The same vault as the last run: no DASHTAN_UITEST_VAULT, which would replace it.
        app = XCUIApplication()
        app.launchArguments = ["-dashtanToday", Self.today] + args
        app.launch()
    }

    func testEachWayOfTypingStoresTheSameTemperature() {
        // "۳۶٫۴۵" Persian digits and separator · "٣٦٫٤٥" Arabic-Indic · "36,45" a comma (a European keyboard).
        for typed in ["۳۶٫۴۵", "٣٦٫٤٥", "36,45"] {
            openClinical(Self.seedVault())
            XCTAssertTrue(field.waitForExistence(timeout: 20), "no BBT field")
            // S18: the placeholder is in her digits.
            XCTAssertEqual(field.placeholderValue, "۳۶٫۴۵", "the placeholder is not in Persian digits")
            field.tap()
            field.typeText(typed)
            XCTAssertFalse(showing(L("bbtField.warning.fahrenheit")).exists, "\(typed): refused as Fahrenheit")
            sleep(2) // saved as it is typed; give the vault write a moment before the app goes
            app.terminate()
            openClinical(nil)
            XCTAssertTrue(field.waitForExistence(timeout: 20), "no BBT field after the relaunch")
            XCTAssertEqual(field.value as? String, "۳۶٫۴۵", "\(typed) was not stored as 36.45")
            app.terminate()
        }
    }

    /// 2026-12-03: the field saved every prefix it accepted, so a refused or incomplete final text left an earlier
    /// prefix stored (36 from «364»). Now the value from before the edit stays, and a warning says why.
    func testATextItDoesNotSaveKeepsTheValueFromBefore() {
        var doc = Self.seedVault()
        var days = doc["days"] as! [String: Any]
        days[Self.day] = ["bbt": 36.2]
        doc["days"] = days
        // «364» a slip for 36.4 (refused as Fahrenheit) · «3» and «36.» and «٣٦٫» incomplete · «36.4x» not a number.
        for typed in ["364", "3", "36.", "٣٦٫", "36.4x"] {
            openClinical(doc)
            XCTAssertTrue(field.waitForExistence(timeout: 20), "no BBT field")
            XCTAssertEqual(field.value as? String, "۳۶٫۲", "the seeded value is not in the field")
            emptyDigitByDigit()
            field.typeText(typed)
            XCTAssertEqual(field.value as? String, typed, "the keyboard did not take «\(typed)»")
            let warned = [L("bbtField.warning.incomplete"), L("bbtField.warning.fahrenheit")].contains { showing($0).exists }
            XCTAssertTrue(warned, "«\(typed)»: no warning that it is not saved")
            sleep(2)
            app.terminate()
            openClinical(nil)
            XCTAssertTrue(field.waitForExistence(timeout: 20), "no BBT field after the relaunch")
            XCTAssertEqual(field.value as? String, "۳۶٫۲", "«\(typed)» changed the stored value")
            app.terminate()
        }
    }

    /// Empties the field as she would: a tap at the end of the number, then one delete at a time. After every delete
    /// the text must be the one before less its last character: nothing the app writes may come back while she
    /// deletes. (Until 2026-12-04 this tapped the field's centre, which puts the cursor INSIDE the number, as it would
    /// for her; the deletes then left «۲» and the retries could not reach it. That was this test, not the app: the
    /// field never rewrites her text, on iOS, the PWA or Android.)
    private func emptyDigitByDigit() {
        // 0.85 of the field is past the end of a centred number and inside the text box (the outer edge is padding).
        // The keyboard is the sign the field has her focus; a tap that lands before the sheet settles is repeated.
        for _ in 0..<3 where !app.keyboards.firstMatch.exists {
            field.coordinate(withNormalizedOffset: CGVector(dx: 0.85, dy: 0.5)).tap()
            _ = app.keyboards.firstMatch.waitForExistence(timeout: 3)
        }
        XCTAssertTrue(app.keyboards.firstMatch.exists, "the BBT field did not take focus")
        var text = field.value as? String ?? ""
        var steps = 0
        while !text.isEmpty, text != field.placeholderValue, steps < 12 {
            field.typeText(XCUIKeyboardKey.delete.rawValue)
            let expected = String(text.dropLast())
            // The field's accessibility value can lag the keystroke by a moment (measured 2026-12-04: read at once it
            // still showed the text before the delete, and the right text a second later, with the app's own log
            // showing one change and no rewrite). So wait for it, then compare.
            func shownNow() -> String { let v = field.value as? String ?? ""; return v == field.placeholderValue ? "" : v }
            let deadline = Date().addingTimeInterval(3)
            while shownNow() != expected, Date() < deadline { usleep(200_000) }
            let now = field.value as? String ?? ""
            let shown = shownNow()
            XCTAssertEqual(shown, expected, "deleting from «\(text)» left «\(now)»")
            if shown != expected { return }
            text = shown
            steps += 1
        }
        XCTAssertTrue(text.isEmpty || text == field.placeholderValue, "the field did not empty: \(text)")
    }

}
