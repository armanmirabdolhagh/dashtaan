import Testing
import Foundation
@testable import Dashtan

/// The fast log at the top of today's day sheet against fastlog-golden.json
/// (scripts/native-parity-fastlog-golden.mjs: FastLog.jsx's controls, quick symptoms, setup footer and
/// its goal per rich patient). Twin of `FastLogGoldenTest.kt`.
extension DashtanTests {
@Suite("Fast log golden", .serialized)
struct FastLogGoldenTests {
    static func profile(_ any: Any?) -> UserProfile? {
        guard let p = any as? [String: Any], let stage = p["lifeStage"] as? String else { return nil }
        return UserProfile(lifeStage: stage, intents: p["intents"] as? [String] ?? [], drspPromptSince: p["drspPromptSince"] as? String)
    }

    @Test("the fast log offers what FastLogPanel offers")
    func golden() throws {
        let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
        let golden = try InsightsModelGoldenTests.load("fastlog-golden.json")
        let today = try #require(golden["today"] as? String)
        let defaults = try #require(golden["defaultEnabledSymptoms"] as? [String])
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(today)
        defer { DateCore.setToday(prevToday) }
        var failures: [String] = []
        for g in golden["cases"] as? [[String: Any]] ?? [] {
            let seed = "\(g["seed"] ?? "")"
            let (a, days) = try InsightsModelGoldenTests.analyze(try #require(bySeed[seed]))
            let p = Self.profile(g["profile"])
            let controls = ForecastAndProfile.fastLogControls(.init(profile: p, a: a, entry: days[today],
                drspEnabled: g["drspEnabled"] as? Bool ?? false, isDecoy: g["isDecoy"] as? Bool ?? false, today: today))
            let symptoms = ForecastAndProfile.topSymptomIds(a, fallback: g["enabledSymptoms"] as? [String] ?? defaults)
            let goal = ForecastAndProfile.symptothermalGoalKey(controls, trackingGoal: a.trackingGoal)
            let ok = controls == (g["controls"] as? [String] ?? []) && symptoms == (g["symptoms"] as? [String] ?? [])
                && (p == nil) == (g["setupNeeded"] as? Bool ?? false) && goal == g["goalKey"] as? String
            if !ok, failures.count < 30 { failures.append("seed \(seed): js=\(g["controls"] ?? "") \(g["symptoms"] ?? "") \(g["goalKey"] ?? "nil") swift=\(controls) \(symptoms) \(goal ?? "nil")") }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }
}
}
