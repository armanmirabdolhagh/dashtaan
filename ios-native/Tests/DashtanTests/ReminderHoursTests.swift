import Testing
import Foundation
@testable import Dashtan

/// Her notification hours (2026-10-29): test/reminder-hours.test.js's vectors, mirrored from
/// ReminderHoursTest.kt. The evaluation itself is also pinned case by case by NotifModelGoldenTests.
extension DashtanTests {
@Suite("Reminder hours", .serialized)
struct ReminderHoursTests {
    typealias S = NotificationsAndWidgets.NotificationSettings
    let base = S(period: true, dailyLog: true, doctorVisit: false, backupNudge: false, staleAppWarning: false, coOccurrence: false)

    func analysis() -> AnalyzeResult {
        var a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days: [:]))
        a.hasData = true; a.predictionsSuspended = false; a.predictionPending = false; a.daysToNext = 0; a.pmsDays = 5
        return a
    }

    func fired(_ hour: Int, _ s: S) -> [String] {
        NotificationsAndWidgets.evaluateAllNotifications(.init(analysis: analysis(), settings: s, todayIso: "2026-01-10", currentHour: hour))
            .notifications.map(\.id)
    }

    @Test("defaults, and values the pickers never offer read as the defaults")
    func defaults() {
        #expect(NotificationsAndWidgets.reminderHours(S()) == .init(from: 9, until: 22, dailyLog: 20))
        #expect(NotificationsAndWidgets.reminderHours(S(reminderFrom: 3, reminderUntil: 19, dailyLogHour: 30)) == .init(from: 9, until: 22, dailyLog: 20))
        #expect(NotificationsAndWidgets.reminderHours(S(reminderUntil: 20, dailyLogHour: 22)).dailyLog == 19)
    }

    @Test("nothing fires after the end unless there is no limit")
    func quiet() {
        #expect(fired(23, base).isEmpty)
        let open = fired(23, { var s = base; s.reminderUntil = 24; return s }())
        #expect(open.contains("period_today") && open.contains("daily_log"))
    }

    @Test("an earlier start and her daily-log hour")
    func herHours() {
        #expect(!fired(7, base).contains("period_today"))
        #expect(fired(7, { var s = base; s.reminderFrom = 7; return s }()).contains("period_today"))
        #expect(!fired(18, base).contains("daily_log"))
        #expect(fired(18, { var s = base; s.dailyLogHour = 18; return s }()).contains("daily_log"))
    }

    @Test("the quote keeps its old hours at the defaults")
    func quote() {
        let h = NotificationsAndWidgets.reminderHours(S())
        for i in 0..<400 {
            let seed = NotificationsAndWidgets.seededDailyHash("2026-\(i)")
            #expect(NotificationsAndWidgets.dailyQuoteHour(seed, h) == 9 + Int(seed % 12))
        }
    }

    @Test("the in-app daily-log card follows her hour")
    func feedCard() {
        func ids(_ s: S) -> [String] {
            FeedModel.cardsForToday(.init(a: analysis(), days: [:], today: "2026-01-10", visitDue: false, calSystem: "jalali",
                                          lastExportMillis: 0, nowMillis: 0, localHour: 18, localDayOfMonth: 10,
                                          hours: NotificationsAndWidgets.reminderHours(s))).map(\.id)
        }
        #expect(!ids(S()).contains("dailyLogAlert"))
        #expect(ids(S(dailyLogHour: 18)).contains("dailyLogAlert"))
    }

    @Test("the pickers write what they offer; the daily-log picker stays inside the window")
    func pickers() {
        #expect(NotifSettingsModel.withHour(S(), "reminderUntil", 24).reminderUntil == 24)
        #expect(NotifSettingsModel.dailyLogOptions(NotificationsAndWidgets.reminderHours(S(reminderUntil: 20))) == [17, 18, 19])
    }

    @Test("a vault saved before the hours existed still loads")
    func oldVault() throws {
        let old = try JSONDecoder().decode(S.self, from: Data(#"{"period":true,"dailyLog":true}"#.utf8))
        #expect(NotificationsAndWidgets.reminderHours(old) == .init(from: 9, until: 22, dailyLog: 20))
    }
}
}
