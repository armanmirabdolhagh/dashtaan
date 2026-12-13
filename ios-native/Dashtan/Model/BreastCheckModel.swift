import Foundation

/// The breast self-check page (tabs/BreastCheckPage.jsx + breastCheck/statusCopy.js + breastCheck.js
/// addBreastCheck). The schedule itself is BreastCheckTwinAndImporters'; this is what the page says and
/// writes. Twin of `BreastCheckModel.kt`.
///
/// Under decoy the page reads the DISPLAY archive (empty), a new record is still ADDED but never replaces
/// a same-day record she cannot see, and delete / followed-up are refused — App.jsx's rules.
public enum BreastCheckModel {
    public typealias Record = BreastCheckTwinAndImporters.BreastCheckRecord
    public typealias Schedule = BreastCheckTwinAndImporters.BreastCheckScheduleResult

    /// BreastCheckPage.jsx: how long a recent 'changed' record keeps the "next step" card up.
    public static let nextStepDays = 30

    public static let signLabelKeys: [String: String] = [
        "lump": "breastCheck.sign.lump", "armpit": "breastCheck.sign.armpit", "shape": "breastCheck.sign.shape",
        "skin": "breastCheck.sign.skin", "redness": "breastCheck.sign.redness", "nipple": "breastCheck.sign.nipple",
        "discharge": "breastCheck.sign.discharge", "pain": "breastCheck.sign.pain", "other": "breastCheck.sign.somethingElse",
    ]
    public static let sideLabelKeys: [String: String] = ["right": "breastCheck.side.right", "left": "breastCheck.side.left", "both": "breastCheck.side.both"]

    public struct Status: Equatable, Sendable { public let line: String; public var sub: String? = nil }

    private static func t(_ key: String, _ v: [String: Any?] = [:]) -> String { I18n.t(key, v) }

    /// statusCopy.js: the status card's two lines for a schedule.
    public static func statusCopy(_ s: Schedule, calSystem: String) -> Status {
        func date(_ iso: String?) -> String { iso.map { DateText.format($0, calSystem: calSystem) } ?? "" }
        let cycle = s.mode == "cycle"
        switch s.state {
        case "bleeding": return Status(line: t("breastCheck.status.bleeding"))
        case "upcoming": return Status(line: t(cycle ? "breastCheck.status.upcomingCycle" : "breastCheck.status.upcomingMonthly", ["date": date(s.windowStart)]))
        case "due": return Status(line: t("breastCheck.status.due"), sub: t("breastCheck.status.dueSub"))
        case "done": return Status(line: cycle ? t("breastCheck.status.doneCycle", ["date": date(s.lastCheck)])
            : t("breastCheck.status.doneMonthly", ["date": date(s.lastCheck), "next": date(s.nextDate)]))
        case "missed": return Status(line: cycle ? t("breastCheck.status.missedCycle") : t("breastCheck.status.missedMonthly", ["next": date(s.nextDate)]))
        default: return Status(line: t("breastCheck.status.anytime"))
        }
    }

    /// The adolescent framing replaces the schedule's words (and the reminder) entirely.
    public static func adolescentStatus() -> Status { Status(line: t("breastCheck.status.adolescent")) }

    public struct Entry: Equatable, Sendable {
        public var result: String
        public var side: String? = nil
        public var signs: [String] = []
        public var note: String = ""
    }

    /// A 'changed' record needs at least one sign (ChangeForm's needSign).
    public static func canSave(_ e: Entry) -> Bool { e.result == "usual" || !e.signs.isEmpty }

    public struct AddRequest: Sendable { public let entry: Entry; public let today: String; public let replaceSameDay: Bool; public let id: String; public let now: Int64 }

    /// addBreastCheck: one record per day — a second tap replaces the first, except under decoy.
    public static func added(_ records: [Record], _ req: AddRequest) -> [Record] {
        precondition(canSave(req.entry), "a changed record needs at least one sign")
        let record = Record(id: req.id, date: req.today, result: req.entry.result, signs: req.entry.signs, side: req.entry.side,
                            note: req.entry.note, createdAt: req.now)
        let kept = req.replaceSameDay ? records.filter { $0.date != req.today } : records
        return BreastCheckTwinAndImporters.sanitizeBreastChecks(kept + [record])
    }

    private static func latest(_ records: [Record]) -> Record? {
        var best: Record? = nil
        for r in records where best == nil || r.date > best!.date || (r.date == best!.date && r.createdAt > best!.createdAt) { best = r }
        return best
    }

    /// The "next step" card: the LATEST record, if it is a recent 'changed' one she has not raised with a doctor yet.
    public static func nextStepRecord(_ records: [Record], today: String) -> Record? {
        guard let l = latest(records), l.result == "changed", !l.followedUp, DateCore.diff(l.date, today) <= nextStepDays else { return nil }
        return l
    }

    /// HistoryList: newest date first; on one day, the later record first.
    public static func history(_ records: [Record]) -> [Record] {
        records.sorted { $0.date != $1.date ? $0.date > $1.date : $0.createdAt > $1.createdAt }
    }

    // MARK: The guide (breastGuide.<locale>.js, generated to Resources/content/breastGuide.<l>.json)

    public struct Titled: Decodable, Sendable { public let title: String; public let text: String }
    public struct When: Decodable, Sendable { public let title: String; public let cycle: String; public let noCycle: String }
    public struct Points: Decodable, Sendable { public let title: String; public let points: [String]; public let rule: String?; public let note: String?; public let wait: String? }
    public struct Guide: Decodable, Sendable {
        public let title: String
        public let intro: String
        public let when: When
        public let steps: [Titled]
        public let shower: String
        public let normal: Points
        public let doctor: Points
        public let screening: Titled
        public let pregnancy: Titled
        public let adolescent: Titled
        /// BREAST_GUIDE.figures: each illustration's caption, by name (poses, coverage, pressure).
        public let figures: [String: String]?
    }

    /// BreastCheckPage.jsx Guide's `figures`: which illustrations sit under which step (by index).
    static let stepFigures: [[String]] = [["poses"], ["coverage", "pressure"]]
    public static func figuresForStep(_ i: Int) -> [String] { stepFigures.indices.contains(i) ? stepFigures[i] : [] }

    /// The PWA's drawing of `name` in her language and theme, as scripts/native-breastcheck-illustrations.mjs
    /// writes it into Resources/breastcheck (no extension: the caller asks the bundle for "webp").
    public static func illustrationName(_ name: String, locale: String, dark: Bool) -> String {
        "\(name)-\(I18n.baseLanguage(locale))-\(dark ? "dark" : "light")"
    }

    public static func parseGuide(_ data: Data) -> Guide? { try? JSONDecoder().decode(Guide.self, from: data) }

    /// The guide in her language, falling back to the Persian one as t() falls back to Persian.
    public static func guide(for locale: String) -> Guide? {
        (WikiModel.shippedData("breastGuide.\(I18n.baseLanguage(locale))") ?? WikiModel.shippedData("breastGuide.fa")).flatMap(parseGuide)
    }
}
