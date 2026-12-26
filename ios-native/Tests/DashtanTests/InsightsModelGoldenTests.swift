import Testing
import Foundation
@testable import Dashtan

/// Every string the PWA's rendered <Insights> shows for the 120 rich-golden patients
/// (test/fixtures/native-parity/insights-golden.json, scripts/native-parity-insights-golden.mjs),
/// rebuilt by InsightsModel from the same days and analyze() inputs. Swift twin of
/// `InsightsModelGoldenTest.kt`.
extension DashtanTests {
@Suite("Insights model golden", .serialized)
struct InsightsModelGoldenTests {
    static let repoRoot = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().deletingLastPathComponent()

    static func load(_ name: String) throws -> [String: Any] {
        let url = repoRoot.appendingPathComponent("test/fixtures/native-parity/\(name)")
        return try JSONSerialization.jsonObject(with: Data(contentsOf: url)) as? [String: Any] ?? [:]
    }
    /// The case's MRS archive, as the passthrough JSON the app stores it in.
    static func mrsPassthrough(_ v: Any?) -> String? {
        guard let v, let data = try? JSONSerialization.data(withJSONObject: ["mrsAssessments": v]) else { return nil }
        return String(decoding: data, as: UTF8.self)
    }

    static func str(_ v: Any?) -> String? { v as? String }
    static func strs(_ v: Any?) -> [String] { (v as? [Any])?.compactMap { $0 as? String } ?? [] }
    static func pairs(_ v: Any?) -> [[String]] { (v as? [Any])?.map { strs($0) } ?? [] }

    static func analyze(_ c: [String: Any]) throws -> (AnalyzeResult, [String: DayEntry]) {
        var input = c["input"] as? [String: Any] ?? [:]
        // A hand-built golden may give the method without its history (fertiletext-golden's pill case, 2026-12-24).
        // The PWA and Kotlin read that as no history; Swift's synthesized Decodable would refuse the whole case.
        if var cs = input["contraceptionState"] as? [String: Any], cs["history"] == nil {
            cs["history"] = [Any]()
            input["contraceptionState"] = cs
        }
        let daysJson = JSONValue.parse(String(decoding: try JSONSerialization.data(withJSONObject: c["days"] ?? [:]), as: UTF8.self))
        let days = PwaBackupCodec.sanitizeDays(daysJson)
        func decode<T: Decodable>(_ key: String, _: T.Type) throws -> T? {
            guard let v = input[key], !(v is NSNull) else { return nil }
            return try JSONDecoder().decode(T.self, from: JSONSerialization.data(withJSONObject: v, options: [.fragmentsAllowed]))
        }
        let a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
            days: days,
            trackingGoal: input["trackingGoal"] as? String ?? "track",
            cycleStage: input["cycleStage"] as? String,
            perimenopauseFlag: input["perimenopauseFlag"] as? Bool ?? false,
            postpartum: try decode("postpartum", PostpartumState.self),
            pregnantSince: input["pregnantSince"] as? String,
            contraceptionState: try decode("contraceptionState", ContraceptionState.self),
            contraceptionEvents: try decode("contraceptionEvents", ContraceptionEvents.self) ?? ContraceptionEvents(),
            menarcheApprox: input["menarcheApprox"] as? String,
            pregnancyHistory: try decode("pregnancyHistory", [PregnancyEpisode].self) ?? [],
            intents: input["intents"] as? [String]))
        return (a, days)
    }

    @Test("every page matches the rendered PWA")
    func everyPage() throws {
        let rich = try Self.load("analyze-rich-golden.json")
        let golden = try Self.load("insights-golden.json")
        let today = try #require(golden["today"] as? String)
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(today)
        let prevLocale = I18n.locale
        let bundles = Self.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var failures: [String] = []
        let cases = golden["cases"] as? [[String: Any]] ?? []
        #expect(cases.count >= 100)
        for g in cases {
            let seed = "\(g["seed"] ?? "")"
            let (a, days) = try Self.analyze(try #require(bySeed[seed]))
            let input = bySeed[seed]?["input"] as? [String: Any] ?? [:]
            let p = g["profile"] as? [String: Any] ?? [:]
            let profile = UserProfile(lifeStage: Self.str(p["lifeStage"]) ?? "", intents: Self.strs(p["intents"]), conceiveSince: Self.str(p["conceiveSince"]))
            let want = g["page"] as? [String: Any] ?? [:]
            func check<T: Equatable>(_ what: String, _ w: T, _ got: T) {
                if w != got && failures.count < 40 { failures.append("seed \(seed) \(what):\n  js=\(w)\n  swift=\(got)") }
            }
            let empty = InsightsModel.empty(a)
            if let e = want["empty"] as? [String: Any] {
                check("empty", [Self.str(e["title"]) ?? ""] + Self.strs(e["body"]) + Self.strs(e["buttons"]),
                      empty.map { [$0.title, $0.body, $0.button] } ?? [])
                continue
            }
            check("hasPage", true, empty == nil)
            let page = InsightsModel.build(InsightsModel.Request(
                a: a, days: days, today: today, profile: profile, trackingGoal: input["trackingGoal"] as? String ?? "track",
                calSystem: "jalali", enabledTabs: ["games"], noteDismissals: [:],
                mrsAssessments: MrsArchive.read(Self.mrsPassthrough(g["mrsAssessments"]))))
            check("title", Self.str(want["title"]), page.title)
            check("chips", Self.pairs(want["chips"]), page.chips.map { [$0.first, $0.second] })
            check("phaseChip", Self.str(want["phaseChip"]), page.phaseChip)
            check("confidence", Self.str(want["confidence"]), page.confidence)
            check("legend", Self.strs(want["legend"]), page.legend)
            check("summaryTitle", Self.str(want["summaryTitle"]), page.summaryTitle)
            check("tiles", Self.pairs(want["tiles"]), page.tiles.map { [$0.first, $0.second] })
            check("fullAnalysis", Self.str(want["fullAnalysis"]), page.fullAnalysis)
            let wantNotes = want["notes"] as? [[String: Any]] ?? []
            check("note titles", wantNotes.map { Self.str($0["title"]) ?? "" }, page.notes.map(\.title))
            for (wn, n) in zip(wantNotes, page.notes) {
                check("note \(n.title) lines", Self.strs(wn["lines"]), n.lines)
                check("note \(n.title) items", Self.strs(wn["items"]), n.items)
                check("note \(n.title) buttons", Self.strs(wn["buttons"]), n.buttons.map(\.label))
            }
            let h = want["history"] as? [String: Any] ?? [:]
            check("history title", Self.str(h["title"]), page.historyTitle)
            check("history rows", (h["rows"] as? [[String: Any]] ?? []).map { [Self.str($0["title"]) ?? ""] + Self.strs($0["stats"]) },
                  page.history.map { [$0.title] + $0.stats.map(\.text) })
            check("history buttons", Self.strs(h["buttons"]), page.historyToggle.map { [$0] } ?? [])
            check("disclaimer", Self.str(want["disclaimer"]), page.disclaimer)
        }
        #expect(failures.isEmpty, "\(failures.count) mismatches\n\(failures.joined(separator: "\n"))")
    }
}
}
