import Testing
import Foundation
@testable import Dashtan

/// The 14-day plan (NotificationPlan.swift): every entry is exactly what the background check would compute
/// on that day and hour from the same vault, and computing it never moves "today" for anyone else. Twin of
/// Android's `NotificationPlanTest.kt`.
extension DashtanTests {
@Suite("Notification plan", .serialized)
struct NotificationPlanTests {
    typealias VaultState = CoercionSafeStore.VaultState
    static let tehran: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "Asia/Tehran")!; return c }()

    private static func withBundles(_ body: () throws -> Void) rethrows {
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        let prev = I18n.locale
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prev); DateCore.setToday(nil) }
        try body()
    }

    /// Six regular cycles, the last starting 2026-10-20; the daily-log reminder on.
    static func state() -> VaultState {
        var s = VaultState()
        var start = "2026-06-02"
        for _ in 0..<6 {
            for d in 0..<5 { s.days[DateCore.addISO(start, d)] = DayEntry(flow: "medium", modifiedAt: 1) }
            start = DateCore.addISO(start, 28)
        }
        s.notifSettings = NotificationsAndWidgets.NotificationSettings(pms: true, dailyLog: true, hideContent: false)
        s.lastOpenedAtMillis = NotificationPlan.millisAt("2026-11-12", 9, tehran)
        return s
    }

    static func build(_ s: VaultState) -> NotificationPlan.Plan {
        var req = NotificationPlan.BuildRequest(state: s, fromDay: "2026-11-12", quotes: [])
        req.calendar = tehran
        return NotificationPlan.build(req)
    }

    @Test("every entry is what the live check would send that day and hour")
    func entriesMatchLiveCheck() {
        Self.withBundles {
            let s = Self.state()
            let plan = Self.build(s)
            let hours = NotificationPlan.hours(s.notifSettings)
            #expect(plan.entries.count == NotificationPlan.DAYS * hours.count)
            var cadence = s.notifCadence
            for day in Array(Set(plan.entries.map(\.date))).sorted() {
                DateCore.setToday(day)            // the live check's "today", as the background run would see it
                var fired: Set<String> = []
                for hour in hours {
                    let live = NotificationPlan.evaluate(s, today: day, hour: hour, nowMillis: NotificationPlan.millisAt(day, hour, Self.tehran),
                                                         fired: fired, quotes: [], cadence: cadence)
                    cadence = live.nextCadence
                    fired.formUnion(live.notifications.map(\.id))
                    let entry = plan.entries.first { $0.date == day && $0.hour == hour }
                    #expect(entry?.payloads == live.notifications, "\(day) \(hour)")
                    #expect(entry?.cadenceAfter == cadence, "\(day) \(hour)")
                }
            }
            let ids = Set(plan.entries.flatMap { $0.payloads.map(\.id) })
            #expect(ids.contains("daily_log"), "the plan must not be vacuous: \(ids)")
            // The backup nudge runs on the cadence, so it proves the cadence is carried from entry to entry; the
            // stale-app warning is PWA-only and must never be planned.
            #expect(ids.contains("backup_nudge") && !ids.contains("stale_app_warning"))
        }
    }

    @Test("computing the plan never moves today for anyone else")
    func todayStaysPut() {
        Self.withBundles {
            DateCore.setToday("2026-11-12")
            final class Seen: @unchecked Sendable { let lock = NSLock(); var days: Set<String> = [] }
            let seen = Seen()
            let done = DispatchSemaphore(value: 0)
            Thread {
                for _ in 0..<200 { let d = DateCore.todayISO(); seen.lock.withLock { _ = seen.days.insert(d) }; usleep(1000) }
                done.signal()
            }.start()
            _ = Self.build(Self.state())
            done.wait()
            #expect(DateCore.todayISO() == "2026-11-12")
            #expect(seen.days == ["2026-11-12"])
        }
    }

    @Test("due takes today's entries up to this hour")
    func due() {
        Self.withBundles {
            let plan = Self.build(Self.state())
            let hours = NotificationPlan.hours(Self.state().notifSettings)
            let (morning, evening) = (hours.first!, hours.last!)
            #expect(NotificationPlan.due(plan, today: "2026-11-13", hour: morning).map(\.hour) == [morning])
            #expect(NotificationPlan.due(plan, today: "2026-11-13", hour: 23).map(\.hour) == [morning, evening])
            #expect(NotificationPlan.due(plan, today: "2026-11-13", hour: morning - 1).isEmpty)
            #expect(NotificationPlan.due(plan, today: "2026-12-30", hour: 23).isEmpty, "past the plan, nothing")
        }
    }

    @Test("the plan survives its own encoding")
    func roundTrip() throws {
        try Self.withBundles {
            var plan = Self.build(Self.state())
            plan.firedCadence = NotificationsAndWidgets.NotifCadence(breastCheckKey: "k")
            let back = try #require(NotificationPlan.encode(plan).flatMap(NotificationPlan.decode))
            #expect(back == plan)
            var without = plan; without.firedCadence = nil
            #expect(back != without)
        }
    }
}
}
