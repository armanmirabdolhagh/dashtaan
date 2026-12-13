import Testing
import Foundation
@testable import Dashtan

/// The two Insights additions of 2026-11-24, against the PWA MOUNTED and tapped open
/// (test/fixtures/native-parity/insights-extras-golden.json, scripts/native-parity-insights-extras-golden.mjs):
/// the confidence explanation with «ثبت پریودهای قبلی», and the «؟» phase explanation with her usual
/// premenstrual symptoms under the PMS one (the adolescent gate included, in `extra`).
/// Twin of `InsightsExtrasGoldenTest.kt`.
extension DashtanTests {
@Suite("Insights extras golden", .serialized)
struct InsightsExtrasGoldenTests {
    private static func norm(_ s: String?) -> String? {
        s?.split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    }

    private static func withFa(_ body: () throws -> Void) rethrows {
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        let prevToday = DateCore._getRawToday(), prevLocale = I18n.locale
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        try body()
    }

    /// Compares one rendered page (nil = the "come back later" card) with what the model builds.
    private static func compare(_ label: String, _ want: Any?, _ a: AnalyzeResult, _ days: [String: DayEntry], _ today: String,
                                _ catalog: Catalog, _ failures: inout [String]) {
        func check<T: Equatable>(_ what: String, _ w: T, _ got: T) {
            if w != got && failures.count < 40 { failures.append("\(label) \(what):\n  js=\(w)\n  swift=\(got)") }
        }
        let empty = InsightsModel.empty(a)
        guard let w = want as? [String: Any] else { check("empty", true, empty != nil); return }
        check("hasPage", true, empty == nil)
        let page = InsightsModel.build(InsightsModel.Request(a: a, days: days, today: today, profile: nil, trackingGoal: "track",
                                                             calSystem: "jalali", enabledTabs: ["games"], noteDismissals: [:]))
        let conf = w["confidence"] as? [String: Any] ?? [:]
        check("confidence lines", InsightsModelGoldenTests.strs(conf["lines"]).map { norm($0) }, page.confidenceExplainer.map { norm($0) })
        let pp = conf["pastPeriods"] as? [String: Any]
        check("pastPeriods", pp.map { [norm($0["hint"] as? String), norm($0["action"] as? String), $0["opens"] as? String] },
              page.confidencePastPeriods.map { [norm($0.hint), norm($0.action), $0.opensTab] })
        let ph = w["phase"] as? [String: Any]
        check("phase explanation", norm(ph?["text"] as? String), norm(page.phaseExplanation))
        check("usual symptoms", norm(ph?["usual"] as? String), norm(InsightsModel.usualSymptomsLine(page, catalog)))
    }

    @Test("the opened cards match the mounted PWA")
    func openedCards() throws {
        try Self.withFa {
            let catalog = try ReportGoldenTests.catalog()
            let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
            let golden = try InsightsModelGoldenTests.load("insights-extras-golden.json")
            let today = try #require(golden["today"] as? String)
            DateCore.setToday(today)
            let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
            var failures: [String] = []
            var pastPeriodsSeen = 0, usualSeen = 0
            for g in golden["cases"] as? [[String: Any]] ?? [] {
                let seed = "\(g["seed"] ?? "")"
                let (a, days) = try InsightsModelGoldenTests.analyze(try #require(bySeed[seed]))
                if let page = g["page"] as? [String: Any] {
                    if (page["confidence"] as? [String: Any])?["pastPeriods"] is [String: Any] { pastPeriodsSeen += 1 }
                    if (page["phase"] as? [String: Any])?["usual"] is String { usualSeen += 1 }
                }
                Self.compare("seed \(seed)", g["page"], a, days, today, catalog, &failures)
            }
            for x in golden["extra"] as? [[String: Any]] ?? [] {
                var (a, _) = try InsightsModelGoldenTests.analyze(try #require(bySeed["\(x["seed"] ?? "")"]))
                let patch = x["patch"] as? [String: Any] ?? [:]
                a.phase = patch["phase"] as? String
                a.developmentallyNormal = patch["developmentallyNormal"] as? Bool ?? false
                a.symptomPatterns = (patch["symptomPatterns"] as? [[String: Any]] ?? []).map { o in
                    SymptomPattern(id: o["id"] as? String ?? "", pattern: o["pattern"] as? String ?? "", cycles: (o["cycles"] as? NSNumber)?.intValue ?? 0,
                                   premMean: (o["premMean"] as? NSNumber)?.doubleValue, baseMean: (o["baseMean"] as? NSNumber)?.doubleValue)
                }
                Self.compare("extra \(x["name"] ?? "")", x["page"], a, [:], today, catalog, &failures)
            }
            #expect(failures.isEmpty, "\(failures.count) mismatches\n\(failures.joined(separator: "\n"))")
            // The fixture must keep exercising both additions, or this suite would pass on nothing.
            #expect(pastPeriodsSeen > 0, "past-periods cases: \(pastPeriodsSeen)")
            #expect(usualSeen > 0, "usual-symptom cases: \(usualSeen)")
        }
    }

    @Test("usualPmsSymptomIds shares the push's gate")
    func sharedGate() throws {
        let p = { (id: String, cycles: Int, kind: String) in SymptomPattern(id: id, pattern: kind, cycles: cycles, premMean: 0.8, baseMean: 0.1) }
        var a = CycleEngine.analyze(days: [:])
        a.symptomPatterns = [p("bloating", 5, "premenstrual"), p("headache", 4, "premenstrual"), p("acne", 2, "premenstrual"),
                             p("cramps", 3, "midcycle"), p("fatigue", 3, "premenstrual"), p("breast_tender", 3, "premenstrual")]
        a.developmentallyNormal = false
        #expect(NotificationsAndWidgets.usualPmsSymptomIds(a) == ["bloating", "headache", "fatigue"])
        #expect(NotificationsAndWidgets.USUAL_PMS_SYMPTOMS_MAX == 3)
        var teen = a
        teen.developmentallyNormal = true
        #expect(NotificationsAndWidgets.usualPmsSymptomIds(teen).isEmpty)
        #expect(NotificationsAndWidgets.personalizedPhaseSymptom(teen) == nil)
        #expect(NotificationsAndWidgets.usualPmsSymptomIds(nil).isEmpty)
    }
}
}
