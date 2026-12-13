import Foundation

/// The Calendar's «پیشنهادهای امروز» (DailyHabit.jsx + digital-twin.js getTodayActions + twin-storage.js):
/// three small things she can do today, picked from her phase, energy, symptoms, life stage and what she
/// has done before. The twin state lives where the PWA backup keeps it (`twin` in the passthrough JSON),
/// so a backup carries her history both ways. Golden-tested against getTodayActions (habits-golden.json).
/// Under decoy the card is absent and the state is never read. Twin of `HabitModel.kt`.
public enum HabitModel {
    typealias BCI = BreastCheckTwinAndImporters

    /// twin-storage.js: the five priorities, in the order getTodayActions sorts ties by.
    static let priorityCategories = ["sleep", "movement", "nutrition", "stress", "cycle"]
    static let maxHistory = 90

    /// One row on the card: the action, and whether she has ticked it today.
    public struct Row: Equatable, Sendable { public let id: String; public let titleKey: String; public let descKey: String; public let category: String; public let done: Bool }

    public struct Request {
        public let a: AnalyzeResult
        public let days: [String: DayEntry]
        public let today: String
        public let hour: Int?
        public let passthroughJson: String?
        public let catalog: Catalog
        public init(a: AnalyzeResult, days: [String: DayEntry], today: String, hour: Int?, passthroughJson: String?, catalog: Catalog) {
            self.a = a; self.days = days; self.today = today; self.hour = hour; self.passthroughJson = passthroughJson; self.catalog = catalog
        }
    }

    /// twin-storage.js sanitizeTwinState, for the fields the card reads.
    public static func twin(_ passthroughJson: String?) -> BreastCheckTwinAndImporters.TwinState {
        let raw = Passthrough.get(passthroughJson, "twin")?.object ?? [:]
        let history: [BCI.TwinDayHistory] = (raw["actionHistory"]?.array ?? []).compactMap { e in
            guard let o = e.object, let date = o["date"]?.string, let acts = o["actions"]?.array else { return nil }
            let actions: [BCI.TwinActionLog] = acts.compactMap { x in
                guard let ao = x.object, let id = ao["id"]?.string else { return nil }
                let hour = ao["hour"]?.number.flatMap { $0 == $0.rounded() && (0...23).contains(Int($0)) ? Int($0) : nil }
                return BCI.TwinActionLog(id: id, completed: ao["completed"]?.bool == true, hour: hour)
            }
            return BCI.TwinDayHistory(date: date, actions: actions)
        }.suffix(maxHistory).map { $0 }
        let prio = raw["priorities"]?.object ?? [:]
        var priorities: [String: Int?] = [:]
        for k in priorityCategories {
            let v = prio[k]?.number
            priorities[k] = v.flatMap { (1...5).contains($0) ? Int($0) : nil }
        }
        return BCI.TwinState(priorities: priorities, actionHistory: history,
                             graceModeActive: false /* rest mode retired 2026-11-19 */, advancedPoolEnabled: raw["advancedPoolEnabled"]?.bool == true)
    }

    /// digital-twin.js getTodayActions: up to three actions, in the order the card shows them.
    public static func todayActions(_ req: Request) -> [Catalog.DailyAction] {
        let catalog = req.catalog.dailyActions ?? []
        let twin = twin(req.passthroughJson)
        let a = req.a, days = req.days, today = req.today
        let yesterday = DateCore.addISO(today, -1)
        var current = days[today]?.symptoms ?? []
        if current.isEmpty { current = days[yesterday]?.symptoms ?? [] }
        current = withAnticipatedSymptoms(a, current)
        let energy = days[today]?.energy ?? days[yesterday]?.energy ?? 3
        // Highest importance first; the stable sort keeps twin-storage's key order between equals.
        let priorities = priorityCategories.compactMap { k in twin.priorities[k].flatMap { $0 }.map { (k, $0) } }
            .enumerated().sorted { $0.element.1 != $1.element.1 ? $0.element.1 > $1.element.1 : $0.offset < $1.offset }.map { $0.element.0 }
        let recent = (1...3).flatMap { i in twin.actionHistory.first { $0.date == DateCore.addISO(today, -i) }?.actions.map(\.id) ?? [] }
        var audiences: [String] = []
        if a.pregnantActive { audiences.append("pregnant") }
        if a.postpartumActive { audiences.append("postpartum") }
        if a.breastfeeding { audiences.append("breastfeeding") }
        if a.developmentallyNormal { audiences.append("adolescent") }
        if BCI.painLoggedRecently(days, today: today) { audiences.append("inPain") }
        if BCI.weaknessLoggedRecently(days, today: today) { audiences.append("weak") }
        let picked = BCI.selectDailyActions(
            catalog: catalog.map(\.spec), phase: normalizePhase(ForecastAndProfile.claimablePhase(a)), energy: energy,
            priorities: priorities, today: today, actionHistory: recent, graceModeActive: twin.graceModeActive,
            currentSymptoms: current, recentSymptoms: BCI.recentSymptomIds(days, today: today),
            advancedPoolEnabled: twin.advancedPoolEnabled, habitWeights: BCI.computeHabitWeights(twin.actionHistory),
            hourWeights: BCI.computeHourAffinity(twin.actionHistory, hour: req.hour), restrictedAudiences: audiences)
        let byId = Dictionary(catalog.map { ($0.id, $0) }, uniquingKeysWith: { l, _ in l })
        return picked.compactMap { byId[$0.id] }
    }

    /// The card's rows, with today's ticks from the twin history.
    public static func rows(_ req: Request) -> [Row] {
        let done = Set(twin(req.passthroughJson).actionHistory.first { $0.date == req.today }?.actions.filter(\.completed).map(\.id) ?? [])
        return todayActions(req).map { Row(id: $0.id, titleKey: $0.titleKey, descKey: $0.descKey, category: $0.category, done: done.contains($0.id)) }
    }

    public struct Toggle: Sendable {
        public let id: String
        public let shown: [String]
        public let today: String
        public let hour: Int
        public init(id: String, shown: [String], today: String, hour: Int) { self.id = id; self.shown = shown; self.today = today; self.hour = hour }
    }

    /// DailyHabit.jsx toggleAction: today's entry records every action SHOWN, ticked or not (the habit
    /// weights learn from what was offered and left), with the hour on the ticked ones only. Every other
    /// twin field is kept exactly as it came; the history keeps its last 90 days.
    public static func withToggled(_ passthroughJson: String?, _ t: Toggle) -> String {
        var raw = Passthrough.get(passthroughJson, "twin")?.object ?? [:]
        var history = raw["actionHistory"]?.array ?? []
        let todayEntry = history.first { $0.object?["date"]?.string == t.today }?.object
        var done = Set((todayEntry?["actions"]?.array ?? []).compactMap { x -> String? in
            guard let o = x.object, o["completed"]?.bool == true else { return nil }
            return o["id"]?.string
        })
        if done.contains(t.id) { done.remove(t.id) } else { done.insert(t.id) }
        let actions: [JSONValue] = t.shown.map { id in
            var o: [String: JSONValue] = ["id": .string(id), "completed": .bool(done.contains(id))]
            if done.contains(id) { o["hour"] = .number(Double(t.hour)) }
            return .object(o)
        }
        let entry = JSONValue.object(["date": .string(t.today), "actions": .array(actions)])
        if let i = history.firstIndex(where: { $0.object?["date"]?.string == t.today }) { history[i] = entry } else { history.append(entry) }
        raw["actionHistory"] = .array(Array(history.suffix(maxHistory)))
        return Passthrough.with(passthroughJson, "twin", .object(raw))
    }

    /// digital-twin.js normalizePhase: unknown or absent → follicular; pms → luteal.
    static func normalizePhase(_ phase: String?) -> String {
        guard let p = phase, ["menstrual", "follicular", "ovulation", "luteal", "pms"].contains(p) else { return "follicular" }
        return p == "pms" ? "luteal" : p
    }

    /// digital-twin.js withAnticipatedSymptoms: in her PMS window, the symptom her own history predicts counts as present.
    static func withAnticipatedSymptoms(_ a: AnalyzeResult, _ current: [String]) -> [String] {
        guard ForecastAndProfile.claimablePhase(a) == "pms", let id = NotificationsAndWidgets.personalizedPhaseSymptom(a), !current.contains(id) else { return current }
        return current + [id]
    }
}
