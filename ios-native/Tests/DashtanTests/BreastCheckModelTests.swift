import Testing
import Foundation
@testable import Dashtan

/// The breast self-check page against breastcheck-golden.json (scripts/native-parity-breastcheck-golden.mjs:
/// breastCheck.js's schedule and gates, statusCopy.js's words), plus the page's own write rules.
/// Twin of `BreastCheckModelTest.kt`.
extension DashtanTests {
@Suite("Breast check model", .serialized)
struct BreastCheckModelTests {
    typealias BCI = BreastCheckTwinAndImporters

    static func records(_ v: Any?) -> [BreastCheckModel.Record] {
        (v as? [[String: Any]] ?? []).map { o in
            BreastCheckModel.Record(id: o["id"] as? String ?? "", date: o["date"] as? String ?? "", result: o["result"] as? String ?? "",
                                    signs: o["signs"] as? [String] ?? [], side: o["side"] as? String, note: o["note"] as? String ?? "",
                                    followedUp: o["followedUp"] as? Bool ?? false, createdAt: (o["createdAt"] as? NSNumber)?.int64Value ?? 0)
        }
    }

    @Test("schedule, status and gates match the PWA")
    func golden() throws {
        let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
        let golden = try InsightsModelGoldenTests.load("breastcheck-golden.json")
        let today = try #require(golden["today"] as? String)
        let bySeed = Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
        let prevToday = DateCore._getRawToday()
        DateCore.setToday(today)
        let prevLocale = I18n.locale
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        var failures: [String] = []
        func checkSchedule(_ seed: String, _ g: [String: Any], _ s: BreastCheckModel.Schedule) {
            let w = g["schedule"] as? [String: Any] ?? [:]
            let want = ["mode", "state", "lastCheck", "windowStart", "windowEnd", "nextDate", "key"].map { w[$0] as? String }
            let got = [s.mode, s.state, s.lastCheck, s.windowStart, s.windowEnd, s.nextDate, s.key]
            if want != got, failures.count < 30 { failures.append("seed \(seed) schedule js=\(want) swift=\(got)") }
            let ws = g["status"] as? [String: Any] ?? [:]
            let st = BreastCheckModel.statusCopy(s, calSystem: "jalali")
            if (ws["line"] as? String) != st.line || (ws["sub"] as? String) != st.sub, failures.count < 30 {
                failures.append("seed \(seed) status js=\(ws) swift=\(st)")
            }
        }
        for g in golden["cases"] as? [[String: Any]] ?? [] {
            let seed = "\(g["seed"] ?? "")"
            let (a, _) = try InsightsModelGoldenTests.analyze(try #require(bySeed[seed]))
            let s = BCI.breastCheckSchedule(.init(bleedEpisodes: a.bleedEpisodes, predictionsSuspended: a.predictionsSuspended,
                                                  checks: Self.records(g["checks"]), since: g["since"] as? String, today: today))
            checkSchedule(seed, g, s)
            let profile = UserProfile(lifeStage: (g["profile"] as? [String: Any])?["lifeStage"] as? String ?? "")
            if (g["reminderOffered"] as? Bool) != BCI.breastCheckReminderOffered(profile: profile, analyzeResult: a) { failures.append("seed \(seed) offered") }
            if (g["adolescent"] as? Bool) != BCI.breastCheckAdolescent(profile: profile, analyzeResult: a) { failures.append("seed \(seed) adolescent") }
        }
        for g in golden["monthly"] as? [[String: Any]] ?? [] {
            let s = BCI.breastCheckSchedule(.init(bleedEpisodes: [], predictionsSuspended: g["predictionsSuspended"] as? Bool ?? false,
                                                  checks: Self.records(g["checks"]), since: g["since"] as? String, today: today))
            checkSchedule("\(g["seed"] ?? "")", g, s)
        }
        #expect(failures.isEmpty, "\(failures.joined(separator: "\n"))")
    }

    static let today = "2026-10-23"
    static func add(_ list: [BreastCheckModel.Record], _ e: BreastCheckModel.Entry, replace: Bool = true, id: String = "x", now: Int64 = 1) -> [BreastCheckModel.Record] {
        BreastCheckModel.added(list, .init(entry: e, today: today, replaceSameDay: replace, id: id, now: now))
    }

    @Test("one record per day, except under decoy where nothing hidden is replaced")
    func oneADay() {
        let first = Self.add([], .init(result: "usual"), id: "a")
        #expect(Self.add(first, .init(result: "changed", side: "left", signs: ["lump"]), id: "b", now: 2).map(\.id) == ["b"])
        #expect(Self.add(first, .init(result: "usual"), replace: false, id: "c", now: 2).map(\.id) == ["a", "c"])
        #expect(!BreastCheckModel.canSave(.init(result: "changed")))
        #expect(Self.add([], .init(result: "usual", side: "left", signs: ["lump"], note: "x")).first?.note == "")
    }

    @Test("the next-step card is the latest recent unresolved change")
    func nextStep() {
        let changed = BreastCheckModel.Record(id: "c", date: "2026-10-01", result: "changed", signs: ["lump"], createdAt: 1)
        #expect(BreastCheckModel.nextStepRecord([changed], today: Self.today)?.id == "c")
        var done = changed; done.followedUp = true
        #expect(BreastCheckModel.nextStepRecord([done], today: Self.today) == nil)
        var old = changed; old.date = "2026-09-01"
        #expect(BreastCheckModel.nextStepRecord([old], today: Self.today) == nil)
        let laterUsual = BreastCheckModel.Record(id: "u", date: "2026-10-10", result: "usual", createdAt: 2)
        #expect(BreastCheckModel.nextStepRecord([changed, laterUsual], today: Self.today) == nil)
        #expect(BreastCheckModel.history([changed, laterUsual]).map(\.id) == ["u", "c"])
        #expect(FeedModel.actionTab("openBreastCheck") == "breastcheck")
        #expect(FeedModel.actionTab("somethingNew") == "data")
    }

    @Test("every locale's guide parses")
    func guides() throws {
        let dir = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/content")
        for l in ["fa", "ar", "ur", "ps", "en", "es", "fr", "hy"] {
            let g = BreastCheckModel.parseGuide(try Data(contentsOf: dir.appendingPathComponent("breastGuide.\(l).json")))
            #expect(g?.steps.count == 3, "\(l)")
        }
    }
}
}
