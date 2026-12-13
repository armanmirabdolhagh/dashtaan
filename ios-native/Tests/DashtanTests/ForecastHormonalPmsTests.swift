import Testing
@testable import Dashtan

/// Mirror of test/forecast.test.js "no PMS band on a working hormonal method". No band
/// while `contraception && !missedDoseActive && !emergencyContraceptionActive`; a missed dose or EC brings it
/// back; a copper IUD (contraceptionActive only) keeps it; the fertile tint and predicted bleed are unchanged.
/// The forecast suites both pin the GLOBAL `DateCore` today, and swift-testing runs separate suites in
/// parallel, so one suite's `setToday` landed in the middle of the other's (2026-12-10: ForecastPastExpectedTests
/// failed "nextStart floored at today" only when run with this suite). Nested under one `.serialized` parent,
/// they never overlap.
@Suite("Forecast suites that pin today", .serialized)
enum ForecastPinnedTodaySuites {}

extension ForecastPinnedTodaySuites {
@Suite("Forecast: no PMS band on a working hormonal method", .serialized)
struct ForecastHormonalPmsTests {
    @Test("no band on a working method; back after a missed dose or EC; copper IUD keeps it")
    func hormonalPms() {
        defer { DateCore.setToday(nil) }
        var days: [String: DayEntry] = [:]
        for s in ["2026-05-10", "2026-06-07", "2026-07-05", "2026-08-02", "2026-08-30"] {
            for i in 0..<5 { days[DateCore.addISO(s, i)] = DayEntry(flow: "medium") }
        }
        DateCore.setToday("2026-09-10")
        let off = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(!ForecastAndProfile.forecastWindows(off).pms.isEmpty, "fixture sanity: no method, a band")
        var working = off
        working.contraception = true
        working.contraceptionActive = true
        let w = ForecastAndProfile.forecastWindows(working)
        #expect(w.pms.isEmpty, "a working hormonal method draws no PMS band")
        #expect(w.fertile == ForecastAndProfile.forecastWindows(off).fertile, "the fertile tint is unchanged")
        #expect(w.predictedPeriod == ForecastAndProfile.forecastWindows(off).predictedPeriod, "the predicted bleed is unchanged")
        var missed = working; missed.missedDoseActive = true
        #expect(!ForecastAndProfile.forecastWindows(missed).pms.isEmpty, "a missed dose brings it back")
        var ec = working; ec.emergencyContraceptionActive = true
        #expect(!ForecastAndProfile.forecastWindows(ec).pms.isEmpty, "EC brings it back")
        var copper = off; copper.contraceptionActive = true
        #expect(!ForecastAndProfile.forecastWindows(copper).pms.isEmpty, "copper IUD keeps it")
    }

    /// Mirror of test/forecast.test.js C3: no fertile window while the injection is late.
    @Test("no fertile tint while the injection is late; on time keeps it")
    func lateInjectionNoTint() {
        defer { DateCore.setToday(nil) }
        var days: [String: DayEntry] = [:]
        for s in ["2026-05-10", "2026-06-07", "2026-07-05", "2026-08-02", "2026-08-30"] {
            for i in 0..<5 { days[DateCore.addISO(s, i)] = DayEntry(flow: "medium") }
        }
        DateCore.setToday("2026-09-10")
        var onTime = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        onTime.contraception = true
        onTime.contraceptionActive = true
        var late = onTime
        late.injectableLate = InjectableLateInfo(daysSince: 108)
        let w = ForecastAndProfile.forecastWindows(late)
        #expect(w.fertile.isEmpty, "no fertile day while late")
        #expect(w.fertileUnconfirmed.isEmpty, "no dashed tail")
        #expect(ForecastAndProfile.calendarFertileWindow(late) == nil, "no calendar window, so no legend or note")
        #expect(w.predictedPeriod == ForecastAndProfile.forecastWindows(onTime).predictedPeriod, "predicted bleeds unchanged")
        #expect(!ForecastAndProfile.forecastWindows(onTime).fertile.isEmpty, "control: on time, the tint stays")
        // The Insights gauge (and the cycle widget, which draws the same track): no fertile segment while late.
        let lateTrack = InsightsModel.phaseTrack(late, today: "2026-09-10")
        #expect(lateTrack.fertileW == 0 && lateTrack.fertileOpenW == 0, "gauge: no fertile segment while late")
        let onTrack = InsightsModel.phaseTrack(onTime, today: "2026-09-10")
        #expect(onTrack.fertileW + onTrack.fertileOpenW > 0, "control: on time the gauge has one")
    }
}
}
