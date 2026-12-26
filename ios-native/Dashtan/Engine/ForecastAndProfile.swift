import Foundation

/**
 * Pure Swift 6 port of:
 * - `src/forecast.js`
 * - `src/calendarMonth.js`
 * - `src/cycle-accuracy.js`
 * - `src/cycleHeadline.js`
 * - `src/profileControls.js`
 *
 * Verified line-by-line against `ForecastAndProfile.kt` and the JS source files:
 * - `summarizeCycleAccuracy(intervals)`: Leave-one-out (LOO) absolute error calculation with
 *   `ACCURACY_MIN_CYCLES = 3`, `ACCURACY_STOP_PREDICTING_DAYS = 7`, `ACCURACY_TIGHT_DAYS = 2`.
 * - `nextPeriodHeadline(a, today)`: Switches from a single-day countdown to a range (`withinDays` /
 *   `daysUntilRange`) when `predictionPending && accuracy.enoughData && !accuracy.canPredict`.
 * - `LIFE_STAGE_OPTIONS` (`['menarche', 'pregnant', 'postpartum', 'perimenopause', 'reproductive', 'undisclosed']`)
 *   and `INTENT_OPTIONS` (`['literacy', 'symptoms', 'avoid', 'conceive', 'bleeding', 'patterns', 'clinical', 'undecided']`)
 *   with `EXCLUSIVE_INTENTS = ["literacy", "undecided"]` and `toggleIntent`.
 * - `DRSP_AUTO_INTENTS = ["symptoms", "patterns"]` and `DRSP_AUTO_LIFE_STAGES = ["reproductive",
 *   "perimenopause", "pregnant", "postpartum"]` (excluding `"menarche"` and `"undisclosed"`).
 * - `drspPromptWindowOpen(drspPromptSince, a)`: Counts completed cycles since `drspPromptSince` (`< 3` cycles,
 *   `DRSP_PROMPT_CYCLES = 3`), not calendar days.
 * - `DAY_TAB_IDS = ["clinical", "bleed", "discharge", "energy", "symptoms", "sex"]` (6 tabs,
 *   where `drsp` lives inside `energy` and `pain` lives inside `symptoms`), `orderDayTabs`, and
 *   `rankLogControls` (with decoy flow-only filter and `menarche` minimum-viable fast log).
 */
public enum ForecastAndProfile: Sendable {

    // MARK: - 1. Forecast & Claim Gates (`src/forecast.js`)

    public static let FORECAST_CYCLES: Int = 4
    public static let MAX_WINDOW_DAYS: Int = 120
    public static let MUCUS_PEAK_FERTILE_DAYS_AFTER: Int = 3
    public static let LH_SURGE_FERTILE_DAYS_AFTER: Int = 2

    public struct FertileWindowRange: Codable, Equatable, Sendable {
        public let start: String
        public let end: String
        /// The likely days are estimateStart...estimateEnd; the rest of the window is only not known to be infertile.
        public let estimateStart: String
        public let estimateEnd: String
        public let open: Bool
        public let mode: String             // "conservative" | "estimate"
        public let basis: String            // "temperature" | "signs" | "calendar"
        public let unconfirmed: Bool
        public let unconfirmedFrom: String?
        /// A calendar window held open until a temperature shift (forecast.js / ForecastAndProfile.kt, 2026-11-15).
        public let heldForShift: Bool

        public init(
            start: String,
            end: String,
            estimateStart: String,
            estimateEnd: String,
            open: Bool,
            mode: String,
            basis: String,
            unconfirmed: Bool,
            unconfirmedFrom: String?,
            heldForShift: Bool = false
        ) {
            self.start = start
            self.end = end
            self.estimateStart = estimateStart
            self.estimateEnd = estimateEnd
            self.open = open
            self.mode = mode
            self.basis = basis
            self.unconfirmed = unconfirmed
            self.unconfirmedFrom = unconfirmedFrom
            self.heldForShift = heldForShift
        }
    }

    public struct ForecastWindowSets: Equatable, Sendable {
        public let predictedPeriod: Set<String>
        public let fertile: Set<String>
        public let fertileUnconfirmed: Set<String>
        public let pms: Set<String>

        public init(
            predictedPeriod: Set<String> = [],
            fertile: Set<String> = [],
            fertileUnconfirmed: Set<String> = [],
            pms: Set<String> = []
        ) {
            self.predictedPeriod = predictedPeriod
            self.fertile = fertile
            self.fertileUnconfirmed = fertileUnconfirmed
            self.pms = pms
        }
    }

    public struct DayForecastState: Equatable, Sendable {
        public let bleeding: Bool
        public let predictedPeriod: Bool
        public let fertile: Bool
        public let fertileUnconfirmed: Bool
        public let pms: Bool

        public init(
            bleeding: Bool = false,
            predictedPeriod: Bool = false,
            fertile: Bool = false,
            fertileUnconfirmed: Bool = false,
            pms: Bool = false
        ) {
            self.bleeding = bleeding
            self.predictedPeriod = predictedPeriod
            self.fertile = fertile
            self.fertileUnconfirmed = fertileUnconfirmed
            self.pms = pms
        }
    }

    private static func addRange(_ set: inout Set<String>, fromIso: String, toIso: String) {
        var iso = fromIso
        var n = 0
        while iso <= toIso && n < MAX_WINDOW_DAYS {
            set.insert(iso)
            iso = DateCore.addISO(iso, 1)
            n += 1
        }
    }

    public static func estimatedFertileEnd(_ a: AnalyzeResult) -> String? {
        let calendarEnd: String?
        if let lastStart = a.lastStart, let offsets = a.calendarFertileOffsets {
            calendarEnd = DateCore.addISO(lastStart, offsets.to)
        } else {
            calendarEnd = nil
        }
        let mucusEnd = a.mucusPeakDate.map { DateCore.addISO($0, MUCUS_PEAK_FERTILE_DAYS_AFTER) }
        let surgeEnd = a.lhSurgeDate.map { DateCore.addISO($0, LH_SURGE_FERTILE_DAYS_AFTER) }
        return [calendarEnd, mucusEnd, surgeEnd].reduce(a.fertileStart) { acc, candidate in
            DateCore.laterISO(acc, candidate)
        }
    }

    private static let CALENDAR_RULE_MIN_CYCLES = 6
    private static let FIRST_UNPROTECTED_DAY_OFFSET = 5 // cycle day 6
    private static let STEADY_MIN_CYCLES = 3

    private static func todayOf(_ a: AnalyzeResult) -> String? {
        guard let next = a.nextStart, let days = a.daysToNext else { return nil }
        return DateCore.addISO(next, -days)
    }

    /// Where a conservative window opens: the engine's own start, or cycle day 6 while her history cannot support a later one.
    private static func conservativeStart(_ a: AnalyzeResult, _ fertileStart: String) -> String {
        guard let lastStart = a.lastStart, a.cycleIntervals.count < CALENDAR_RULE_MIN_CYCLES || a.isHighlyIrregular else { return fertileStart }
        return min(DateCore.addISO(lastStart, FIRST_UNPROTECTED_DAY_OFFSET), fertileStart)
    }

    /// The last day a conservative window must cover: the day before the predicted period, or today once that has passed.
    private static func lastUnconfirmedDay(_ a: AnalyzeResult) -> String? {
        DateCore.laterISO(a.nextStart.map { DateCore.addISO($0, -1) }, a.predictionPending ? todayOf(a) : nil)
    }

    public static func currentFertileWindow(_ a: AnalyzeResult?) -> FertileWindowRange? {
        guard let a = a,
              a.hasData,
              !a.predictionsSuspended,
              let fertileStart = a.fertileStart,
              let fertileEnd = a.fertileEnd else {
            return nil
        }
        let open = a.ovulationStatus == "pending"
        let mode = a.fertileWindowMode == "estimate" ? "estimate" : "conservative"
        let lastBeforePeriod = a.nextStart.map { DateCore.addISO($0, -1) }
        if !open {
            let basis = a.ovulationStatus == "early" ? "calendar" : "temperature"
            // Avoiding pregnancy, every day not known to be infertile is in the window (forecast.js 2026-12-23, E6).
            let holdOpen = basis == "calendar" && mode == "conservative"
            let start = holdOpen ? conservativeStart(a, fertileStart) : fertileStart
            return FertileWindowRange(
                start: start,
                end: holdOpen ? (DateCore.laterISO(fertileEnd, lastUnconfirmedDay(a)) ?? fertileEnd) : fertileEnd,
                estimateStart: fertileStart,
                estimateEnd: fertileEnd,
                open: false,
                mode: mode,
                basis: basis,
                unconfirmed: holdOpen,
                unconfirmedFrom: holdOpen ? start : nil,
                heldForShift: holdOpen && a.bbtLoggedThisCycle > 0
            )
        }
        func capped(_ iso: String?) -> String? {
            if let iso = iso, let cap = lastBeforePeriod, iso > cap {
                return cap
            }
            return iso
        }

        let estimateEnd = DateCore.laterISO(fertileStart, capped(estimatedFertileEnd(a))) ?? fertileStart
        let end: String
        if mode == "estimate" {
            end = estimateEnd
        } else {
            end = DateCore.laterISO(DateCore.laterISO(estimateEnd, fertileEnd), lastUnconfirmedDay(a)) ?? estimateEnd
        }
        let unconfirmedFrom = end > estimateEnd ? DateCore.addISO(estimateEnd, 1) : nil
        return FertileWindowRange(
            start: mode == "estimate" ? fertileStart : conservativeStart(a, fertileStart),
            end: end,
            estimateStart: fertileStart,
            estimateEnd: estimateEnd,
            open: true,
            mode: mode,
            basis: "signs",
            unconfirmed: unconfirmedFrom != nil,
            unconfirmedFrom: unconfirmedFrom
        )
    }

    /// forecast.js fertileCountdownDates (2026-12-23): the dates the headline may count down to; no end while unconfirmed.
    public static func fertileCountdownDates(_ a: AnalyzeResult) -> (start: String?, end: String?) {
        guard let w = currentFertileWindow(a), w.unconfirmed else { return (a.fertileStart, a.fertileEnd) }
        return (w.start, nil)
    }

    /// forecast.js fertileStartsOnPeriod (2026-12-05): the window opens TODAY while she is bleeding (a short cycle).
    public static func fertileStartsOnPeriod(_ a: AnalyzeResult?, _ today: String) -> Bool {
        guard let a, let start = a.fertileStart else { return false }
        return start == today && a.phase == "menstrual"
    }

    /// forecast.js fertileWindowCalendarOnlyIrregular (2026-12-05): conservative, calendar basis, irregular.
    public static func fertileWindowCalendarOnlyIrregular(_ a: AnalyzeResult?) -> Bool {
        guard let a, a.fertileWindowMode == "conservative", a.regularity == "irregular" else { return false }
        return currentFertileWindow(a)?.basis == "calendar"
    }

    /// forecast.js fertileAlertTextKey: the card text and the push body, one choice; the bleeding-day text wins.
    public static func fertileAlertTextKey(_ a: AnalyzeResult?, _ today: String) -> String {
        if fertileStartsOnPeriod(a, today) { return "feed.alert.fertileAlert.textOnPeriod" }
        if fertileWindowCalendarOnlyIrregular(a) {
            return currentFertileWindow(a)?.heldForShift == true
                ? "feed.alert.fertileAlert.textIrregularLogging" : "feed.alert.fertileAlert.textIrregular"
        }
        return "feed.alert.fertileAlert.text"
    }

    public static func fertilityClaimApplies(_ a: AnalyzeResult) -> Bool {
        !a.contraception || a.missedDoseActive || a.emergencyContraceptionActive
    }

    public static func phaseClaimBlocked(_ a: AnalyzeResult?) -> Bool {
        guard let a = a else { return true }
        return a.predictionsSuspended ||
            a.noPeriodNote != nil ||
            a.noPeriodAskNote != nil ||
            a.unusuallyLongCycle ||
            a.injectableLate != nil ||
            a.recentPregnancyEnd != nil ||
            longGapHoldsPrediction(a)
    }

    /// forecast.js `longGapHoldsPrediction` (2026-12-22): a bleed after a year or more without one needs a doctor, not
    /// a date or a phase. Only when she logged through the gap. The current fertile window is not held.
    public static func longGapHoldsPrediction(_ a: AnalyzeResult?) -> Bool {
        a?.bleedAfterLongGap?.loggedThroughout == true
    }

    public static func claimablePhase(_ a: AnalyzeResult?) -> String? {
        guard let a = a, a.hasData, !phaseClaimBlocked(a) else { return nil }
        if a.contraception { return a.phase == "menstrual" ? "menstrual" : nil }
        if a.phase == "ovulation" { return nil } // never told: it would say ovulation has happened (2026-12-25)
        if a.phase == "pms" && (a.daysToNext ?? 0) < 0 { return nil }
        if a.phase == "pms" && (daysPastExpectedDate(a, today: todayOf(a)) ?? 0) >= 1 { return nil } // pending: floored at today (E4)
        if a.phase == "follicular" && !follicularClaimHolds(a) { return nil }
        return a.phase
    }

    /// "Follicular" may be said only before ovulation could have happened, or while enough temperatures show it has not (E7).
    private static func follicularClaimHolds(_ a: AnalyzeResult) -> Bool {
        guard let cycleDay = a.cycleDay, let offsets = a.calendarFertileOffsets else { return true }
        return (a.bbtLoggedThisCycle > 0 && !a.lowAdherence) || cycleDay - 1 <= offsets.from
    }

    /// Days until the period date a reminder may name, or nil (forecast.js reminderDaysToNext, 2026-12-23, E2).
    public static func reminderDaysToNext(_ a: AnalyzeResult, today: String) -> Int? {
        guard periodDateApplies(a) else { return nil }
        if !a.predictionPending { return a.daysToNext }
        let steady = !a.isHighlyIrregular && ["regular", "fairlyRegular"].contains(a.regularity)
            && a.cycleIntervals.count >= STEADY_MIN_CYCLES && !a.emergencyContraceptionActive && !a.contraception
        return steady ? daysPastExpectedDate(a, today: today).map { -$0 } : nil
    }

    ///     /// Whether the app may say, to her or her doctor, that her cycles were MEASURED as irregular. False
    /// when the only reason behind isHighlyIrregular is "onboarding-prior" (her own answer, fewer than
    /// three intervals): it still widens her windows, but nothing was measured. PWA forecast.js
    /// measuredIrregularity (2026-12-16).
    public static func measuredIrregularity(_ a: AnalyzeResult?) -> Bool {
        guard let a, a.isHighlyIrregular else { return false }
        let reasons = a.irregularityReasons
        return !(!reasons.isEmpty && reasons.allSatisfy { $0 == "onboarding-prior" })
    }

    public static func pmsClaimApplies(_ a: AnalyzeResult?) -> Bool {
        !phaseClaimBlocked(a) && a?.contraception == false
    }

    public static func periodDateApplies(_ a: AnalyzeResult?) -> Bool {
        guard let a = a, !longGapHoldsPrediction(a) else { return false }
        return !(a.contraceptionMethod == "injectable" && (a.contraceptionActive || a.injectableLate != nil))
    }

    public static func inCurrentFertileWindow(_ iso: String, _ a: AnalyzeResult?) -> Bool {
        guard let w = currentFertileWindow(a) else { return false }
        return iso >= w.start && iso <= w.end
    }

    /// May the app bring up fertility unprompted? The bell's fertile alerts and `phaseCardKey` (forecast.js fertilityPromptApplies).
    public static func fertilityPromptApplies(_ a: AnalyzeResult) -> Bool {
        fertilityClaimApplies(a) && a.injectableLate == nil && !(a.developmentallyNormal && a.trackingGoal == "track")
    }

    /// The card under the calendar: "fertile" on the likely fertile days, otherwise the phase she may be told. It is an
    /// estimate and never says ovulation has happened; never on a hormonal method (forecast.js phaseCardKey).
    public static func phaseCardKey(_ a: AnalyzeResult, _ today: String) -> String? {
        let phase = claimablePhase(a)
        let isLikelyFertile = !phaseClaimBlocked(a) && !a.contraception && fertilityPromptApplies(a) && fertileDayKind(today, a) == "likely"
        return isLikelyFertile && phase != "menstrual" ? "fertile" : phase
    }

    public static func fertileDayKind(_ iso: String, _ a: AnalyzeResult?) -> String? {
        fertileDayKind(iso, currentFertileWindow(a))
    }

    public static func fertileDayKind(_ iso: String, _ w: FertileWindowRange?) -> String? {
        guard let w = w, iso >= w.start && iso <= w.end else { return nil }
        return iso >= w.estimateStart && iso <= w.estimateEnd ? "likely" : "unconfirmed"
    }

    /// forecast.js `daysPastExpectedDate` (2026-12-05): days past lastStart + cycleLength while the prediction
    /// is pending, else nil. Shared by the headline's soft state (>= -1) and forecastWindows' cycle-0 PMS skip (>= 1).
    public static func daysPastExpectedDate(_ a: AnalyzeResult?, today: String?) -> Int? {
        guard let a, a.predictionPending, let lastStart = a.lastStart, let today else { return nil }
        return DateCore.diff(DateCore.addISO(lastStart, a.cycleLength), today)
    }

    /// forecast.js `pmsBandApplies`: no PMS band on a WORKING hormonal method (no natural
    /// luteal phase; `pmsClaimApplies` already keeps the word off). A missed dose or emergency contraception
    /// brings it back. The fertile tint is not touched (2026-09-25, ENGINE_SCIENCE_EXPLAINER §14) except while
    /// the injection is late (fertileTintApplies, 2026-12-10).
    public static func pmsBandApplies(_ a: AnalyzeResult) -> Bool {
        !(a.contraception && !a.missedDoseActive && !a.emergencyContraceptionActive)
    }

    /// forecast.js `fertileTintApplies` (2026-12-10, pre-review C3): no fertile window on the calendar
    /// while the injection is late. Ovulation's return after a depot shot is unpredictable, so any window
    /// implies safe days; the late-injection alert is the signal. Other hormonal methods keep the tint.
    public static func fertileTintApplies(_ a: AnalyzeResult?) -> Bool {
        a?.injectableLate == nil
    }

    /// forecast.js `calendarFertileWindow`: the current window as the calendar may show it.
    public static func calendarFertileWindow(_ a: AnalyzeResult?) -> FertileWindowRange? {
        guard fertileTintApplies(a) else { return nil }
        return currentFertileWindow(a)
    }

    public static func forecastWindows(_ a: AnalyzeResult?) -> ForecastWindowSets {
        var predictedPeriod = Set<String>()
        var fertile = Set<String>()
        var fertileUnconfirmed = Set<String>()
        var pms = Set<String>()
        guard let a = a,
              a.hasData,
              !a.predictionsSuspended,
              let nextStart = a.nextStart,
              let offsets = a.calendarFertileOffsets else {
            return ForecastWindowSets(
                predictedPeriod: predictedPeriod,
                fertile: fertile,
                fertileUnconfirmed: fertileUnconfirmed,
                pms: pms
            )
        }
        let tint = fertileTintApplies(a)
        if tint, let current = currentFertileWindow(a) {
            addRange(&fertile, fromIso: current.start, toIso: current.end)
            if current.unconfirmed, let uncFrom = current.unconfirmedFrom {
                addRange(&fertileUnconfirmed, fromIso: uncFrom, toIso: current.end)
            }
        }
        if longGapHoldsPrediction(a) {
            return ForecastWindowSets(predictedPeriod: predictedPeriod, fertile: fertile, fertileUnconfirmed: fertileUnconfirmed, pms: pms)
        }
        let from = offsets.from
        let to = offsets.to
        // No cycle-0 PMS band past the expected date (forecast.js, 2026-12-05): nextStart is floored at today
        // then, so the band would slide backwards over lived days. Today comes from daysToNext; no clock read.
        let today = a.daysToNext.map { DateCore.addISO(nextStart, -$0) }
        let pastExpected = (daysPastExpectedDate(a, today: today) ?? 0) >= 1
        let pmsBand = pmsBandApplies(a)
        for cycle in 0..<FORECAST_CYCLES {
            let start = DateCore.addISO(nextStart, a.cycleLength * cycle)
            for i in 0..<a.periodLength {
                predictedPeriod.insert(DateCore.addISO(start, i))
            }
            if pmsBand && !(cycle == 0 && pastExpected) {
                for i in 0..<a.pmsDays {
                    pms.insert(DateCore.addISO(start, -(i + 1)))
                }
            }
            if tint && cycle < FORECAST_CYCLES - 1 {
                addRange(&fertile, fromIso: DateCore.addISO(start, from), toIso: DateCore.addISO(start, to))
            }
        }
        return ForecastWindowSets(
            predictedPeriod: predictedPeriod,
            fertile: fertile,
            fertileUnconfirmed: fertileUnconfirmed,
            pms: pms
        )
    }

    public static func dayForecast(_ a: AnalyzeResult?, iso: String, entry: DayEntry?) -> DayForecastState {
        let wins = forecastWindows(a)
        return DayForecastState(
            bleeding: entry?.flow != nil || wins.predictedPeriod.contains(iso),
            predictedPeriod: wins.predictedPeriod.contains(iso),
            fertile: wins.fertile.contains(iso),
            fertileUnconfirmed: wins.fertileUnconfirmed.contains(iso),
            pms: wins.pms.contains(iso)
        )
    }

    // MARK: - 2. Leave-One-Out Cycle Accuracy & Next-Period Headline (`src/cycle-accuracy.js`, `src/cycleHeadline.js`)

    public static let ACCURACY_MIN_CYCLES: Int = 3
    public static let ACCURACY_STOP_PREDICTING_DAYS: Double = 7.0
    public static let ACCURACY_TIGHT_DAYS: Double = 2.0

    public struct CycleAccuracySummary: Codable, Equatable, Sendable {
        public let cycles: Int
        public let enoughData: Bool
        public let medianAbsError: Double?
        public let meanAbsError: Double?
        public let withinTight: Int
        public let tightRate: Double?
        public let canPredict: Bool

        public init(
            cycles: Int,
            enoughData: Bool,
            medianAbsError: Double?,
            meanAbsError: Double?,
            withinTight: Int,
            tightRate: Double?,
            canPredict: Bool
        ) {
            self.cycles = cycles
            self.enoughData = enoughData
            self.medianAbsError = medianAbsError
            self.meanAbsError = meanAbsError
            self.withinTight = withinTight
            self.tightRate = tightRate
            self.canPredict = canPredict
        }
    }

    public static func summarizeCycleAccuracy(_ intervals: [Int]?) -> CycleAccuracySummary {
        let clean = (intervals ?? []).filter { $0 > 0 }
        if clean.count < max(2, ACCURACY_MIN_CYCLES) {
            return CycleAccuracySummary(
                cycles: clean.count,
                enoughData: false,
                medianAbsError: nil,
                meanAbsError: nil,
                withinTight: 0,
                tightRate: nil,
                canPredict: false
            )
        }
        let total = Double(clean.reduce(0, +))
        let denom = Double(clean.count - 1)
        let errors = clean.map { v in abs(Double(v) - (total - Double(v)) / denom) }
        let sorted = errors.sorted()
        let mid = sorted.count / 2
        let medianAbs = sorted.count % 2 == 0 ? (sorted[mid - 1] + sorted[mid]) / 2.0 : sorted[mid]
        let meanAbs = errors.reduce(0.0, +) / Double(errors.count)
        let withinTight = errors.filter { $0 <= ACCURACY_TIGHT_DAYS }.count

        return CycleAccuracySummary(
            cycles: clean.count,
            enoughData: true,
            medianAbsError: Double(CycleEngine.jsRound(medianAbs * 10.0)) / 10.0,
            meanAbsError: Double(CycleEngine.jsRound(meanAbs * 10.0)) / 10.0,
            withinTight: withinTight,
            tightRate: Double(withinTight) / Double(errors.count),
            canPredict: meanAbs <= ACCURACY_STOP_PREDICTING_DAYS
        )
    }

    public struct NextPeriodHeadline: Codable, Equatable, Sendable {
        public let key: String?
        public let count: Int?
        public let from: Int?
        public let to: Int?
        public let overdue: Bool
        public let soft: Bool

        public init(
            key: String?,
            count: Int? = nil,
            from: Int? = nil,
            to: Int? = nil,
            overdue: Bool = false,
            soft: Bool = false
        ) {
            self.key = key
            self.count = count
            self.from = from
            self.to = to
            self.overdue = overdue
            self.soft = soft
        }
    }

    /// cycleHeadline.js `mayStartSoonApplies` (2026-12-21, prereview K2 Finding A): never on a working
    /// hormonal IUD/implant or pill/patch/ring; never beside noPeriodNote, perimenopausePregnancyNote or
    /// possiblePregnancy; otherwise only up to her longest logged cycle (the IQR-filtered cycleIntervals,
    /// engine's longCycleAnchor) + 5, or cycleLength + 5 with no completed cycle.
    public static let MAY_START_SOON_BUFFER_DAYS = 5   // = engine.js LONG_CYCLE_BUFFER_DAYS
    static let HORMONAL_HEADLINE_METHODS: Set<String> = ["larc", "shortActing"]

    public static func mayStartSoonApplies(_ a: AnalyzeResult, today: String) -> Bool {
        if a.contraceptionActive, let m = a.contraceptionMethod, HORMONAL_HEADLINE_METHODS.contains(m) { return false }
        if a.noPeriodNote != nil || a.perimenopausePregnancyNote != nil || a.possiblePregnancy { return false }
        guard let lastStart = a.lastStart else { return false }
        let anchor = a.cycleIntervals.max() ?? a.cycleLength
        return DateCore.diff(lastStart, today) + 1 <= anchor + MAY_START_SOON_BUFFER_DAYS
    }

    public static func nextPeriodHeadline(_ a: AnalyzeResult?, today: String) -> NextPeriodHeadline {
        guard let a = a,
              a.hasData,
              periodDateApplies(a),
              a.lastStart != nil,
              let daysToNext = a.daysToNext else {
            return NextPeriodHeadline(key: nil)
        }
        let soft = (daysPastExpectedDate(a, today: today) ?? Int.min) >= -1
        if soft {
            // cycleHeadline.js rule 5 (2026-12-21): with no escalation, «ممکنه همین روزها شروع بشه» only
            // where mayStartSoonApplies; otherwise no second line, still soft.
            let key: String?
            if a.unusuallyLongCycle { key = "calendar.headline.cycleLongerThanUsual" }
            else if mayStartSoonApplies(a, today: today) { key = "calendar.headline.mayStartSoon" }
            else { key = nil }
            return NextPeriodHeadline(key: key, overdue: false, soft: true)
        }
        if !a.predictionPending && daysToNext < 0 {
            return NextPeriodHeadline(
                key: "calendar.headline.daysOverdue",
                count: abs(daysToNext),
                overdue: true,
                soft: false
            )
        }
        if daysToNext == 0 {
            // Complete sentence on the due day: soft, so no suffix (was «امروز تا پریود بعدی»).
            return NextPeriodHeadline(key: "calendar.headline.dueToday", overdue: false, soft: true)
        }
        if a.predictionPending,
           let earliest = a.predictionEarliest,
           let latest = a.predictionLatest {
            let from = DateCore.diff(today, earliest)
            let to = DateCore.diff(today, latest)
            let accuracy = summarizeCycleAccuracy(a.cycleIntervals)
            if accuracy.enoughData && !accuracy.canPredict && from >= 0 && to > from {
                if from == 0 {
                    return NextPeriodHeadline(key: "calendar.headline.withinDays", count: to, overdue: false, soft: true)
                } else {
                    return NextPeriodHeadline(key: "calendar.headline.daysUntilRange", from: from, to: to, overdue: false, soft: true)
                }
            }
        }
        return NextPeriodHeadline(
            key: a.predictionPending ? "calendar.headline.daysUntilApprox" : "calendar.headline.daysUntil",
            count: daysToNext,
            overdue: false,
            soft: false
        )
    }

    // MARK: - 3. Calendar Grid Alignment (`src/calendarMonth.js`)

    public struct CalendarMonthView: Equatable, Sendable {
        public let year: Int
        public let month: Int
        public let total: Int
        public let firstDow: Int // Saturday-first column (0 = Saturday .. 6 = Friday) of day 1
        public let firstIso: String
        public let leadDays: [Int]
        public let trailDays: [Int]

        public init(
            year: Int,
            month: Int,
            total: Int,
            firstDow: Int,
            firstIso: String,
            leadDays: [Int],
            trailDays: [Int]
        ) {
            self.year = year
            self.month = month
            self.total = total
            self.firstDow = firstDow
            self.firstIso = firstIso
            self.leadDays = leadDays
            self.trailDays = trailDays
        }

        public func cellIso(_ dayOfMonth: Int) -> String {
            DateCore.addISO(firstIso, dayOfMonth - 1)
        }
    }

    public static func jalaliMonthView(_ jy: Int, _ jm: Int) -> CalendarMonthView {
        let firstG = JalaliCalendar.j2g(jy: jy, jm: jm, jd: 1)
        let firstIso = "\(firstG.year)-\(DateCore.pad(firstG.month))-\(DateCore.pad(firstG.day))"
        let total = JalaliCalendar.daysIn(jy: jy, jm: jm)

        // Epoch 1970-01-01 was a Thursday (JS dow = 4).
        let epochDays = Int(DateCore.isoTime(firstIso) / DateCore.msPerDay)
        let jsDow = (epochDays + 4).floorMod(7) // 0 = Sunday .. 6 = Saturday
        let firstDow = (jsDow + 1) % 7 // 0 = Saturday .. 6 = Friday

        let prevYear = jm == 1 ? jy - 1 : jy
        let prevMonth = jm == 1 ? 12 : jm - 1
        let prevTotal = JalaliCalendar.daysIn(jy: prevYear, jm: prevMonth)

        let leadDays = (0..<firstDow).map { i in prevTotal - firstDow + 1 + i }
        let trailCount = (7 - (firstDow + total) % 7) % 7
        let trailDays = (0..<trailCount).map { i in i + 1 }

        return CalendarMonthView(
            year: jy,
            month: jm,
            total: total,
            firstDow: firstDow,
            firstIso: firstIso,
            leadDays: leadDays,
            trailDays: trailDays
        )
    }

    // MARK: - 4. Profile & Onboarding Controls (`src/profileControls.js`)

    public struct OptionItem: Equatable, Sendable {
        public let id: String
        public let labelKey: String

        public init(id: String, labelKey: String) {
            self.id = id
            self.labelKey = labelKey
        }
    }

    public static let LIFE_STAGE_OPTIONS: [OptionItem] = [
        OptionItem(id: "menarche", labelKey: "lifeStageOption.menarche.label"),
        OptionItem(id: "pregnant", labelKey: "lifeStageOption.pregnant.label"),
        OptionItem(id: "postpartum", labelKey: "lifeStageOption.postpartum.label"),
        OptionItem(id: "perimenopause", labelKey: "lifeStageOption.perimenopause.label"),
        OptionItem(id: "reproductive", labelKey: "lifeStageOption.reproductive.label"),
        OptionItem(id: "undisclosed", labelKey: "lifeStageOption.undisclosed.label")
    ]

    public static let INTENT_OPTIONS: [OptionItem] = [
        OptionItem(id: "literacy", labelKey: "intentOption.literacy.label"),
        OptionItem(id: "symptoms", labelKey: "intentOption.symptoms.label"),
        OptionItem(id: "avoid", labelKey: "intentOption.avoid.label"),
        OptionItem(id: "conceive", labelKey: "intentOption.conceive.label"),
        OptionItem(id: "bleeding", labelKey: "intentOption.bleeding.label"),
        OptionItem(id: "patterns", labelKey: "intentOption.patterns.label"),
        OptionItem(id: "clinical", labelKey: "intentOption.clinical.label"),
        OptionItem(id: "undecided", labelKey: "intentOption.undecided.label")
    ]

    public static let INERT_INTENTS: Set<String> = ["literacy", "undecided"]
    public static let EXCLUSIVE_INTENTS: Set<String> = ["literacy", "undecided"]

    /// Opposite goals (onboardingFlow.js OPPOSED_INTENTS, 2026-11-29): ticking one unticks the other.
    public static let OPPOSED_INTENTS: [String: String] = ["avoid": "conceive", "conceive": "avoid"]

    public static func toggleIntent(_ intents: [String]?, _ id: String) -> [String] {
        let cur = intents ?? []
        if cur.contains(id) { return cur.filter { $0 != id } }
        if EXCLUSIVE_INTENTS.contains(id) { return [id] }
        let opposite = OPPOSED_INTENTS[id]
        return cur.filter { !EXCLUSIVE_INTENTS.contains($0) && $0 != opposite } + [id]
    }

    public static let DRSP_AUTO_INTENTS: Set<String> = ["symptoms", "patterns"]
    public static let DRSP_AUTO_LIFE_STAGES: Set<String> = ["reproductive", "perimenopause", "pregnant", "postpartum"]
    public static let DRSP_PROMPT_CYCLES: Int = 3

    public static func intentWantsDrsp(_ intents: [String]?, _ lifeStage: String?) -> Bool {
        guard let lifeStage = lifeStage, DRSP_AUTO_LIFE_STAGES.contains(lifeStage) else { return false }
        let list = intents ?? []
        return DRSP_AUTO_INTENTS.contains { list.contains($0) }
    }

    public static func intentWantsDrsp(lifeStage: String?, intents: [String]?) -> Bool {
        intentWantsDrsp(intents, lifeStage)
    }

    public static func drspPromptWindowOpen(_ drspPromptSince: String?, _ a: AnalyzeResult?) -> Bool {
        guard let since = drspPromptSince else { return true }
        let startsSince = a?.cycleHistory.filter { $0.start >= since }.count ?? 0
        return startsSince < DRSP_PROMPT_CYCLES
    }

    public struct ProfileWrites: Equatable, Sendable {
        public let profile: UserProfile
        public let trackingGoal: String
        public let cycleStage: String?
        public let perimenopauseFlag: Bool
        public let drspEnabled: Bool? // Only ever `true` or `nil` (absent), NEVER `false`!
        public let drspPromptSince: String?

        public init(
            profile: UserProfile,
            trackingGoal: String,
            cycleStage: String?,
            perimenopauseFlag: Bool,
            drspEnabled: Bool?,
            drspPromptSince: String?
        ) {
            self.profile = profile
            self.trackingGoal = trackingGoal
            self.cycleStage = cycleStage
            self.perimenopauseFlag = perimenopauseFlag
            self.drspEnabled = drspEnabled
            self.drspPromptSince = drspPromptSince
        }
    }

    public static func buildProfileWrites(
        lifeStage: String,
        intents: [String],
        trackingGoal: String = "track",
        menarcheApprox: String? = nil,
        existingDrspPromptSince: String? = nil,
        today: String
    ) -> ProfileWrites {
        let cleanStage = LIFE_STAGE_OPTIONS.contains(where: { $0.id == lifeStage }) ? lifeStage : "undisclosed"
        let cleanIntents = intents.filter { id in INTENT_OPTIONS.contains(where: { $0.id == id }) }
        let wantsDrsp = intentWantsDrsp(cleanIntents, cleanStage)

        let cycleStage: String? = cleanStage == "menarche" ? "new" : nil
        let perimenopauseFlag = cleanStage == "perimenopause"

        return ProfileWrites(
            profile: UserProfile(
                lifeStage: cleanStage,
                intents: cleanIntents,
                trackingGoal: trackingGoal,
                menarcheApprox: menarcheApprox,
                completedAt: today
            ),
            trackingGoal: trackingGoal,
            cycleStage: cycleStage,
            perimenopauseFlag: perimenopauseFlag,
            drspEnabled: wantsDrsp ? true : nil,
            drspPromptSince: wantsDrsp ? (existingDrspPromptSince ?? today) : nil
        )
    }

    public static func shouldShowAvoidIntentNote(_ intents: [String]?, _ trackingGoal: String?) -> Bool {
        intents?.contains("avoid") == true && trackingGoal != "prevent"
    }

    // MARK: - 5. DayEditor Tab Ordering & Fast-Log Control Ranking (`src/profileControls.js`)

    public static let DAY_TAB_IDS: [String] = ["clinical", "bleed", "discharge", "energy", "symptoms", "sex"]
    public static let PRIMARY_DAY_TABS: Int = 4
    public static let FORECAST_PINNED_SLOTS: Int = 2
    public static let BLEED_MAX_INDEX: Int = 1
    public static let PMS_DAY_TABS: [String] = ["symptoms", "bleed"]
    public static let PMS_DAY_TABS_WITH_TEMPERATURE: [String] = ["clinical", "symptoms", "bleed"]
    public static let PMS_LANDING_TAB: String = "symptoms"

    public struct DayTabOrderResult: Equatable, Sendable {
        public let order: [String]
        public let defaultTab: String // NEVER "sex" (AGENTS.md red tripwire)
        public let primaryCount: Int

        public var orderedTabs: [String] { order }

        public init(order: [String], defaultTab: String, primaryCount: Int) {
            self.order = order
            self.defaultTab = defaultTab
            self.primaryCount = primaryCount
        }
    }

    private static func pinToFrontSlots(_ order: [String], required: [String], slots: Int) -> [String] {
        let present = required.filter { order.contains($0) }
        if present.allSatisfy({ (order.firstIndex(of: $0) ?? slots) < slots }) {
            return order
        }
        return present + order.filter { !present.contains($0) }
    }

    private static func floorTabIndex(_ order: [String], id: String, maxIndex: Int) -> [String] {
        guard let idx = order.firstIndex(of: id), idx > maxIndex else { return order }
        let rest = order.filter { $0 != id }
        let clamped = min(maxIndex, rest.count)
        return Array(rest[0..<clamped]) + [id] + Array(rest[clamped..<rest.count])
    }

    public static func orderDayTabs(
        profile: UserProfile?,
        hasContraception: Bool = false,
        forecast: DayForecastState = DayForecastState()
    ) -> DayTabOrderResult {
        let intents = profile?.intents ?? []
        let lifeStage = profile?.lifeStage
        let wantsOvulationPrecision = intents.contains("conceive") || intents.contains("avoid")

        var score: [String: Int] = [
            "clinical": max(wantsOvulationPrecision ? 30 : 0, intents.contains("clinical") ? 26 : 0),
            "bleed": max(intents.contains("bleeding") ? 25 : 0, intents.contains("clinical") ? 18 : 0),
            "discharge": wantsOvulationPrecision ? 20 : 0,
            "energy": 0,
            "symptoms": (intents.contains("symptoms") || intents.contains("patterns")) ? 22 : 0,
            "sex": (intents.contains("avoid") || intents.contains("conceive")) ? 15 : -5
        ]
        if lifeStage == "pregnant" || lifeStage == "postpartum" {
            score["clinical"] = -10
            score["discharge"] = -10
            score["sex"] = -10
            score["bleed"] = 30
            score["symptoms"] = 20
            score["energy"] = 15
        }
        let hasSignal = DAY_TAB_IDS.contains { (score[$0] ?? 0) > 0 }
        if lifeStage != "pregnant" && lifeStage != "postpartum" {
            score["sex"] = max(score["sex"] ?? -5, hasContraception ? 24 : -5)
        }

        let ranked = DAY_TAB_IDS.enumerated().map { (i, id) in
            (id: id, index: i, score: score[id] ?? 0)
        }.sorted { a, b in
            if a.score != b.score { return a.score > b.score }
            return a.index < b.index
        }
        let rankedOrder = ranked.map { $0.id }

        var pinned: [String] = []
        if forecast.bleeding { pinned.append("bleed") }
        if forecast.fertile { pinned.append("discharge") }

        let isPmsDay = forecast.pms && !forecast.bleeding
        let pmsFront = (score["clinical"] ?? 0) > 0 ? PMS_DAY_TABS_WITH_TEMPERATURE : PMS_DAY_TABS
        let bleedMaxIndex = (forecast.fertile && !forecast.bleeding) ? FORECAST_PINNED_SLOTS : BLEED_MAX_INDEX

        let order: [String]
        if isPmsDay {
            order = pmsFront + rankedOrder.filter { !pmsFront.contains($0) }
        } else {
            order = floorTabIndex(pinToFrontSlots(rankedOrder, required: pinned, slots: FORECAST_PINNED_SLOTS), id: "bleed", maxIndex: bleedMaxIndex)
        }

        // AGENTS.md security rule: `defaultTab` is NEVER 'sex', however high it scores.
        let landing = ranked.first { $0.id != "sex" && $0.score > 0 }
        let profileDefaultTab = hasSignal ? (landing?.id ?? "bleed") : "bleed"
        let defaultTab = isPmsDay ? PMS_LANDING_TAB : profileDefaultTab
        return DayTabOrderResult(
            order: order,
            defaultTab: defaultTab,
            primaryCount: hasSignal ? PRIMARY_DAY_TABS : DAY_TAB_IDS.count
        )
    }

    public static func rankLogControls(
        profile: UserProfile?,
        a: AnalyzeResult,
        entry: DayEntry?,
        drspEnabled: Bool = false,
        drspPromptSince: String? = nil,
        isDecoy: Bool = false,
        today: String
    ) -> [String] {
        let lifeStage = profile?.lifeStage
        let intents = profile?.intents ?? []
        // The ENGINE decides, not the stored stage (profileControls.js, 2026-11-29): a stale
        // pregnant/postpartum stage kept the quick log empty after she was cycling again.
        if a.predictionsSuspended {
            return []
        }

        let periodDueNow = a.phase == "pms" && a.noPeriodNote == nil
        if isDecoy {
            return (a.phase == "menstrual" || entry?.flow != nil || periodDueNow) ? ["flow"] : []
        }

        if lifeStage == "menarche" {
            let bleeding = a.phase == "menstrual" || entry?.flow != nil
            if bleeding { return ["flow", "pain", "energy"] }
            if periodDueNow { return ["pain", "energy", "flow"] }
            if entry?.pain != nil || entry?.energy != nil { return ["pain", "energy"] }
            if a.phase == "pms" { return ["pain", "energy"] }
            return []
        }

        var out: [String] = []
        if CycleEngine.hasMissableDose(a.contraceptionMethod) && a.contraceptionActive {
            out.append("missedDose")
        }
        if a.phase == "menstrual" || entry?.flow != nil {
            out.append("flow")
            if intents.contains("bleeding") { out.append("pbac") }
            if intents.contains("symptoms") || a.painPatternNote != nil || entry?.pain != nil {
                out.append("pain")
            }
        }
        let wantsOvulationPrecision = a.trackingGoal == "conceive" || a.trackingGoal == "prevent"
        // Not on a hormonal method (profileControls.js, 2026-11-29): the engine does not read BBT or
        // mucus for ovulation while one is set. `contraception` is hormonal-only; LH goes too, sex stays.
        let detectsOvulation = wantsOvulationPrecision && !a.contraception
        if detectsOvulation {
            out.append("bbt")
            out.append("mucus")
        }
        let nearFertile = a.phase == "ovulation" ||
            (a.phase == "follicular" && a.fertileStart != nil && DateCore.diff(today, a.fertileStart!) <= 3)
        if detectsOvulation && nearFertile { out.append("lh") }
        if wantsOvulationPrecision && nearFertile { out.append("sex") }
        if (a.phase == "luteal" || a.phase == "pms") && intents.contains("symptoms") {
            out.append("symptoms")
        }
        if drspEnabled && drspPromptWindowOpen(drspPromptSince, a) {
            out.append("drsp")
        }
        if !out.contains("flow") && periodDueNow {
            out.append("flow")
        }
        var seen = Set<String>()
        return out.filter { seen.insert($0).inserted }
    }

    /// profileControls.js FAST_LOG_*: how many controls the fast log may show.
    public static let FAST_LOG_MIN = 2
    public static let FAST_LOG_MAX = 3
    public static let FAST_LOG_CEIL = 4

    /// profileControls.js `fastLogCap`: fixed for `menarche`, else by how many real intents she ticked.
    public static func fastLogCap(_ profile: UserProfile?) -> Int {
        if profile?.lifeStage == "menarche" { return FAST_LOG_MAX }
        let signalling = (profile?.intents ?? []).filter { $0 != "undecided" }.count
        if signalling <= 1 { return FAST_LOG_MIN }
        if signalling >= 4 { return FAST_LOG_CEIL }
        return FAST_LOG_MAX
    }

    /// What FastLog.jsx `fastLogControls` reads.
    public struct FastLogRequest: Sendable {
        public let profile: UserProfile?
        public let a: AnalyzeResult
        public let entry: DayEntry?
        public let drspEnabled: Bool
        public let isDecoy: Bool
        public let today: String
        public init(profile: UserProfile?, a: AnalyzeResult, entry: DayEntry?, drspEnabled: Bool, isDecoy: Bool, today: String) {
            self.profile = profile; self.a = a; self.entry = entry; self.drspEnabled = drspEnabled; self.isDecoy = isDecoy; self.today = today
        }
    }

    /// FastLog.jsx `fastLogControls`: the ranked controls cut to the cap. Empty means the panel is absent.
    public static func fastLogControls(_ r: FastLogRequest) -> [String] {
        Array(rankLogControls(profile: r.profile, a: r.a, entry: r.entry, drspEnabled: r.drspEnabled,
                              drspPromptSince: r.profile?.drspPromptSince, isDecoy: r.isDecoy, today: r.today)
            .prefix(fastLogCap(r.profile)))
    }

    /// profileControls.js CONTROL_DAY_TAB: which day-sheet row holds each fast-log control's full version.
    private static let CONTROL_DAY_TAB = [
        "missedDose": "sex", "flow": "bleed", "pbac": "bleed", "bbt": "clinical", "mucus": "discharge",
        "lh": "clinical", "sex": "sex", "symptoms": "symptoms", "drsp": "energy", "pain": "symptoms", "energy": "energy",
    ]
    public static func dayTabForControl(_ id: String) -> String? { CONTROL_DAY_TAB[id] }

    /// profileControls.js `topSymptomIds`: her cycle-linked symptoms first, else the first of `fallback`.
    public static func topSymptomIds(_ a: AnalyzeResult, fallback: [String], limit: Int = 3) -> [String] {
        let ranked = a.symptomPatterns.filter { $0.pattern == "premenstrual" || $0.pattern == "midcycle" || $0.pattern == "recurring" }
        return ranked.isEmpty ? Array(fallback.prefix(limit)) : ranked.prefix(limit).map(\.id)
    }

    private static let SYMPTOTHERMAL_GOAL_KEYS = ["prevent": "trackingGoal.label.prevent", "conceive": "trackingGoal.label.conceive"]
    /// profileControls.js `symptothermalGoalLabel`, as the key it translates: which goal put BBT/mucus in the card.
    public static func symptothermalGoalKey(_ controls: [String], trackingGoal: String?) -> String? {
        guard controls.contains("bbt") || controls.contains("mucus"), let goal = trackingGoal else { return nil }
        return SYMPTOTHERMAL_GOAL_KEYS[goal]
    }

}
