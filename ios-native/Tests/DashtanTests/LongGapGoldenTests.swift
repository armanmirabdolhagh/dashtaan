import Testing
import Foundation
@testable import Dashtan

/// A bleed after a year or more without one, against longgap-golden.json (scripts/native-parity-longgap-golden.mjs):
/// the note, the dates and phase it holds back, and the card. Twin of `LongGapGoldenTest.kt`.
extension DashtanTests {
@Suite("Long-gap bleed golden", .serialized)
struct LongGapGoldenTests {
    typealias Shared = InsightsModelGoldenTests

    @Test("every long-gap case matches the PWA")
    func everyCase() throws {
        let golden = try Shared.load("longgap-golden.json")
        let prevToday = DateCore._getRawToday(), prevLocale = I18n.locale
        let bundles = Shared.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var failures: [String] = []
        let cases = golden["cases"] as? [[String: Any]] ?? []
        #expect(!cases.isEmpty, "the golden has cases")
        for c in cases {
            let today = try #require(c["today"] as? String)
            DateCore.setToday(today)
            let (a, days) = try Shared.analyze(c)
            let windows = ForecastAndProfile.forecastWindows(a)
            let cards = FeedModel.cardsForToday(FeedModel.Request(
                a: a, days: days, today: today, visitDue: false, calSystem: "jalali", lastExportMillis: nil,
                nowMillis: 0, localHour: 9, localDayOfMonth: Int(today.suffix(2)) ?? 1, dailyQuote: false, quotes: []))
            let card = cards.first { $0.id == "bleedAfterLongGap" }
            let wantCard = c["card"] as? [String: Any]
            func check<T: Equatable>(_ what: String, _ want: T?, _ got: T?) {
                if want != got { failures.append("\(c["name"] ?? "") \(what): js=\(String(describing: want)) swift=\(String(describing: got))") }
            }
            let wantNote = try (c["note"] as? [String: Any]).map {
                try JSONDecoder().decode(BleedAfterLongGap.self, from: JSONSerialization.data(withJSONObject: $0))
            }
            check("note", wantNote, a.bleedAfterLongGap)
            check("periodDateApplies", c["periodDateApplies"] as? Bool, ForecastAndProfile.periodDateApplies(a))
            check("claimablePhase", c["claimablePhase"] as? String, ForecastAndProfile.claimablePhase(a))
            check("pmsClaimApplies", c["pmsClaimApplies"] as? Bool, ForecastAndProfile.pmsClaimApplies(a))
            check("has a headline", c["headline"] is String, ForecastAndProfile.nextPeriodHeadline(a, today: today).key != nil)
            check("predicted period days", c["predictedPeriodDays"] as? Int, windows.predictedPeriod.count)
            check("PMS days", c["pmsDays"] as? Int, windows.pms.count)
            check("fertile days", c["fertileDays"] as? Int, windows.fertile.count)
            check("fertile window", c["hasFertileWindow"] as? Bool, ForecastAndProfile.calendarFertileWindow(a) != nil)
            check("card", wantCard.map { [$0["tone"], $0["title"], $0["text"]].map { $0 as? String } }, card.map { [$0.tone, $0.title, $0.text] })
            check("predicted-date card", c["predictedDateCard"] as? Bool, cards.contains { $0.id == "predictionPending" })
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }
}
}
