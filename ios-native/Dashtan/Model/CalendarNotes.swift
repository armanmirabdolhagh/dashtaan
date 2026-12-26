import Foundation

/// The two phase-keyed blocks under the Calendar (content-core.js MICRO_INSIGHTS / microInsight and
/// SHARE_MESSAGES): which bundle keys each phase uses. The note's key is `phaseCardKey(a, today)` ("fertile" is a
/// card, not a phase), the share card's is `claimablePhase(a)`, as Calendar.jsx passes them; no phase, no block. Keys are written out so a missing one fails the key checks. Twin of `CalendarNotes.kt`.
public enum CalendarNotes {
    public struct PhaseNote: Equatable, Sendable { public let titleKey: String; public let lineKey: String }
    public struct Share: Equatable, Sendable { public let partnerKey: String; public let friendKey: String }

    private static let lines: [String: (title: String, lines: [String])] = [
        "menstrual": ("insight.micro.menstrual.title", ["insight.micro.menstrual.line1", "insight.micro.menstrual.line2", "insight.micro.menstrual.line3"]),
        "follicular": ("insight.micro.follicular.title", ["insight.micro.follicular.line1", "insight.micro.follicular.line2", "insight.micro.follicular.line3"]),
        "fertile": ("insight.micro.fertile.title", ["insight.micro.fertile.line1", "insight.micro.fertile.line2", "insight.micro.fertile.line3"]),
        "luteal": ("insight.micro.luteal.title", ["insight.micro.luteal.line1", "insight.micro.luteal.line2", "insight.micro.luteal.line3"]),
        "pms": ("insight.micro.pms.title", ["insight.micro.pms.line1", "insight.micro.pms.line2", "insight.micro.pms.line3"]),
    ]

    private static let shares: [String: Share] = [
        "menstrual": Share(partnerKey: "share.menstrual.partner", friendKey: "share.menstrual.friend"),
        "follicular": Share(partnerKey: "share.follicular.partner", friendKey: "share.follicular.friend"),
        "luteal": Share(partnerKey: "share.luteal.partner", friendKey: "share.luteal.friend"),
        "pms": Share(partnerKey: "share.pms.partner", friendKey: "share.pms.friend"),
    ]

    /// microInsight: the line rotates with the day of the month (Gregorian, as `new Date().getDate()`).
    public static func phaseNote(_ cardKey: String?, dayOfMonth: Int) -> PhaseNote? {
        guard let cardKey, let m = lines[cardKey] else { return nil }
        return PhaseNote(titleKey: m.title, lineKey: m.lines[dayOfMonth % m.lines.count])
    }

    public static func share(_ phase: String?) -> Share? { phase.flatMap { shares[$0] } }

    /// Calendar.jsx showUnconfirmedNote's dismissal: kept per cycle start, under this note id.
    public static let fertileNoteId = "fertileOpen"
}
