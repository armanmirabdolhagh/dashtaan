import Testing
import Foundation
@testable import Dashtan

/// BBTChart's picture (ReportModel.BbtPlot): the words it draws come through t(), the axis is at least two
/// weeks, a disturbed reading is marked, and the baseline band is the shift's own baseline days.
extension DashtanTests {
@Suite("BBT plot", .serialized)
struct BbtPlotTests {
    @Test("the plot carries the shift, the baseline band, disturbed reads and the PWA's words")
    func plot() throws {
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        let prev = I18n.locale
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prev) }
        let start = "2026-03-01"
        var days: [String: DayEntry] = [:]
        for i in 0..<20 {
            var e = DayEntry(bbt: i < 12 ? 36.2 : 36.7)
            if i == 4 { e.disturbances = ["illness"] }
            if i == 10 { e.mucus = "eggwhite" }
            days[DateCore.addISO(start, i)] = e
        }
        guard case .chart(let chart) = ReportModel.bbtChart(days, start: start, end: DateCore.addISO(start, 20)) else {
            Issue.record("expected a chart"); return
        }
        let p = try #require(chart.bbt)
        #expect(p.maxDay >= ReportModel.bbtMinDays)
        #expect(p.reads.count == 20 && p.reads.filter(\.disturbed).map(\.day) == [5])
        #expect(p.mucus == [ReportModel.MucusMark(day: 11, rung: 4)]) // eggwhite is rung 4 since moist joined the ladder (2026-12-05)
        let shift = try #require(CycleEngine.detectThermalShift(days: days, start: start, end: DateCore.addISO(start, 20)))
        #expect(p.baselineDays == shift.baselineDates.map { DateCore.diff(start, $0) + 1 })
        #expect(p.firstHighDay == DateCore.diff(start, shift.firstHigh) + 1)
        #expect(p.words.baseline == I18n.t("bbtChart.chart.baselineLabel", ["count": p.baselineDays.count]))
        #expect(p.words.dayN == I18n.t("bbtChart.axis.dayN", ["day": p.maxDay]))
        for w in [p.words.cover, p.words.mucus, p.words.dayOne, p.words.disturbedMark] { #expect(!w.hasPrefix("bbtChart."), "\(w)") }
    }
}
}
