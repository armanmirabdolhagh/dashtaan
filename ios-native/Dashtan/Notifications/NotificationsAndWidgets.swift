import Foundation

/**
 * Pure Swift 6 port of `src/notifications.js`, `src/nativeNotifications.js`, `src/feed.js`,
 * `src/narengi.js`, `src/androidWidget.js`, and `NotificationsAndWidgets.kt`.
 *
 * Verified against the exact JS and Kotlin source files:
 * - `src/nativeNotifications.js`:
 *   - `nativeIdFor(id)` computes the 32-bit signed integer hash `abs(h) % 2147483647` so every
 *     notification ID maps deterministically to a stable integer ID.
 * - `src/notifications.js`:
 *   - `wrap()` swaps in discreet copy when `hideContent = true` (default).
 *   - `personalizedPhaseSymptom(a, minCycles = 3)` requires `!a.developmentallyNormal`,
 *     `p.pattern == "premenstrual"`, `p.cycles >= 3`, and `PHASE_SYMPTOM_COPY[p.id] != nil`.
 *   - The pushes `notifEngine.check()` sends (all but the PWA-only stale-app warning), in its order, with its gates and its words
 *     (every title and body through `I18n.t` with notifications.js's own keys). Held push-for-push to
 *     the real check() by `NotifModelGoldenTests` (test/fixtures/native-parity/notif-golden.json).
 *   - `coOccurrenceAlertStep`, `backupNudgeStep`, `habitNudgeStep`, and `breastCheckAlertStep`.
 * - `src/narengi.js`:
 *   - 10 states (`nudge`, `morning`, `evening`, `logged`, `bright`, `comfort`, `firstDay`, `rest`, `night`, `welcomeBack`).
 *   - Under decoy mode (`decoy = true`), Narengi stays visible (hiding the mascot would be a tell),
 *     and `computeNarengiVariant` never picks the last `NARENGI_DECOY_HIDDEN` looks of a state.
 *   - State, variant, look, occasion, the tap steps and the log reaction are held to the real narengi.js by
 *     `NarengiGoldenTests` (test/fixtures/native-parity/narengi-golden.json). The motion that plays them is
 *     UI/NarengiMascot.swift (2026-12-04).
 * - `src/androidWidget.js`:
 *   - `buildWidgetSnapshot` / `buildAndSaveWidgetSnapshot`: defaults to `detail = false`
 *     with empty `line1` and `line2` when `!widgetDetail || isDecoy || !a.hasData || a.predictionsSuspended`.
 *   - `selectApplicablePendingLogs`: enforces the 3 widget quick-log guards (`!isDecoy`,
 *     never overwrite an existing day, and `age in 0...MAX_PENDING_AGE_DAYS` where `MAX_PENDING_AGE_DAYS = 3`).
 */
public protocol NotificationGatewayProtocol: AnyObject, Sendable {
    func isPermissionGranted() -> Bool
    func hasFiredOnDate(id: String, dateIso: String) -> Bool
    func deliver(payload: NotificationsAndWidgets.NotificationPayload, dateIso: String) -> NotificationsAndWidgets.NotificationDispatchOutcome
    func cancelAll()
}

public enum NotificationsAndWidgets: Sendable {

    // MARK: - 1. Notification Engine (`src/notifications.js` & `src/nativeNotifications.js`)

    public static let PHASE_SYMPTOM_MIN_CYCLES: Int = 3
    public static let CO_OCCURRENCE_SEND_DAYS: [Int] = [0, 3, 7]
    public static let BACKUP_NUDGE_SEND_DAYS: [Int] = [0, 3, 7]
    public static let BACKUP_NUDGE_REPEAT_EVERY_DAYS: Int = 7
    public static let HABIT_NUDGE_SEND_DAYS: [Int] = [0, 5, 10]
    public static let BREAST_CHECK_ALERT_HOURS: (Int, Int) = (9, 21)

    // Her hours (notifications.js reminderHours, 2026-10-29): what the pickers offer; anything else
    // stored reads as the default. 24 is reminderUntil's "no limit".
    public static let REMINDER_FROM_OPTIONS = [6, 7, 8, 9, 10, 11, 12]
    public static let REMINDER_UNTIL_OPTIONS = [20, 21, 22, 23, 24]
    public static let DAILY_LOG_HOUR_OPTIONS = [17, 18, 19, 20, 21, 22, 23]

    /// Nothing fires outside [from, until); the daily-log reminder waits for `dailyLog`.
    public struct ReminderHours: Equatable, Sendable { public let from: Int; public let until: Int; public let dailyLog: Int }

    /// notifications.js reminderHours: dailyLog is pulled inside the window so her own end time cannot silence it.
    public static func reminderHours(_ s: NotificationSettings) -> ReminderHours {
        func pick(_ value: Int, _ options: [Int], _ fallback: Int) -> Int { options.contains(value) ? value : fallback }
        let from = pick(s.reminderFrom, REMINDER_FROM_OPTIONS, 9)
        let until = pick(s.reminderUntil, REMINDER_UNTIL_OPTIONS, 22)
        return ReminderHours(from: from, until: until, dailyLog: min(pick(s.dailyLogHour, DAILY_LOG_HOUR_OPTIONS, 20), until - 1))
    }

    /// notifications.js dailyQuoteHour: 09:00–20:00 at the defaults, never at or after `until`.
    public static func dailyQuoteHour(_ seed: Int64, _ h: ReminderHours) -> Int {
        h.from + Int(seed % Int64(max(1, min(12, h.until - h.from))))
    }

    /// notifications.js formatReminderHour: «۲۰:۰۰» in her digits; 24 reads as 00:00.
    public static func formatReminderHour(_ hour: Int) -> String {
        LocaleDigits.toLocaleDigits(String(format: "%02d:00", hour % 24))
    }

    /// notifications.js PHASE_SYMPTOM_COPY: the symptom's label key and its self-care tip key.
    public struct SymptomCopy: Equatable, Sendable {
        public let labelKey: String
        public let tipKey: String
    }

    public static let PHASE_SYMPTOM_COPY: [String: SymptomCopy] = Dictionary(uniqueKeysWithValues: [
        "cramps", "bloating", "fatigue", "headache", "backache", "nausea", "breast_tender", "dyschezia",
        "dysuria", "mood_swings", "irritability", "anxiety", "depression", "food_craving", "insomnia", "acne",
    ].map { ($0, SymptomCopy(labelKey: "symptom.label.\($0)", tipKey: "symptom.tip.\($0)")) })

    /// notifSettings, with App.jsx's defaults (a toggle a user never touched gets the PWA's value).
    /// pushRelay and widgetDetail are not here: the relay does not exist natively and the widget
    /// choice is VaultState.widgetDetail. Decoding fills any missing toggle with its default.
    public struct NotificationSettings: Codable, Equatable, Sendable {
        public var period = true
        public var pms = false
        public var ovulation = false
        public var dailyLog = false
        public var doctorVisit = true
        public var dailyQuote = false
        public var backupNudge = true
        public var hideContent = true
        /// Not on iOS: its message says the phone deletes an unopened app's data, which
        /// browsers do to a web app and iOS does not do to an installed one (offloading keeps documents and
        /// data). Kept in the settings only so a PWA backup round-trips.
        public var staleAppWarning = true
        public var coOccurrence = true
        public var habitNudge = false
        public var breastCheck = false
        public var breastCheckSince: String? = nil
        // Her hours (2026-10-29); read through reminderHours(), never directly.
        public var reminderFrom = 9
        public var reminderUntil = 22
        public var dailyLogHour = 20

        /// False when every reminder switch she sees is off: she wants no notifications.
        public var anyReminderOn: Bool {
            period || pms || ovulation || dailyLog || doctorVisit || dailyQuote || backupNudge || coOccurrence || habitNudge || breastCheck
        }

        public init(
            period: Bool = true, pms: Bool = false, ovulation: Bool = false, dailyLog: Bool = false,
            doctorVisit: Bool = true, dailyQuote: Bool = false, backupNudge: Bool = true, hideContent: Bool = true,
            staleAppWarning: Bool = true, coOccurrence: Bool = true, habitNudge: Bool = false,
            breastCheck: Bool = false, breastCheckSince: String? = nil,
            reminderFrom: Int = 9, reminderUntil: Int = 22, dailyLogHour: Int = 20
        ) {
            self.period = period; self.pms = pms; self.ovulation = ovulation; self.dailyLog = dailyLog
            self.doctorVisit = doctorVisit; self.dailyQuote = dailyQuote; self.backupNudge = backupNudge
            self.hideContent = hideContent; self.staleAppWarning = staleAppWarning; self.coOccurrence = coOccurrence
            self.habitNudge = habitNudge; self.breastCheck = breastCheck; self.breastCheckSince = breastCheckSince
            self.reminderFrom = reminderFrom; self.reminderUntil = reminderUntil; self.dailyLogHour = dailyLogHour
        }

        public init(from decoder: Decoder) throws {
            let c = try decoder.container(keyedBy: CodingKeys.self)
            let d = NotificationSettings()
            func b(_ k: CodingKeys, _ def: Bool) throws -> Bool { try c.decodeIfPresent(Bool.self, forKey: k) ?? def }
            self.init(
                period: try b(.period, d.period), pms: try b(.pms, d.pms), ovulation: try b(.ovulation, d.ovulation),
                dailyLog: try b(.dailyLog, d.dailyLog), doctorVisit: try b(.doctorVisit, d.doctorVisit),
                dailyQuote: try b(.dailyQuote, d.dailyQuote), backupNudge: try b(.backupNudge, d.backupNudge),
                hideContent: try b(.hideContent, d.hideContent), staleAppWarning: try b(.staleAppWarning, d.staleAppWarning),
                coOccurrence: try b(.coOccurrence, d.coOccurrence), habitNudge: try b(.habitNudge, d.habitNudge),
                breastCheck: try b(.breastCheck, d.breastCheck),
                breastCheckSince: try c.decodeIfPresent(String.self, forKey: .breastCheckSince),
                reminderFrom: try c.decodeIfPresent(Int.self, forKey: .reminderFrom) ?? d.reminderFrom,
                reminderUntil: try c.decodeIfPresent(Int.self, forKey: .reminderUntil) ?? d.reminderUntil,
                dailyLogHour: try c.decodeIfPresent(Int.self, forKey: .dailyLogHour) ?? d.dailyLogHour)
        }
    }

    public struct NotificationPayload: Codable, Equatable, Sendable {
        public let id: String
        public let nativeId: Int
        public let channelId: String
        public let title: String
        public let body: String
        /// What a locked screen may show: always the discreet wording.
        public let publicTitle: String
        public let publicBody: String
        public let isDiscreet: Bool

        public init(
            id: String,
            nativeId: Int,
            channelId: String,
            title: String,
            body: String,
            publicTitle: String = I18n.t("notif.hideContent.title"),
            publicBody: String = I18n.t("notif.hideContent.body"),
            isDiscreet: Bool
        ) {
            self.id = id
            self.nativeId = nativeId
            self.channelId = channelId
            self.title = title
            self.body = body
            self.publicTitle = publicTitle
            self.publicBody = publicBody
            self.isDiscreet = isDiscreet
        }
    }

    /// The bookkeeping notifications.js keeps under its own store keys (coOccurrenceAlert,
    /// backupNudgeAlert, habitNudgeAlert, breastCheckAlert). Persisted in the vault so each push's
    /// cadence survives between background runs; a wipe resets it, as store.clear() does.
    public struct NotifCadence: Codable, Equatable, Sendable {
        public var coOccurrence: CoOccurrenceAlertState? = nil
        public var backupNudge: NudgeAlertState? = nil
        public var habitNudge: NudgeAlertState? = nil
        public var breastCheckKey: String? = nil
        /// BellPush's state; optional so a vault saved before 2026-12-23 still decodes.
        public var bellCards: [String: BellPush.CardState]? = nil
        public init(coOccurrence: CoOccurrenceAlertState? = nil, backupNudge: NudgeAlertState? = nil,
                    habitNudge: NudgeAlertState? = nil, breastCheckKey: String? = nil,
                    bellCards: [String: BellPush.CardState]? = nil) {
            self.coOccurrence = coOccurrence; self.backupNudge = backupNudge
            self.habitNudge = habitNudge; self.breastCheckKey = breastCheckKey; self.bellCards = bellCards
        }
    }

    public struct CoOccurrenceAlertState: Codable, Equatable, Sendable {
        public var key: String
        public var firstSeen: String
        public var acked: Bool

        public init(key: String, firstSeen: String, acked: Bool = false) {
            self.key = key
            self.firstSeen = firstSeen
            self.acked = acked
        }
    }

    public struct CoOccurrenceStepResult: Equatable, Sendable {
        public let fire: Bool
        public let write: Bool
        public let state: CoOccurrenceAlertState

        public init(fire: Bool, write: Bool, state: CoOccurrenceAlertState) {
            self.fire = fire
            self.write = write
            self.state = state
        }
    }

    public struct NudgeAlertState: Codable, Equatable, Sendable {
        public var keyOrId: String
        public var firstSeen: String

        public init(keyOrId: String, firstSeen: String) {
            self.keyOrId = keyOrId
            self.firstSeen = firstSeen
        }
    }

    public struct NudgeStepResult: Equatable, Sendable {
        public let fire: Bool
        public let write: Bool
        public let state: NudgeAlertState

        public init(fire: Bool, write: Bool, state: NudgeAlertState) {
            self.fire = fire
            self.write = write
            self.state = state
        }
    }

    public struct PersonalizedSymptomMatch: Equatable, Sendable {
        public let id: String
        public let cycles: Int

        public init(id: String, cycles: Int) {
            self.id = id
            self.cycles = cycles
        }
    }

    public static func nativeIdFor(_ id: String?) -> Int {
        let s = id ?? ""
        var h: Int32 = 0
        for unit in s.utf16 {
            h = h &* 31 &+ Int32(bitPattern: UInt32(unit))
        }
        let absH: Int32 = (h == Int32.min) ? 0 : abs(h)
        return Int(absH % 2147483647)
    }

    public static func seededDailyHash(_ seedStr: String) -> Int64 {
        DateCore.computeSeededHash32(seedStr)
    }

    public static func channelForNotificationId(_ id: String, hideContent: Bool) -> String {
        if hideContent { return "dashtan_discreet_reminders" }
        switch id {
        case "period_alert", "period_today", "pms_alert", "ovulation_alert", "breast_check":
            return "dashtan_cycle_alerts"
        case "co_occurrence", "doctor_visit", "backup_nudge", "habit_nudge":
            return "dashtan_clinical_nudges"
        default:
            return "dashtan_discreet_reminders"
        }
    }

    public static func wrap(
        id: String,
        title: String,
        body: String,
        hideContent: Bool = true
    ) -> NotificationPayload {
        let channelId = channelForNotificationId(id, hideContent: hideContent)
        let nId = nativeIdFor(id)
        if hideContent {
            return NotificationPayload(
                id: id,
                nativeId: nId,
                channelId: channelId,
                title: I18n.t("notif.hideContent.title"),
                body: I18n.t("notif.hideContent.body"),
                isDiscreet: true
            )
        } else {
            return NotificationPayload(
                id: id,
                nativeId: nId,
                channelId: channelId,
                title: title,
                body: body,
                isDiscreet: false
            )
        }
    }

    public static func coOccurrenceAlertStep(
        _ state: CoOccurrenceAlertState?,
        _ coOccurrence: ClinicalCoOccurrence,
        _ todayIso: String
    ) -> CoOccurrenceStepResult {
        let key = coOccurrence.axes.joined(separator: "+")
        guard let state = state, state.key == key else {
            return CoOccurrenceStepResult(
                fire: true,
                write: true,
                state: CoOccurrenceAlertState(key: key, firstSeen: todayIso, acked: false)
            )
        }
        if state.acked {
            return CoOccurrenceStepResult(fire: false, write: false, state: state)
        }
        let age = DateCore.diff(state.firstSeen, todayIso)
        if age < 0 {
            var updated = state
            updated.firstSeen = todayIso
            return CoOccurrenceStepResult(fire: false, write: true, state: updated)
        }
        return CoOccurrenceStepResult(
            fire: CO_OCCURRENCE_SEND_DAYS.contains(age),
            write: false,
            state: state
        )
    }

    public static func coOccurrenceAlertStep(firstSeenISO: String?, today: String) -> Int? {
        guard let firstSeenISO = firstSeenISO else { return nil }
        let elapsed = DateCore.diff(firstSeenISO, today)
        return CO_OCCURRENCE_SEND_DAYS.firstIndex(of: elapsed)
    }

    public static func backupNudgeStep(
        _ state: NudgeAlertState?,
        _ lastExport: Int64?,
        _ todayIso: String
    ) -> NudgeStepResult {
        let key = lastExport.map(String.init) ?? "never"
        guard let state = state, state.keyOrId == key else {
            return NudgeStepResult(fire: true, write: true, state: NudgeAlertState(keyOrId: key, firstSeen: todayIso))
        }
        let age = DateCore.diff(state.firstSeen, todayIso)
        if age < 0 {
            var updated = state
            updated.firstSeen = todayIso
            return NudgeStepResult(fire: false, write: true, state: updated)
        }
        let lastBurstDay = BACKUP_NUDGE_SEND_DAYS.last ?? 7
        let fire = BACKUP_NUDGE_SEND_DAYS.contains(age) ||
            (age > lastBurstDay && (age - lastBurstDay) % BACKUP_NUDGE_REPEAT_EVERY_DAYS == 0)
        return NudgeStepResult(fire: fire, write: false, state: state)
    }

    public static func habitNudgeStep(
        _ state: NudgeAlertState?,
        _ candidateId: String,
        _ todayIso: String
    ) -> NudgeStepResult {
        guard let state = state, state.keyOrId == candidateId else {
            return NudgeStepResult(fire: true, write: true, state: NudgeAlertState(keyOrId: candidateId, firstSeen: todayIso))
        }
        let age = DateCore.diff(state.firstSeen, todayIso)
        if age < 0 {
            var updated = state
            updated.firstSeen = todayIso
            return NudgeStepResult(fire: false, write: true, state: updated)
        }
        return NudgeStepResult(
            fire: HABIT_NUDGE_SEND_DAYS.contains(age),
            write: false,
            state: state
        )
    }

    /// notifications.js `namablePmsPatterns`: the premenstrual patterns strong enough to name to her,
    /// strongest first (engine order). ONE gate for every place that names them, so the adolescent
    /// suppression cannot be missed by a new consumer: the push, the in-app feed line and the PMS
    /// phase explanation in Insights all come through here.
    public static func namablePmsPatterns(_ a: AnalyzeResult?, minCycles: Int) -> [SymptomPattern] {
        guard let a = a, !a.developmentallyNormal else { return [] }
        return a.symptomPatterns.filter { $0.pattern == "premenstrual" && $0.cycles >= minCycles }
    }

    public static func personalizedPhaseSymptomMatch(
        _ a: AnalyzeResult?,
        minCycles: Int = PHASE_SYMPTOM_MIN_CYCLES
    ) -> PersonalizedSymptomMatch? {
        guard let match = namablePmsPatterns(a, minCycles: minCycles).first(where: { PHASE_SYMPTOM_COPY[$0.id] != nil }) else {
            return nil
        }
        return PersonalizedSymptomMatch(id: match.id, cycles: match.cycles)
    }

    /// notifications.js USUAL_PMS_SYMPTOMS_MAX: how many of her usual PMS symptoms the explanation names.
    public static let USUAL_PMS_SYMPTOMS_MAX = 3

    /// notifications.js `usualPmsSymptomIds`: her usual premenstrual symptoms for the PMS phase
    /// explanation in Insights (2026-11-24, placement decision: the explanation she opens herself,
    /// never a push). Same bar as the push, but not limited to PHASE_SYMPTOM_COPY's ids: it names
    /// symptoms, it does not attach a tip to them.
    public static func usualPmsSymptomIds(_ a: AnalyzeResult?) -> [String] {
        namablePmsPatterns(a, minCycles: PHASE_SYMPTOM_MIN_CYCLES).prefix(USUAL_PMS_SYMPTOMS_MAX).map(\.id)
    }

    public static func personalizedPhaseSymptom(
        _ a: AnalyzeResult,
        minCycles: Int = PHASE_SYMPTOM_MIN_CYCLES
    ) -> String? {
        personalizedPhaseSymptomMatch(a, minCycles: minCycles)?.id
    }

    /// notifications.js phaseAlertCopy: personalized when the data supports it, the generic body otherwise.
    public static func phaseAlertCopy(titleKey: String, genericBodyKey: String, personalizedBodyKey: String, a: AnalyzeResult) -> (String, String) {
        guard let match = personalizedPhaseSymptomMatch(a), let copy = PHASE_SYMPTOM_COPY[match.id] else {
            return (I18n.t(titleKey), I18n.t(genericBodyKey))
        }
        return (I18n.t(titleKey), I18n.t(personalizedBodyKey, ["symptom": I18n.t(copy.labelKey), "tip": I18n.t(copy.tipKey)]))
    }

    public struct FullNotificationEvaluationResult: Equatable, Sendable {
        public let notifications: [NotificationPayload]
        public let nextCadence: NotifCadence

        public init(notifications: [NotificationPayload], nextCadence: NotifCadence) {
            self.notifications = notifications
            self.nextCadence = nextCadence
        }
    }

    public enum NotificationDispatchOutcome: Equatable, Sendable {
        case posted(nativeId: Int)
        case skippedAlreadyFired
        case permissionDenied
        case securityBlocked(reason: String)
    }

    public typealias NotificationGateway = NotificationGatewayProtocol

    public final class InMemoryNotificationGateway: NotificationGatewayProtocol, @unchecked Sendable {
        public var permissionGranted: Bool
        private var firedByDate: [String: Set<String>] = [:]
        private var activeNotifications: [NotificationPayload] = []
        private let lock = NSLock()

        public init(permissionGranted: Bool = true) {
            self.permissionGranted = permissionGranted
        }

        public var deliveredPayloads: [NotificationPayload] {
            lock.withLock { activeNotifications }
        }

        public func isPermissionGranted() -> Bool {
            lock.withLock { permissionGranted }
        }

        public func hasFiredOnDate(id: String, dateIso: String) -> Bool {
            lock.withLock { firedByDate[dateIso]?.contains(id) == true }
        }

        public func deliver(payload: NotificationPayload, dateIso: String) -> NotificationDispatchOutcome {
            lock.withLock {
                if !permissionGranted { return .permissionDenied }
                var set = firedByDate[dateIso] ?? []
                if !set.insert(payload.id).inserted {
                    return .skippedAlreadyFired
                }
                firedByDate[dateIso] = set
                activeNotifications.removeAll { $0.nativeId == payload.nativeId }
                activeNotifications.append(payload)
                return .posted(nativeId: payload.nativeId)
            }
        }

        public func cancelAll() {
            lock.withLock {
                activeNotifications.removeAll()
                firedByDate.removeAll()
            }
        }
    }

    /// Everything `notifEngine.check()` reads, passed in rather than read from a clock or a store.
    /// `habitTitleKey` is the daily-actions catalog's title key for `habitNudgeCandidateId` (nil when the
    /// id is not in the catalog, which suppresses the push as check() does). `quotes` is the locale's
    /// daily-quote pool; empty turns the daily quote off, as sw.js does when it cannot load it.
    public struct NotificationEvaluationRequest: Sendable {
        public var analysis: AnalyzeResult
        public var days: [String: DayEntry] = [:]
        public var settings = NotificationSettings()
        public var todayIso: String
        public var currentHour = 10
        public var nowMillis = Int64(Date().timeIntervalSince1970 * 1000)
        public var isDecoy = false
        public var alreadyFiredTodayIds: Set<String> = []
        public var doctorVisits: [String] = []
        public var lastExportMillis: Int64? = nil
        public var habitNudgeCandidateId: String? = nil
        public var habitTitleKey: String? = nil
        public var twinGraceModeActive = false
        public var breastChecks: [BreastCheckTwinAndImporters.BreastCheckRecord] = []
        public var quotes: [String] = []
        public var cadence = NotifCadence()
        /// Her Data-tab name; only push BODIES carry it (src/nameCopy.js), and the hidden text never does.
        public var profileName = ""
        /// The notification centre as she would find it (BellPush); nil sends nothing for it.
        public var bell: BellPush.Bell? = nil

        public init(
            analysis: AnalyzeResult, days: [String: DayEntry] = [:], settings: NotificationSettings = NotificationSettings(),
            todayIso: String, currentHour: Int = 10, nowMillis: Int64 = Int64(Date().timeIntervalSince1970 * 1000),
            isDecoy: Bool = false, alreadyFiredTodayIds: Set<String> = [], doctorVisits: [String] = [],
            lastExportMillis: Int64? = nil, habitNudgeCandidateId: String? = nil,
            habitTitleKey: String? = nil, twinGraceModeActive: Bool = false,
            breastChecks: [BreastCheckTwinAndImporters.BreastCheckRecord] = [], quotes: [String] = [],
            cadence: NotifCadence = NotifCadence(), profileName: String = "", bell: BellPush.Bell? = nil
        ) {
            self.analysis = analysis; self.days = days; self.settings = settings; self.todayIso = todayIso
            self.currentHour = currentHour; self.nowMillis = nowMillis; self.isDecoy = isDecoy
            self.alreadyFiredTodayIds = alreadyFiredTodayIds; self.doctorVisits = doctorVisits
            self.lastExportMillis = lastExportMillis
            self.habitNudgeCandidateId = habitNudgeCandidateId; self.habitTitleKey = habitTitleKey
            self.twinGraceModeActive = twinGraceModeActive; self.breastChecks = breastChecks; self.quotes = quotes
            self.cadence = cadence; self.profileName = profileName; self.bell = bell
        }
    }

    private static let DAY_MS: Int64 = 86_400_000
    private static let BACKUP_STALE_DAYS = 60

    /// App.jsx re-stamps lastOpenedAt at most once an hour after the open itself.
    public static let OPEN_STAMP_THROTTLE_MS: Int64 = 3_600_000

    /// App.jsx's lastOpenedAt stamp (the PWA's stale-app warning reads it after a restore): the open always stamps;
    /// coming back to the foreground stamps again when the last stamp is over an hour old. Nil means
    /// "leave it". Without it the warning reads the install time and fires every day from day five.
    public static func openStamp(lastOpenedAtMillis: Int64?, nowMillis: Int64, isLaunch: Bool) -> Int64? {
        (isLaunch || nowMillis - (lastOpenedAtMillis ?? 0) >= OPEN_STAMP_THROTTLE_MS) ? nowMillis : nil
    }

    /// Whole days since `then`, floored as JS Math.floor does (a future timestamp gives a negative count).
    private static func daysSince(_ now: Int64, _ then: Int64) -> Int {
        let d = now - then
        return Int(d >= 0 ? d / DAY_MS : -((-d + DAY_MS - 1) / DAY_MS))
    }

    /// Port of `notifEngine.check()` (src/notifications.js) as sw.js runs it: the same pushes (all but the
    /// PWA-only stale-app warning) in
    /// the same order, the same gates, the same words. The once-a-day de-dupe is `alreadyFiredTodayIds`;
    /// the cadence bookkeeping comes in as `cadence` and goes out as `nextCadence`, written whether or
    /// not that day's push was a repeat, exactly as check() writes its store keys.
    public static func evaluateAllNotifications(_ r: NotificationEvaluationRequest) -> FullNotificationEvaluationResult {
        let a = r.analysis
        let s = r.settings
        if r.isDecoy { return FullNotificationEvaluationResult(notifications: [], nextCadence: r.cadence) }

        var out: [NotificationPayload] = []
        var fired = r.alreadyFiredTodayIds
        var cadence = r.cadence
        func t(_ key: String, _ v: [String: Any?] = [:]) -> String { I18n.t(key, v) }
        func emit(_ id: String, _ title: String, _ body: String) {
            if fired.insert(id).inserted { out.append(wrap(id: id, title: title, body: body, hideContent: s.hideContent)) }
        }
        let today = r.todayIso
        let hour = r.currentHour
        // Her hours: outside [from, until) nothing fires, and the cadence is left as it was.
        let hours = reminderHours(s)
        if hour < hours.from || hour >= hours.until { return FullNotificationEvaluationResult(notifications: [], nextCadence: r.cadence) }
        let isMorningOrLater = hour >= hours.from
        let hasAnyData = a.hasData || !r.days.isEmpty

        // 1. Daily log reminder, from her dailyLog hour when nothing is logged today.
        if s.dailyLog && !CycleEngine.hasLoggedDay(r.days[today]) && hour >= hours.dailyLog {
            emit("daily_log", t("feed.alert.dailyLogAlert.title"),
                 NameCopy.tName("feed.alert.dailyLogAlert.text.named", "feed.alert.dailyLogAlert.text", r.profileName))
        }
        // 2. Period tomorrow, and 2b. the predicted day itself.
        let periodOk = isMorningOrLater && s.period && !a.predictionsSuspended && a.noPeriodNote == nil
        // A steady calendar names a day too (notifications.js 2026-12-23, E2).
        let toNext = ForecastAndProfile.reminderDaysToNext(a, today: today)
        if periodOk && toNext == 1 {
            // Her name goes on the generic wording only; the personalized one already carries her pattern.
            let (title, body) = personalizedPhaseSymptom(a) != nil
                ? phaseAlertCopy(titleKey: "notif.periodAlert.title", genericBodyKey: "notif.periodAlert.body.generic",
                                 personalizedBodyKey: "notif.periodAlert.body.personalized", a: a)
                : (t("notif.periodAlert.title"),
                   NameCopy.tName("notif.periodAlert.body.generic.named", "notif.periodAlert.body.generic", r.profileName))
            emit("period_alert", title, body)
        }
        if periodOk && toNext == 0 {
            emit("period_today", t("notif.periodAlert.title"),
                 NameCopy.tName("notif.periodAlert.body.today.named", "notif.periodAlert.body.today", r.profileName))
        }
        // 3. First day of the PMS window.
        if isMorningOrLater && s.pms && ForecastAndProfile.pmsClaimApplies(a) && toNext == a.pmsDays {
            let (title, body) = phaseAlertCopy(titleKey: "notif.pmsAlert.title", genericBodyKey: "notif.pmsAlert.body.generic",
                                               personalizedBodyKey: "notif.pmsAlert.body.personalized", a: a)
            emit("pms_alert", title, body)
        }
        // 4. First day of the fertile window (never on an intact hormonal method).
        if isMorningOrLater && s.ovulation && !a.predictionsSuspended && a.noPeriodNote == nil &&
            ForecastAndProfile.fertilityClaimApplies(a) && a.injectableLate == nil,
           let fertileStart = a.fertileStart, DateCore.diff(today, fertileStart) == 0 {
            emit("ovulation_alert", t("notif.fertilityAlert.title"),
                 t(ForecastAndProfile.fertileAlertTextKey(a, today)))
        }
        // 5. Annual doctor visit, 30/7/5/3 days ahead and on the day.
        if isMorningOrLater && s.doctorVisit,
           let left = DrspAndMrsEngine.doctorVisitReminderDaysLeft(doctorVisits: r.doctorVisits, today: today) {
            let body = left == 0 ? t("notif.doctorVisit.body.today") : t("notif.doctorVisit.body.soon", ["days": left, "count": left])
            emit("doctor_visit", t("notif.doctorVisit.title"), body)
        }
        // 6. Backup nudge: day 0, 3 and 7 of an episode, then weekly.
        if s.backupNudge && hour >= hours.from {
            let lastExport = r.lastExportMillis.flatMap { $0 == 0 ? nil : $0 }
            let staleDays = lastExport.map { daysSince(r.nowMillis, $0) }
            if hasAnyData && (staleDays == nil || staleDays! >= BACKUP_STALE_DAYS) {
                let step = backupNudgeStep(cadence.backupNudge, lastExport, today)
                if step.write { cadence.backupNudge = step.state }
                if step.fire {
                    let body = staleDays.map { t("feed.alert.backupNudgeAlert.text.stale", ["days": $0, "count": $0]) }
                        ?? t("feed.alert.backupNudgeAlert.text.never")
                    emit("backup_nudge", t("feed.alert.backupNudgeAlert.title"), body)
                }
            }
        }
        // 7. Daily quote, one per day at an hour seeded from the date (09:00–20:00).
        if s.dailyQuote && !r.quotes.isEmpty {
            let seed = seededDailyHash(today)
            let quote = r.quotes[Int(seed % Int64(r.quotes.count))]
            if hour >= dailyQuoteHour(seed, hours) { emit("daily_quote", t("notif.dailyQuote.title"), quote) }
        }
        // 8. The PWA's stale-app warning is not sent here: see NotificationSettings.staleAppWarning.
        // 9. Clinical co-occurrence: day 0, 3, 7, then silence; never for a developmentally-normal user.
        if s.coOccurrence, let co = a.clinicalCoOccurrence, !a.developmentallyNormal {
            let step = coOccurrenceAlertStep(cadence.coOccurrence, co, today)
            if step.write { cadence.coOccurrence = step.state }
            if step.fire { emit("co_occurrence", t("notif.coOccurrence.title"), t("notif.coOccurrence.body", ["count": co.count])) }
        }
        // 10. Habit nudge (no-guilt copy); suppressed outright in Grace Mode.
        if s.habitNudge && !r.twinGraceModeActive, let id = r.habitNudgeCandidateId, let titleKey = r.habitTitleKey {
            let step = habitNudgeStep(cadence.habitNudge, id, today)
            if step.write { cadence.habitNudge = step.state }
            if step.fire {
                emit("habit_nudge", t("notif.habitNudge.title"),
                     NameCopy.tName("notif.habitNudge.body.named", "notif.habitNudge.body", r.profileName, ["habit": t(titleKey)]))
            }
        }
        // 11. Breast self-check: one ping per window, daytime only; the words name nothing.
        if s.breastCheck && !a.developmentallyNormal && hour >= BREAST_CHECK_ALERT_HOURS.0 && hour < BREAST_CHECK_ALERT_HOURS.1 {
            let schedule = BreastCheckTwinAndImporters.breastCheckSchedule(
                bleedEpisodes: a.bleedEpisodes,
                predictionsSuspended: a.predictionsSuspended,
                checks: BreastCheckTwinAndImporters.sanitizeBreastChecks(r.breastChecks),
                since: s.breastCheckSince,
                today: today
            )
            let state = cadence.breastCheckKey.map { BreastCheckTwinAndImporters.BreastCheckAlertState(key: $0) }
            let step = BreastCheckTwinAndImporters.breastCheckAlertStep(state, schedule)
            if step.write { cadence.breastCheckKey = step.state?.key }
            if step.fire { emit("breast_check", t("notif.breastCheck.title"), t("notif.breastCheck.body")) }
        }
        // 12. The bell's other cards: one notification a day at most (BellPush).
        if a.hasData, var bell = r.bell {
            bell.cards = BellPush.cardsToAnnounce(bell.cards, a, s)
            let step = BellPush.step(cadence.bellCards ?? [:], bell, today: today)
            cadence.bellCards = step.state
            if !step.due.isEmpty {
                let text = BellPush.text(step.due)
                emit("bell_cards", text.title, text.body)
            }
        }
        return FullNotificationEvaluationResult(notifications: out, nextCadence: cadence)
    }

    // MARK: - 2. The notification centre's read record (`src/feed.js`; the cards themselves are Model/FeedModel.swift)

    public struct NotifReadEntry: Codable, Equatable, Sendable {
        public var title: String
        public var readAt: String?
        /// The card's text, so the notification centre's «older» list can show it (App.jsx markNotifRead).
        public var text: String?

        public init(title: String, readAt: String? = nil, text: String? = nil) {
            self.title = title
            self.readAt = readAt
            self.text = text
        }
    }

    public static func sanitizeNotifRead(_ raw: [String: NotifReadEntry]?) -> [String: NotifReadEntry] {
        guard let raw = raw else { return [:] }
        var out: [String: NotifReadEntry] = [:]
        let sortedKeys = raw.keys.sorted()
        for key in sortedKeys.suffix(BreastCheckTwinAndImporters.MAX_ARCHIVE_RECORDS) {
            guard key.count >= 12 else { continue }
            let dayPart = String(key.prefix(10))
            guard DateCore.isValidIsoDate(dayPart),
                  key[key.index(key.startIndex, offsetBy: 10)] == ":",
                  let entry = raw[key] else { continue }
            let cleanTitle = String(entry.title.prefix(240))
            out[key] = NotifReadEntry(title: cleanTitle, readAt: entry.readAt, text: entry.text.map { String($0.prefix(2000)) })
        }
        return out
    }

    // MARK: - 3. Narengi Companion State Machine (`src/narengi.js`)

    public static let NARENGI_STATES: [String] = [
        "nudge", "morning", "evening", "logged", "bright",
        "comfort", "firstDay", "rest", "night", "welcomeBack"
    ]

    /// Looks per state and the decoy-hidden tail, from the generated Core/NarengiLooks.swift
    /// (scripts/native-narengi.mjs). Hand-typed until 2026-11-23, they had drifted from the PWA's.
    public static let NARENGI_VARIANTS: [String: Int] = NarengiLooks.dailyLooks.mapValues(\.count)
    public static let NARENGI_DECOY_HIDDEN: [String: Int] = NarengiLooks.decoyHidden

    // The clock's hours live in Widget/NarengiClock.swift, shared with the mascot widget.
    private static let PERIOD_FLOWS: Set<String> = ["light", "medium", "heavy"] // spotting is NOT a period day
    private static let WELCOME_BACK_GAP_DAYS = 4
    private static let LOOKBACK_DAYS = 400

    // A hard day, from her own entry only. Energy is the 1–5 scale; 1–2 are low, 4–5 good.
    private static let LOW_ENERGY_MAX = 2
    private static let HIGH_ENERGY_MIN = 4
    private static let COMFORT_DISTURBANCES: Set<String> = ["illness", "poor_sleep", "stress"]
    // An ALLOWLIST of canonical ids (pp_* aliases go through canonSym): a symptom added later reads as
    // an ordinary logged day until someone decides otherwise. Same list and reasons as narengi.js.
    private static let COMFORT_SYMPTOMS: Set<String> = [
        "cramps", "headache", "backache", "fatigue", "nausea", "stomach", "pelvic_heavy", "digestive",
        "bloating", "breast_tender", "dizziness", "brainfog", "leg_weakness", "ovulation_pain",
        "hot_flash", "dyschezia", "dysuria", "dyspareunia", "insomnia", "anxiety", "depression",
        "irritability", "mood_swings",
    ]

    public struct NarengiDisplay: Equatable, Sendable {
        public let state: String
        public let variant: Int
        /// The drawing to show (a NarengiLooks id): the occasion's look when there is one, else the variant's.
        public let look: String

        public init(state: String, variant: Int, look: String) {
            self.state = state
            self.variant = variant
            self.look = look
        }
    }

    private static func requireIso(_ iso: String, _ fn: String) {
        precondition(DateCore.isValidIsoDate(iso), "\(fn): bad date \(iso)")
    }

    private static func requireState(_ state: String, _ fn: String) {
        precondition(NARENGI_VARIANTS[state] != nil, "\(fn): unknown state \(state)")
    }

    public static func isNarengiHardDay(_ entry: DayEntry?) -> Bool {
        guard let entry else { return false }
        if let pain = entry.pain, pain != PainEntry() { return true } // JS: a non-empty pain object
        if let energy = entry.energy, energy <= LOW_ENERGY_MAX { return true }
        if entry.disturbances.contains(where: COMFORT_DISTURBANCES.contains) { return true }
        let ids = entry.symptoms + entry.pmsSymptoms + entry.postSymptoms + Array(entry.sympLevels.keys)
        return ids.map(CycleEngine.canonSym).contains(where: COMFORT_SYMPTOMS.contains)
    }

    /// Days between the most recent logged day BEFORE today and today; nil when none in the lookback.
    static func narengiDaysSinceLastLog(_ days: [String: DayEntry], _ today: String) -> Int? {
        requireIso(today, "daysSinceLastLog")
        for back in 1...LOOKBACK_DAYS where CycleEngine.hasLoggedDay(days[DateCore.addISO(today, -back)]) {
            return back
        }
        return nil
    }

    // Her first logged day ever: no lookback limit, so a long break ends in welcomeBack, never a second hello.
    private static func isFirstLoggedDay(_ days: [String: DayEntry], _ today: String) -> Bool {
        !days.contains { iso, entry in DateCore.isValidIsoDate(iso) && iso < today && CycleEngine.hasLoggedDay(entry) }
    }

    /// Priority: night > rest > comfort > firstDay > bright > logged > welcomeBack > morning/evening/nudge.
    public static func computeNarengiState(
        _ days: [String: DayEntry],
        _ today: String,
        _ hour: Int
    ) -> String {
        precondition((0...23).contains(hour), "narengiState: bad hour \(hour)")
        requireIso(today, "narengiState")
        if NarengiClock.isNight(hour) { return "night" }
        let entry = days[today]
        if let f = entry?.flow, PERIOD_FLOWS.contains(f) { return "rest" }
        if CycleEngine.hasLoggedDay(entry) {
            if isNarengiHardDay(entry) { return "comfort" }
            if isFirstLoggedDay(days, today) { return "firstDay" }
            return (entry?.energy ?? 0) >= HIGH_ENERGY_MIN ? "bright" : "logged"
        }
        if let gap = narengiDaysSinceLastLog(days, today), gap >= WELCOME_BACK_GAP_DAYS { return "welcomeBack" }
        return NarengiClock.waitingState(hour)
    }

    /// Deterministic per date and state, never from her data. `decoy` skips the decoy-hidden looks.
    public static func computeNarengiVariant(_ state: String, _ dateIso: String, decoy: Bool) -> Int {
        NarengiClock.variant(state, dateIso, decoy: decoy)
    }

    /// The drawing (a NarengiLooks id) for a state and its variant index.
    public static func narengiLook(_ state: String, _ variant: Int) -> String {
        requireState(state, "narengiLook")
        let looks = NarengiLooks.dailyLooks[state]!
        precondition(looks.indices.contains(variant), "narengiLook: \(state) has no variant \(variant)")
        return looks[variant]
    }

    /// The occasion (a NarengiLooks.occasions key) whose Jalali date this is, or nil.
    public static func narengiOccasion(_ dateIso: String) -> String? { NarengiClock.occasion(dateIso) }

    /// The look an occasion puts on her today in `state`, or nil for her ordinary look. Date-only: safe under decoy.
    public static func narengiOccasionLook(_ state: String, _ dateIso: String) -> String? {
        NarengiClock.occasionLook(state, dateIso)
    }

    /// The one-off reaction when today goes from not logged to logged while she is on screen (narengi.js
    /// narengiLogReaction): a peek at night, a nod on a comfort or rest day, otherwise a cheer.
    public static func narengiLogReaction(wasLogged: Bool, isLogged: Bool, state: String) -> String? {
        if wasLogged || !isLogged { return nil }
        if state == "night" { return "peek" }
        if state == "comfort" || state == "rest" { return "nod" }
        return "cheer"
    }

    /// What a tap does (narengi.js narengiTapStep). The rule lives in `NarengiClock`, which the widget extension
    /// compiles too, so the Calendar mascot and the mascot widget cannot drift apart.
    public typealias NarengiTapStep = NarengiClock.TapStep

    public static func narengiTapStep(_ state: String, _ look: String, _ tapInRun: Int) -> NarengiTapStep {
        NarengiClock.tapStep(state, look, tapInRun)
    }

    public static func narengiDisplay(
        hourOfDay: Int,
        today: String,
        displayDays: [String: DayEntry],
        isDecoy: Bool
    ) -> NarengiDisplay {
        let clampedHour = min(23, max(0, hourOfDay))
        let st = computeNarengiState(displayDays, today, clampedHour)
        let variant = computeNarengiVariant(st, today, decoy: isDecoy)
        let look = narengiOccasionLook(st, today) ?? narengiLook(st, variant)
        return NarengiDisplay(state: st, variant: variant, look: look)
    }

    // MARK: - 4. Home-Screen Widget Store & Pending Tap Queue (`src/androidWidget.js`)

    public static let MAX_PENDING_AGE_DAYS: Int = 3

    public struct WidgetSnapshot: Codable, Equatable, Sendable {
        public let loggedToday: Bool
        public let today: String
        public let detail: Bool
        public let line1: String
        public let line2: String
        /// The Insights bar, only in a detailed snapshot and only from two periods (Android 20689b4).
        public let track: SharedWidgetSnapshot.Track?

        public init(
            loggedToday: Bool = false,
            today: String = "",
            detail: Bool = false,
            line1: String = "",
            line2: String = "",
            track: SharedWidgetSnapshot.Track? = nil
        ) {
            self.loggedToday = loggedToday
            self.today = today
            self.detail = detail
            self.line1 = line1
            self.line2 = line2
            self.track = track
        }
    }

    public struct PendingWidgetLog: Codable, Equatable, Sendable {
        public let iso: String
        public let action: String // "period"

        public init(iso: String, action: String) {
            self.iso = iso
            self.action = action
        }
    }

    private final class Locked<T>: @unchecked Sendable {
        private let lock = NSLock()
        private var value: T
        init(_ value: T) { self.value = value }
        func withLock<R>(_ body: (inout T) -> R) -> R {
            lock.lock()
            defer { lock.unlock() }
            return body(&value)
        }
    }

    private static let persistedWidgetSnapshotLock = Locked<WidgetSnapshot>(WidgetSnapshot())

    public static func buildWidgetSnapshot(
        a: AnalyzeResult?,
        days: [String: DayEntry],
        today: String,
        isDecoy: Bool = false,
        widgetDetail: Bool = false
    ) -> WidgetSnapshot {
        buildAndSaveWidgetSnapshot(a: a, days: days, today: today, isDecoy: isDecoy, widgetDetail: widgetDetail)
    }

    public static func buildAndSaveWidgetSnapshot(
        a: AnalyzeResult?,
        days: [String: DayEntry],
        today: String,
        isDecoy: Bool = false,
        widgetDetail: Bool = false
    ) -> WidgetSnapshot {
        let dayEntry = days[today]
        let base = WidgetSnapshot(
            loggedToday: !isDecoy && dayEntry?.flow != nil,
            today: today,
            detail: false,
            line1: "",
            line2: ""
        )
        guard widgetDetail, !isDecoy, let a = a, a.hasData, !a.predictionsSuspended, let cycleDay = a.cycleDay else {
            persistedWidgetSnapshotLock.withLock { $0 = base }
            return base
        }

        // The cycle day, then the next period as ONE sentence in her language (widgetNextPeriodLine).
        let line1 = I18n.t("calendar.headline.cycleDay", ["day": cycleDay])
        let line2 = widgetNextPeriodLine(ForecastAndProfile.nextPeriodHeadline(a, today: today))
        // The bar only where Insights draws it (two periods logged): below that it would be a guess.
        let track = a.periodsCount >= 2 ? widgetTrack(InsightsModel.phaseTrack(a, today: today)) : nil

        let detailed = WidgetSnapshot(
            loggedToday: base.loggedToday,
            today: base.today,
            detail: true,
            line1: line1,
            line2: line2,
            track: track
        )
        persistedWidgetSnapshotLock.withLock { $0 = detailed }
        return detailed
    }

    /// The cycle widget's second line (Android `widgetNextPeriodLine`, 2026-12-02). A soft headline is already a
    /// whole sentence and stands alone; a count gets its own complete widget key per case. Gluing the Calendar's
    /// count after «پریود بعدی:» (iOS until 2026-12-04) read, when late,
    /// «Next period: 3 days»: the opposite of three days late.
    public static func widgetNextPeriodLine(_ h: ForecastAndProfile.NextPeriodHeadline) -> String {
        guard let key = h.key else { return "" }
        if h.soft { return I18n.t(key, ["count": h.count, "from": h.from, "to": h.to]) }
        guard let widgetKey = WIDGET_LINE_KEYS[key] else { return "" }
        return I18n.t(widgetKey, ["count": h.count])
    }

    /// The three counted headlines nextPeriodHeadline can return, each mapped to its widget sentence.
    public static let WIDGET_LINE_KEYS: [String: String] = [
        "calendar.headline.daysUntil": "widget.cycle.nextIn",
        "calendar.headline.daysUntilApprox": "widget.cycle.nextInApprox",
        "calendar.headline.daysOverdue": "widget.cycle.late",
    ]

    static func widgetTrack(_ t: InsightsModel.PhaseTrack) -> SharedWidgetSnapshot.Track {
        SharedWidgetSnapshot.Track(
            todayPct: t.todayPct, todayLabel: t.todayLabel, periodW: t.periodW, pmsStart: t.pmsStart, pmsW: t.pmsW,
            fertileStart: t.fertileStart, fertileW: t.fertileW, fertileOpenStart: t.fertileOpenStart,
            fertileOpenW: t.fertileOpenW, tickPcts: t.ticks.map(\.pct), tickLabels: t.ticks.map(\.label))
    }

    public static func selectApplicablePendingLogs(
        _ logs: [PendingWidgetLog]?,
        _ days: [String: DayEntry],
        _ today: String,
        isDecoy: Bool
    ) -> [String] {
        selectApplicablePendingLogs(logs: logs, days: days, today: today, isDecoy: isDecoy)
    }

    public static func selectApplicablePendingLogs(
        logs: [PendingWidgetLog]?,
        days: [String: DayEntry],
        today: String,
        isDecoy: Bool
    ) -> [String] {
        guard !isDecoy, let logs = logs else { return [] }
        return logs
            .filter { !$0.iso.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && $0.action == "period" }
            .filter { days[$0.iso] == nil }
            .filter {
                let age = DateCore.diff($0.iso, today)
                return (0...MAX_PENDING_AGE_DAYS).contains(age)
            }
            .map { $0.iso }
    }

    public static func getWidgetSnapshot() -> WidgetSnapshot {
        persistedWidgetSnapshotLock.withLock { $0 }
    }

    @discardableResult
    public static func wipeWidgetData() -> WidgetSnapshot {
        let fresh = WidgetSnapshot()
        persistedWidgetSnapshotLock.withLock { $0 = fresh }
        return fresh
    }
}
