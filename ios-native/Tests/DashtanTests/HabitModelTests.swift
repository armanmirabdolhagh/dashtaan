import Testing
import Foundation
@testable import Dashtan

/// The Calendar's «پیشنهادهای امروز» against habits-golden.json (scripts/native-parity-habits-golden.mjs:
/// digital-twin.js getTodayActions for every rich patient, a twin state each, two hours), plus the
/// card's write rule. Twin of `HabitModelTest.kt`.
extension DashtanTests {
@Suite("Habit model", .serialized)
struct HabitModelTests {
    static func passthrough(_ twin: Any?) throws -> String {
        String(data: try JSONSerialization.data(withJSONObject: ["twin": twin ?? NSNull()]), encoding: .utf8)!
    }

    @Test("today's suggestions match the PWA")
    func golden() throws {
        let catalog = try ReportGoldenTests.catalog()
        let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
        let golden = try InsightsModelGoldenTests.load("habits-golden.json")
        let today = try #require(golden["today"] as? String)
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(today)
        defer { DateCore.setToday(prevToday) }
        var failures: [String] = []
        for g in golden["cases"] as? [[String: Any]] ?? [] {
            let seed = "\(g["seed"] ?? "")"
            let (a, days) = try InsightsModelGoldenTests.analyze(try #require(bySeed[seed]))
            let pass = try Self.passthrough(g["twin"])
            for (hour, want) in g["actions"] as? [String: [String]] ?? [:] {
                let got = HabitModel.todayActions(.init(a: a, days: days, today: today, hour: Int(hour), passthroughJson: pass, catalog: catalog)).map(\.id)
                if got != want, failures.count < 30 { failures.append("seed \(seed) hour \(hour): js=\(want) swift=\(got)") }
            }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }

    @Test("a tick records every action shown, the hour on ticked ones only, and keeps the other twin fields")
    func toggle() throws {
        let start = #"{"twin":{"graceModeActive":true,"clinicalLabs":{"amh":2},"actionHistory":[{"date":"2026-10-20","actions":[{"id":"x","completed":true,"hour":7}]}]},"tests":[]}"#
        let t = HabitModel.Toggle(id: "b", shown: ["a", "b", "c"], today: "2026-10-25", hour: 21)
        let once = HabitModel.withToggled(start, t)
        let twin = HabitModel.twin(once)
        #expect(!twin.graceModeActive) // rest mode retired 2026-11-19: a stored true is ignored
        #expect(Passthrough.get(once, "twin")?.object?["clinicalLabs"] != nil)
        #expect(Passthrough.get(once, "tests") != nil)
        let todayEntry = try #require(twin.actionHistory.last)
        #expect(todayEntry.date == "2026-10-25")
        #expect(todayEntry.actions.map(\.id) == ["a", "b", "c"])
        #expect(todayEntry.actions.map(\.completed) == [false, true, false])
        #expect(todayEntry.actions.map(\.hour) == [nil, 21, nil])
        let twice = HabitModel.twin(HabitModel.withToggled(once, t))
        #expect(twice.actionHistory.count == 2)
        #expect(twice.actionHistory.last?.actions.allSatisfy { !$0.completed } == true)
    }
}
}
