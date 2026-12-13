import Testing
import Foundation
@testable import Dashtan

/// The notification centre's extra cards against feedextras-golden.json (scripts/native-parity-feedextras-golden.mjs):
/// profileControls.js profileProposals per rich patient and on a grid of threshold signals, and feed.js
/// breastCheckFeedItem per patient. Twin of `FeedExtrasGoldenTest.kt`.
extension DashtanTests {
@Suite("Feed extras golden", .serialized)
struct FeedExtrasGoldenTests {
    private static func withFa(_ body: () throws -> Void) rethrows {
        let bundles = InsightsModelGoldenTests.repoRoot.appendingPathComponent("ios-native/Dashtan/Resources/i18n")
        let prevToday = DateCore._getRawToday(), prevLocale = I18n.locale
        I18n.install { l in try? Data(contentsOf: bundles.appendingPathComponent("\(l).json")) }
        I18n.setLocale("fa")
        defer { DateCore.setToday(prevToday); I18n.install(I18n.defaultSource); I18n.setLocale(prevLocale) }
        try body()
    }

    /// The golden's profile: nil, or the keys profileProposals reads (a missing lifeStage reads as "").
    private static func profile(_ v: Any?) -> CoercionSafeStore.UserProfile? {
        guard let o = v as? [String: Any] else { return nil }
        return CoercionSafeStore.UserProfile(lifeStage: o["lifeStage"] as? String ?? "", intents: o["intents"] as? [String] ?? [],
                                             menarcheApprox: o["menarcheApprox"] as? String, completedAt: o["completedAt"] as? String,
                                             lastReviewedAt: o["lastReviewedAt"] as? String)
    }
    private static func card(_ c: FeedModel.Card?) -> [String?]? { c.map { [$0.id, $0.tone, $0.icon, $0.title, $0.text, $0.action, $0.actionLabel] } }
    private static func card(_ v: Any?) -> [String?]? {
        (v as? [String: Any]).map { o in ["id", "tone", "icon", "title", "text", "action", "actionLabel"].map { o[$0] as? String } }
    }
    private static func bySeed() throws -> [String: [String: Any]] {
        let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
        return Dictionary(uniqueKeysWithValues: (rich["cases"] as? [[String: Any]] ?? []).map { ("\($0["seed"] ?? "")", $0) })
    }

    @Test("profile proposals match the PWA")
    func proposals() throws {
        try Self.withFa {
            let golden = try InsightsModelGoldenTests.load("feedextras-golden.json")
            let today = try #require(golden["today"] as? String)
            DateCore.setToday(today)
            let seeds = try Self.bySeed()
            var failures: [String] = []
            var cache: [String: AnalyzeResult] = [:]
            for g in golden["patients"] as? [[String: Any]] ?? [] {
                let seed = "\(g["seed"] ?? "")"
                if cache[seed] == nil { cache[seed] = try InsightsModelGoldenTests.analyze(try #require(seeds[seed])).0 }
                let a = cache[seed]!
                let got = FeedExtras.profileProposals(.init(profile: Self.profile(g["profile"]), signals: .of(a), today: today)).map { Self.card($0) }
                let want = (g["cards"] as? [Any] ?? []).map { Self.card($0) }
                if got != want { failures.append("patient \(seed): got \(got.map { $0?.first ?? nil }), want \(want.map { $0?.first ?? nil })") }
            }
            for g in golden["signals"] as? [[String: Any]] ?? [] {
                let a = g["a"] as? [String: Any] ?? [:]
                let signals = FeedExtras.Signals(pregnantSince: a["pregnantSince"] as? String, postpartumSince: a["postpartumSince"] as? String,
                                                 priorCycles: (a["priorCycles"] as? NSNumber)?.intValue ?? 0,
                                                 hasPremenstrualPattern: (a["symptomPatterns"] as? [[String: Any]] ?? []).contains { $0["pattern"] as? String == "premenstrual" })
                let got = FeedExtras.profileProposals(.init(profile: Self.profile(g["profile"]), signals: signals, today: today)).map { Self.card($0) }
                let want = (g["cards"] as? [Any] ?? []).map { Self.card($0) }
                if got != want { failures.append("signals \(String(describing: g["profile"])) \(a): got \(got.map { $0?.first ?? nil })") }
            }
            #expect(failures.isEmpty, "\(failures.prefix(10).joined(separator: "\n"))")
        }
    }

    @Test("the breast-check card matches the PWA")
    func breastCheck() throws {
        try Self.withFa {
            let golden = try InsightsModelGoldenTests.load("feedextras-golden.json")
            let today = try #require(golden["today"] as? String)
            DateCore.setToday(today)
            let seeds = try Self.bySeed()
            var failures: [String] = []
            var shown = 0
            var cache: [String: AnalyzeResult] = [:]
            for g in golden["breast"] as? [[String: Any]] ?? [] {
                let seed = "\(g["seed"] ?? "")"
                if cache[seed] == nil { cache[seed] = try InsightsModelGoldenTests.analyze(try #require(seeds[seed])).0 }
                let a = cache[seed]!
                let schedule = BreastCheckTwinAndImporters.breastCheckSchedule(.init(bleedEpisodes: a.bleedEpisodes, predictionsSuspended: a.predictionsSuspended,
                                                                                      checks: [], since: g["since"] as? String, today: today))
                let got = Self.card(FeedExtras.breastCheckCard(.init(schedule: schedule, enabled: g["enabled"] as? Bool ?? false,
                                                                     adolescent: a.developmentallyNormal, isDecoy: g["isDecoy"] as? Bool ?? false)))
                let want = Self.card(g["card"] as Any?)
                if schedule.state != g["state"] as? String || schedule.mode != g["mode"] as? String
                    || a.developmentallyNormal != (g["adolescent"] as? Bool ?? false) || got != want {
                    failures.append("breast \(seed): got \(schedule.state)/\(schedule.mode)/\((got?.first ?? nil) ?? "nil"), want \(g["state"] ?? "")/\(g["mode"] ?? "")")
                }
                if want != nil { shown += 1 }
            }
            #expect(failures.isEmpty, "\(failures.prefix(10).joined(separator: "\n"))")
            #expect(shown > 0, "the golden must reach a shown card")
        }
    }

    @Test("the centre shows proposals outside decoy only")
    func centreOutsideDecoyOnly() throws {
        try Self.withFa {
            let rich = try InsightsModelGoldenTests.load("analyze-rich-golden.json")
            DateCore.setToday(try #require(rich["today"] as? String))
            var found: (AnalyzeResult, [String: DayEntry])? = nil
            for c in rich["cases"] as? [[String: Any]] ?? [] {
                let r = try InsightsModelGoldenTests.analyze(c)
                if r.0.hasData && r.0.symptomPatterns.contains(where: { $0.pattern == "premenstrual" }) { found = r; break }
            }
            let (a, days) = try #require(found)
            var vault = CoercionSafeStore.VaultState()
            vault.profile = CoercionSafeStore.UserProfile(lifeStage: "reproductive")
            func ids(_ decoy: Bool) -> [String] { FeedModel.centreCards(a: a, days: days, vault: vault, isDecoy: decoy).map(\.id) }
            #expect(ids(false).contains("profileDriftSymptoms"), "\(ids(false))")
            #expect(!ids(true).contains { $0.hasPrefix("profile") }, "\(ids(true))")
        }
    }

    @Test("every proposal action is handled")
    func actionsHandled() {
        for action in FeedExtras.PROFILE_PROPOSAL_ACTIONS { #expect(FeedModel.actionTab(action) == "settings") }
        #expect(FeedModel.actionTab("openBreastCheck") == "breastcheck")
    }
}
}
