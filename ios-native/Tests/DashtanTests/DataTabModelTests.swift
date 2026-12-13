import Testing
import Foundation
@testable import Dashtan

/// DataTab.jsx's rules as DataTabModel ports them. Swift twin of `DataTabModelTest.kt`.
extension DashtanTests {
@Suite("Data tab model", .serialized)
struct DataTabModelTests {
    static let bundles = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().appendingPathComponent("Dashtan/Resources/i18n")

    static func withFa(_ body: () throws -> Void) rethrows {
        let prev = I18n.locale
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prev) }
        try body()
    }

    @Test("wipe is never offered under decoy")
    func wipeUnderDecoy() {
        #expect(DataTabModel.canWipe(isDecoy: true) == false)
        #expect(DataTabModel.canWipe(isDecoy: false) == true)
    }

    @Test("profile name round-trips through the passthrough keys and keeps the others")
    func profileName() {
        let next = DataTabModel.withProfileName(#"{"enabledTabs":["games"]}"#, "  مهرو ")
        #expect(DataTabModel.profileName(next) == "مهرو")
        #expect(next.contains("enabledTabs"))
        #expect(DataTabModel.profileName(nil) == "")
    }

    @Test("profile name is cut to 60 then trimmed, as sanitizeProfileName does")
    func profileNameIsCutTo60ThenTrimmed() {
        let long = String(repeating: "a", count: 59) + " bcd"
        #expect(DataTabModel.profileName(DataTabModel.withProfileName(nil, long)) == String(repeating: "a", count: 59))
        #expect(DataTabModel.profileName(#"{"profileName":"\#(long)"}"#) == String(repeating: "a", count: 59))
        #expect(DataTabModel.profileName(#"{"profileName":42}"#) == "")
    }

    @Test("visits are kept sorted, once each, and listed newest first")
    func visits() throws {
        try Self.withFa {
            let v = try DataTabModel.addVisit(try DataTabModel.addVisit(["2026-01-10"], "2025-05-01"), "2026-01-10")
            #expect(v == ["2025-05-01", "2026-01-10"])
            #expect(DataTabModel.visitsNewestFirst(v) == ["2026-01-10", "2025-05-01"])
            #expect(DataTabModel.removeVisit(v, "2025-05-01") == ["2026-01-10"])
            #expect(DataTabModel.visitSubtitle([], calSystem: "jalali") == I18n.t("dataTab.visitReminder.subtitleEmpty"))
            #expect(throws: DataTabModel.VisitError.self) { try DataTabModel.addVisit([], "soon") }
        }
    }

    @Test("backup age is stale from fourteen days and absent before the first export")
    func backupAge() {
        Self.withFa {
            let day: Int64 = 86_400_000, now = 100 * day
            #expect(DataTabModel.backupAge(nil, nowMillis: now) == nil)
            #expect(DataTabModel.backupAge(now - 1000, nowMillis: now)?.text == I18n.t("dataTab.backup.today"))
            #expect(DataTabModel.backupAge(now - 13 * day, nowMillis: now)?.stale == false)
            let stale = DataTabModel.backupAge(now - 14 * day, nowMillis: now)
            #expect(stale?.stale == true)
            #expect(stale?.text.hasSuffix(I18n.t("dataTab.backup.staleSuffix")) == true)
        }
    }

    /// importers.js, 2026-11-14: an export taken mid-period keeps its start; «Feb 31» is malformed, not a day.
    @Test("a My Calendar import keeps the open start and refuses impossible dates")
    func myCalendarOpenStartAndImpossibleDates() {
        let text = "Jan 3, 2026\tPeriod Starts\nJan 7, 2026\tPeriod Ends\nMar 2, 2026\tPeriod Starts\n" +
            "Feb 31, 2026\tNote: x\nFeb 29, 2024\tNote: leap day\n"
        let r = BreastCheckTwinAndImporters.parseMyCalendar(text)
        #expect(r.days["2026-03-02"]?.flow == "medium")
        #expect(r.report.periodsCount == 2)
        #expect(r.report.malformedLines == 1)
        #expect(r.days["2026-02-31"] == nil)
        #expect(r.days["2024-02-29"]?.notes == "leap day")
    }

    /// src/importers.js parseMyCalendar labels what it could not map (2026-11-14). Twin of the Kotlin vector.
    @Test("a My Calendar import labels what it could not map, as the PWA does")
    func myCalendarLabels() {
        Self.withFa {
            let text = "Jan 3, 2026\tPeriod Starts\nJan 7, 2026\tPeriod Ends\nJan 5, 2026\tMedicine: Ibuprofen, Iron\n" +
                "Jan 6, 2026\tSymptoms: Zzunknown (Mild)\nJan 4, 2026\tTemperature: 99.9 ℃\n"
            let r = BreastCheckTwinAndImporters.parseMyCalendar(text)
            #expect(r.days["2026-01-05"]?.notes == I18n.t("importers.myCalendar.medicineNote", ["meds": "Ibuprofen، Iron"]))
            #expect(r.days["2026-01-06"]?.notes == I18n.t("importers.myCalendar.notImportedNote", ["item": "Zzunknown (Mild)"]))
            #expect(r.report.unmapped.map(\.token).contains(I18n.t("importers.temperature.outOfRangeToken", ["value": "99.9", "unit": "℃"])))
        }
    }

    /// importers.js, 2026-11-29: the separators are the active language's, not Persian's. Twin of the Kotlin vector.
    @Test("a My Calendar import joins notes with the active language's punctuation")
    func myCalendarSeparatorsFollowTheLocale() {
        let prev = I18n.locale
        I18n.install { l in try? Data(contentsOf: Self.bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("en")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prev) }
        let text = "Jan 5, 2026\tSymptoms: Zzone, Zztwo\nJan 5, 2026\tMedicine: Ibuprofen, Iron\n"
        let notes = BreastCheckTwinAndImporters.parseMyCalendar(text).days["2026-01-05"]?.notes ?? ""
        #expect(!notes.contains("؛") && !notes.contains("،"), "\(notes)")
        #expect(notes.contains("Zzone; Zztwo; "), "\(notes)")
        #expect(notes.contains("Ibuprofen, Iron"), "\(notes)")
    }

    /// Expected values are what src/importers.js parseMyCalendar returns for this text (5 days, 1 period, 1 weight).
    @Test("a My Calendar file yields its report lines")
    func foreignReport() {
        Self.withFa {
            let r = BreastCheckTwinAndImporters.parseMyCalendar("Jan 3, 2026\tPeriod Starts\nJan 7, 2026\tPeriod Ends\nJan 5, 2026\tWeight: 60 kg\n")
            #expect(r.days.count == 5)
            let f = DataTabModel.foreignReport(label: "My Calendar", r.report)
            #expect(f.header == I18n.t("dataTab.importDrawer.fromForeign", ["label": "My Calendar"]))
            #expect(f.lines == [I18n.t("dataTab.importDrawer.periodsDetected", ["count": 1]), I18n.t("dataTab.importDrawer.weightSkipped", ["count": 1])])
        }
    }
}
}
