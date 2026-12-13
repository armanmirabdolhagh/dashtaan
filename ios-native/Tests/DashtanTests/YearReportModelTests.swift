import Testing
import Foundation
@testable import Dashtan

/// «گزارش‌های سالانه» against yearbrief-golden.json (scripts/native-parity-yearbrief-golden.mjs:
/// generateYearMedicalBrief and Insights.jsx's year rule, in all three calendars). Twin of `YearReportModelTest.kt`.
extension DashtanTests {
@Suite("Year report model", .serialized)
struct YearReportModelTests {
    @Test("the years, each card's summary and the brief it opens match the PWA")
    func golden() throws {
        let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
        let golden = try InsightsModelGoldenTests.load("yearbrief-golden.json")
        let today = try #require(golden["today"] as? String)
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(today)
        let prevLocale = I18n.locale
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var failures: [String] = []
        func fail(_ s: String) { if failures.count < 30 { failures.append(s) } }
        for g in golden["cases"] as? [[String: Any]] ?? [] {
            let seed = "\(g["seed"] ?? "")"
            let (a, days) = try InsightsModelGoldenTests.analyze(try #require(bySeed[seed]))
            for (cal, yearsAny) in g["years"] as? [String: Any] ?? [:] {
                let want = yearsAny as? [[String: Any]] ?? []
                let years = YearReportModel.years(a, calSystem: cal)
                if years != want.compactMap({ $0["year"] as? Int }) { fail("seed \(seed) \(cal) years: js=\(want.map { $0["year"] ?? "" }) swift=\(years)"); continue }
                for w in want {
                    let year = w["year"] as? Int ?? 0
                    let got = YearReportModel.brief(.init(a: a, days: days, year: year, calSystem: cal))
                    let wantSummary = w["summary"] as? String
                    if got?.summary != wantSummary { fail("seed \(seed) \(cal) \(year) summary:\n  js=\(wantSummary ?? "nil")\n  sw=\(got?.summary ?? "nil")"); continue }
                    guard let got else { continue }
                    let wf = (w["facts"] as? [[String]] ?? []).map { $0.joined(separator: " = ") }
                    let gf = got.brief.facts.map { "\($0.label) = \($0.value)" }
                    if wf != gf { fail("seed \(seed) \(cal) \(year) facts: js=\(wf) swift=\(gf)") }
                    let wq = (w["questions"] as? [[Any]] ?? []).map { "\($0[0]) | \($0[1] as? String ?? "nil")" }
                    let gq = got.brief.questions.map { "\($0.text) | \($0.evidence ?? "nil")" }
                    if wq != gq { fail("seed \(seed) \(cal) \(year) questions:\n  js=\(wq)\n  sw=\(gq)") }
                }
            }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }

    @Test("deleting a year removes its days, tombstones every date asked, and writes nothing when nothing was there")
    func deleteDays() {
        var state = CoercionSafeStore.VaultState()
        state.days = ["2026-03-01": DayEntry(flow: "medium"), "2026-03-02": DayEntry(flow: "light"), "2025-12-30": DayEntry(flow: "light")]
        let r = YearReportModel.withDaysDeleted(state, isos: ["2026-03-01", "2026-03-02", "2026-03-09"], now: 42)
        #expect(r.removed == 2)
        #expect(r.state.days.keys.sorted() == ["2025-12-30"])
        #expect(r.state.deleted == ["2026-03-01": 42, "2026-03-02": 42, "2026-03-09": 42])
        let none = YearReportModel.withDaysDeleted(state, isos: ["2027-01-01"], now: 42)
        #expect(none.removed == 0)
        #expect(none.state.deleted.isEmpty)
    }
}
}
