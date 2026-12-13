import Foundation

/**
 * Pure Swift 6 port of:
 * 1. `src/breastCheck/breastCheck.js` (cycle-anchored vs monthly self-check scheduling, alert state machine, and record sanitization)
 * 2. `src/daily-actions.js`, `src/digital-twin.js`, and `src/twin-storage.js` (fail-closed action safety classes, habit decay/nudge, circular hour affinity, and decoy stripping)
 * 3. `src/importers.js` (`parseMyCalendar`) and `src/healthConnect.js` (`mapHealthConnectRecordsToDays` / HealthKit BBT mapping)
 * 4. `src/engine.js` state/profile sanitizers & `src/noteDismissals.js`
 * 5. `src/games/dotsLogic.js` & `src/games/softNoise.js`
 * 6. `src/defaultDoctors.js`, `src/wiki/wikiMeta.js`, `src/screening/screeningMeta.js`, `src/attachments.js`
 */
public enum BreastCheckTwinAndImporters: Sendable {

    public static let MAX_ARCHIVE_RECORDS: Int = 1000

    // MARK: - 1. Breast Self-Check (`src/breastCheck/breastCheck.js`)

    public static let DAYS_AFTER_PERIOD_END: Int = 3
    public static let MIN_DAYS_AFTER_PERIOD_START: Int = 7
    public static let WINDOW_LENGTH_DAYS: Int = 7
    public static let CYCLE_ANCHOR_MAX_DAYS: Int = 45
    public static let MONTHLY_INTERVAL_DAYS: Int = 30
    public static let MIN_DAYS_BETWEEN_CHECKS: Int = 20
    public static let BREAST_CHECK_NOTE_MAX: Int = 280

    public static let BREAST_CHECK_LIFE_STAGES: [String] = ["reproductive", "perimenopause", "pregnant", "postpartum", "undisclosed"]
    public static let BREAST_CHECK_RESULTS: [String] = ["usual", "changed"]
    public static let BREAST_CHECK_SIDES: [String] = ["right", "left", "both"]
    public static let BREAST_CHECK_SIGNS: [String] = ["lump", "armpit", "shape", "skin", "redness", "nipple", "discharge", "pain", "other"]

    public struct BreastCheckRecord: Codable, Equatable, Sendable {
        public var id: String
        public var date: String
        public var result: String // "usual" | "changed"
        public var signs: [String]
        public var side: String? // "right" | "left" | "both" | nil
        public var note: String
        public var followedUp: Bool
        public var createdAt: Int64

        public init(
            id: String = "bc_\(Int64(Date().timeIntervalSince1970 * 1000))",
            date: String,
            result: String,
            signs: [String] = [],
            side: String? = nil,
            note: String = "",
            followedUp: Bool = false,
            createdAt: Int64 = Int64(Date().timeIntervalSince1970 * 1000)
        ) {
            self.id = id
            self.date = date
            self.result = result
            self.signs = signs
            self.side = side
            self.note = note
            self.followedUp = followedUp
            self.createdAt = createdAt
        }
    }

    public struct BreastCheckScheduleResult: Codable, Equatable, Sendable {
        public let mode: String // "cycle" | "monthly"
        public let state: String // "bleeding" | "done" | "upcoming" | "due" | "missed" | "anytime"
        public let lastCheck: String?
        public let windowStart: String?
        public let windowEnd: String?
        public let nextDate: String?
        public let key: String

        public init(
            mode: String,
            state: String,
            lastCheck: String?,
            windowStart: String?,
            windowEnd: String?,
            nextDate: String?,
            key: String
        ) {
            self.mode = mode
            self.state = state
            self.lastCheck = lastCheck
            self.windowStart = windowStart
            self.windowEnd = windowEnd
            self.nextDate = nextDate
            self.key = key
        }
    }

    public struct BreastCheckAlertState: Codable, Equatable, Sendable {
        public let key: String

        public init(key: String) {
            self.key = key
        }
    }

    public struct BreastCheckAlertStepResult: Equatable, Sendable {
        public let fire: Bool
        public let write: Bool
        public let state: BreastCheckAlertState?

        public init(fire: Bool, write: Bool, state: BreastCheckAlertState?) {
            self.fire = fire
            self.write = write
            self.state = state
        }
    }

    private static func latestCheckDate(_ checks: [BreastCheckRecord]?, today: String) -> String? {
        var latest: String? = nil
        for c in checks ?? [] {
            if c.date <= today && (latest == nil || c.date > latest!) {
                latest = c.date
            }
        }
        return latest
    }

    private static func latestPeriodEpisode(_ bleedEpisodes: [BleedEpisode]?, today: String) -> BleedEpisode? {
        var latest: BleedEpisode? = nil
        for ep in bleedEpisodes ?? [] {
            if ep.classification == "period" && ep.start <= today && (latest == nil || ep.start > latest!.start) {
                latest = ep
            }
        }
        return latest
    }

    private static func cycleSchedule(
        period: BleedEpisode,
        lastCheck: String?,
        today: String
    ) -> BreastCheckScheduleResult {
        let key = "cycle:\(period.start)"
        if today <= period.end {
            return BreastCheckScheduleResult(
                mode: "cycle",
                state: "bleeding",
                lastCheck: lastCheck,
                windowStart: nil,
                windowEnd: nil,
                nextDate: nil,
                key: key
            )
        }
        let endPlus3 = DateCore.addISO(period.end, DAYS_AFTER_PERIOD_END)
        let startPlus7 = DateCore.addISO(period.start, MIN_DAYS_AFTER_PERIOD_START)
        let windowStart = endPlus3 > startPlus7 ? endPlus3 : startPlus7
        let windowEnd = DateCore.addISO(windowStart, WINDOW_LENGTH_DAYS - 1)
        let checkedThisCycle = lastCheck != nil &&
            (lastCheck! >= period.start || DateCore.diff(lastCheck!, today) < MIN_DAYS_BETWEEN_CHECKS)
        let state: String
        if checkedThisCycle {
            state = "done"
        } else if today < windowStart {
            state = "upcoming"
        } else if today <= windowEnd {
            state = "due"
        } else {
            state = "missed"
        }
        return BreastCheckScheduleResult(
            mode: "cycle",
            state: state,
            lastCheck: lastCheck,
            windowStart: windowStart,
            windowEnd: windowEnd,
            nextDate: nil,
            key: key
        )
    }

    private static func monthlySchedule(
        lastCheck: String?,
        since: String?,
        today: String
    ) -> BreastCheckScheduleResult {
        guard let anchor = lastCheck ?? since else {
            return BreastCheckScheduleResult(
                mode: "monthly",
                state: "anytime",
                lastCheck: lastCheck,
                windowStart: nil,
                windowEnd: nil,
                nextDate: nil,
                key: "monthly:none"
            )
        }
        let age = DateCore.diff(anchor, today)
        if age < 0 {
            return BreastCheckScheduleResult(
                mode: "monthly",
                state: "upcoming",
                lastCheck: lastCheck,
                windowStart: anchor,
                windowEnd: DateCore.addISO(anchor, WINDOW_LENGTH_DAYS - 1),
                nextDate: anchor,
                key: "monthly:\(anchor)"
            )
        }
        if let lastCheck = lastCheck, age < MONTHLY_INTERVAL_DAYS {
            let next = DateCore.addISO(lastCheck, MONTHLY_INTERVAL_DAYS)
            return BreastCheckScheduleResult(
                mode: "monthly",
                state: "done",
                lastCheck: lastCheck,
                windowStart: next,
                windowEnd: DateCore.addISO(next, WINDOW_LENGTH_DAYS - 1),
                nextDate: next,
                key: "monthly:\(next)"
            )
        }
        let windowStart = DateCore.addISO(anchor, (age / MONTHLY_INTERVAL_DAYS) * MONTHLY_INTERVAL_DAYS)
        let windowEnd = DateCore.addISO(windowStart, WINDOW_LENGTH_DAYS - 1)
        let due = today <= windowEnd
        return BreastCheckScheduleResult(
            mode: "monthly",
            state: due ? "due" : "missed",
            lastCheck: lastCheck,
            windowStart: windowStart,
            windowEnd: windowEnd,
            nextDate: due ? windowStart : DateCore.addISO(windowStart, MONTHLY_INTERVAL_DAYS),
            key: "monthly:\(windowStart)"
        )
    }

    public struct BreastCheckScheduleRequest: Sendable {
        public var bleedEpisodes: [BleedEpisode]?
        public var predictionsSuspended: Bool
        public var checks: [BreastCheckRecord]?
        public var since: String?
        public var today: String

        public init(
            bleedEpisodes: [BleedEpisode]? = nil,
            predictionsSuspended: Bool = false,
            checks: [BreastCheckRecord]? = nil,
            since: String? = nil,
            today: String
        ) {
            self.bleedEpisodes = bleedEpisodes
            self.predictionsSuspended = predictionsSuspended
            self.checks = checks
            self.since = since
            self.today = today
        }
    }

    public static func breastCheckSchedule(_ request: BreastCheckScheduleRequest) -> BreastCheckScheduleResult {
        breastCheckSchedule(
            bleedEpisodes: request.bleedEpisodes,
            predictionsSuspended: request.predictionsSuspended,
            checks: request.checks,
            since: request.since,
            today: request.today
        )
    }

    public static func breastCheckSchedule(
        bleedEpisodes: [BleedEpisode]? = nil,
        predictionsSuspended: Bool = false,
        checks: [BreastCheckRecord]? = nil,
        since: String? = nil,
        today: String
    ) -> BreastCheckScheduleResult {
        precondition(DateCore.isValidIsoDate(today), "breastCheckSchedule: today must be an ISO date string")
        let lastCheck = latestCheckDate(checks, today: today)
        let period = latestPeriodEpisode(bleedEpisodes, today: today)
        let cycleAnchored = !predictionsSuspended &&
            period != nil &&
            DateCore.diff(period!.start, today) <= CYCLE_ANCHOR_MAX_DAYS
        if cycleAnchored, let period = period {
            return cycleSchedule(period: period, lastCheck: lastCheck, today: today)
        } else {
            return monthlySchedule(lastCheck: lastCheck, since: since, today: today)
        }
    }

    public static func breastCheckAlertStep(
        _ state: BreastCheckAlertState?,
        _ schedule: BreastCheckScheduleResult?
    ) -> BreastCheckAlertStepResult {
        guard let schedule = schedule, schedule.state == "due" else {
            return BreastCheckAlertStepResult(fire: false, write: false, state: state)
        }
        if let state = state, state.key == schedule.key {
            return BreastCheckAlertStepResult(fire: false, write: false, state: state)
        }
        return BreastCheckAlertStepResult(
            fire: true,
            write: true,
            state: BreastCheckAlertState(key: schedule.key)
        )
    }

    public static func breastCheckReminderOffered(
        profile: UserProfile?,
        analyzeResult: AnalyzeResult?
    ) -> Bool {
        guard let profile = profile, let analyzeResult = analyzeResult else { return false }
        if analyzeResult.developmentallyNormal { return false }
        return BREAST_CHECK_LIFE_STAGES.contains(profile.lifeStage)
    }

    public static func breastCheckAdolescent(
        profile: UserProfile?,
        analyzeResult: AnalyzeResult?
    ) -> Bool {
        (analyzeResult?.developmentallyNormal == true) || (profile?.lifeStage == "menarche")
    }

    public static func sanitizeBreastChecks(_ raw: [BreastCheckRecord]?) -> [BreastCheckRecord] {
        guard let raw = raw else { return [] }
        var out: [BreastCheckRecord] = []
        for r in raw {
            if !DateCore.isValidIsoDate(r.date) { continue }
            if !BREAST_CHECK_RESULTS.contains(r.result) { continue }
            let changed = r.result == "changed"
            let signs = changed ? BREAST_CHECK_SIGNS.filter { r.signs.contains($0) } : []
            let cleanId = r.id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                ? "bc_\(Int64(Date().timeIntervalSince1970 * 1000))"
                : r.id
            let cleanSide = (changed && r.side != nil && BREAST_CHECK_SIDES.contains(r.side!)) ? r.side : nil
            let cleanNote = changed ? String(r.note.trimmingCharacters(in: .whitespacesAndNewlines).prefix(BREAST_CHECK_NOTE_MAX)) : ""
            out.append(
                BreastCheckRecord(
                    id: cleanId,
                    date: r.date,
                    result: r.result,
                    signs: signs,
                    side: cleanSide,
                    note: cleanNote,
                    followedUp: changed && r.followedUp,
                    createdAt: r.createdAt
                )
            )
        }
        return Array(out.suffix(MAX_ARCHIVE_RECORDS))
    }

    public static func markBreastCheckFollowedUp(_ records: [BreastCheckRecord], id: String) -> [BreastCheckRecord] {
        sanitizeBreastChecks(
            records.map { r in
                var copy = r
                if copy.id == id && copy.result == "changed" {
                    copy.followedUp = true
                }
                return copy
            }
        )
    }

    // MARK: - 2. Daily Actions & Digital Twin (`src/daily-actions.js` & `src/digital-twin.js`)

    public static let SAFETY_CLASSES: Set<String> = ["everyday", "ingest", "exertion"]
    public static let FAIL_CLOSED_SAFETY: String = "ingest"
    public static let PELVIC_TENSION_SYMPTOMS: [String] = ["dyspareunia", "vaginal_burning"]

    public static let SAFETY_WITHHELD_FROM: [String: Set<String>] = [
        "everyday": [],
        "ingest": ["pregnant", "postpartum", "breastfeeding", "adolescent"],
        "exertion": ["pregnant", "postpartum", "inPain", "weak"]
    ]

    public static let MIN_HOUR_SAMPLES: Int = 3
    public static let HOUR_AFFINITY_MAX: Double = 1.2
    public static let RECENT_SYMPTOM_DAYS: Int = 60
    public static let PAIN_RECENT_DAYS: Int = 2
    // Mirrors digital-twin.js WEAKNESS_SYMPTOMS (2026-11-18).
    public static let WEAKNESS_SYMPTOMS: Set<String> = ["leg_weakness", "dizziness", "pp_dizziness"]

    public struct DailyActionSpec: Codable, Equatable, Sendable {
        public let id: String
        public let safety: String?
        public let category: String
        public let phases: [String]
        public let energyMin: Int
        public let priority: Int
        public let targetSymptoms: [String]
        public let avoidWhenSymptoms: [String]
        public let graceCompatible: Bool
        public let pool: String
        public let overlap: String?

        public init(
            id: String,
            safety: String? = "everyday",
            category: String = "general",
            phases: [String] = [],
            energyMin: Int = 1,
            priority: Int = 5,
            targetSymptoms: [String] = [],
            avoidWhenSymptoms: [String] = [],
            graceCompatible: Bool = true,
            pool: String = "core",
            overlap: String? = nil
        ) {
            self.id = id
            self.safety = safety
            self.category = category
            self.phases = phases
            self.energyMin = energyMin
            self.priority = priority
            self.targetSymptoms = targetSymptoms
            self.avoidWhenSymptoms = avoidWhenSymptoms
            self.graceCompatible = graceCompatible
            self.pool = pool
            self.overlap = overlap
        }
    }

    public struct TwinActionLog: Codable, Equatable, Sendable {
        public let id: String
        public let completed: Bool
        public let hour: Int?

        public init(id: String, completed: Bool, hour: Int? = nil) {
            self.id = id
            self.completed = completed
            self.hour = hour
        }
    }

    public struct TwinDayHistory: Codable, Equatable, Sendable {
        public let date: String
        public let actions: [TwinActionLog]

        public init(date: String, actions: [TwinActionLog]) {
            self.date = date
            self.actions = actions
        }
    }

    public struct TwinState: Codable, Equatable, Sendable {
        public let priorities: [String: Int?]
        public let actionHistory: [TwinDayHistory]
        public let graceModeActive: Bool
        public let advancedPoolEnabled: Bool

        public init(
            priorities: [String: Int?] = [:],
            actionHistory: [TwinDayHistory] = [],
            graceModeActive: Bool = false,
            advancedPoolEnabled: Bool = false
        ) {
            self.priorities = priorities
            self.actionHistory = actionHistory
            self.graceModeActive = graceModeActive
            self.advancedPoolEnabled = advancedPoolEnabled
        }
    }

    public struct HabitNudgeCandidate: Equatable, Sendable {
        public let id: String
        public let weight: Double

        public init(id: String, weight: Double) {
            self.id = id
            self.weight = weight
        }
    }

    public static func isActionWithheld(_ action: DailyActionSpec?, _ audiences: [String]) -> Bool {
        if audiences.isEmpty { return false }
        let rawSafety = action?.safety
        let cls = (rawSafety != nil && SAFETY_CLASSES.contains(rawSafety!)) ? rawSafety! : FAIL_CLOSED_SAFETY
        let withheld = SAFETY_WITHHELD_FROM[cls] ?? SAFETY_WITHHELD_FROM[FAIL_CLOSED_SAFETY]!
        return audiences.contains { withheld.contains($0) }
    }

    public static func applyTwinDecoy<T>(_ isDecoy: Bool?, _ twinState: T) -> T? {
        isDecoy == false ? twinState : nil
    }

    /**
     * Deduplicates scored/ordered daily actions so at most one action per `overlap` group (and `id`)
     * is returned (`src/daily-actions.js` step 4, commit `7bde10a`).
     */
    public static func deduplicateActionsByOverlap(
        _ actions: [DailyActionSpec],
        maxCount: Int = 3
    ) -> [DailyActionSpec] {
        var picked: [DailyActionSpec] = []
        var usedGroups = Set<String>()
        var usedIds = Set<String>()
        for action in actions {
            if picked.count >= maxCount { break }
            if usedIds.contains(action.id) { continue }
            if let overlap = action.overlap, !overlap.isEmpty {
                if usedGroups.contains(overlap) { continue }
                usedGroups.insert(overlap)
            }
            usedIds.insert(action.id)
            picked.append(action)
        }
        return picked
    }

    /**
     * Port of `selectDailyActions` from `src/daily-actions.js` (`7bde10a`):
     * Filters by pool, life-stage safety (`isActionWithheld`), `avoidWhenSymptoms`, `graceCompatible`,
     * `energyMin`, `phases`, and `actionHistory`, scores with additive bonuses + habit/hour multipliers,
     * and returns up to `maxCount` actions with at most one per `overlap` group.
     */
    public static func selectDailyActions(
        catalog: [DailyActionSpec],
        phase: String?,
        energy: Int,
        priorities: [String] = [],
        today: String,
        actionHistory: [String] = [],
        graceModeActive: Bool = false,
        currentSymptoms: [String] = [],
        recentSymptoms: [String] = [],
        advancedPoolEnabled: Bool = false,
        habitWeights: [String: Double] = [:],
        hourWeights: [String: Double] = [:],
        restrictedAudiences: [String] = [],
        maxCount: Int = 3
    ) -> [DailyActionSpec] {
        let dateOnly = String(today.split(separator: "T").first ?? Substring(today))
        let baseSeed = dailyActionHash(dateOnly)

        let valid = catalog.filter { action in
            if action.pool == "advanced" && !advancedPoolEnabled { return false }
            if isActionWithheld(action, restrictedAudiences) { return false }
            if action.avoidWhenSymptoms.contains(where: { recentSymptoms.contains($0) }) { return false }
            if graceModeActive && !action.graceCompatible { return false }
            if energy < action.energyMin { return false }
            if !action.phases.isEmpty {
                guard let phase = phase, action.phases.contains(phase) else { return false }
            }
            if actionHistory.contains(action.id) { return false }
            return true
        }

        let scored: [(action: DailyActionSpec, score: Double, tieBreak: Int)] = valid.map { action in
            var score = Double(action.priority)
            if priorities.contains(action.category) { score += 3.0 }
            if action.targetSymptoms.contains(where: { currentSymptoms.contains($0) }) { score += 6.0 }
            if action.id == "power_nap" && energy <= 2 { score += 2.0 }
            let actionSeed = dailyActionHash(action.id)
            let randomFactor = Double((baseSeed + actionSeed) % 3)
            score += randomFactor
            score *= (habitWeights[action.id] ?? 1.0)
            score *= (hourWeights[action.id] ?? 1.0)
            let tieBreak = (baseSeed + actionSeed) % 1000
            return (action, score, tieBreak)
        }

        let sorted = scored.sorted { a, b in
            if b.score != a.score { return a.score > b.score }
            return a.tieBreak > b.tieBreak
        }.map { $0.action }

        return deduplicateActionsByOverlap(sorted, maxCount: maxCount)
    }

    /// daily-actions.js dayHash / stringHash: `Math.abs` of the SIGNED 32-bit rolling hash. The unsigned
    /// DateCore.computeSeededHash32 differs whenever the top bit is set, which reordered the suggestions.
    static func dailyActionHash(_ s: String) -> Int {
        var h: Int32 = 0
        for unit in s.utf16 { h = (h &<< 5) &- h &+ Int32(unit) }
        return abs(Int(h))
    }

    public static func computeHabitWeights(_ actionHistory: [TwinDayHistory]?) -> [String: Double] {
        guard let actionHistory = actionHistory, !actionHistory.isEmpty else { return [:] }
        let sorted = actionHistory.sorted { $0.date < $1.date }
        var weights: [String: Double] = [:]
        var consecutiveMisses: [String: Int] = [:]
        for entry in sorted {
            for act in entry.actions {
                let id = act.id
                if weights[id] == nil {
                    weights[id] = 1.0
                    consecutiveMisses[id] = 0
                }
                if act.completed {
                    weights[id] = min(1.0, (weights[id] ?? 1.0) + 0.3)
                    consecutiveMisses[id] = 0
                } else {
                    let misses = (consecutiveMisses[id] ?? 0) + 1
                    consecutiveMisses[id] = misses
                    if misses >= 3 {
                        weights[id] = max(0.15, (weights[id] ?? 1.0) * 0.85)
                    }
                }
            }
        }
        return weights
    }

    public static func pickHabitNudgeCandidate(_ actionHistory: [TwinDayHistory]?) -> HabitNudgeCandidate? {
        guard let actionHistory = actionHistory, !actionHistory.isEmpty else { return nil }
        let weights = computeHabitWeights(actionHistory)
        var everCompleted = Set<String>()
        for entry in actionHistory {
            for act in entry.actions where act.completed {
                everCompleted.insert(act.id)
            }
        }
        var best: HabitNudgeCandidate? = nil
        for id in weights.keys.sorted() {
            guard let weight = weights[id], weight < 1.0, everCompleted.contains(id) else { continue }
            if best == nil || weight < best!.weight {
                best = HabitNudgeCandidate(id: id, weight: weight)
            }
        }
        return best
    }

    public static func computeHourAffinity(_ actionHistory: [TwinDayHistory]?, hour: Int?) -> [String: Double] {
        guard let actionHistory = actionHistory, !actionHistory.isEmpty,
              let hour = hour, (0...23).contains(hour) else {
            return [:]
        }
        var hoursById: [String: [Int]] = [:]
        for entry in actionHistory {
            for act in entry.actions {
                if act.completed, let h = act.hour, (0...23).contains(h) {
                    hoursById[act.id, default: []].append(h)
                }
            }
        }
        var weights: [String: Double] = [:]
        for (id, hours) in hoursById {
            if hours.count < MIN_HOUR_SAMPLES { continue }
            let near = hours.filter { h in
                let d = abs(h - hour)
                return min(d, 24 - d) <= 2
            }.count
            if near == 0 { continue }
            let share = Double(near) / Double(hours.count)
            weights[id] = 1.0 + (HOUR_AFFINITY_MAX - 1.0) * share
        }
        return weights
    }

    public static func painLoggedRecently(_ days: [String: DayEntry], today: String) -> Bool {
        for k in 0...PAIN_RECENT_DAYS {
            if days[DateCore.addISO(today, -k)]?.pain != nil { return true }
        }
        return false
    }

    public static func weaknessLoggedRecently(_ days: [String: DayEntry], today: String) -> Bool {
        for k in 0...PAIN_RECENT_DAYS {
            guard let e = days[DateCore.addISO(today, -k)] else { continue }
            if (e.symptoms + e.pmsSymptoms + e.postSymptoms).contains(where: { WEAKNESS_SYMPTOMS.contains($0) }) { return true }
        }
        return false
    }

    public static func recentSymptomIds(_ days: [String: DayEntry], today: String) -> [String] {
        var seen = Set<String>()
        var out: [String] = []
        for i in 0..<RECENT_SYMPTOM_DAYS {
            guard let e = days[DateCore.addISO(today, -i)] else { continue }
            for s in e.symptoms + e.pmsSymptoms + e.postSymptoms {
                if seen.insert(s).inserted {
                    out.append(s)
                }
            }
        }
        return out
    }

    // MARK: - 3. Third-Party Importers (`src/importers.js`) & HealthKit/HealthConnect BBT (`src/healthConnect.js`)

    private static let MONTHS: [String: Int] = [
        "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
        "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12
    ]

    private static let MYCAL_SYMPTOM_MAP: [String: String] = [
        "acne": "acne",
        "pelvic pain": "pelvic_heavy",
        "abdominal cramps": "cramps",
        "cramps": "cramps",
        "muscle pain": "cramps",
        "headache": "headache",
        "backache": "backache",
        "backaches": "backache",
        "back pain": "backache",
        "low back pain": "backache",
        "bloating": "bloating",
        "nausea": "nausea",
        "fatigue": "fatigue",
        "tender breasts": "breast_tender",
        "breast tenderness": "breast_tender",
        "breast sensitivity": "breast_tender",
        "sore breasts": "breast_tender",
        "insomnia": "insomnia",
        "food cravings": "food_craving",
        "cravings": "food_craving",
        "dizziness": "dizziness",
        "ovulation pain": "ovulation_pain",
        "hot flashes": "hot_flash"
    ]

    private static let MYCAL_MOOD_MAP: [String: String] = [
        "angry": "irritability",
        "irritable": "irritability",
        "irritated": "irritability",
        "anxious": "anxiety",
        "stressed": "anxiety",
        "tense": "anxiety",
        "sad": "depression",
        "depressed": "depression",
        "blue": "depression",
        "miserable": "depression",
        "disappointed": "depression"
    ]

    private static let FLOW_TIER_ORDER: [String] = ["spotting", "light", "medium", "heavy"]

    public static func flowTierFromSeverity(_ sev: Int) -> String {
        let clamped = min(3, max(1, sev))
        return FLOW_TIER_ORDER[clamped]
    }

    public static func maxFlowTier(_ a: String?, _ b: String?) -> String? {
        guard let a = a else { return b }
        guard let b = b else { return a }
        let idxA = FLOW_TIER_ORDER.firstIndex(of: a) ?? -1
        let idxB = FLOW_TIER_ORDER.firstIndex(of: b) ?? -1
        return idxA >= idxB ? a : b
    }

    public struct UnmappedToken: Equatable, Sendable {
        public let token: String
        public let count: Int

        public init(token: String, count: Int) {
            self.token = token
            self.count = count
        }
    }

    public struct ImportReport: Equatable, Sendable {
        public let periodsCount: Int
        public let daysWithSymptoms: Int
        public let weightSkipped: Int
        public let malformedLines: Int
        public let orphanEnds: Int
        public let unmapped: [UnmappedToken]

        public init(
            periodsCount: Int,
            daysWithSymptoms: Int,
            weightSkipped: Int,
            malformedLines: Int,
            orphanEnds: Int,
            unmapped: [UnmappedToken]
        ) {
            self.periodsCount = periodsCount
            self.daysWithSymptoms = daysWithSymptoms
            self.weightSkipped = weightSkipped
            self.malformedLines = malformedLines
            self.orphanEnds = orphanEnds
            self.unmapped = unmapped
        }
    }

    public struct MyCalendarImportResult: Equatable, Sendable {
        public let days: [String: DayEntry]
        public let report: ImportReport

        public init(days: [String: DayEntry], report: ImportReport) {
            self.days = days
            self.report = report
        }
    }

    private static let MYCAL_DATE_SHAPE = #"^[A-Za-z]{3}[a-z]*\s+\d{1,2},\s*\d{4}$"#

    private static func gregorianMonthLength(_ year: Int, _ month: Int) -> Int {
        switch month {
        case 2: return (year % 4 == 0 && year % 100 != 0) || year % 400 == 0 ? 29 : 28
        case 4, 6, 9, 11: return 30
        default: return 31
        }
    }

    private static func parseMyCalDate(_ str: String) -> String? {
        let trimmed = str.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let match = try? Regex(#"^([A-Za-z]{3})[a-z]*\s+(\d{1,2}),\s*(\d{4})$"#).wholeMatch(in: trimmed),
              let moSub = match[1].substring,
              let daySub = match[2].substring,
              let yearSub = match[3].substring,
              let mo = MONTHS[String(moSub.prefix(3)).lowercased()],
              let day = Int(daySub),
              let year = Int(yearSub),
              // The month's own length, not 31 (importers.js, 2026-11-14): «Feb 31» is not a day.
              (1...gregorianMonthLength(year, mo)).contains(day) else {
            return nil
        }
        return "\(year)-\(DateCore.pad(mo))-\(DateCore.pad(day))"
    }

    private static func parseSeverityGroups(_ raw: String) -> [(Int, [String])] {
        raw.split(separator: ";").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }.map { seg in
            var plusCount = 0
            for ch in seg {
                if ch == "+" { plusCount += 1 } else { break }
            }
            let severity = plusCount > 0 ? min(plusCount, 3) : 1
            let body = String(seg.dropFirst(plusCount))
            let items = body.split(separator: ",").map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
            return (severity, items)
        }
    }

    /// `t` labels what could not be mapped, as importers.js does with its t(): a note naming My Calendar
    /// as the source, and an out-of-range temperature token. Twin of the Kotlin parameter.
    public static func parseMyCalendar(
        _ text: String?,
        t: (String, [String: Any?]) -> String = { key, values in I18n.t(key, values) }
    ) -> MyCalendarImportResult {
        let lines = (text ?? "").components(separatedBy: CharacterSet.newlines)
        struct RawEvent {
            let iso: String
            var event: String
        }
        var events: [RawEvent] = []
        var malformedLines = 0
        var currentIdx: Int? = nil

        for line in lines {
            if line.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { continue }
            let parts = line.components(separatedBy: "\t")
            var dateStr: String? = nil
            var eventStr: String? = nil
            var isNewRecord = false
            if parts.count >= 3 && Int(parts[0].trimmingCharacters(in: .whitespacesAndNewlines)) != nil {
                dateStr = parts[1]
                eventStr = parts.dropFirst(2).joined(separator: "\t")
                isNewRecord = true
            } else if parts.count == 2 {
                dateStr = parts[0]
                eventStr = parts[1]
                isNewRecord = true
            }
            let iso = (isNewRecord && dateStr != nil) ? parseMyCalDate(dateStr!) : nil
            if isNewRecord, iso == nil, let ds = dateStr,
               (try? Regex(MYCAL_DATE_SHAPE).wholeMatch(in: ds.trimmingCharacters(in: .whitespacesAndNewlines))) != nil {
                // A record whose date is shaped right but does not exist: skip it, glued to nothing.
                malformedLines += 1
                currentIdx = nil
                continue
            }
            if isNewRecord, let iso = iso, let evStr = eventStr?.trimmingCharacters(in: .whitespacesAndNewlines), !evStr.isEmpty {
                events.append(RawEvent(iso: iso, event: evStr))
                currentIdx = events.count - 1
            } else if let idx = currentIdx {
                events[idx].event += "\n" + line.trimmingCharacters(in: .whitespacesAndNewlines)
            } else {
                malformedLines += 1
            }
        }

        events.sort { $0.iso < $1.iso }

        struct MutableDay {
            var flow: String? = nil
            var bbt: Double? = nil
            var sex: SexEntry? = nil
            var symptoms: [String] = []
            var sympLevels: [String: Int] = [:]
            var notes: String? = nil
        }

        var daysMap: [String: MutableDay] = [:]
        var unmapped: [String: Int] = [:]
        func bumpUnmapped(_ tok: String) {
            unmapped[tok, default: 0] += 1
        }

        var periodsCount = 0
        var weightSkipped = 0
        var orphanEnds = 0
        var sympDaysSeen = Set<String>()
        var flowFromSymptom: [String: String] = [:]
        var openStart: String? = nil

        for evItem in events {
            let iso = evItem.iso
            let str = evItem.event.trimmingCharacters(in: .whitespacesAndNewlines)
            if str == "Period Starts" {
                openStart = iso
            } else if str == "Period Ends" {
                guard let start = openStart else {
                    orphanEnds += 1
                    continue
                }
                var d = start
                periodsCount += 1
                while true {
                    var day = daysMap[d] ?? MutableDay()
                    day.flow = "medium"
                    daysMap[d] = day
                    if d >= iso { break }
                    d = DateCore.addISO(d, 1)
                }
                openStart = nil
            } else if str.lowercased().hasPrefix("intercourse") {
                let lower = str.lowercased()
                let prot: String?
                if lower.contains("without condom") {
                    prot = "unprotected"
                } else if lower.contains("with condom") {
                    prot = "protected"
                } else {
                    prot = nil
                }
                var day = daysMap[iso] ?? MutableDay()
                day.sex = SexEntry(happened: true, protection: prot)
                daysMap[iso] = day
            } else if (try? Regex(#"^(?i)Weight:\s*([\d.]+)\s*(kg|lb)?"#).firstMatch(in: str)) != nil {
                weightSkipped += 1
            } else if let m = try? Regex(#"^Temperature:\s*([\d.]+)\s*(℉|°F|F|℃|°C|C)?"#).firstMatch(in: str),
                      let valSub = m[1].substring,
                      let rawVal = Double(valSub) {
                let unitRaw = m[2].substring.map(String.init) ?? ""
                let isF = unitRaw == "℉" || unitRaw == "°F" || unitRaw == "F"
                let c = isF ? (rawVal - 32.0) * 5.0 / 9.0 : rawVal
                let rounded = Double(CycleEngine.jsRound(c * 100.0)) / 100.0
                if (30.0...45.0).contains(rounded) {
                    var day = daysMap[iso] ?? MutableDay()
                    day.bbt = rounded
                    daysMap[iso] = day
                } else {
                    bumpUnmapped(t("importers.temperature.outOfRangeToken", ["value": String(valSub), "unit": isF ? "℉" : "℃"]))
                }
            } else if str.hasPrefix("Note:") {
                let textBody = String(str.dropFirst("Note:".count)).trimmingCharacters(in: .whitespacesAndNewlines)
                if !textBody.isEmpty {
                    var day = daysMap[iso] ?? MutableDay()
                    day.notes = day.notes != nil ? "\(day.notes!)\n\(textBody)" : textBody
                    daysMap[iso] = day
                }
            } else if str.hasPrefix("Symptoms:") || str.hasPrefix("Moods:") {
                let isSymp = str.hasPrefix("Symptoms:")
                let raw = String(str.dropFirst(isSymp ? "Symptoms:".count : "Moods:".count))
                let map = isSymp ? MYCAL_SYMPTOM_MAP : MYCAL_MOOD_MAP
                let groups = parseSeverityGroups(raw)
                var day = daysMap[iso] ?? MutableDay()
                var hadAny = false
                for (severity, items) in groups {
                    for item in items {
                        let key = item.lowercased()
                        if isSymp && (key == "flow" || key == "spotting") {
                            let tier = key == "spotting" ? "spotting" : flowTierFromSeverity(severity)
                            flowFromSymptom[iso] = maxFlowTier(flowFromSymptom[iso], tier)
                            continue
                        }
                        if let id = map[key] {
                            if !day.symptoms.contains(id) { day.symptoms.append(id) }
                            day.sympLevels[id] = max(day.sympLevels[id] ?? 0, severity)
                            hadAny = true
                        } else {
                            bumpUnmapped(item)
                            day.notes = day.notes != nil ? "\(day.notes!)\(t("importers.myCalendar.noteSeparator", [:]))\(item)" : t("importers.myCalendar.notImportedNote", ["item": item])
                        }
                    }
                }
                daysMap[iso] = day
                if hadAny { sympDaysSeen.insert(iso) }
            } else if str.hasPrefix("Medicine:") {
                let meds = String(str.dropFirst("Medicine:".count))
                    .split(separator: ",")
                    .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
                    .filter { !$0.isEmpty }
                if !meds.isEmpty {
                    var day = daysMap[iso] ?? MutableDay()
                    let note = t("importers.myCalendar.medicineNote", ["meds": meds.joined(separator: t("importers.myCalendar.listSeparator", [:]))])
                    day.notes = day.notes != nil ? "\(day.notes!)\(t("importers.myCalendar.noteSeparator", [:]))\(note)" : note
                    daysMap[iso] = day
                }
            } else {
                bumpUnmapped(str)
            }
        }

        // The last Start with no End: an export taken mid-period. Its start day is kept (importers.js).
        if let start = openStart {
            var day = daysMap[start] ?? MutableDay()
            day.flow = "medium"
            daysMap[start] = day
            periodsCount += 1
        }

        for (iso, tier) in flowFromSymptom {
            var day = daysMap[iso] ?? MutableDay()
            day.flow = tier
            daysMap[iso] = day
        }

        let outDays = daysMap.mapValues { m in
            DayEntry(
                flow: m.flow,
                bbt: m.bbt,
                symptoms: m.symptoms,
                sympLevels: m.sympLevels,
                sex: m.sex,
                notes: m.notes
            )
        }

        return MyCalendarImportResult(
            days: outDays,
            report: ImportReport(
                periodsCount: periodsCount,
                daysWithSymptoms: sympDaysSeen.count,
                weightSkipped: weightSkipped,
                malformedLines: malformedLines,
                orphanEnds: orphanEnds,
                unmapped: unmapped.map { UnmappedToken(token: $0.key, count: $0.value) }.sorted { $0.count > $1.count }
            )
        )
    }

    public struct HealthConnectBbtRecord: Equatable, Sendable {
        public let isoDate: String
        public let timeIso: String?
        public let celsius: Double
        public let dataOrigin: String?

        public init(isoDate: String, timeIso: String?, celsius: Double, dataOrigin: String? = nil) {
            self.isoDate = isoDate
            self.timeIso = timeIso
            self.celsius = celsius
            self.dataOrigin = dataOrigin
        }
    }

    public typealias HealthKitBbtRecord = HealthConnectBbtRecord

    public struct HealthConnectImportReport: Equatable, Sendable {
        public let importedCount: Int
        public let skippedOutOfRangeCount: Int
        public let sourceApps: [String]

        public init(importedCount: Int, skippedOutOfRangeCount: Int, sourceApps: [String]) {
            self.importedCount = importedCount
            self.skippedOutOfRangeCount = skippedOutOfRangeCount
            self.sourceApps = sourceApps
        }
    }

    public struct HealthConnectImportResult: Equatable, Sendable {
        public let days: [String: DayEntry]
        public let report: HealthConnectImportReport

        public init(days: [String: DayEntry], report: HealthConnectImportReport) {
            self.days = days
            self.report = report
        }
    }

    public static func mapHealthConnectRecordsToDays(_ records: [HealthConnectBbtRecord]?) -> HealthConnectImportResult {
        struct KeptReading {
            let value: Double
            let time: String?
        }
        var byDay: [String: KeptReading] = [:]
        var skippedOutOfRangeCount = 0
        var sourceAppsSet = Set<String>()
        var sourceApps: [String] = []

        for rec in records ?? [] {
            if !DateCore.isValidIsoDate(rec.isoDate) { continue }
            if let origin = rec.dataOrigin, sourceAppsSet.insert(origin).inserted {
                sourceApps.append(origin)
            }
            let rounded = Double(CycleEngine.jsRound(rec.celsius * 100.0)) / 100.0
            if rounded < 30.0 || rounded > 45.0 {
                skippedOutOfRangeCount += 1
                continue
            }
            let existing = byDay[rec.isoDate]
            if existing == nil {
                byDay[rec.isoDate] = KeptReading(value: rounded, time: rec.timeIso)
            } else if let candTime = rec.timeIso, let exTime = existing!.time, candTime < exTime {
                byDay[rec.isoDate] = KeptReading(value: rounded, time: rec.timeIso)
            }
        }

        let days = byDay.mapValues { r in DayEntry(bbt: r.value) }
        return HealthConnectImportResult(
            days: days,
            report: HealthConnectImportReport(
                importedCount: days.count,
                skippedOutOfRangeCount: skippedOutOfRangeCount,
                sourceApps: sourceApps
            )
        )
    }

    // MARK: - 4. Engine State/Profile Sanitizers & Note Dismissals (`src/engine.js` & `src/noteDismissals.js`)

    private static let CONTRACEPTION_METHODS: Set<String> = ["shortActing", "larc", "injectable", "copperIud"]
    private static let MENARCHE_MAX_YEARS_AGO: Int = 50
    public static let OPTIONAL_TAB_IDS: [String] = ["games", "screening"]   // "wiki" removed 2026-11-03
    public static let MAX_OPTIONAL_TABS: Int = 2
    public static let DEFAULT_ENABLED_TABS: [String] = ["games", "screening"] // Screening on by default since 2026-11-19 (engine.js)

    public static func sanitizeContraceptionState(
        method: String?,
        since: String?,
        stoppedAt: String? = nil
    ) -> ContraceptionState? {
        guard let method = method, CONTRACEPTION_METHODS.contains(method) else { return nil }
        guard let since = since, DateCore.isValidIsoDate(since) else { return nil }
        if let stoppedAt = stoppedAt, !DateCore.isValidIsoDate(stoppedAt) { return nil }
        return ContraceptionState(method: method, since: since, stoppedAt: stoppedAt)
    }

    public static func sanitizeMenarcheApprox(_ raw: String?, today: String = DateCore.todayISO()) -> String? {
        guard let raw = raw, DateCore.isValidIsoMonth(raw) else { return nil }
        if raw > String(today.prefix(7)) { return nil }
        if DateCore.diff("\(raw)-01", today) > MENARCHE_MAX_YEARS_AGO * 366 { return nil }
        return raw
    }

    public static func sanitizeEnabledTabs(_ raw: [String]?) -> [String] {
        guard let raw = raw else { return DEFAULT_ENABLED_TABS }
        let seen = Set(raw.filter { OPTIONAL_TAB_IDS.contains($0) })
        return Array(OPTIONAL_TAB_IDS.filter { seen.contains($0) }.prefix(MAX_OPTIONAL_TABS))
    }

    private static let NO_CYCLE: String = "none"
    private static let MAX_NOTE_ID_LENGTH: Int = 80

    private static func cycleKeyFor(_ lastStart: String?) -> String {
        if let lastStart = lastStart, !lastStart.isEmpty {
            return lastStart
        }
        return NO_CYCLE
    }

    public static func isNoteDismissed(_ dismissedFor: [String: String]?, _ noteId: String, _ lastStart: String?) -> Bool {
        dismissedFor?[noteId] == cycleKeyFor(lastStart)
    }

    public static func withNoteDismissed(
        _ dismissedFor: [String: String]?,
        _ noteId: String,
        _ lastStart: String?
    ) -> [String: String] {
        let key = cycleKeyFor(lastStart)
        var out: [String: String] = [:]
        for (k, v) in dismissedFor ?? [:] where v == key {
            out[k] = v
        }
        out[noteId] = key
        return out
    }

    public static func sanitizeNoteDismissals(_ raw: [String: String]?) -> [String: String] {
        guard let raw = raw else { return [:] }
        var out: [String: String] = [:]
        for (id, key) in raw {
            if id.count > MAX_NOTE_ID_LENGTH { continue }
            if key == NO_CYCLE || DateCore.isValidIsoDate(key) {
                out[id] = key
            }
        }
        return out
    }

    // MARK: - 5. Dots-and-Boxes AI & Pink Noise Audio (`src/games/dotsLogic.js` & `src/games/softNoise.js`)

    public static let DOTS_COLS: Int = 8
    public static let DOTS_ROWS: Int = 10
    public static let DOTS_GAP: Int = 46
    public static let DOTS_PAD: Int = 10

    public static let DOTS_ALL_EDGES: [String] = {
        var list: [String] = []
        for r in 0..<DOTS_ROWS {
            for c in 0..<(DOTS_COLS - 1) { list.append("h-\(r)-\(c)") }
        }
        for r in 0..<(DOTS_ROWS - 1) {
            for c in 0..<DOTS_COLS { list.append("v-\(r)-\(c)") }
        }
        return list
    }()

    public struct DotsGameState: Equatable, Sendable {
        public let drawn: [String: String]
        public let owners: [String: String]
        public let turn: String // "you" | "dashtan"

        public init(
            drawn: [String: String] = [:],
            owners: [String: String] = [:],
            turn: String = "you"
        ) {
            self.drawn = drawn
            self.owners = owners
            self.turn = turn
        }
    }

    public static func boxSides(_ r: Int, _ c: Int) -> [String] {
        ["h-\(r)-\(c)", "h-\(r + 1)-\(c)", "v-\(r)-\(c)", "v-\(r)-\(c + 1)"]
    }

    private static func boxesOfEdge(_ edge: String) -> [(Int, Int)] {
        let parts = edge.split(separator: "-")
        precondition(parts.count == 3, "Invalid edge key: \(edge)")
        let kind = parts[0]
        let r = Int(parts[1])!
        let c = Int(parts[2])!
        let candidates: [(Int, Int)] = kind == "h" ? [(r - 1, c), (r, c)] : [(r, c - 1), (r, c)]
        return candidates.filter { (br, bc) in
            (0..<(DOTS_ROWS - 1)).contains(br) && (0..<(DOTS_COLS - 1)).contains(bc)
        }
    }

    private static func sidesDrawnCount(_ drawn: Set<String>, _ r: Int, _ c: Int) -> Int {
        boxSides(r, c).filter { drawn.contains($0) }.count
    }

    public static func closesBoxes(_ drawn: Set<String>, _ edge: String) -> [(Int, Int)] {
        boxesOfEdge(edge).filter { (r, c) in sidesDrawnCount(drawn, r, c) == 3 }
    }

    private static func givesAwayCount(_ drawn: Set<String>, _ edge: String) -> Int {
        boxesOfEdge(edge).filter { (r, c) in sidesDrawnCount(drawn, r, c) == 2 }.count
    }

    /// dotsLogic.js chooseAiEdge: close a box if it can; else a line that gives nothing away; else the line
    /// that gives away fewest. Among equals the pick is RANDOM, as in the PWA: taking the first one drew
    /// the board row by row from the top, which is how it played until 2026-10-24.
    public static func chooseDotsAiEdge<G: RandomNumberGenerator>(_ drawn: Set<String>, using rng: inout G) -> String? {
        let free = DOTS_ALL_EDGES.filter { !drawn.contains($0) }
        if free.isEmpty { return nil }
        let closing = free.filter { !closesBoxes(drawn, $0).isEmpty }
        if !closing.isEmpty { return closing.randomElement(using: &rng) }
        let safe = free.filter { givesAwayCount(drawn, $0) == 0 }
        if !safe.isEmpty { return safe.randomElement(using: &rng) }
        let fewest = free.map { givesAwayCount(drawn, $0) }.min() ?? 0
        return free.filter { givesAwayCount(drawn, $0) == fewest }.randomElement(using: &rng)
    }

    public static func chooseDotsAiEdge(_ drawn: Set<String>) -> String? {
        var rng = SystemRandomNumberGenerator()
        return chooseDotsAiEdge(drawn, using: &rng)
    }

    public static func applyDotsMove(_ state: DotsGameState, _ edge: String, _ player: String) -> DotsGameState {
        if state.drawn[edge] != nil || state.turn != player { return state }
        let closed = closesBoxes(Set(state.drawn.keys), edge)
        var nextDrawn = state.drawn
        nextDrawn[edge] = player
        var nextOwners = state.owners
        for (r, c) in closed {
            nextOwners["\(r)-\(c)"] = player
        }
        let nextTurn = !closed.isEmpty ? player : (player == "you" ? "dashtan" : "you")
        return DotsGameState(drawn: nextDrawn, owners: nextOwners, turn: nextTurn)
    }

    public static let SOFT_NOISE_TARGET_RMS: Double = pow(10.0, -21.0 / 20.0)
    private static let SOFT_NOISE_WARMUP_SAMPLES: Int = 8192

    public static func generateSoftNoiseChannel(
        loopLength: Int,
        crossfadeLength: Int,
        randomProvider: () -> Double = { Double.random(in: 0.0..<1.0) }
    ) -> [Float] {
        precondition(
            loopLength > 0 && (1...loopLength).contains(crossfadeLength),
            "softNoiseChannel: need 0 < crossfadeLength (\(crossfadeLength)) <= loopLength (\(loopLength))"
        )
        let total = loopLength + crossfadeLength
        var raw = [Float](repeating: 0.0, count: total)
        var b0 = 0.0
        var b1 = 0.0
        var b2 = 0.0
        var b3 = 0.0
        var b4 = 0.0
        var b5 = 0.0
        var b6 = 0.0
        for i in (-SOFT_NOISE_WARMUP_SAMPLES)..<total {
            let white = randomProvider() * 2.0 - 1.0
            b0 = 0.99886 * b0 + white * 0.0555179
            b1 = 0.99332 * b1 + white * 0.0750759
            b2 = 0.96900 * b2 + white * 0.1538520
            b3 = 0.86650 * b3 + white * 0.3104856
            b4 = 0.55000 * b4 + white * 0.5329522
            b5 = -0.7616 * b5 - white * 0.0168980
            let pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362
            b6 = white * 0.115926
            if i >= 0 { raw[i] = Float(pink) }
        }
        var out = Array(raw[0..<loopLength])
        for i in 0..<crossfadeLength {
            let phase = (Double(i) / Double(crossfadeLength)) * (.pi / 2.0)
            out[i] = Float(Double(raw[i]) * sin(phase) + Double(raw[loopLength + i]) * cos(phase))
        }
        var sumSquares = 0.0
        for i in 0..<loopLength {
            let d = Double(out[i])
            sumSquares += d * d
        }
        let rms = sqrt(sumSquares / Double(loopLength))
        let gain = rms > 0.0 ? Float(SOFT_NOISE_TARGET_RMS / rms) : 1.0
        for i in 0..<loopLength {
            out[i] *= gain
        }
        return out
    }

    // MARK: - 6. Default Doctors, Wiki/Screening Meta, & Attachment Guards

    public static let SUGGESTED_DOCTOR_ID_PREFIX: String = "safe-doc-"
    public static let WORDS_PER_MINUTE: Int = 180
    public static let MAX_ATTACHMENT_BYTES: Int64 = 8_000_000

    public static let SCREENING_CODE_OVERRIDES: [String: String] = [
        "endo": "4Ds",
        "findrisc": "FINDRISC"
    ]

    public static func isSuggestedDoctorId(_ doctorId: String?) -> Bool {
        guard let doctorId = doctorId else { return false }
        return doctorId.hasPrefix(SUGGESTED_DOCTOR_ID_PREFIX)
    }

    public static func shouldShowSuggestedDoctors(_ locale: String?) -> Bool {
        LocaleDigits.baseLanguage(locale) == "fa"
    }

    public static func estimateWikiReadMinutes(_ text: String) -> Int {
        let words = text.trimmingCharacters(in: .whitespacesAndNewlines)
            .components(separatedBy: .whitespacesAndNewlines)
            .filter { !$0.isEmpty }
            .count
        return max(1, CycleEngine.jsRound(Double(words) / Double(WORDS_PER_MINUTE)))
    }

    public static func deriveScreeningClinicalCode(_ id: String, _ title: String?) -> String? {
        if let over = SCREENING_CODE_OVERRIDES[id] { return over }
        guard let title = title else { return nil }
        guard let m = try? Regex(#"\(([^()]+)\)\s*$"#).firstMatch(in: title),
              let sub = m[1].substring else { return nil }
        let inside = String(sub).trimmingCharacters(in: .whitespacesAndNewlines)
        return (try? Regex(#"[A-Za-z]"#).firstMatch(in: inside)) != nil ? inside : nil
    }

    public static func estimateScreeningMinutes(_ questionCount: Int) -> Double {
        max(1.0, Double(CycleEngine.jsRound((Double(questionCount) / 6.0) * 2.0)) / 2.0)
    }

    public struct AttachmentMeta: Codable, Equatable, Sendable {
        public let id: String
        public let name: String
        public let mime: String
        public let sizeBytes: Int64
        public let dataUrl: String?

        public init(id: String, name: String, mime: String, sizeBytes: Int64, dataUrl: String?) {
            self.id = id
            self.name = name
            self.mime = mime
            self.sizeBytes = sizeBytes
            self.dataUrl = dataUrl
        }
    }

    public static func validateAttachmentSize(_ sizeBytes: Int64) -> Bool {
        precondition(sizeBytes >= 0, "Attachment size must not be negative")
        return sizeBytes <= MAX_ATTACHMENT_BYTES
    }

    public static func filterExportableAttachments(_ attachments: [String: AttachmentMeta]?) -> [String: AttachmentMeta] {
        guard let attachments = attachments else { return [:] }
        return attachments.filter { (_, meta) in
            guard let url = meta.dataUrl, !url.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else {
                return false
            }
            return validateAttachmentSize(meta.sizeBytes)
        }
    }
}
