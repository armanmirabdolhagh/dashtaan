import Testing
@testable import Dashtan

/// Mirror of test/forecast.test.js "no current-cycle PMS band once the expected date has passed without a
/// period" (2026-12-05, worklist item 6). While pending, nextStart is floored at today, so cycle 0's PMS band
/// slid backwards over lived days; forecastWindows now skips it from the day after the expected date.
/// Nested under ForecastPinnedTodaySuites (ForecastHormonalPmsTests.swift): both suites pin the global today.
extension ForecastPinnedTodaySuites {
@Suite("Forecast: no PMS band on lived days past the expected date", .serialized)
struct ForecastPastExpectedTests {
    static let last = "2026-08-30"
    static var days: [String: DayEntry] {
        var d: [String: DayEntry] = [:]
        for s in ["2026-05-10", "2026-06-07", "2026-07-05", "2026-08-02", last] {
            for i in 0..<5 { d[DateCore.addISO(s, i)] = DayEntry(flow: "medium") }
        }
        return d
    }
    static func at(_ cycleDay: Int) -> AnalyzeResult {
        DateCore.setToday(DateCore.addISO(last, cycleDay - 1))
        return CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
    }

    @Test("past the expected date: no cycle-0 PMS band, the next cycle keeps its band")
    func pastExpected() throws {
        defer { DateCore.setToday(nil) }
        for cd in [30, 33, 40] {
            let a = Self.at(cd)
            let today = DateCore.addISO(Self.last, cd - 1)
            #expect(a.predictionPending, "fixture sanity (cycle day \(cd))")
            let next = try #require(a.nextStart)
            #expect(next == today, "fixture sanity (cycle day \(cd)): nextStart floored at today")
            let pms = ForecastAndProfile.forecastWindows(a).pms
            for iso in pms { #expect(iso > today, "cycle day \(cd): \(iso) is a lived day painted PMS") }
            #expect(pms.contains(DateCore.addISO(next, a.cycleLength - 1)), "cycle day \(cd): the next cycle keeps its band")
        }
    }

    @Test("before and on the expected date the band is unchanged")
    func beforeExpected() {
        defer { DateCore.setToday(nil) }
        let expected = DateCore.addISO(Self.last, 28)
        for cd in [25, 29] {
            let a = Self.at(cd)
            #expect(a.nextStart == expected, "fixture sanity (cycle day \(cd))")
            let pms = ForecastAndProfile.forecastWindows(a).pms
            for i in 1...a.pmsDays { #expect(pms.contains(DateCore.addISO(expected, -i)), "cycle day \(cd)") }
        }
    }
}
}
