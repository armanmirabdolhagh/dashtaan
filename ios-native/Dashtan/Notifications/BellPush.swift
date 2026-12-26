import Foundation

/// The bell's cards, announced on the phone (src/bellPush.js, 2026-12-23, the maintainers; the reasons are there). One notification
/// a day at most, hidden by `hideContent` like every other: a card is announced the day it appears, then on days 3 and 7
/// while unread; a tip once, under the switch it belongs to. Twin of BellPush.kt. Golden: bell-push-golden.json.
public enum BellPush {
    private static let alertSendDays: Set<Int> = [0, 3, 7]
    private static let firstDayOnly: Set<Int> = [0]
    private static let rearmAfterDays = 7

    /// These return with every cycle in the same words, so a repeat tells her nothing new (the maintainers, 2026-12-24). They stay in the bell.
    private static let sendOnce: Set<String> = ["preventWarning", "predictionPending", "missingData", "lowAdherence",
                                                 "blood_color_period", "blood_color_spotting"]

    /// The only tips sent to a girl in her first years: one explains what she sees, one answers cramps she logged.
    private static let tipsForGirls: Set<String> = ["blood_color_period", "blood_color_spotting", "physical_friction"]

    /// These have a notification of their own.
    private static let hasOwnPush: Set<String> = ["periodAlert", "pmsAlert", "fertileAlert", "dailyLogAlert", "backupNudgeAlert",
                                                  "doctorVisit", "daily_quote", "breastCheck"]

    /// What the notification centre holds and what she has read there.
    public struct Bell: Sendable {
        public var cards: [FeedModel.Card]
        public var read: FeedModel.ReadMap
        public init(cards: [FeedModel.Card], read: FeedModel.ReadMap) { self.cards = cards; self.read = read }
    }

    public struct CardState: Codable, Equatable, Sendable {
        public var since: String
        public var last: String
        public var read: Bool
        public init(since: String, last: String, read: Bool) { self.since = since; self.last = last; self.read = read }
    }

    public struct Step: Equatable, Sendable {
        public var due: [FeedModel.Card]
        public var state: [String: CardState]
    }

    /// The switch a card follows, or nil when it has none; a tip without one is never sent. No PMS: that switch sends its own.
    private static func switchFor(_ c: FeedModel.Card, _ a: AnalyzeResult, _ s: NotificationsAndWidgets.NotificationSettings) -> Bool? {
        switch c.id {
        case "fertileUnconfirmed", "bbt_action": return s.ovulation
        case "blood_color_period", "blood_color_spotting": return s.period
        case "insomnia_nudge", "cognitive_load", "physical_friction": return s.coOccurrence
        case "phase":
            switch ForecastAndProfile.claimablePhase(a) {
            case "menstrual": return s.period
            case "follicular", "luteal": return s.ovulation
            default: return nil
            }
        default: return nil
        }
    }

    private static func isTip(_ c: FeedModel.Card) -> Bool { c.tone == "plain" }
    private static func sendDays(_ c: FeedModel.Card) -> Set<Int> { isTip(c) || sendOnce.contains(c.id) ? firstDayOnly : alertSendDays }

    /// With every reminder switch off she wants no notifications.
    public static func cardsToAnnounce(_ cards: [FeedModel.Card], _ a: AnalyzeResult,
                                       _ s: NotificationsAndWidgets.NotificationSettings) -> [FeedModel.Card] {
        guard s.anyReminderOn else { return [] }
        return cards.filter { !hasOwnPush.contains($0.id) && !(isTip($0) && a.developmentallyNormal && !tipsForGirls.contains($0.id)) && (switchFor($0, a, s) ?? !isTip($0)) }
    }

    /// A hash, not the title: this state sits beside a notification plan that opens without her PIN.
    private static func hashOf(_ text: String) -> String { String(NotificationsAndWidgets.seededDailyHash(text)) }

    /// A sendOnce card goes by its id alone, so a new language does not make it new.
    private static func cardHash(_ c: FeedModel.Card) -> String { hashOf(sendOnce.contains(c.id) ? c.id : "\(c.id)|\(c.title)") }
    private static let sendOnceHashes = Set(sendOnce.map(hashOf))

    private static func wasRead(_ c: FeedModel.Card, _ read: FeedModel.ReadMap, _ since: String) -> Bool {
        read.contains { key, e in
            String(key.dropFirst(11)) == c.id && e.title == c.title && DateCore.diff(String(key.prefix(10)), since) < rearmAfterDays
        }
    }

    public static func step(_ state: [String: CardState], _ bell: Bell, today: String) -> Step {
        var next = state.filter { sendOnceHashes.contains($0.key) || (0..<rearmAfterDays).contains(DateCore.diff($0.value.last, today)) }
        var due: [FeedModel.Card] = []
        for card in bell.cards {
            let hash = cardHash(card)
            let since = next[hash]?.since ?? today
            let isRead = next[hash]?.read == true || wasRead(card, bell.read, since)
            next[hash] = CardState(since: since, last: today, read: isRead)
            if sendDays(card).contains(DateCore.diff(since, today)) && !isRead { due.append(card) }
        }
        return Step(due: due, state: next)
    }

    /// One card in its own words; several as a list of their titles, in the bell's order.
    public static func text(_ due: [FeedModel.Card]) -> (title: String, body: String) {
        if due.count == 1, let card = due.first { return (card.title, card.text) }
        return (I18n.t("notif.hideContent.title"), due.map(\.title).joined(separator: "\n"))
    }
}
