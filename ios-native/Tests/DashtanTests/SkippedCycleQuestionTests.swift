import Testing
import Foundation
@testable import Dashtan

/// The skip filter ASKS instead of deciding (PWA 2026-10-28, test/analyze.test.js V258-V261 and
/// test/cycle-analysis.test.js). Twin of `SkippedCycleQuestionTest.kt`.
extension DashtanTests {
@Suite("Skipped-cycle question", .serialized)
struct SkippedCycleQuestionTests {
    private func daysFor(_ offsets: [Int]) -> [String: DayEntry] {
        var s = "2025-01-01"
        var starts = [s]
        for o in offsets { s = DateCore.addISO(s, o); starts.append(s) }
        var d: [String: DayEntry] = [:]
        for st in starts { for i in 0..<5 { d[DateCore.addISO(st, i)] = DayEntry(flow: i < 3 ? "medium" : "light") } }
        return d
    }

    private func withToday<T>(_ today: String, _ body: () throws -> T) rethrows -> T {
        let prev = DateCore._getRawToday()
        DateCore.setToday(today)
        defer { DateCore.setToday(prev) }
        return try body()
    }

    @Test("V258 an unanswered skip-looking cycle is reported as a question with its multiple")
    func unanswered() {
        withToday("2025-07-20") {
            let a = CycleEngine.analyze(days: daysFor([30, 30, 30, 30, 62]), trackingGoal: "track", cycleStage: nil)
            #expect(a.unconfirmedSkippedCycles == [SkippedCycle(start: "2025-05-01", end: "2025-07-02", length: 62, multiple: 2)])
            #expect(a.maxCycle == 30)
        }
    }

    @Test("V259 her no-missed-period answer returns the cycle to the statistics")
    func answered() {
        withToday("2025-07-20") {
            var d = daysFor([30, 30, 30, 30, 62])
            d["2025-05-01"]?.noMissedPeriod = true
            let a = CycleEngine.analyze(days: d, trackingGoal: "track", cycleStage: nil)
            #expect(a.unconfirmedSkippedCycles.isEmpty)
            #expect(a.maxCycle == 62)
        }
    }

    @Test("V260 a confirmed PCOS-shaped cluster is flagged irregular, unconfirmed it hid")
    func cluster() {
        withToday("2025-07-15") {
            var d = daysFor([30, 60, 30, 60, 30])
            let unanswered = CycleEngine.analyze(days: d, trackingGoal: "track", cycleStage: nil)
            #expect(!unanswered.isHighlyIrregular)
            #expect(unanswered.unconfirmedSkippedCycles.count == 2)
            for c in unanswered.unconfirmedSkippedCycles { d[c.start]?.noMissedPeriod = true }
            let after = CycleEngine.analyze(days: d, trackingGoal: "track", cycleStage: nil)
            #expect(after.isHighlyIrregular)
            #expect(after.irregularityReasons.contains("variability"))
        }
    }

    @Test("V262 an unanswered skip-looking cycle stays out of the trend, her no returns it")
    func trend() {
        withToday("2025-07-20") {
            var d = daysFor([30, 30, 30, 30, 62])
            #expect(CycleEngine.analyze(days: d, trackingGoal: "track", cycleStage: nil).cycleTrend?.dir == "stable")
            d["2025-05-01"]?.noMissedPeriod = true
            #expect(CycleEngine.analyze(days: d, trackingGoal: "track", cycleStage: nil).cycleTrend?.dir == "lengthening")
        }
    }

    @Test("V261 the backup codec keeps noMissedPeriod only when exactly true")
    func codec() throws {
        let raw = try #require(JSONValue.parse(#"{"2025-01-01":{"flow":"medium","noMissedPeriod":true},"2025-02-01":{"flow":"medium","noMissedPeriod":"yes"}}"#))
        let days = PwaBackupCodec.sanitizeDays(raw)
        #expect(days["2025-01-01"]?.noMissedPeriod == true)
        #expect(days["2025-02-01"]?.noMissedPeriod == false)
    }

    @Test("the analysis page asks about the unanswered cycle and marks a confirmed bar")
    func page() throws {
        let catalog = try ReportGoldenTests.catalog()
        let root = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources")
        let prevLocale = I18n.locale
        I18n.install { l in try? Data(contentsOf: root.appendingPathComponent("i18n/\(l).json")) }
        I18n.setLocale("fa")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        try withToday("2025-07-20") {
            var d = daysFor([30, 30, 30, 30, 62])
            let a = CycleEngine.analyze(days: d, trackingGoal: "track", cycleStage: nil)
            let items = AnalysisModel.build(.init(a: a, days: d, calSystem: "jalali", drspEnabled: false, catalog: catalog, guide: nil)).flatMap(\.items)
            let asked = items.compactMap { i -> (String, String)? in
                if case .skippedQuestion(let start, _, _, _, let no) = i { return (start, no) } else { return nil }
            }
            #expect(asked.map(\.0) == ["2025-05-01"])
            #expect(asked.first?.1 == "نه، واقعاً همین‌قدر طول کشید")

            d["2025-05-01"]?.noMissedPeriod = true
            let after = CycleEngine.analyze(days: d, trackingGoal: "track", cycleStage: nil)
            let items2 = AnalysisModel.build(.init(a: after, days: d, calSystem: "jalali", drspEnabled: false, catalog: catalog, guide: nil)).flatMap(\.items)
            #expect(!items2.contains { if case .skippedQuestion = $0 { return true } else { return false } })
            let bars = try #require(items2.compactMap { i -> [AnalysisModel.Bar]? in
                if case .bars(_, let b, _) = i { return b } else { return nil }
            }.first)
            #expect(bars.filter(\.confirmed).map(\.start) == ["2025-05-01"])
        }
    }

    @Test("the notification log is a backup-excluded file, never a backed-up defaults key")
    func firedLogOffDefaults() throws {
        NativeNotificationDispatcher.markFiredToday(id: "periodAlert", todayIso: "2025-07-20")
        #expect(UserDefaults.standard.object(forKey: "dashtan_notif_fired") == nil)
        #expect(NativeNotificationDispatcher.firedTodayIds(todayIso: "2025-07-20").contains("periodAlert"))
        #expect(NativeVaultPersistence.isHardwareProtectedFileValid(at: NativeNotificationDispatcher.firedFileURL))
        NativeNotificationDispatcher.cancelAllOnDecoyOrWipe()
        #expect(!FileManager.default.fileExists(atPath: NativeNotificationDispatcher.firedFileURL.path))
    }

    @Test("the widget snapshot is never persisted to a backed-up defaults suite")
    func widgetSnapshotOffDefaults() {
        NativeWidgetStore.writeSnapshot(NotificationsAndWidgets.WidgetSnapshot())
        #expect(UserDefaults(suiteName: NativeWidgetStore.WIDGET_SUITE_NAME)?.data(forKey: "snapshot") == nil)
    }
}
}
