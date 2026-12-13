import Testing
import Foundation
@testable import Dashtan

/// The BBT field's store/warn rule against the PWA's (src/bbtEntry.js), through the shared
/// test/fixtures/native-parity/bbt-entry-cases.json, and the field's save rule through bbt-field-cases.json.
/// Twin of `BbtEntryTest.kt` and `BbtFieldCasesTest.kt`.
extension DashtanTests {
@Suite("BBT entry", .serialized)
struct BbtEntryTests {
    @Test("matches the PWA rule on every case")
    func everyCase() throws {
        let cases = try InsightsModelGoldenTests.load("bbt-entry-cases.json")["cases"] as? [[String: Any]] ?? []
        #expect(!cases.isEmpty)
        for c in cases {
            let input = c["input"] as? String ?? ""
            let want = BbtEntry.Verdict(store: c["store"] as? Bool ?? false, value: (c["value"] as? NSNumber)?.doubleValue, warnKey: c["warnKey"] as? String)
            #expect(BbtEntry.verdict(input) == want, "input \"\(input)\"")
        }
    }

    // The field's save rule against the one spec all three apps share (2026-12-04): the PWA's
    // test/bbt-field.test.js and Android's BbtFieldCasesTest read the same bbt-field-cases.json,
    // Persian and Arabic-Indic digits and «٫» included.
    @Test("the field matches the shared bbt-field-cases.json on every case")
    func everyFieldCase() throws {
        let cases = try InsightsModelGoldenTests.load("bbt-field-cases.json")["cases"] as? [[String: Any]] ?? []
        #expect(!cases.isEmpty)
        #expect(cases.contains { ($0["input"] as? String ?? "").contains("۳") }, "the case file must carry Persian digits")
        for c in cases {
            let input = c["input"] as? String ?? ""
            let want = BbtEntry.FieldState(saves: c["saves"] as? Bool ?? false, value: (c["value"] as? NSNumber)?.doubleValue, warnKey: c["warnKey"] as? String)
            #expect(BbtEntry.fieldState(input) == want, "input \"\(input)\"")
        }
    }

    @Test("reads Persian digits and the Persian decimal separator")
    func persianDigits() {
        #expect(BbtEntry.verdict("۳۶٫۴۵") == .init(store: true, value: 36.45, warnKey: nil))
        #expect(BbtEntry.verdict("۹۸٫۶") == .init(store: false, value: nil, warnKey: "bbtField.warning.fahrenheit"))
    }

    // Follow-up 3 of the 2026-12-03 simulator pass: each way she may type 36.45 stores 36.45.
    @Test("reads Arabic-Indic digits, a comma, and the Persian digits with a Latin point")
    func otherSeparators() {
        let stored = BbtEntry.Verdict(store: true, value: 36.45, warnKey: nil)
        for typed in ["٣٦٫٤٥", "36,45", "۳۶.۴۵", "36.45", "۳۶,۴۵", " ۳۶٫۴۵ "] { #expect(BbtEntry.verdict(typed) == stored, "\(typed)") }
        // Mid-typing, every prefix of ۳۶٫۴۵ is refused or stored as the number it already is, never as something else.
        #expect(BbtEntry.verdict("۳").store == false)
        #expect(BbtEntry.verdict("۳۶").value == 36)
        #expect(BbtEntry.verdict("۳۶٫۴").value == 36.4)
    }

    /// Every keystroke of `typed`, from an empty field, as the day sheet saves it: what is stored at the end.
    private func storedAfterTyping(_ typed: String, from saved: Double?) -> Double? {
        var stored = saved
        var text = ""
        for ch in typed { text.append(ch); stored = BbtEntry.nextStored(text, baseline: saved) }
        return stored
    }

    // 2026-12-03: the field saved every prefix `verdict` accepted, so a final text it refused left the prefix.
    @Test("no final text stores a number she did not type")
    func noPrefixIsLeftStored() {
        let saved = 36.2
        // Refused or incomplete endings: the value from before the edit stays, whatever prefix was saved on the way.
        for typed in ["364", "3", "36.", "36.4x", "36,", "۳۶٫", "٣٦٫", "25", "98.6", "450", "36..4", "x"] {
            #expect(storedAfterTyping(typed, from: saved) == saved, "\(typed)")
            #expect(storedAfterTyping(typed, from: nil) == nil, "\(typed) (nothing saved before)")
            #expect(BbtEntry.fieldState(typed).saves == false, "\(typed)")
            #expect(BbtEntry.fieldState(typed).warnKey != nil, "\(typed): no warning")
        }
        // Complete endings store exactly what she typed, in every digit set.
        for (typed, want) in [("36.45", 36.45), ("۳۶٫۴۵", 36.45), ("٣٦٫٤٥", 36.45), ("36,45", 36.45), ("36.4", 36.4), ("37", 37.0), ("34.9", 34.9)] {
            #expect(storedAfterTyping(typed, from: saved) == want, "\(typed)")
        }
        // Deleting back from 36.45: «3» keeps the old value, not the 36 it passed on the way.
        var stored: Double? = saved
        for text in ["36.45", "36.4", "36.", "36", "3"] { stored = BbtEntry.nextStored(text, baseline: saved) }
        #expect(stored == saved)
        // Clearing removes the value, as before.
        #expect(BbtEntry.nextStored("", baseline: saved) == nil)
        #expect(BbtEntry.nextStored("  ", baseline: saved) == nil)
    }

    @Test("the warning for a text that is not saved")
    func fieldWarnings() {
        #expect(BbtEntry.fieldState("3").warnKey == BbtEntry.incompleteKey)
        #expect(BbtEntry.fieldState("36.").warnKey == BbtEntry.incompleteKey)
        #expect(BbtEntry.fieldState("36.4x").warnKey == BbtEntry.incompleteKey)
        #expect(BbtEntry.fieldState("364").warnKey == "bbtField.warning.fahrenheit")
        #expect(BbtEntry.fieldState("25").warnKey == "bbtField.warning.tooLow")
        #expect(BbtEntry.fieldState("34.9") == .init(saves: true, value: 34.9, warnKey: "bbtField.warning.outOfRange"))
        #expect(BbtEntry.fieldState("36.45") == .init(saves: true, value: 36.45, warnKey: nil))
        // Whatever the field saves is inside the engine's sanitizer range (sanitizeEntry: 30 ≤ bbt ≤ 45).
        for t in stride(from: 0.0, through: 60.0, by: 0.25) {
            if let v = BbtEntry.fieldState(String(t)).value { #expect((30.0...45.0).contains(v), "\(t)") }
        }
    }

    // Row S18: the placeholder and a stored value are shown in her digits, and read back the same.
    @Test("shows a temperature in her digits and decimal separator")
    func display() {
        #expect(BbtEntry.display("36.45", locale: "fa") == "۳۶٫۴۵")
        #expect(BbtEntry.display("36.45", locale: "ar") == "٣٦٫٤٥")
        #expect(BbtEntry.display("36.45", locale: "ar-SY") == "٣٦٫٤٥")
        #expect(BbtEntry.display("36.45", locale: "en") == "36.45")
        for l in LocaleDigits.locales { #expect(BbtEntry.verdict(BbtEntry.display("36.45", locale: l)).value == 36.45, "\(l)") }
    }
}

/// «به پا تیر می‌کشه» (pain.radiatesToLeg) in the doctor report: under the location in the same cell, and a
/// day with ONLY that field is still a pain day. Twin of `PainLegReportTest.kt`.
@Suite("Pain leg in the report", .serialized)
struct PainLegReportTests {
    @Test("leg pain sits under the location and a leg-only day is kept")
    func legPain() throws {
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        let prevToday = DateCore._getRawToday(), prevLocale = I18n.locale
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        DateCore.setToday("2026-10-10")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        let json = #"{"2026-10-01":{"flow":"medium"},"2026-10-02":{"flow":"medium"},"2026-10-03":{"pain":{"location":"pelvic","radiatesToLeg":true}},"2026-10-04":{"pain":{"radiatesToLeg":true}},"2026-10-05":{"pain":{"location":"pelvic"}}}"#
        let days = PwaBackupCodec.sanitizeDays(JSONValue.parse(json))
        let a = CycleEngine.analyze(days: days)
        let blocks = ReportModel.build(ReportModel.Request(a: a, days: days, today: "2026-10-10", calSystem: "gregorian", include: .init(),
                                                           drspEnabled: false, mrs: [], catalog: try ReportGoldenTests.catalog()))
        let i = try #require(blocks.firstIndex { if case .heading(let h) = $0 { return h == I18n.t("medicalReport.pain.heading") }; return false })
        guard case .table(_, let rows, _, _) = blocks[i + 1] else { Issue.record("no pain table"); return }
        let loc = I18n.t("pain.location.pelvic"), leg = I18n.t("painCard.radiatesToLeg.label")
        #expect(leg != "painCard.radiatesToLeg.label")
        #expect(rows.count == 3) // newest first; the leg-only day is not dropped
        #expect(rows.map { $0[3] } == [loc, "-\n\(leg)", "\(loc)\n\(leg)"])
    }
}
}
