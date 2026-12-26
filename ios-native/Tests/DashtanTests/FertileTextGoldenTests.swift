import Testing
import Foundation
@testable import Dashtan

/// Which text the fertile card and the push carry, against fertiletext-golden.json
/// (scripts/native-parity-fertiletext-golden.mjs): forecast.js fertileAlertTextKey for hand-built patients that
/// reach every branch (usual, bleeding-day, irregular calendar-only, its keep-logging form), and the card under
/// the calendar that day (forecast.js phaseCardKey).
/// Twin of `FertileTextGoldenTest.kt`.
extension DashtanTests {
@Suite("Fertile text golden", .serialized)
struct FertileTextGoldenTests {
    @Test("the fertile card/push text choice matches the PWA")
    func golden() throws {
        let golden = try InsightsModelGoldenTests.load("fertiletext-golden.json")
        let prevToday = DateCore._getRawToday()
        defer { DateCore.setToday(prevToday) }
        var failures: [String] = []
        let cases = golden["cases"] as? [[String: Any]] ?? []
        #expect(!cases.isEmpty, "the golden has cases")
        for c in cases {
            let today = try #require(c["today"] as? String)
            DateCore.setToday(today)
            let (a, _) = try InsightsModelGoldenTests.analyze(c)
            let got = ForecastAndProfile.fertileAlertTextKey(a, today)
            let want = c["key"] as? String
            if got != want { failures.append("\(c["name"] ?? ""): js=\(want ?? "nil") swift=\(got)") }
            let card = ForecastAndProfile.phaseCardKey(a, today)
            let wantCard = c["card"] as? String
            if card != wantCard { failures.append("\(c["name"] ?? ""), card: js=\(wantCard ?? "nil") swift=\(card ?? "nil")") }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }
}
}
