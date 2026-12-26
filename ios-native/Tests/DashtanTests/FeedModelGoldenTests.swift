import Testing
import Foundation
@testable import Dashtan

/// Every notification-centre card src/feed.js builds for the 120 rich-golden patients at two clocks
/// (test/fixtures/native-parity/feed-golden.json, scripts/native-parity-feed-golden.mjs), rebuilt by
/// FeedModel from the same days and analyze() inputs. Swift twin of `FeedModelGoldenTest.kt`.
extension DashtanTests {
@Suite("Feed model golden", .serialized)
struct FeedModelGoldenTests {
    typealias Shared = InsightsModelGoldenTests

    @Test("every card matches feed.js")
    func everyCard() throws {
        let rich = try Shared.load("analyze-rich-golden.json")
        let golden = try Shared.load("feed-golden.json")
        let today = try #require(golden["today"] as? String)
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday(), prevLocale = I18n.locale
        DateCore.setToday(today)
        let bundles = Shared.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var failures: [String] = []
        var cards = 0
        for g in golden["cases"] as? [[String: Any]] ?? [] {
            let seed = "\(g["seed"] ?? "")"
            let (a, days) = try Shared.analyze(try #require(bySeed[seed]))
            let hour = (g["hour"] as? NSNumber)?.intValue ?? 0
            let got = FeedModel.cardsForToday(FeedModel.Request(
                a: a, days: days, today: today, visitDue: g["visitDue"] as? Bool ?? false, calSystem: "jalali",
                lastExportMillis: (g["lastExportMillis"] as? NSNumber).map { Int64($0.doubleValue) },
                nowMillis: Int64((g["nowMs"] as? NSNumber)?.doubleValue ?? 0), localHour: hour,
                localDayOfMonth: Int(today.suffix(2)) ?? 1,
                dailyQuote: g["dailyQuote"] as? Bool ?? false, quotes: NativeBackgroundRefreshCoordinator.quotes(for: "fa")))
            let want = g["items"] as? [[String: Any]] ?? []
            cards += want.count
            func check(_ what: String, _ w: String?, _ v: String?) { if w != v && failures.count < 40 { failures.append("seed \(seed) @\(hour) \(what):\n  js=\(w ?? "nil")\n  swift=\(v ?? "nil")") } }
            check("ids", want.map { $0["id"] as? String ?? "" }.joined(separator: ","), got.map(\.id).joined(separator: ","))
            for (w, c) in zip(want, got) {
                check("\(c.id).tone", w["tone"] as? String, c.tone)
                check("\(c.id).icon", w["icon"] as? String, c.icon)
                check("\(c.id).title", w["title"] as? String, c.title)
                check("\(c.id).text", w["text"] as? String, c.text)
                check("\(c.id).action", w["action"] as? String, c.action)
                check("\(c.id).actionLabel", w["actionLabel"] as? String, c.actionLabel)
            }
        }
        #expect(cards > 500)
        #expect(failures.isEmpty, "\(failures.count) mismatches\n\(failures.joined(separator: "\n"))")
    }

    /// feed.js longCycleReason (2026-12-23): one card for a long cycle, the most specific first, each with the button and danger signs.
    @Test("a long cycle gets one card")
    func oneLongCycleCard() throws {
        let prevLocale = I18n.locale
        let bundles = Shared.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        let rich = try Shared.load("analyze-rich-golden.json")
        var base = try Shared.analyze(try #require((rich["cases"] as? [[String: Any]])?.first)).0
        base.unusuallyLongCycle = true
        base.noPeriodNote = nil; base.noPeriodAskNote = nil; base.emergencyPillLateNote = nil; base.perimenopausePregnancyNote = nil
        var pill = base; pill.emergencyPillLateNote = DaysLateNote(daysLate: 9)
        var ask = pill; ask.noPeriodAskNote = DaysSinceNote(daysSince: 95)
        var long = base; long.noPeriodNote = NoPeriodNote(daysSince: 95, threshold: 90)
        let longIds: Set<String> = ["noPeriodLong", "noPeriodAsk", "emergencyPillLate", "periPregnancyTest", "unusuallyLongCycle"]
        for (a, id) in [(base, "unusuallyLongCycle"), (pill, "emergencyPillLate"), (ask, "noPeriodAsk"), (long, "noPeriodLong")] {
            let cards = FeedModel.cardsForToday(FeedModel.Request(a: a, days: [:], today: "2026-06-01", visitDue: false, calSystem: "jalali",
                lastExportMillis: nil, nowMillis: 0, localHour: 12, localDayOfMonth: 1)).filter { longIds.contains($0.id) }
            #expect(cards.map(\.id) == [id])
            #expect(cards.first?.action == "openPregnancySettings")
            #expect(cards.first?.text.hasSuffix(I18n.t("feed.alert.possiblePregnancy.warningSuffix")) == true)
        }
    }
}
}
