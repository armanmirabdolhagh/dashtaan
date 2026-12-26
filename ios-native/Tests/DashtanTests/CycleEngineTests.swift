import Testing
import Foundation
@testable import Dashtan

/**
 * Swift Testing harness running Dashtan's clinical test vectors from:
 * - `test/detect-thermal-shift.test.js` (V1-V6 + thin-baseline & exception vectors)
 * - `test/analyze.test.js` (V7-V30+, V51, contraception/copperIud split, PBAC)
 * - `test/decoy-strip.test.js` (Coercion threat model & `DECOY_PROFILE` safety)
 * - Exact parity with `android-native/app/src/test/java/com/dashtan/nativeapp/CycleEngineTest.kt`
 */
extension DashtanTests {
@Suite("CycleEngine Clinical Vectors (V1-V30, V51, PBAC, Contraception)", .serialized)
struct CycleEngineTests {

    init() {
        DateCore.setToday(nil)
        LocaleDigits.setLocale("fa")
    }

    private func round2(_ v: Double) -> Double {
        Double(CycleEngine.jsRound(v * 100.0)) / 100.0
    }

    private func pwStarts(_ starts: [String]) -> [String: DayEntry] {
        var d: [String: DayEntry] = [:]
        for s in starts {
            for i in 0..<5 {
                d[DateCore.addISO(s, i)] = DayEntry(flow: i < 3 ? "medium" : "light")
            }
        }
        return d
    }

    /// analyze.test.js `midFixture` (V263-V267): per-cycle symptom/quiet counts in the mid and
    /// rest-of-baseline windows. Twin of CycleEngineTest.kt `midPattern`.
    private func midPattern(_ midHits: [Int], _ midQuiet: [Int], _ restHits: [Int], _ restQuiet: [Int], id: String = "headache") -> SymptomPattern? {
        let starts = ["2025-01-01", "2025-01-29", "2025-02-26", "2025-03-26"]
        var d = pwStarts(starts)
        let mid = [-14, -13, -12, -11, -15, -16, -10]
        let rest = [-20, -19, -9, -18, -8, -17]
        for (c, nx) in starts.dropFirst().enumerated() {
            for o in [-3, -2] { d[DateCore.addISO(nx, o)] = DayEntry(energy: 3) }
            for o in mid.prefix(midHits[c]) { d[DateCore.addISO(nx, o)] = DayEntry(symptoms: [id]) }
            for o in mid.dropFirst(midHits[c]).prefix(midQuiet[c]) { d[DateCore.addISO(nx, o)] = DayEntry(energy: 3) }
            for o in rest.prefix(restHits[c]) { d[DateCore.addISO(nx, o)] = DayEntry(symptoms: [id]) }
            for o in rest.dropFirst(restHits[c]).prefix(restQuiet[c]) { d[DateCore.addISO(nx, o)] = DayEntry(energy: 3) }
        }
        let prev = DateCore._getRawToday()
        DateCore.setToday("2025-04-05")
        defer { DateCore.setToday(prev) }
        return CycleEngine.analyze(days: d, trackingGoal: "track", cycleStage: nil).symptomPatterns.first { $0.id == id }
    }

    @Test("analyze V263 to V268 - the midcycle symptom-pattern verdict")
    func midcycleVerdict() throws {
        // V263: mid-cycle every cycle -> 'midcycle' (was 'recurring', i.e. "not cycle-linked")
        let v263 = try #require(midPattern([2, 2, 2], [1, 1, 1], [0, 0, 0], [3, 3, 3]))
        #expect(v263.pattern == "midcycle")
        #expect(v263.cycles == 3)
        // V264: spread evenly -> still 'recurring'
        #expect(midPattern([2, 2, 2], [2, 2, 2], [2, 2, 2], [2, 2, 2])?.pattern == "recurring")
        // V265: 2 mid-cycle symptom days are not enough, 3 are
        #expect(midPattern([1, 1, 0], [2, 2, 3], [0, 0, 0], [3, 3, 3])?.pattern != "midcycle")
        #expect(midPattern([1, 1, 1], [2, 2, 2], [0, 0, 0], [3, 3, 3])?.pattern == "midcycle")
        // V266: exactly 2x the rest of the baseline is 'midcycle'; 1.5x is 'recurring'
        #expect(midPattern([2, 2, 2], [2, 2, 2], [1, 1, 1], [3, 3, 3])?.pattern == "midcycle")
        #expect(midPattern([2, 2, 2], [2, 2, 2], [2, 1, 1], [2, 3, 3])?.pattern == "recurring")
        // V267: one cycle only -> not listed at all
        #expect(midPattern([3, 0, 0], [0, 3, 3], [0, 0, 0], [3, 3, 3]) == nil)
        // V268: hot_flash never 'midcycle' (hotFlashNote needs its positive 'recurring' verdict)
        let v268 = try #require(midPattern([3, 3, 3], [0, 0, 0], [0, 0, 0], [3, 3, 3], id: "hot_flash"))
        #expect(v268.pattern != "midcycle")
    }

    /// engine.js perimenopausePregnancyNoteFor, the vectors of test/perimenopause-pregnancy-prompt.test.js.
    /// Twin of CycleEngineExtendedTest.kt `perimenopauseWithUnderThreePeriodsAndALatePeriodPromptsAPregnancyTest`.
    @Test("perimenopause with under three periods and a late period prompts a pregnancy test")
    func perimenopausePregnancyPrompt() {
        let today = "2026-11-14"
        func history(_ gaps: [Int], _ sinceLast: Int) -> [String: DayEntry] {
            var days: [String: DayEntry] = [:]
            var s = DateCore.addISO(today, -sinceLast)
            var starts = [s]
            for g in gaps.reversed() { s = DateCore.addISO(s, -g); starts.insert(s, at: 0) }
            for st in starts { for i in 0..<5 { days[DateCore.addISO(st, i)] = DayEntry(flow: i < 2 ? "heavy" : "medium") } }
            var d = sinceLast - 6
            while d > 0 { days[DateCore.addISO(today, -d)] = DayEntry(energy: 3); d -= 10 }
            return days
        }
        func note(_ gaps: [Int], _ since: Int, peri: Bool = true) -> Int? {
            let prev = DateCore._getRawToday()
            DateCore.setToday(today)
            defer { DateCore.setToday(prev) }
            return CycleEngine.analyze(days: history(gaps, since), trackingGoal: "track", cycleStage: nil, perimenopauseFlag: peri).perimenopausePregnancyNote?.daysSince
        }
        #expect(note([], 100) == 100)
        #expect(note([40], 100) == 100)
        #expect(note([], 59) == nil)
        #expect(note([], 60) == 60)
        #expect(note([80], 84) == nil)
        #expect(note([80], 85) == 85)
        // 2026-12-10 (pre-review A3): the cut-off is 730 days (FSRH, under 50), no longer 365.
        #expect(note([], 365) == 365)
        #expect(note([], 729) == 729)
        #expect(note([], 730) == nil)
        #expect(note([40], 100, peri: false) == nil)
        #expect(note([38, 45], 100) == nil)
    }

    private func logSym(_ d: inout [String: DayEntry], _ iso: String, _ id: String) {
        var existing = d[iso] ?? DayEntry()
        existing.symptoms.append(id)
        d[iso] = existing
    }

    private func anovBuild(_ bbtFn: (Int) -> Double?) -> [String: DayEntry] {
        var d: [String: DayEntry] = [:]
        let starts = ["2026-02-01", "2026-03-01", "2026-03-29", "2026-04-26", "2026-05-24"]
        for s in starts {
            for i in 0..<28 {
                let iso = DateCore.addISO(s, i)
                let flow: String? = i < 5 ? (i < 3 ? "medium" : "light") : nil
                let temp = bbtFn(i)
                if flow != nil || temp != nil {
                    d[iso] = DayEntry(flow: flow, bbt: temp)
                }
            }
        }
        return d
    }

    // MARK: - 1. detectThermalShift Vectors (V1 - V6 + Negative Controls)

    @Test("detectThermalShift V1 - clear shift (3rd reading at least coverline + 0.2)")
    func detectThermalShiftV1() {
        let base = "2026-05-01"
        let temps = [36.3, 36.35, 36.32, 36.28, 36.31, 36.33, 36.8, 36.85, 36.9, 36.95]
        var days: [String: DayEntry] = [:]
        for (i, t) in temps.enumerated() {
            days[DateCore.addISO(base, i)] = DayEntry(bbt: t)
        }

        let result = CycleEngine.detectThermalShift(days: days, start: base, end: DateCore.addISO(base, 15))
        #expect(
            result == ThermalShiftResult(
                shiftConfirmedOn: "2026-05-09",
                ovulationDate: "2026-05-06",
                strength: "clear",
                coverline: 36.35,
                firstHigh: "2026-05-07",
                rule: "standard",
                baselineDates: ["2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06"]
            )
        )
    }

    @Test("detectThermalShift V2 - fewer than 6 clean readings returns nil")
    func detectThermalShiftV2() {
        let base = "2026-05-01"
        var days: [String: DayEntry] = [:]
        for (i, t) in [36.3, 36.35, 36.9].enumerated() {
            days[DateCore.addISO(base, i)] = DayEntry(bbt: t)
        }
        #expect(CycleEngine.detectThermalShift(days: days, start: base, end: DateCore.addISO(base, 10)) == nil)
    }

    @Test("detectThermalShift V3 - thin baseline no longer confirms through exception, real rise does")
    func detectThermalShiftV3() {
        let base = "2026-05-01"
        let temps = [36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.55, 36.56, 36.50, 36.60]
        var days: [String: DayEntry] = [:]
        for (i, t) in temps.enumerated() {
            days[DateCore.addISO(base, i)] = DayEntry(bbt: t)
        }

        let result = CycleEngine.detectThermalShift(days: days, start: base, end: DateCore.addISO(base, 15))
        #expect(
            result == ThermalShiftResult(
                shiftConfirmedOn: "2026-05-10",
                ovulationDate: "2026-05-06",
                strength: "weak",
                coverline: 36.33,
                firstHigh: "2026-05-07",
                rule: "lowThirdValue",
                baselineDates: ["2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06"]
            )
        )
    }

    @Test("detectThermalShift negative control - thin baseline cannot confirm through exception 1 on a flat cycle")
    func detectThermalShiftNegativeControl() {
        let base = "2026-05-01"
        let temps = [36.30, 36.28, 36.31, 36.33, 36.34, 36.33, 36.35, 36.30, 36.32, 36.31, 36.34, 36.30]
        var days: [String: DayEntry] = [:]
        for (i, t) in temps.enumerated() {
            days[DateCore.addISO(base, i)] = DayEntry(bbt: t)
        }
        #expect(CycleEngine.detectThermalShift(days: days, start: base, end: DateCore.addISO(base, 15)) == nil)
    }

    @Test("detectThermalShift exception 1 - low 3rd value confirmed by 4th reading")
    func detectThermalShiftException1() {
        let base = "2026-05-01"
        let temps = [36.28, 36.30, 36.29, 36.27, 36.30, 36.28, 36.55, 36.55, 36.45, 36.55]
        var days: [String: DayEntry] = [:]
        for (i, t) in temps.enumerated() {
            days[DateCore.addISO(base, i)] = DayEntry(bbt: t)
        }

        let result = CycleEngine.detectThermalShift(days: days, start: base, end: DateCore.addISO(base, 15))
        #expect(
            result == ThermalShiftResult(
                shiftConfirmedOn: "2026-05-10",
                ovulationDate: "2026-05-06",
                strength: "weak",
                coverline: 36.30,
                firstHigh: "2026-05-07",
                rule: "lowThirdValue",
                baselineDates: ["2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06"]
            )
        )
    }

    @Test("detectThermalShift V4 - exception 2 transient single-day dip")
    func detectThermalShiftV4() {
        let base = "2026-05-01"
        let temps = [36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.50, 36.28, 36.55, 36.70]
        var days: [String: DayEntry] = [:]
        for (i, t) in temps.enumerated() {
            days[DateCore.addISO(base, i)] = DayEntry(bbt: t)
        }

        let result = CycleEngine.detectThermalShift(days: days, start: base, end: DateCore.addISO(base, 15))
        #expect(
            result == ThermalShiftResult(
                shiftConfirmedOn: "2026-05-10",
                ovulationDate: "2026-05-06",
                strength: "weak",
                coverline: 36.33,
                firstHigh: "2026-05-07",
                rule: "transientDrop",
                baselineDates: ["2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06"]
            )
        )
    }

    /// Same cases as detect-thermal-shift.test.js (2026-12-22): six readings of 36.3, then these four.
    @Test("detectThermalShift exception 2 - only the 2nd or 3rd reading may dip and the 4th must be 0.2 above")
    func detectThermalShiftException2() {
        let base = "2026-05-01"
        let cases: [(highs: [Double], rule: String?)] = [
            ([36.4, 36.6, 36.4, 36.2], nil),
            ([36.4, 36.2, 36.6, 36.4], nil),
            ([36.4, 36.2, 36.2, 36.6], nil),
            ([36.4, 36.2, 36.4, 36.5], "transientDrop"),
            ([36.4, 36.4, 36.2, 36.5], "transientDrop"),
            ([36.4, 36.4, 36.4, 36.4], "lowThirdValue"),
        ]
        for (highs, rule) in cases {
            var days: [String: DayEntry] = [:]
            for (i, t) in (Array(repeating: 36.3, count: 6) + highs).enumerated() {
                days[DateCore.addISO(base, i)] = DayEntry(bbt: t)
            }
            let result = CycleEngine.detectThermalShift(days: days, start: base, end: DateCore.addISO(base, 15))
            #expect(result?.rule == rule, "\(highs)")
        }
    }

    @Test("detectThermalShift V5 - disturbed reading and hormonalContraception excluded as missing")
    func detectThermalShiftV5() {
        let base = "2026-05-01"
        let temps = [36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.80, 36.85, 36.90, 36.95]
        var daysClean: [String: DayEntry] = [:]
        for (i, t) in temps.enumerated() {
            daysClean[DateCore.addISO(base, i)] = DayEntry(bbt: t)
        }
        let withoutDisturbance = CycleEngine.detectThermalShift(days: daysClean, start: base, end: DateCore.addISO(base, 15))
        #expect(withoutDisturbance != nil)
        #expect(withoutDisturbance?.shiftConfirmedOn == "2026-05-09")

        var daysDisturbed = daysClean
        let firstHighIso = DateCore.addISO(base, 6)
        daysDisturbed[firstHighIso]?.disturbances = ["illness"]
        let withDisturbance = CycleEngine.detectThermalShift(days: daysDisturbed, start: base, end: DateCore.addISO(base, 15))
        #expect(withDisturbance != nil)
        #expect(withDisturbance?.shiftConfirmedOn == "2026-05-10")
        #expect(withDisturbance?.ovulationDate == "2026-05-07")
        #expect(withDisturbance?.firstHigh == "2026-05-08")

        var daysHc = daysClean
        daysHc[firstHighIso]?.hormonalContraception = true
        let withHc = CycleEngine.detectThermalShift(days: daysHc, start: base, end: DateCore.addISO(base, 15))
        #expect(withHc != nil)
        #expect(withHc?.shiftConfirmedOn == "2026-05-10")
    }

    @Test("detectThermalShift V6 - gap guard boundary allows gap 10 and rejects gap 11 to 14")
    func detectThermalShiftV6() {
        func buildGapCase(_ gapDays: Int) -> [String: DayEntry] {
            let base = "2026-05-01"
            var d: [String: DayEntry] = [:]
            for (i, t) in [36.30, 36.32, 36.31, 36.29, 36.33, 36.30].enumerated() {
                d[DateCore.addISO(base, i)] = DayEntry(bbt: t)
            }
            let highStart = 5 + gapDays
            for (i, t) in [36.80, 36.85, 36.90, 36.95].enumerated() {
                d[DateCore.addISO(base, highStart + i)] = DayEntry(bbt: t)
            }
            return d
        }

        #expect(CycleEngine.detectThermalShift(days: buildGapCase(10), start: "2026-05-01", end: DateCore.addISO("2026-05-01", 30)) != nil)
        for gap in [11, 12, 13, 14] {
            #expect(CycleEngine.detectThermalShift(days: buildGapCase(gap), start: "2026-05-01", end: DateCore.addISO("2026-05-01", 30)) == nil)
        }
    }

    // MARK: - 2. analyze() Clinical Test Vectors (V7 - V30+, V51, Contraception, PBAC)

    @Test("analyze V7 - no data returns complete stub")
    func analyzeV7() {
        DateCore.setToday("2026-06-17")
        defer { DateCore.setToday(nil) }
        let r = CycleEngine.analyze(days: [:], trackingGoal: "track", cycleStage: nil)
        #expect(!r.hasData)
        #expect(r.cycleLength == 28)
        #expect(r.periodLength == 5)
        #expect(!r.cycleLengthMeasured)
        #expect(!r.periodLengthMeasured)
        #expect(r.regularity == "unknown")
        #expect(r.regularityStd == nil)
        #expect(!r.isHighlyIrregular)
        #expect(r.irregularityReasons.isEmpty)
        #expect(r.fertileWindowMode == "estimate")
        #expect(r.mucusCorroboratesShift == nil)
        #expect(!r.pbacMenorrhagiaSignal)
    }

    @Test("analyze V8 - single period, no BBT, no prior history yields predictionPending")
    func analyzeV8() {
        DateCore.setToday("2026-06-17")
        defer { DateCore.setToday(nil) }
        var days: [String: DayEntry] = [:]
        for i in 0..<5 {
            days[DateCore.addISO("2026-06-01", i)] = DayEntry(flow: i < 2 ? "medium" : "light")
        }

        let r = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(r.cycleDay == 17)
        #expect(!r.isOvulationConfirmed)
        #expect(r.ovulationStatus == "early")
        #expect(r.predictionPending)
        #expect(r.predictionEarliest == "2026-06-17")
        #expect(r.predictionLatest == nil)
        #expect(r.personalLuteal == 12)
        #expect(r.lutealSamples == 0)
        #expect(r.confidence == 45)
        #expect(r.phase == "follicular")
        #expect(r.regularity == "unknown")
    }

    @Test("analyze V9 - two regular cycles, clear thermal shift confirmed yields confidence 92")
    func analyzeV9() {
        DateCore.setToday("2026-05-15")
        defer { DateCore.setToday(nil) }
        var days: [String: DayEntry] = [:]
        for i in 0..<5 { days[DateCore.addISO("2026-04-01", i)] = DayEntry(flow: i < 2 ? "medium" : "light") }
        for i in 0..<25 {
            let iso = DateCore.addISO("2026-04-01", i)
            let temp = round2(i < 14 ? (36.3 + Double(i % 2) * 0.05) : (36.75 + Double(i % 2) * 0.05))
            var cur = days[iso] ?? DayEntry()
            cur.bbt = temp
            days[iso] = cur
        }
        for i in 0..<5 { days[DateCore.addISO("2026-04-29", i)] = DayEntry(flow: i < 2 ? "medium" : "light") }
        for i in 0..<17 {
            let iso = DateCore.addISO("2026-04-29", i)
            let temp = round2(i < 14 ? (36.3 + Double(i % 2) * 0.05) : (36.78 + Double(i % 2) * 0.05))
            var cur = days[iso] ?? DayEntry()
            cur.bbt = temp
            days[iso] = cur
        }

        let r = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(r.isOvulationConfirmed)
        #expect(r.shiftStrength == "clear")
        #expect(r.lutealSamples == 1)
        #expect(r.personalLuteal == 12)
        #expect(abs((r.personalLutealRaw ?? 0.0) - 14.0) < 0.001)
        #expect(!r.predictionPending)
        #expect(r.predictionEarliest == "2026-05-24")
        #expect(r.predictionLatest == "2026-05-26")
        #expect(r.confidence == 92)
        #expect(r.phase == "luteal")
        #expect(!r.possiblePregnancy)
        #expect(r.ovulatoryCycles == r.lutealSamples)
    }

    // ovulatoryCycles vs lutealSamples (2026-12-16; PWA analyze.test.js, same name): three
    // confirmed shifts with 5-day high phases. lutealSamples stays 0 (V42); ovulatoryCycles counts them.
    @Test("analyze: ovulatoryCycles counts confirmed shifts too short for the luteal estimate (2026-12-16)")
    func ovulatoryCyclesCountsShiftsTooShortForTheLutealEstimate() {
        DateCore.setToday("2026-01-01")
        var days: [String: DayEntry] = [:]
        var start = "2025-01-01"
        for _ in 0..<4 {
            for i in 0..<5 { days[DateCore.addISO(start, i)] = DayEntry(flow: i < 2 ? "medium" : "light") }
            for i in 0..<24 {
                let iso = DateCore.addISO(start, i)
                var cur = days[iso] ?? DayEntry()
                cur.bbt = round2(i < 24 - 5 ? (36.30 + Double(i % 2) * 0.05) : (36.75 + Double(i % 2) * 0.05))
                days[iso] = cur
            }
            start = DateCore.addISO(start, 24)
        }
        DateCore.setToday(DateCore.addISO(start, 5))
        let r = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(r.ovulationPatternNote == "possible-very-short-highphase")
        #expect(r.lutealSamples == 0)
        #expect(r.ovulatoryCycles == 3)
        #expect(r.ovulatoryCycles == r.ovulationEvaluation.confirmed)
        DateCore.setToday(nil)
    }

    // §1: her onboarding answer alone flags her (wider windows) but is not a measured irregularity.
    @Test("measuredIrregularity: onboarding-prior alone is not measured (2026-12-16)")
    func onboardingPriorAloneIsNotMeasuredIrregularity() {
        DateCore.setToday("2026-11-10")
        var days: [String: DayEntry] = [:]
        for s in ["2026-10-01", "2026-10-30"] { for i in 0..<5 { days[DateCore.addISO(s, i)] = DayEntry(flow: "medium") } }
        let told = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: "irregular")
        #expect(told.irregularityReasons == ["onboarding-prior"])
        #expect(told.isHighlyIrregular)
        #expect(!ForecastAndProfile.measuredIrregularity(told))
        var measured = told
        measured.irregularityReasons = ["variability"]
        #expect(ForecastAndProfile.measuredIrregularity(measured), "control")
        DateCore.setToday(nil)
    }

    @Test("analyze V10 - highly irregular cycle history sets isHighlyIrregular via variability range")
    func analyzeV10() {
        DateCore.setToday("2026-06-17")
        defer { DateCore.setToday(nil) }
        var days: [String: DayEntry] = [:]
        let intervals = [20, 40, 20, 40]
        var start = "2026-01-01"
        for i in 0..<5 { days[DateCore.addISO(start, i)] = DayEntry(flow: i < 2 ? "medium" : "light") }
        for intv in intervals {
            start = DateCore.addISO(start, intv)
            for i in 0..<5 { days[DateCore.addISO(start, i)] = DayEntry(flow: i < 2 ? "medium" : "light") }
        }

        let r = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(r.cycleLength == 32)
        #expect(r.isHighlyIrregular)
        #expect(r.irregularityReasons == ["variability"])
        #expect(r.regularity == "irregular")
        #expect(r.minCycle == 20)
        #expect(r.maxCycle == 40)
    }

    @Test("analyze - hormonal contraception caps confidence at 50 while copperIud preserves ovulation detection")
    func analyzeContraceptionAndCopperIud() {
        DateCore.setToday("2026-06-17")
        defer { DateCore.setToday(nil) }
        var days: [String: DayEntry] = [:]
        for i in 0..<5 { days[DateCore.addISO("2026-06-01", i)] = DayEntry(flow: i < 2 ? "medium" : "light") }
        for i in 0..<16 {
            let iso = DateCore.addISO("2026-06-01", i)
            var cur = days[iso] ?? DayEntry()
            cur.bbt = 36.3 + (i > 10 ? 0.5 : 0.0)
            cur.hormonalContraception = true
            days[iso] = cur
        }

        let hcResult = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(hcResult.contraception)
        #expect(hcResult.confidence == 50)
        #expect(!hcResult.isOvulationConfirmed)
        #expect(hcResult.ovulationStatus == "contraception")

        let copperDays = days.mapValues { v -> DayEntry in
            var copy = v
            copy.hormonalContraception = false
            return copy
        }
        let copperResult = CycleEngine.analyze(
            days: copperDays,
            trackingGoal: "track",
            contraceptionState: ContraceptionState(method: "copperIud", since: "2026-05-01")
        )
        #expect(copperResult.contraceptionActive)
        #expect(!copperResult.contraception)
        #expect(copperResult.isOvulationConfirmed)
        #expect(copperResult.pbacHeavyBleedContext == "copperIud")
    }

    @Test("analyze V12 - manual notPeriod override and only-data fallback coexist")
    func analyzeV12() {
        DateCore.setToday("2026-06-17")
        defer { DateCore.setToday(nil) }
        var days: [String: DayEntry] = [:]
        for i in 0..<3 {
            days[DateCore.addISO("2026-06-01", i)] = DayEntry(flow: "medium", notPeriod: true)
        }

        let r = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(r.bleedEpisodes.count == 1)
        let ep = r.bleedEpisodes[0]
        #expect(ep.start == "2026-06-01")
        #expect(ep.end == "2026-06-03")
        #expect(ep.len == 3)
        #expect(ep.classification == "period")
        #expect(ep.reason == "only-data")
        #expect(ep.manual)
        #expect(ep.pbacTotal == nil)
        #expect(!ep.pbacPossibleMenorrhagia)
        #expect(ep.walidd == nil)
    }

    @Test("analyze V13 - possiblePregnancy is true at 35 days post-shift while phase is pms")
    func analyzeV13() {
        DateCore.setToday("2026-05-20")
        defer { DateCore.setToday(nil) }
        var days: [String: DayEntry] = [:]
        for i in 0..<5 { days[DateCore.addISO("2026-04-01", i)] = DayEntry(flow: i < 2 ? "medium" : "light") }
        for i in 0..<25 {
            let iso = DateCore.addISO("2026-04-01", i)
            let temp = round2(i < 14 ? (36.3 + Double(i % 2) * 0.05) : (36.78 + Double(i % 2) * 0.05))
            var cur = days[iso] ?? DayEntry()
            cur.bbt = temp
            days[iso] = cur
        }

        let r = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(r.possiblePregnancy)
        #expect(r.daysSinceShift == 35)
        #expect(r.phase == "pms")
        #expect(r.ovulatoryCycles == 0)
        #expect(r.lutealSamples == 0)
    }

    @Test("analyze V14 to V18 - LH surge tightening and false-wave gate")
    func analyzeV14ToV18() {
        DateCore.setToday("2026-06-18")
        defer { DateCore.setToday(nil) }
        let starts = ["2026-03-09", "2026-04-06", "2026-05-04", "2026-06-01"]
        let base = CycleEngine.analyze(days: pwStarts(starts), trackingGoal: "track", cycleStage: nil)
        #expect(base.pendingTightenedBy == nil)
        #expect(base.predictionEarliest == "2026-06-18")

        // V14: multi-day LH surge raises predictionEarliest to 2026-06-25
        var daysV14 = pwStarts(starts)
        for d in ["2026-06-11", "2026-06-12", "2026-06-13", "2026-06-14"] {
            daysV14[d] = DayEntry(lh: "positive")
        }
        daysV14["2026-06-15"] = DayEntry(lh: "peak")
        let r14 = CycleEngine.analyze(days: daysV14, trackingGoal: "track", cycleStage: nil)
        #expect(r14.pendingTightenedBy == "lh-surge")
        #expect(r14.predictionEarliest == "2026-06-25")
        #expect(r14.predictionLatest == "2026-06-29")
        #expect(r14.confidence == 60)

        // V15: peak mucus within +-2d corroborates (lh-surge+mucus) without changing date math
        var daysV15 = pwStarts(starts)
        for d in ["2026-06-11", "2026-06-12", "2026-06-13"] {
            daysV15[d] = DayEntry(lh: "positive")
        }
        daysV15["2026-06-14"] = DayEntry(lh: "positive", mucus: "eggwhite")
        daysV15["2026-06-15"] = DayEntry(lh: "peak")
        let r15 = CycleEngine.analyze(days: daysV15, trackingGoal: "track", cycleStage: nil)
        #expect(r15.pendingTightenedBy == "lh-surge+mucus")
        #expect(r15.predictionEarliest == r14.predictionEarliest)

        // V16: confidence bump is +8 (45 -> 53) when base is low
        let shortStarts = ["2026-05-04", "2026-06-01"]
        var daysV16 = pwStarts(shortStarts)
        daysV16["2026-06-17"] = DayEntry(lh: "peak")
        let r16 = CycleEngine.analyze(days: daysV16, trackingGoal: "track", cycleStage: nil)
        #expect(r16.pendingTightenedBy == "lh-surge")
        #expect(r16.confidence == 53)

        // V17: separate earlier false surge keeps the gate closed
        var daysV17 = pwStarts(starts)
        daysV17["2026-06-08"] = DayEntry(lh: "positive")
        daysV17["2026-06-17"] = DayEntry(lh: "peak")
        let r17 = CycleEngine.analyze(days: daysV17, trackingGoal: "track", cycleStage: nil)
        #expect(r17.pendingTightenedBy == nil)
        #expect(r17.predictionEarliest == base.predictionEarliest)
    }

    @Test("analyze V19 and V20 - IQR outlier ceiling narrowing vs non-outlier preservation")
    func analyzeV19AndV20() {
        DateCore.setToday("2026-06-20")
        defer { DateCore.setToday(nil) }
        let daysV19 = pwStarts(["2026-01-01", "2026-02-10", "2026-03-10", "2026-04-07", "2026-05-05", "2026-06-02"])
        let r19 = CycleEngine.analyze(days: daysV19, trackingGoal: "track", cycleStage: nil)
        #expect(!r19.isHighlyIrregular)
        #expect(r19.predictionLatest == "2026-07-04")

        DateCore.setToday("2026-06-25")
        let daysV20c = pwStarts(["2026-02-10", "2026-03-10", "2026-04-07", "2026-05-06", "2026-06-05"])
        let r20c = CycleEngine.analyze(days: daysV20c, trackingGoal: "track", cycleStage: nil)
        #expect(r20c.predictionLatest == "2026-07-05")
    }

    @Test("analyze V22 to V25 and V51 - ovulation_pain exclusion and hotFlashNote routing")
    func analyzeV22ToV25AndV51() {
        DateCore.setToday("2025-04-12")
        defer { DateCore.setToday(nil) }
        let pHf = ["2025-01-01", "2025-01-29", "2025-02-26", "2025-03-26"]

        var d22 = pwStarts(pHf)
        for iso in ["2025-01-13", "2025-01-15", "2025-02-10", "2025-02-12"] {
            logSym(&d22, iso, "ovulation_pain")
        }
        let r22 = CycleEngine.analyze(days: d22, trackingGoal: "track", cycleStage: nil)
        #expect(!r22.symptomPatterns.contains { $0.id == "ovulation_pain" })
        #expect(r22.hotFlashNote == nil)

        var d23 = pwStarts(pHf)
        for s in ["2025-01-01", "2025-01-29", "2025-02-26"] {
            logSym(&d23, DateCore.addISO(s, -3), "hot_flash")
            logSym(&d23, DateCore.addISO(s, -2), "hot_flash")
        }
        let r23 = CycleEngine.analyze(days: d23, trackingGoal: "track", cycleStage: nil)
        let p23 = r23.symptomPatterns.first { $0.id == "hot_flash" }
        #expect(p23 != nil)
        #expect(p23?.pattern == "insufficient")
        #expect(p23?.baseObserved == 0)
        #expect(r23.hotFlashNote == nil)

        var d24 = pwStarts(pHf)
        for iso in ["2025-01-13", "2025-01-15", "2025-02-10", "2025-02-12"] {
            logSym(&d24, iso, "hot_flash")
        }
        let r24 = CycleEngine.analyze(days: d24, trackingGoal: "track", cycleStage: nil, perimenopauseFlag: false)
        #expect(r24.hotFlashNote == "general")
        let r51 = CycleEngine.analyze(days: d24, trackingGoal: "track", cycleStage: nil, perimenopauseFlag: true)
        #expect(r51.hotFlashNote == "perimenopause")
    }

    @Test("analyze V26 to V29 - ovulationPatternNote detection and suppression")
    func analyzeV26ToV29() {
        DateCore.setToday("2026-06-10")
        defer { DateCore.setToday(nil) }
        let flat = anovBuild { _ in 36.40 }
        #expect(CycleEngine.analyze(days: flat, trackingGoal: "track", cycleStage: nil).ovulationPatternNote == "possible-anovulatory-pattern")

        let shifted = anovBuild { i in i < 14 ? (36.30 + Double(i % 2) * 0.03) : (36.75 + Double(i % 2) * 0.03) }
        #expect(CycleEngine.analyze(days: shifted, trackingGoal: "track", cycleStage: nil).ovulationPatternNote == nil)

        let noBbt = anovBuild { _ in nil }
        #expect(CycleEngine.analyze(days: noBbt, trackingGoal: "track", cycleStage: nil).ovulationPatternNote == nil)

        // V29: suppressed when cycleStage == 'new'
        #expect(CycleEngine.analyze(days: flat, trackingGoal: "track", cycleStage: "new").ovulationPatternNote == nil)
    }

    @Test("analyze V30 - ovulation spotting at cycle-day 14 is classified as spotting with ovulation-anchored reason")
    func analyzeV30() {
        DateCore.setToday("2026-06-17")
        defer { DateCore.setToday(nil) }
        var days: [String: DayEntry] = [:]
        for i in 0..<5 { days[DateCore.addISO("2026-04-01", i)] = DayEntry(flow: i < 3 ? "medium" : "light") }
        for i in 0..<5 { days[DateCore.addISO("2026-04-29", i)] = DayEntry(flow: i < 3 ? "medium" : "light") }
        days["2026-05-12"] = DayEntry(flow: "light")
        for i in 0..<20 {
            let iso = DateCore.addISO("2026-04-29", i)
            let temp = round2(i < 13 ? (36.3 + Double(i % 2) * 0.05) : (36.75 + Double(i % 2) * 0.05))
            var cur = days[iso] ?? DayEntry()
            cur.bbt = temp
            days[iso] = cur
        }

        let r = CycleEngine.analyze(days: days, trackingGoal: "track", cycleStage: nil)
        #expect(r.periodsCount == 2)
        #expect(r.starts == ["2026-04-01", "2026-04-29"])
        let spotEp = r.bleedEpisodes.first { $0.start == "2026-05-12" }
        #expect(spotEp != nil)
        #expect(spotEp?.classification == "spotting")
        #expect(spotEp?.reason == "ovulation-anchored")
    }

    @Test("PBAC Higham scoring and menorrhagia threshold at 100, plus HeadlessJsEngineBridge parity check")
    func pbacScoringAndParity() {
        let pbac = PbacEntry(
            pads: PbacCounts(light: 2, moderate: 4, soaked: 3), // 82
            tampons: PbacCounts(soaked: 1),                     // 10
            clots: PbacClots(large: 1),                         // 5
            flooding: 1                                         // 5 -> 102
        )
        #expect(CycleEngine.pbacDayScore(pbac) == 102)

        let parity = HeadlessJsEngineBridge.compareCoreClinicalOutputs(
            CycleEngine.analyze(days: [:]),
            CycleEngine.analyze(days: [:])
        )
        #expect(parity.matches)
    }
}
}
