import Foundation

/// «پروفایل من»'s writes (src/ProfileSettings.jsx setLifeStage / setIntents / setGoal, App.jsx onSetGoal,
/// profileControls.js endPregnancyPatch / withConceiveSince). Pure and unit-tested (ProfileEditModelTests);
/// twin of `ProfileEditModel.kt`.
///
/// Replaces the native code that rebuilt the whole profile from three fields on every tap — dropping
/// conceiveSince and drspPromptSince, resetting completedAt. Every edit here keeps the rest of her
/// profile and stamps lastReviewedAt, as the PWA does. Callers must not call these under decoy: the
/// display profile there is DECOY_PROFILE, and writing it back would overwrite her real one.
public enum ProfileEditModel {
    /// profileControls.js: a pregnancy shorter than this is cleared, not archived, unless ended explicitly.
    public static let pregnancyArchiveMinDays = 7
    public static let goals = ["track", "prevent", "conceive"]

    public struct Result: Equatable, Sendable {
        public let state: CoercionSafeStore.VaultState
        public var pingKey: String? = nil
    }

    private static func profileOf(_ s: CoercionSafeStore.VaultState) -> UserProfile { s.profile ?? UserProfile() }

    /// The FAM gate: changing TO prevent must be confirmed first, with onboarding's reviewed warning.
    public static func needsPreventConfirm(current: String, next: String) -> Bool { next == "prevent" && current != "prevent" }

    public static func setLifeStage(_ state: CoercionSafeStore.VaultState, _ next: String, today: String) -> Result {
        precondition(ForecastAndProfile.LIFE_STAGE_OPTIONS.contains { $0.id == next }, "unknown life stage \(next)")
        var s = state
        var p = profileOf(state); p.lifeStage = next; p.lastReviewedAt = today
        s.profile = p
        s.perimenopauseFlag = next == "perimenopause"
        // Leaving a recorded pregnancy for anything but postpartum is a non-delivery end: archived.
        if state.pregnantSince != nil && next != "pregnant" && next != "postpartum" { s = endPregnancy(s, today: today, explicit: false) }
        else { s.pregnantSince = next == "pregnant" ? today : nil }
        if next != "postpartum", var pp = state.postpartum { pp.since = nil; pp.breastfeeding = false; s.postpartum = pp }
        if next == "menarche" { s.cycleStage = "new" }
        return Result(state: s)
    }

    /// Ticking an intent that wants DRSP auto-starts it, exactly as onboarding does — but only ever ON,
    /// and only for the adult stages intentWantsDrsp allows. (literacy → Wiki tab went with the tab, 2026-11-03.)
    public static func setIntents(_ state: CoercionSafeStore.VaultState, _ next: [String], today: String) -> Result {
        var p = profileOf(state)
        let autoStart = ForecastAndProfile.intentWantsDrsp(next, p.lifeStage) && state.drspEnabled != true
        p.intents = next; p.lastReviewedAt = today
        if autoStart { p.drspPromptSince = today }
        var s = state
        s.profile = p
        if autoStart { s.drspEnabled = true }
        return Result(state: s, pingKey: autoStart ? "profileSettings.intents.drspAutoStartPing" : nil)
    }

    /// App.jsx onSetGoal: the goal, and conceiveSince kept in step (stamped on entering conceive, cleared on leaving).
    public static func setGoal(_ state: CoercionSafeStore.VaultState, _ goal: String, today: String) -> Result {
        precondition(goals.contains(goal), "unknown goal \(goal)")
        var s = state
        s.trackingGoal = goal
        if var p = state.profile {
            if goal == "conceive" { if p.conceiveSince == nil { p.conceiveSince = today } } else { p.conceiveSince = nil }
            s.profile = p
        }
        return Result(state: s)
    }

    /// The «avoid» intent is a PRIORITY, not a mode: point at the goal control while the gap is real (§11.5).
    public static func showAvoidHint(_ intents: [String], trackingGoal: String) -> Bool { intents.contains("avoid") && trackingGoal != "prevent" }

    // MARK: Contraception (App.jsx onContraceptionSet / onContraceptionStop)

    /// Every method the contraception card offers: the hormonal ones plus the copper IUD.
    public static let contraceptionMethodIds: Set<String> = CycleEngine.HORMONAL_CONTRACEPTION_METHODS.union(["copperIud"])

    /// Tapping a method means "using / renewing this as of today". A DIFFERENT method, or the same one
    /// after an explicit stop, is a new episode: the old one is archived to history, closed today if
    /// she never stopped it. Tapping the method already running (an injectable re-dose) updates the
    /// SAME episode — archiving there would flood history with episodes that never really ended.
    public static func setContraception(_ state: CoercionSafeStore.VaultState, _ method: String, today: String) -> CoercionSafeStore.VaultState {
        precondition(contraceptionMethodIds.contains(method), "unknown contraception method \(method)")
        let cur = state.contraceptionState
        var history = cur?.history ?? []
        if let m = cur?.method, let since = cur?.since, !(m == method && cur?.stoppedAt == nil) {
            // An episode with no start date is dropped by the sanitizer anyway; it is not archived.
            // A method set and replaced on the same day was a mis-tap, not an episode: not archived (2026-11-29).
            let closedAt = cur?.stoppedAt ?? today
            if closedAt > since { history.append(ContraceptionEpoch(method: m, since: since, stoppedAt: closedAt)) }
        }
        var s = state
        s.contraceptionState = ContraceptionState(method: method, since: today, stoppedAt: nil, history: history)
        return s
    }

    /// The separate, explicit «I stopped» action: the episode stays current, closed today, until a new one starts.
    public static func stopContraception(_ state: CoercionSafeStore.VaultState, today: String) -> CoercionSafeStore.VaultState {
        guard var cur = state.contraceptionState, cur.method != nil else { return state }
        // Same-day stop = undo of a mis-tap (2026-11-29): clear the current method, keep history.
        if cur.since == today && cur.stoppedAt == nil {
            var s = state
            s.contraceptionState = ContraceptionState(history: cur.history)
            return s
        }
        cur.stoppedAt = today
        var s = state
        s.contraceptionState = cur
        return s
    }

    /// Moving the running episode's start to `iso` (App.jsx onContraceptionSinceChange): nil when refused,
    /// by `ContraceptionDates.withSince`'s rule or under decoy. The refusal sits HERE, not only in the screen:
    /// the decoy view never shows the method, so it must not be able to rewrite its dates.
    public static func setContraceptionSince(_ state: CoercionSafeStore.VaultState, _ iso: String, today: String,
                                             isDecoy: Bool) -> CoercionSafeStore.VaultState? {
        if isDecoy { return nil }
        guard let next = ContraceptionDates.withSince(state.contraceptionState, iso, today: today) else { return nil }
        var s = state
        s.contraceptionState = next
        return s
    }

    /// ProfileSettings.jsx's first-period row: the recorded year (a number, so it takes her digits), or unrecorded.
    public static func menarcheRowText(_ profile: CoercionSafeStore.UserProfile?) -> String {
        guard let year = profile?.menarcheApprox.flatMap({ Int($0.prefix(4)) }) else { return I18n.t("profileSettings.menarche.unrecorded") }
        return I18n.t("profileSettings.menarche.recorded", ["year": year])
    }

    /// The method shown as running (pressed), or nil.
    public static func activeMethod(_ state: CoercionSafeStore.VaultState) -> String? {
        guard let c = state.contraceptionState, c.stoppedAt == nil else { return nil }
        return c.method
    }

    /// ContraceptionControl's status line. copperIud says the opposite of the others: her own signs still count.
    public static func contraceptionStatusKey(_ state: CoercionSafeStore.VaultState) -> String {
        switch activeMethod(state) {
        case nil: return "contraception.status.inactive"
        case "injectable": return "contraception.status.injectableActive"
        case "copperIud": return "contraception.status.copperIudActive"
        default: return "contraception.status.otherActive"
        }
    }

    // MARK: Pregnancy and delivery (PostpartumSettings.jsx, App.jsx onPostpartumClear / onPregnancyEnd)

    /// «باردارم» on: pregnant from today, and any recorded delivery cleared (its history kept).
    public static func startPregnancy(_ state: CoercionSafeStore.VaultState, today: String) -> CoercionSafeStore.VaultState {
        var s = state
        s.pregnantSince = today
        if var pp = state.postpartum { pp.since = nil; pp.breastfeeding = false; s.postpartum = pp }
        return s
    }

    /// «باردارم» switched off: a short entry is cleared, a longer one archived (onPregnancyEnd(false)).
    public static func pregnancyOff(_ state: CoercionSafeStore.VaultState, today: String) -> CoercionSafeStore.VaultState {
        endPregnancyFromSettings(state, today: today, explicit: false)
    }

    /// «بارداری‌ام تمام شد», confirmed: always archived (onPregnancyEnd(true)).
    public static func pregnancyEnded(_ state: CoercionSafeStore.VaultState, today: String) -> CoercionSafeStore.VaultState {
        endPregnancyFromSettings(state, today: today, explicit: true)
    }

    /// A delivery date is the birth path: postpartum from that date, pregnancy cleared (not archived, as the PWA).
    public static func setDelivery(_ state: CoercionSafeStore.VaultState, date: String) -> CoercionSafeStore.VaultState {
        precondition(DateCore.isValidIsoDate(date), "invalid delivery date \(date)")
        var s = state
        var pp = state.postpartum ?? PostpartumState()
        pp.since = date
        s.postpartum = pp
        s.pregnantSince = nil
        return s
    }

    public static func setBreastfeeding(_ state: CoercionSafeStore.VaultState, _ on: Bool) -> CoercionSafeStore.VaultState {
        guard var pp = state.postpartum else { return state }
        pp.breastfeeding = on
        var s = state
        s.postpartum = pp
        return s
    }

    /// «حذف این تاریخ»: the date being cleared is archived first, so that pregnancy's gap stays excluded.
    public static func clearDelivery(_ state: CoercionSafeStore.VaultState) -> CoercionSafeStore.VaultState {
        guard let pp = state.postpartum else { return state }
        var history = pp.history
        if let since = pp.since { history.append(PostpartumEpoch(since: since)) }
        var s = state
        s.postpartum = history.isEmpty ? nil : PostpartumState(since: nil, breastfeeding: false, history: history)
        return s
    }

    /// A profile still saying «باردار» moves to the neutral reproductive stage in the SAME write.
    private static func endPregnancyFromSettings(_ state: CoercionSafeStore.VaultState, today: String, explicit: Bool) -> CoercionSafeStore.VaultState {
        var s = endPregnancy(state, today: today, explicit: explicit)
        if var p = s.profile, p.lifeStage == "pregnant" { p.lifeStage = "reproductive"; p.lastReviewedAt = today; s.profile = p }
        return s
    }

    private static func endPregnancy(_ state: CoercionSafeStore.VaultState, today: String, explicit: Bool) -> CoercionSafeStore.VaultState {
        guard let since = state.pregnantSince else { return state }
        var s = state
        s.pregnantSince = nil
        if today >= since && (explicit || DateCore.diff(since, today) >= pregnancyArchiveMinDays) {
            s.pregnancyHistory.append(PregnancyEpisode(since: since, endedOn: today))
        }
        return s
    }
}
