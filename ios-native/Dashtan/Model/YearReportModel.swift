import Foundation

/// «گزارش‌های سالانه» on the Insights tab (Insights.jsx's year cards + deferredPanels.jsx
/// generateYearMedicalBrief): which years she has, each year's one-line summary, and the brief its
/// «مشاهده گزارش» opens — the doctor questions scoped to that year's cycles. Golden-tested against
/// yearbrief-golden.json in all three calendars. Twin of `YearReportModel.kt`.
public enum YearReportModel {
    public struct YearBrief: Equatable, Sendable {
        public let year: Int
        public let summary: String
        public let brief: VisitBriefModel.Brief
    }

    public struct Request {
        public let a: AnalyzeResult
        public let days: [String: DayEntry]
        public let year: Int
        public let calSystem: String
        public init(a: AnalyzeResult, days: [String: DayEntry], year: Int, calSystem: String) {
            self.a = a; self.days = days; self.year = year; self.calSystem = calSystem
        }
    }

    /// FIGO's adult band, and ACOG/AAP's wider one while her cycles are developmentally normal.
    static let adultBand = (lo: 24, hi: 38), adolescentBand = (lo: 21, hi: 45)

    private static func t(_ key: String, _ v: [String: Any?] = [:]) -> String { I18n.t(key, v) }
    private static func digits(_ v: Int) -> String { LocaleDigits.toLocaleDigits(String(v), locale: I18n.locale) }

    /// Insights.jsx yearOf: the year her calendar names for a date (Hijri falls back to Jalali without its table).
    public static func yearOf(_ iso: String, calSystem: String) -> Int {
        let p = iso.split(separator: "-").compactMap { Int($0) }
        guard p.count == 3 else { return 0 }
        if calSystem == "gregorian" { return p[0] }
        if calSystem == "hijri", let h = HijriCalendar.g2h(gy: p[0], gm: p[1], gd: p[2]) { return h.year }
        return JalaliCalendar.g2j(gy: p[0], gm: p[1], gd: p[2]).year
    }

    /// The years with a period start, newest first.
    public static func years(_ a: AnalyzeResult, calSystem: String) -> [Int] {
        Array(Set(a.starts.map { yearOf($0, calSystem: calSystem) })).sorted(by: >)
    }

    /// The raw days a year's trashcan removes (the same yearOf as the card's label, so the two cannot disagree).
    public static func datesInYear(_ days: [String: DayEntry], year: Int, calSystem: String) -> [String] {
        DateCore.datesInYear(days: days, year: year, yearOf: { yearOf($0, calSystem: calSystem) })
    }

    /// App.jsx deleteDays: removes those days and writes a tombstone for every date asked (so a merge-import
    /// cannot bring the year back), in one write. Nothing removed means nothing written: the caller reports 0.
    /// The decoy refusal is the caller's (it lives in the action, not here).
    public static func withDaysDeleted(_ state: CoercionSafeStore.VaultState, isos: [String], now: Int64) -> (state: CoercionSafeStore.VaultState, removed: Int) {
        var next = state
        var removed = 0
        for iso in isos {
            if next.days.removeValue(forKey: iso) != nil { removed += 1 }
            next.deleted[iso] = now
        }
        return removed == 0 ? (state, 0) : (next, removed)
    }

    private static func mean(_ xs: [Int]) -> Int? { xs.isEmpty ? nil : CycleEngine.jsRound(Double(xs.reduce(0, +)) / Double(xs.count)) }

    /// generateYearMedicalBrief: nil when no cycle starts in that year.
    public static func brief(_ req: Request) -> YearBrief? {
        let a = req.a, year = req.year, cal = req.calSystem
        let inYear = { (iso: String) in yearOf(iso, calSystem: cal) == year }
        let history = a.cycles.filter { inYear($0.start) }
        guard let firstRow = history.first, let lastRow = history.last else { return nil }
        let periods = history.filter { $0.periodLen != nil }
        let firstStart = (periods.first ?? firstRow).start
        let lastStart = (periods.last ?? lastRow).start
        let intervals = history.compactMap(\.cycleLen).filter { $0 != 0 }
        let lens = periods.filter { $0.bleedOngoing != true }.compactMap(\.periodLen)
        let avgLen = mean(lens), avgCl = mean(intervals)
        let firstDate = DateText.format(firstStart, calSystem: cal, withYear: true)
        let lastDate = DateText.format(lastStart, calSystem: cal, withYear: true)
        let facts = [
            VisitBriefModel.Fact(label: t("medicalBrief.year.factLoggedCycles", ["year": year]), value: digits(periods.count)),
            VisitBriefModel.Fact(label: t("medicalBrief.year.factAvgPeriodLength"), value: avgLen.map { t("medicalBrief.year.valueDaysOrDash", ["avg": $0, "count": $0]) } ?? "—"),
            VisitBriefModel.Fact(label: t("medicalBrief.year.factAvgCycleLength"), value: avgCl.map { t("medicalBrief.year.valueDaysOrDash", ["avg": $0, "count": $0]) } ?? "—"),
            VisitBriefModel.Fact(label: t("medicalBrief.year.factFirstPeriod"), value: firstDate),
            VisitBriefModel.Fact(label: t("medicalBrief.year.factLastPeriod"), value: lastDate),
        ]
        let summary = t("medicalBrief.year.summary", ["year": year, "count": periods.count, "avgLen": avgLen.map(digits) ?? "—",
                                                       "avgCl": avgCl.map(digits) ?? "—", "firstDate": firstDate, "lastDate": lastDate])
        return YearBrief(year: year, summary: summary, brief: VisitBriefModel.Brief(facts: facts, questions: questions(req, history, intervals)))
    }

    /// buildDoctorQuestions as the year brief calls it: the year's period days and pain days, its cycles and
    /// bleeds, its own irregularity verdict; every engine-wide note passed as absent.
    private static func questions(_ req: Request, _ history: [CycleRow], _ intervals: [Int]) -> [VisitBriefModel.Question] {
        let a = req.a, days = req.days
        // The PWA's walk order: each period's days in turn, then any other pain day of that year.
        var order: [String] = []
        var seen = Set<String>()
        func take(_ iso: String) { if days[iso] != nil, seen.insert(iso).inserted { order.append(iso) } }
        for c in history { if let len = c.periodLen { for d in 0..<max(0, len) { take(DateCore.addISO(c.start, d)) } } }
        for iso in days.keys.sorted() where days[iso]?.pain != nil && yearOf(iso, calSystem: req.calSystem) == req.year { take(iso) }
        let yearDays = Dictionary(uniqueKeysWithValues: order.compactMap { iso in days[iso].map { (iso, $0) } })

        let band = a.developmentallyNormal ? adolescentBand : adultBand
        let minCycle = intervals.min() ?? a.cycleLength, maxCycle = intervals.max() ?? a.cycleLength
        let irregular = intervals.count >= 2 && (minCycle < band.lo || maxCycle > band.hi)
        let episodes = a.bleedEpisodes.filter { yearOf($0.start, calSystem: req.calSystem) == req.year }

        var out: [VisitBriefModel.Question] = []
        if let q = VisitBriefModel.severePainQuestion(yearDays, order: order) { out.append(q) }
        if let q = VisitBriefModel.prolongedQuestion(history) { out.append(q) }
        if let q = VisitBriefModel.menorrhagiaQuestion(episodes, nearMenarche: false) { out.append(q) }
        if irregular && !a.developmentallyNormal {
            out.append(VisitBriefModel.irregularityQuestion(.init(band: nil, intervals: intervals, minCycle: minCycle, maxCycle: maxCycle)))
        }
        return VisitBriefModel.capped(out)
    }
}
