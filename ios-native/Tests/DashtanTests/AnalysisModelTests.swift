import Testing
import Foundation
@testable import Dashtan

/// «تحلیل کامل سیکل» against analysis-golden.json (scripts/native-parity-analysis-golden.mjs: the
/// rendered <CycleAnalysis> per rich patient, as ordered blocks of text and spoken labels).
/// Twin of `AnalysisModelTest.kt`.
extension DashtanTests {
@Suite("Analysis model", .serialized)
struct AnalysisModelTests {
    @Test("every block and sentence matches the PWA")
    func golden() throws {
        let catalog = try ReportGoldenTests.catalog()
        let root = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources")
        let guide = try JSONDecoder().decode(AnalysisModel.IrregularGuide.self,
                                             from: Data(contentsOf: root.appendingPathComponent("content/irregularGuide.fa.json")))
        let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
        let golden = try InsightsModelGoldenTests.load("analysis-golden.json")
        let today = try #require(golden["today"] as? String)
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(today)
        let prevLocale = I18n.locale
        I18n.install { l in try? Data(contentsOf: root.appendingPathComponent("i18n/\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var failures: [String] = []
        for g in golden["cases"] as? [[String: Any]] ?? [] {
            let seed = "\(g["seed"] ?? "")"
            let (a, days) = try InsightsModelGoldenTests.analyze(try #require(bySeed[seed]))
            let got = AnalysisModel.build(.init(a: a, days: days, calSystem: "jalali", drspEnabled: g["drspEnabled"] as? Bool ?? false,
                                                catalog: catalog, guide: guide))
            let want = g["blocks"] as? [[String: Any]] ?? []
            for i in 0..<max(got.count, want.count) where failures.count < 30 {
                let w = i < want.count ? "\(want[i]["kind"] ?? "")|" + ((want[i]["tokens"] as? [String]) ?? []).joined(separator: " ¦ ") : "∅"
                let s = i < got.count ? got[i].kind.rawValue + "|" + got[i].tokens.joined(separator: " ¦ ") : "∅"
                if w != s { failures.append("seed \(seed) block \(i):\n  js=\(w)\n  sw=\(s)") }
            }
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }

    /// analysis-extras-golden.json: hand-built patients (days + input inside the case), e.g. one of each
    /// symptom-pattern verdict. Twin of AnalysisModelTest.kt `handBuiltPatientsMatchThePwa`.
    @Test("hand-built patients match the PWA, including the mid-cycle group")
    func handBuiltPatients() throws {
        let catalog = try ReportGoldenTests.catalog()
        let root = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources")
        let guide = try JSONDecoder().decode(AnalysisModel.IrregularGuide.self,
                                             from: Data(contentsOf: root.appendingPathComponent("content/irregularGuide.fa.json")))
        let golden = try InsightsModelGoldenTests.load("analysis-extras-golden.json")
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(try #require(golden["today"] as? String))
        let prevLocale = I18n.locale
        I18n.install { l in try? Data(contentsOf: root.appendingPathComponent("i18n/\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var failures: [String] = []
        for g in golden["cases"] as? [[String: Any]] ?? [] {
            let (a, days) = try InsightsModelGoldenTests.analyze(g)
            let got = AnalysisModel.build(.init(a: a, days: days, calSystem: "jalali", drspEnabled: false, catalog: catalog, guide: guide))
            let want = g["blocks"] as? [[String: Any]] ?? []
            for i in 0..<max(got.count, want.count) where failures.count < 30 {
                let w = i < want.count ? "\(want[i]["kind"] ?? "")|" + ((want[i]["tokens"] as? [String]) ?? []).joined(separator: " ¦ ") : "∅"
                let s = i < got.count ? got[i].kind.rawValue + "|" + got[i].tokens.joined(separator: " ¦ ") : "∅"
                if w != s { failures.append("\(g["name"] ?? "") block \(i):\n  js=\(w)\n  sw=\(s)") }
            }
            let midTitle = I18n.t("insights.symptomPattern.midTitle")
            #expect(got.contains { $0.tokens.contains { $0.contains(midTitle) } }, "the fixture must reach the mid-cycle group")
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }
}
}
