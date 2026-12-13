import Foundation

extension OnboardingFlow {
    /// App.jsx onComplete: the writes, plus the seeded period only when she has no history yet (a
    /// re-run must not overwrite logged days). Histories the writes do not mention are kept.
    public static func apply(_ d: Draft, to vault: VaultState, today: String) -> VaultState {
        let w = buildWrites(d, today: today)
        var next = vault
        if vault.days.isEmpty {
            let now = Int64(Date().timeIntervalSince1970 * 1000)
            next.days = seedDays(d, today: today).mapValues { var e = $0; e.modifiedAt = now; return e }
        }
        next.profile = w.profile
        next.trackingGoal = w.trackingGoal
        next.cycleStage = w.cycleStage
        next.perimenopauseFlag = w.perimenopauseFlag
        if w.drspEnabled == true { next.drspEnabled = true }
        next.pregnantSince = w.pregnantSince
        let ppHistory = vault.postpartum?.history ?? []
        if let since = w.postpartumSince {
            next.postpartum = PostpartumState(since: since, breastfeeding: w.postpartumBreastfeeding, history: ppHistory)
        } else {
            next.postpartum = ppHistory.isEmpty ? nil : PostpartumState(history: ppHistory)
        }
        let cHistory = vault.contraceptionState?.history ?? []
        if let method = w.contraceptionMethod {
            next.contraceptionState = ContraceptionState(method: method, since: w.contraceptionSince, stoppedAt: nil, history: cHistory)
        } else {
            next.contraceptionState = cHistory.isEmpty ? nil : ContraceptionState(history: cHistory)
        }
        return next
    }
}
