import Foundation

/// engine.js `latenessContext` and `opkStartDay` (2026-11-01): two plain calculations that turn a general
/// wiki answer into "for you". Outside `analyze()` there as here, so no analyze golden moves. Numbers and
/// keys only; the words are WikiMoments' (PersonalAnswers.jsx). Golden: personal-golden.json
/// (scripts/native-parity-personal-golden.mjs). Twin of `PersonalAnswers.kt`.
public enum PersonalAnswers {
    /// Complete cycles before "your cycles usually move by about X days" is worth saying.
    public static let lateContextMinCycles = 3
    /// Only the most recent cycles describe her variation now.
    public static let personalRecentCycles = 6
    /// LH surge ~14 days before the period, testing from 3 days before that: 17 days before the period.
    public static let opkDaysBeforePeriod = 17
    public static let opkMinCycles = 2

    /// verdict: "withinUsual" | "beyondUsual" | "tooFewCycles".
    public struct Lateness: Equatable, Sendable {
        public var daysPast: Int
        public var longestPast: Int?
        public var verdict: String
    }
    /// basis: "shortest" | "usual".
    public struct OpkStart: Equatable, Sendable {
        public var startCycleDay: Int
        public var startDate: String
        public var basis: String
    }

    static func median(_ xs: [Double]) -> Double {
        let s = xs.sorted()
        let m = s.count / 2
        return s.count % 2 == 1 ? s[m] : (s[m - 1] + s[m]) / 2
    }

    // The IQR-filtered intervals the forecast uses, not raw cycleHistory, which keeps bleed-to-bleed
    // splits (engine.js recentCycleLengths, 2026-12-05).
    static func recentCycleLengths(_ a: AnalyzeResult) -> [Int] {
        Array(a.cycleIntervals.filter { $0 > 0 }.suffix(personalRecentCycles))
    }

    /// "Am I late?" against her own variation; nil when the usual date has not passed or there is nothing to say.
    public static func latenessContext(_ a: AnalyzeResult?, today: String) -> Lateness? {
        guard let a, a.hasData, !a.predictionsSuspended, let lastStart = a.lastStart else { return nil }
        let daysPast = DateCore.diff(DateCore.addISO(lastStart, a.cycleLength), today)
        guard daysPast >= 1 else { return nil }
        let lens = recentCycleLengths(a)
        guard lens.count >= lateContextMinCycles else { return Lateness(daysPast: daysPast, longestPast: nil, verdict: "tooFewCycles") }
        // No usualShift (engine.js, removed 2026-12-05): the verdict answers "is this usual for me".
        let longestPast = max(0, (lens.max() ?? 0) - a.cycleLength)
        return Lateness(daysPast: daysPast, longestPast: longestPast,
                        verdict: daysPast <= longestPast ? "withinUsual" : "beyondUsual")
    }

    /// The cycle day to start ovulation tests. Nil under hormonal contraception (`a.contraception` is
    /// hormonal-only: a copper IUD leaves the surge intact), while predictions are suspended, or with fewer
    /// than `opkMinCycles` complete cycles. Irregular cycles use the SHORTEST so an early surge is not missed.
    public static func opkStartDay(_ a: AnalyzeResult?) -> OpkStart? {
        guard let a, a.hasData, !a.predictionsSuspended, !a.contraception, let lastStart = a.lastStart else { return nil }
        let lens = recentCycleLengths(a)
        guard lens.count >= opkMinCycles else { return nil }
        let irregular = a.regularity == "irregular" || a.regularity == "fairlyRegular"
        let base = irregular ? (lens.min() ?? 0) : CycleEngine.jsRound(median(lens.map(Double.init)))
        let startCycleDay = max(1, base - opkDaysBeforePeriod)
        return OpkStart(startCycleDay: startCycleDay, startDate: DateCore.addISO(lastStart, startCycleDay - 1),
                        basis: irregular ? "shortest" : "usual")
    }
}
