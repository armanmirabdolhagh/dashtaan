import Foundation

/// The wiki outside a tab (PWA 2026-11-01: WikiPage.jsx, PersonalAnswers.jsx, DangerCheck.jsx). There is no
/// wiki TAB since 2026-11-03, so the answers open from the moment the question comes up and from the
/// Insights «سؤال داری؟» box. Every entry point is absent under decoy: the
/// gates below are the one place the screens ask. Twin of `WikiMoments.kt`. Golden: personal-golden.json.
public enum WikiMoments {
    private static func t(_ key: String, _ values: [String: Any?] = [:]) -> String { I18n.t(key, values) }

    // MARK: Entry gates (App.jsx wikiOpeners: every opener nil under decoy)

    /// Insights «سؤال داری؟» search box: the one way into the wiki that is not tied to a moment.
    public static func showsInsightsSearch(isDecoy: Bool) -> Bool { !isDecoy }
    /// The danger-sign check's openers (Insights link, warning cards, the three articles).
    public static func showsDangerCheck(isDecoy: Bool) -> Bool { !isDecoy }
    /// The «past your usual date» card on Calendar: never under decoy (her own lateness must not be on screen
    /// then), and only once the headline itself escalates — PersonalAnswers.jsx `lateCardOnCalendar`
    /// (2026-12-05): an unusually long cycle, or a confirmed date already passed. The article keeps the card.
    public static func showsLateCard(isDecoy: Bool, a: AnalyzeResult) -> Bool {
        !isDecoy && (a.unusuallyLongCycle || (!a.predictionPending && (a.daysToNext ?? 0) < 0))
    }
    /// The missed-pill article link in «پروفایل من», while a missed dose is active (`a.missedDoseActive`).
    public static func showsMissedPillLink(missedDoseActive: Bool, isDecoy: Bool) -> Bool { !isDecoy && missedDoseActive }

    // MARK: Answers from her own data

    /// PersonalAnswers.jsx `readsAsAdolescent`: her life stage says so, or the calendar-only first-years window is open.
    public static func readsAsAdolescent(_ a: AnalyzeResult?, lifeStage: String?, audience: WikiModel.Audience) -> Bool {
        (lifeStage.map { audience.adolescentLifeStages.contains($0) } ?? false) || (a?.developmentallyNormal ?? false)
    }

    /// What the answers from her own data read: the DISPLAY analysis and profile, so decoy is already applied.
    public struct Reader: Sendable {
        public var a: AnalyzeResult
        public var today: String
        public var lifeStage: String?
        public var audience: WikiModel.Audience
        public init(a: AnalyzeResult, today: String, lifeStage: String?, audience: WikiModel.Audience) {
            self.a = a; self.today = today; self.lifeStage = lifeStage; self.audience = audience
        }
    }

    /// LatenessNote: the facts paragraph, the next step, the link and the article it opens.
    public struct LateNote: Equatable, Sendable {
        public var paragraphs: [String]
        public var link: String
        public var article: String
    }

    /// Nil when LatenessNote renders nothing: the injectable's date does not apply, the engine's «no period
    /// for 3 months» note speaks instead, or the usual date has not passed.
    public static func lateNote(_ r: Reader) -> LateNote? {
        let a = r.a
        guard ForecastAndProfile.periodDateApplies(a), a.noPeriodNote == nil,
              let ctx = PersonalAnswers.latenessContext(a, today: r.today) else { return nil }
        let teen = readsAsAdolescent(a, lifeStage: r.lifeStage, audience: r.audience)
        let verdict: String
        switch ctx.verdict {
        case "withinUsual": verdict = t("personal.late.withinUsual", ["count": ctx.longestPast])
        case "beyondUsual": verdict = t("personal.late.beyondUsual")
        default: verdict = t("personal.late.tooFewCycles")
        }
        let facts = [t("personal.late.daysPast", ["count": ctx.daysPast]), verdict]
        return LateNote(
            paragraphs: [facts.joined(separator: " "), t(teen ? "personal.late.teenNote" : "personal.late.pregnancyStep")],
            link: t(teen ? "wikiMoment.late.pubertyLink" : "wikiMoment.late.pregnancyLink"),
            article: teen ? "puberty-menarche" : "pregnancy-tests")
    }

    /// OpkStartNote's two sentences; `formatDate` is format.js fmtDate in her calendar. Nil without enough cycles.
    public static func opkNote(_ r: Reader, formatDate: (String) -> String) -> [String]? {
        guard let opk = PersonalAnswers.opkStartDay(r.a) else { return nil }
        // A start date already behind her reads as "you missed it", so then only the cycle day is said.
        let first = opk.startDate >= r.today
            ? t("personal.opk.start", ["day": opk.startCycleDay, "date": formatDate(opk.startDate)])
            : t("personal.opk.startDay", ["day": opk.startCycleDay])
        let basis = opk.basis == "shortest" ? t("personal.opk.basisShortest")
            : t("personal.opk.basisUsual", ["offset": PersonalAnswers.opkDaysBeforePeriod])
        return [first, basis]
    }

    /// DrspPmsNote: (title, text).
    public static func drspNote(drspEnabled: Bool) -> (title: String, text: String) {
        drspEnabled ? (t("personal.drsp.titleOn"), t("personal.drsp.on")) : (t("personal.drsp.titleOff"), t("personal.drsp.off"))
    }

    /// What an opened article shows above its answers (PersonalAnswers.jsx `personalNotesFor`).
    public enum ArticleNote: Equatable, Sendable { case late, opk, drsp, check(String) }
    public static let articleNotes: [String: ArticleNote] = [
        "pregnancy-tests": .late,
        "conception": .opk,
        "pms-pmdd-science": .drsp,
        "pregnancy-bleeding-postpartum-cycle": .check("pregnancy"),
        "pregnancy-ended": .check("pregnancyEnded"),
        "bleeding-volume": .check("heavyBleeding"),
    ]

    // MARK: The danger-sign check (dangerCheck.js; the table is content/dangerCheck.json)

    public struct Sign: Decodable, Sendable { public var key: String; public var level: String; public var values: [String: Int]? }
    public struct Path: Decodable, Sendable { public var id: String; public var signs: [Sign] }
    public struct DangerTable: Decodable, Sendable {
        public var emergencyNumber: Int = 115
        /// Locales that see and dial `emergencyNumber` (Persian only: 115 is Iran's; pre-review G2).
        public var emergencyNumberLocales: [String] = ["fa"]
        public var levels: [String] = ["emergency", "today", "watch"]
        /// The Calendar warning cards' sign lists (pregnancy, afterBirth, pregnancyEnded), shared with the check.
        public var cards: [String: [String]] = [:]
        public var paths: [Path] = []
        public init() {}
        /// `emergencyNumberFor`: the number to show and dial, or nil (no number, no call button).
        public func numberFor(_ locale: String) -> Int? {
            emergencyNumberLocales.contains(I18n.baseLanguage(locale)) ? emergencyNumber : nil
        }
    }

    public static func parseDangerTable(_ data: Data?) -> DangerTable {
        guard let data, let t = try? JSONDecoder().decode(DangerTable.self, from: data) else { return DangerTable() }
        return t
    }

    public struct Outcome: Equatable, Sendable { public var level: String; public var anySign: Bool }

    /// `dangerOutcome`: the highest level ticked wins; unknown signs never lower anything.
    public static func outcome(_ table: DangerTable, path: String, ticked: [String]) -> Outcome {
        let levels = Dictionary((table.paths.first { $0.id == path }?.signs ?? []).map { ($0.key, $0.level) }, uniquingKeysWith: { a, _ in a })
        let found = ticked.compactMap { levels[$0] }
        return Outcome(level: table.levels.first { found.contains($0) } ?? "watch", anySign: !found.isEmpty)
    }

    /// DangerCheck.jsx `resultKind`: watch splits into "a sign worth a visit" and "nothing ticked".
    public static func resultKind(_ o: Outcome) -> String { o.level == "watch" ? (o.anySign ? "watchSign" : "none") : o.level }

    /// DangerCheck.jsx: «آزمایشی» on the chooser, the signs and the today/watch/none results, never above the
    /// emergency result ("experimental" there invites her to discount "go now").
    public static func showsBadge(_ result: Outcome?) -> Bool {
        guard let result else { return true }
        return resultKind(result) != "emergency"
    }
}
