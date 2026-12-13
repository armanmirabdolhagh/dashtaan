import Testing
import Foundation
@testable import Dashtan

/// Her name in warm copy (NameCopy.swift, port of src/nameCopy.js; the PWA's vectors are
/// test/name-copy.test.js): the fallback rule, and the push body vs title vs hidden text.
/// Twin of `NameCopyTest.kt` (its background-plan vector reads the vault through
/// NativeBackgroundRefreshCoordinator, which needs the device frameworks; not twinned here).
extension DashtanTests {
@Suite("Name copy", .serialized)
struct NameCopyTests {
    private static func withBundles(_ locale: String = "fa", _ body: () throws -> Void) rethrows {
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        let prev = I18n.locale
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale(locale)
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prev) }
        try body()
    }

    @Test("shortName is the first word, by JS whitespace, capped at 20 code points")
    func shortName() {
        #expect(NameCopy.shortName(nil) == "")
        #expect(NameCopy.shortName("   ") == "")
        #expect(NameCopy.shortName("  مهرو  میرزایی ") == "مهرو")
        #expect(NameCopy.shortName("\u{A0}مهرو\u{2009}میرزایی") == "مهرو") // JS \s includes the Unicode spaces
        #expect(NameCopy.shortName(String(repeating: "ا", count: 40)).unicodeScalars.count == 20)
    }

    @Test("the named sentence with a name, the plain one without")
    func namedOrPlain() {
        Self.withBundles {
            let plain = I18n.t("ticTacToe.status.win")
            #expect(NameCopy.tName("ticTacToe.status.win.named", "ticTacToe.status.win", "") == plain)
            let named = NameCopy.tName("ticTacToe.status.win.named", "ticTacToe.status.win", "مهرو جان")
            #expect(named.contains("مهرو") && !named.contains("جان") && !named.contains("{name}"))
        }
        Self.withBundles("en") {
            #expect(NameCopy.tName("ticTacToe.status.win.named", "ticTacToe.status.win", "Sara") == "You won, Sara!")
        }
    }

    @Test("the greeting key has four day parts")
    func greetingKey() {
        #expect(NameCopy.greetingKey(5) == "calendar.greeting.morning")
        #expect(NameCopy.greetingKey(11) == "calendar.greeting.morning")
        #expect(NameCopy.greetingKey(12) == "calendar.greeting.afternoon")
        #expect(NameCopy.greetingKey(17) == "calendar.greeting.evening")
        #expect(NameCopy.greetingKey(21) == "calendar.greeting.night")
        #expect(NameCopy.greetingKey(4) == "calendar.greeting.night")
    }

    private func periodAlert(hideContent: Bool, name: String) throws -> NotificationsAndWidgets.NotificationPayload {
        var a = CycleEngine.analyze(days: [:])
        a.hasData = true; a.predictionsSuspended = false; a.predictionPending = false; a.daysToNext = 1; a.pmsDays = 5
        let eval = NotificationsAndWidgets.evaluateAllNotifications(NotificationsAndWidgets.NotificationEvaluationRequest(
            analysis: a,
            settings: NotificationsAndWidgets.NotificationSettings(period: true, doctorVisit: false, backupNudge: false,
                                                                   hideContent: hideContent, staleAppWarning: false, coOccurrence: false),
            todayIso: "2026-01-10", currentHour: 10, profileName: name))
        return try #require(eval.notifications.first { $0.id == "period_alert" })
    }

    @Test("a push body carries her name, the title never")
    func pushBody() throws {
        try Self.withBundles {
            let p = try periodAlert(hideContent: false, name: "مهرو")
            #expect(p.body.contains("مهرو"))
            #expect(!p.title.contains("مهرو"))
            #expect(try periodAlert(hideContent: false, name: "").body == I18n.t("notif.periodAlert.body.generic"))
        }
    }

    @Test("hidden content never carries her name")
    func hiddenContent() throws {
        try Self.withBundles {
            let p = try periodAlert(hideContent: true, name: "مهرو")
            for text in [p.title, p.body, p.publicTitle, p.publicBody] { #expect(!text.contains("مهرو"), "\(text)") }
        }
    }
}
}
