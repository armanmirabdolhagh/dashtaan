import Foundation
import Testing
@testable import Dashtan

/// The bell's push against the PWA (bell-push-golden.json) and its wiring into the daily evaluation. Twin of BellPushTest.kt.
/// Nested in DashtanTests like the other suites: its shared helpers (InsightsModelGoldenTests, PersonalAnswersGoldenTests) live there.
extension DashtanTests {
@Suite("Bell push")
struct BellPushTests {
    private typealias Settings = NotificationsAndWidgets.NotificationSettings
    private static let today = "2026-03-10"
    private static let warning = FeedModel.Card(id: "noPeriodAsk", tone: "info", icon: "help", title: "a card's own words", text: "text")
    private static func card(_ o: [String: Any]) -> FeedModel.Card {
        FeedModel.Card(id: o["id"] as? String ?? "", tone: o["tone"] as? String ?? "", icon: "", title: o["title"] as? String ?? "", text: o["text"] as? String ?? "")
    }
    /// A calm mid-cycle analysis: nothing else in the daily evaluation has anything to say.
    private static func analysis() -> AnalyzeResult {
        AnalyzeResult(hasData: true, cycleLength: 28, periodLength: 5)
    }

    @Test("every step matches the PWA")
    func steps() throws {
        let golden = try InsightsModelGoldenTests.load("bell-push-golden.json")
        let runs = try #require(golden["runs"] as? [[String: Any]])
        for run in runs {
            var state: [String: BellPush.CardState] = [:]
            for s in try #require(run["steps"] as? [[String: Any]]) {
                let cards = (s["cards"] as? [[String: Any]] ?? []).map {
                    Self.card($0)
                }
                let read = (s["read"] as? [String: [String: Any]] ?? [:]).mapValues { NotificationsAndWidgets.NotifReadEntry(title: $0["title"] as? String ?? "") }
                let today = try #require(s["today"] as? String)
                let got = BellPush.step(state, .init(cards: cards, read: read), today: today)
                let want = (s["state"] as? [String: [String: Any]] ?? [:]).mapValues {
                    BellPush.CardState(since: $0["since"] as? String ?? "", last: $0["last"] as? String ?? "", read: $0["read"] as? Bool ?? false)
                }
                #expect(got.due.map(\.id) == s["due"] as? [String] && got.state == want, "\(run["name"] ?? "") @ \(today)")
                state = got.state
            }
        }
    }

    private static var allOff: Settings {
        var s = Settings()
        s.period = false; s.doctorVisit = false; s.backupNudge = false; s.coOccurrence = false
        return s
    }

    @Test("tips, cards with their own switch and a switched-off app are left out")
    func ownSwitches() throws {
        let golden = try InsightsModelGoldenTests.load("bell-push-golden.json")
        let cards = (golden["cards"] as? [[String: Any]] ?? []).map {
            Self.card($0)
        }
        for v in try #require(golden["announce"] as? [[String: Any]]) {
            let on = v["on"] as? [String] ?? []
            var s = Self.allOff
            s.period = on.contains("period")
            s.pms = on.contains("pms")
            s.ovulation = on.contains("ovulation")
            s.coOccurrence = on.contains("coOccurrence")
            var a = Self.analysis()
            a.phase = v["phase"] as? String
            a.developmentallyNormal = v["developmentallyNormal"] as? Bool ?? false
            #expect(BellPush.cardsToAnnounce(cards, a, s).map(\.id) == v["ids"] as? [String], "\(v)")
        }
    }

    private func evaluate(_ s: Settings, _ bell: BellPush.Bell?) -> NotificationsAndWidgets.FullNotificationEvaluationResult {
        NotificationsAndWidgets.evaluateAllNotifications(.init(analysis: Self.analysis(), settings: s, todayIso: Self.today, bell: bell))
    }

    @Test("the words match the PWA")
    func words() throws {
        let prevLocale = I18n.locale
        I18n.install { l in try? Data(contentsOf: PersonalAnswersGoldenTests.resources.appendingPathComponent("i18n/\(l).json")) }
        I18n.setLocale("fa")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        let golden = try InsightsModelGoldenTests.load("bell-push-golden.json")
        for v in try #require(golden["texts"] as? [[String: Any]]) {
            let text = BellPush.text((v["due"] as? [[String: Any]] ?? []).map(Self.card))
            #expect(text.title == v["title"] as? String && text.body == v["body"] as? String, "\(v)")
        }
    }

    @Test("the card's words are sent only when she shows content")
    func hideContent() throws {
        func ping(hide: Bool) throws -> NotificationsAndWidgets.NotificationPayload {
            var s = Settings()
            s.hideContent = hide
            return try #require(evaluate(s, .init(cards: [Self.warning], read: [:])).notifications.first { $0.id == "bell_cards" })
        }
        let shown = try ping(hide: false)
        #expect(shown.title == Self.warning.title && shown.body == Self.warning.text)
        #expect(!"\(try ping(hide: true))".contains(Self.warning.title))
    }

    @Test("switched off, or without a bell, nothing is sent")
    func silent() {
        #expect(!evaluate(Self.allOff, .init(cards: [Self.warning], read: [:])).notifications.contains { $0.id == "bell_cards" })
        #expect(!evaluate(Settings(), nil).notifications.contains { $0.id == "bell_cards" })
    }
}
}
