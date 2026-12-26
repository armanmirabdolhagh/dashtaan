import Foundation

/// The notifications of the next `DAYS` days, worked out while her data is open (iOS 2026-11-30; Android's
/// `NotificationPlan.kt`, 2026-11-12, a deliberate product decision). Once the PIN is the key to her data, the background
/// check cannot read it while the app is locked; it sends from this plan instead (PinVault.writePlan).
///
/// Each entry is exactly what the background check would compute at that day and hour from the vault as it is
/// now: the same `analyze()`, the same `evaluateAllNotifications`, the cadence carried from one entry to the
/// next. If the app is not opened for `DAYS` days, the plan runs out and nothing is sent until she opens it.
/// iOS runs the background check when it chooses (BGAppRefreshTask), so `due` sends every entry of today up to
/// the current hour; the dispatcher's once-a-day de-dupe drops repeats.
public enum NotificationPlan {
    public static let DAYS = 14

    public struct Entry: Codable, Equatable, Sendable {
        public var date: String
        public var hour: Int
        public var payloads: [NotificationsAndWidgets.NotificationPayload]
        public var cadenceAfter: NotificationsAndWidgets.NotifCadence
    }

    /// `firedCadence`: the cadence after the last entry sent, carried back into the vault at the next real unlock.
    public struct Plan: Codable, Equatable, Sendable {
        public var entries: [Entry] = []
        public var firedCadence: NotificationsAndWidgets.NotifCadence? = nil
        public init(entries: [Entry] = [], firedCadence: NotificationsAndWidgets.NotifCadence? = nil) {
            self.entries = entries; self.firedCadence = firedCadence
        }
    }

    public struct BuildRequest: Sendable {
        public var state: CoercionSafeStore.VaultState
        public var fromDay: String
        public var quotes: [String]
        public var calendar: Calendar = .current
        public init(state: CoercionSafeStore.VaultState, fromDay: String, quotes: [String]) {
            self.state = state; self.fromDay = fromDay; self.quotes = quotes
        }
    }

    /// The hours the background check is asked to run at: the start of her window and the daily-log hour.
    public static func hours(_ s: NotificationsAndWidgets.NotificationSettings) -> [Int] {
        let h = NotificationsAndWidgets.reminderHours(s)
        return Array(Set([h.from, h.dailyLog])).sorted()
    }

    /// The background check's evaluation for one day and hour (`performOfflineDailyRefresh`'s, without sending).
    public static func evaluate(_ state: CoercionSafeStore.VaultState, today: String, hour: Int, nowMillis: Int64,
                                fired: Set<String>, quotes: [String],
                                cadence: NotificationsAndWidgets.NotifCadence) -> NotificationsAndWidgets.FullNotificationEvaluationResult {
        let analysis = DateCore.withToday(today) { CycleEngine.analyze(CycleEngine.AnalyzeRequest(
            days: state.days, trackingGoal: state.trackingGoal, cycleStage: state.cycleStage,
            perimenopauseFlag: state.perimenopauseFlag, postpartum: state.postpartum, pregnantSince: state.pregnantSince,
            contraceptionState: state.contraceptionState, contraceptionEvents: state.contraceptionEvents,
            menarcheApprox: state.profile?.menarcheApprox, pregnancyHistory: state.pregnancyHistory, intents: state.profile?.intents)) }
        return NotificationsAndWidgets.evaluateAllNotifications(NotificationsAndWidgets.NotificationEvaluationRequest(
            analysis: analysis, days: state.days, settings: state.notifSettings, todayIso: today, currentHour: hour,
            nowMillis: nowMillis, alreadyFiredTodayIds: fired, doctorVisits: state.doctorVisits,
            lastExportMillis: state.lastExportMillis, breastChecks: state.breastChecks, quotes: quotes, cadence: cadence,
            profileName: DataTabModel.profileName(state.backupPassthroughJson),
            bell: bell(state, analysis, nowMillis: nowMillis, today: today, quotes: quotes)))
    }

    /// The notification centre as she would find it at that moment, for the bell's push.
    static func bell(_ state: CoercionSafeStore.VaultState, _ a: AnalyzeResult, nowMillis: Int64, today: String, quotes: [String]) -> BellPush.Bell {
        let cards = DateCore.withToday(today) {
            FeedModel.centreCards(a: a, days: state.days, vault: state, isDecoy: false,
                                  now: Date(timeIntervalSince1970: Double(nowMillis) / 1000), quotes: quotes)
        }
        return BellPush.Bell(cards: cards, read: state.notifRead)
    }

    public static func build(_ req: BuildRequest) -> Plan {
        precondition(DateCore.isValidIsoDate(req.fromDay), "bad day \(req.fromDay)")
        var cadence = req.state.notifCadence
        var entries: [Entry] = []
        for offset in 0..<DAYS {
            let day = DateCore.addISO(req.fromDay, offset)
            // "Today" moves on this thread only, for everything the check reads (Android's DateCore.withToday).
            DateCore.withToday(day) {
                var fired: Set<String> = []
                for hour in hours(req.state.notifSettings) {
                    let eval = evaluate(req.state, today: day, hour: hour, nowMillis: millisAt(day, hour, req.calendar),
                                        fired: fired, quotes: req.quotes, cadence: cadence)
                    cadence = eval.nextCadence
                    fired.formUnion(eval.notifications.map(\.id))
                    entries.append(Entry(date: day, hour: hour, payloads: eval.notifications, cadenceAfter: cadence))
                }
            }
        }
        return Plan(entries: entries)
    }

    /// What is due when a check runs: today's entries at or before this hour.
    public static func due(_ plan: Plan, today: String, hour: Int) -> [Entry] {
        plan.entries.filter { $0.date == today && $0.hour <= hour }
    }

    /// Five past `hour` on `day`, local.
    public static func millisAt(_ day: String, _ hour: Int, _ calendar: Calendar) -> Int64 {
        let p = day.split(separator: "-").compactMap { Int($0) }
        let date = calendar.date(from: DateComponents(year: p[0], month: p[1], day: p[2], hour: hour, minute: 5)) ?? Date()
        return Int64(date.timeIntervalSince1970 * 1000)
    }

    public static func encode(_ plan: Plan) -> JSONValue? {
        guard let data = try? JSONEncoder().encode(plan), let text = String(data: data, encoding: .utf8) else { return nil }
        return JSONValue.parse(text)
    }

    public static func decode(_ doc: JSONValue) -> Plan? {
        try? JSONDecoder().decode(Plan.self, from: Data(doc.encoded().utf8))
    }
}
