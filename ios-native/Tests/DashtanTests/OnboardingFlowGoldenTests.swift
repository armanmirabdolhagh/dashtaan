import Testing
import Foundation
@testable import Dashtan

/// Replays test/fixtures/native-parity/onboarding-golden.json (written by the PWA's own
/// profileControls.js) through OnboardingFlow. Swift twin of `OnboardingFlowGoldenTest.kt`.
extension DashtanTests {
@Suite("Onboarding flow golden")
struct OnboardingFlowGoldenTests {
    static let fixture = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("test/fixtures/native-parity/onboarding-golden.json")

    static func str(_ v: Any?) -> String? { v as? String }
    static func strs(_ v: Any?) -> [String] { (v as? [Any])?.compactMap { $0 as? String } ?? [] }

    static func draft(_ o: [String: Any]) -> OnboardingFlow.Draft {
        var d = OnboardingFlow.Draft()
        d.lifeStage = str(o["lifeStage"])
        d.menarcheApprox = str(o["menarcheApprox"])
        d.intents = strs(o["intents"])
        d.effort = str(o["effort"])
        d.contraceptionMethod = str(o["contraceptionMethod"])
        d.lastDate = str(o["lastDate"]) ?? ""
        d.lastPeriodSkipped = (o["lastPeriodSkipped"] as? Bool) ?? false
        d.periodLen = (o["periodLen"] as? NSNumber)?.intValue ?? 5
        d.cycleLen = (o["cycleLen"] as? NSNumber)?.intValue ?? 28
        d.cycleStage = str(o["cycleStage"])
        d.postpartumSince = str(o["postpartumSince"])
        d.postpartumBreastfeeding = (o["postpartumBreastfeeding"] as? Bool) ?? false
        d.preventConfirmed = (o["preventConfirmed"] as? Bool) ?? false
        return d
    }

    @Test("every case matches the PWA")
    func everyCase() throws {
        let root = try #require(JSONSerialization.jsonObject(with: Data(contentsOf: Self.fixture)) as? [String: Any])
        let today = try #require(root["today"] as? String)
        let cases = try #require(root["cases"] as? [[String: Any]])
        #expect(cases.count >= 40)
        var failures: [String] = []
        for (n, c) in cases.enumerated() {
            let d = Self.draft(c["draft"] as? [String: Any] ?? [:])
            func check<T: Equatable>(_ what: String, _ want: T, _ got: T) { if want != got { failures.append("#\(n) \(d.lifeStage ?? "-") \(d.intents) \(what): want \(want), got \(got)") } }
            check("questions", Self.strs(c["questions"]), OnboardingFlow.questionsFor(d))
            for (id, next) in c["next"] as? [String: Any] ?? [:] { check("next(\(id))", Self.str(next), OnboardingFlow.nextQuestionId(d, id)) }
            check("trackingGoal", Self.str(c["trackingGoal"]), OnboardingFlow.derivedTrackingGoal(d))

            let w = c["writes"] as? [String: Any] ?? [:]
            let p = w["profile"] as? [String: Any] ?? [:]
            let got = OnboardingFlow.buildWrites(d, today: today)
            check("profile.lifeStage", Self.str(p["lifeStage"]), got.profile.lifeStage)
            check("profile.menarcheApprox", Self.str(p["menarcheApprox"]), got.profile.menarcheApprox)
            check("profile.intents", Self.strs(p["intents"]), got.profile.intents)
            check("profile.effort", Self.str(p["effort"]), got.profile.effort)
            check("profile.completedAt", Self.str(p["completedAt"]), got.profile.completedAt)
            check("profile.lastReviewedAt", Self.str(p["lastReviewedAt"]), got.profile.lastReviewedAt)
            check("profile.drspPromptSince", Self.str(p["drspPromptSince"]), got.profile.drspPromptSince)
            check("profile.conceiveSince", Self.str(p["conceiveSince"]), got.profile.conceiveSince)
            check("trackingGoal(writes)", Self.str(w["trackingGoal"]), got.trackingGoal)
            // ABSENT in the PWA's writes means "leave the device's value alone"; it is never false.
            check("drspEnabled", w["drspEnabled"] as? Bool, got.drspEnabled)
            check("cycleStage", Self.str(w["cycleStage"]), got.cycleStage)
            check("perimenopauseFlag", w["perimenopauseFlag"] as? Bool, got.perimenopauseFlag)
            check("pregnantSince", Self.str(w["pregnantSince"]), got.pregnantSince)
            check("postpartumSince", Self.str(w["postpartumSince"]), got.postpartumSince)
            check("postpartumBreastfeeding", w["postpartumBreastfeeding"] as? Bool, got.postpartumBreastfeeding)
            let contra = w["contraception"] as? [String: Any]
            check("contraception.method", Self.str(contra?["method"]), got.contraceptionMethod)
            check("contraception.since", Self.str(contra?["since"]), got.contraceptionSince)
            #expect(w["enabledTabs"] == nil, "onboarding writes no enabledTabs since the wiki tab went (2026-11-03)")

            let want = (c["seedFlows"] as? [String: Any] ?? [:]).mapValues { $0 as? String }
            check("seed", want, OnboardingFlow.seedDays(d, today: today).mapValues { $0.flow })
        }
        #expect(failures.isEmpty, "\(failures.prefix(20).joined(separator: "\n"))")
    }
}
}
