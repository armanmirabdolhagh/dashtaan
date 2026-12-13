import Foundation

/// The notification centre's two "extra" cards, which App.jsx builds outside feed.js's alert and feed
/// generators and passes to notifItemsForToday as `extraItems` (placed between the alerts and the daily feed):
///
/// - `profileProposals`: src/profileControls.js `profileProposals` — «پروفایل من» drift proposals.
///   PROPOSE, NEVER SILENTLY ADAPT: each card only opens the profile; nothing here writes. The postpartum
///   one is what bounds the postpartum day-expiry that is skipped while breastfeeding (AGENTS.md).
/// - `breastCheckCard`: src/feed.js `breastCheckFeedItem` — the in-app half of the breast self-check reminder.
///
/// Checked card-for-card against test/fixtures/native-parity/feedextras-golden.json (FeedExtrasGoldenTests).
/// Twin of `FeedExtras.kt`.
public enum FeedExtras {
    /// PROFILE_PROPOSAL_ACTIONS: FeedModel.actionTab handles exactly these.
    public static let PROFILE_PROPOSAL_ACTIONS = ["openProfileSettings", "openPregnancySettings"]

    // profileControls.js's constants, with its own reasons.
    /// ~10 months: past a full term plus a margin; predictions have been suspended the whole time.
    private static let PREGNANCY_REVIEW_DAYS = 305
    /// PROFILE_ONBOARDING_SPEC §10: after 12 months, offer graduation.
    private static let POSTPARTUM_REVIEW_DAYS = 365
    /// §10: re-ask 'undecided' after 2 completed cycles.
    private static let UNDECIDED_REVIEW_CYCLES = 2
    /// The «بلوغ» option's own "less than three years since my first period"; the engine's developmental window.
    private static let MENARCHE_REVIEW_DAYS = 1095
    /// Days between re-showing a proposal, so "propose don't adapt" does not become nagging.
    private static let PROPOSAL_QUIET_DAYS = 30

    /// The four engine outputs profileProposals reads, so the thresholds can be tested on their own.
    public struct Signals: Sendable {
        public var pregnantSince: String? = nil
        public var postpartumSince: String? = nil
        public var priorCycles = 0
        public var hasPremenstrualPattern = false
        public init(pregnantSince: String? = nil, postpartumSince: String? = nil, priorCycles: Int = 0, hasPremenstrualPattern: Bool = false) {
            self.pregnantSince = pregnantSince; self.postpartumSince = postpartumSince
            self.priorCycles = priorCycles; self.hasPremenstrualPattern = hasPremenstrualPattern
        }
        public static func of(_ a: AnalyzeResult) -> Signals {
            Signals(pregnantSince: a.pregnantSince, postpartumSince: a.postpartumSince, priorCycles: a.priorCycles,
                    hasPremenstrualPattern: a.symptomPatterns.contains { $0.pattern == "premenstrual" })
        }
    }

    /// `profile` is the DISPLAY profile (DECOY_PROFILE under decoy), as App.jsx passes displayProfile.
    public struct ProposalRequest: Sendable {
        public let profile: CoercionSafeStore.UserProfile?
        public let signals: Signals
        public let today: String
        public init(profile: CoercionSafeStore.UserProfile?, signals: Signals, today: String) {
            self.profile = profile; self.signals = signals; self.today = today
        }
    }

    private static func card(_ id: String, _ action: String, _ keyStem: String) -> FeedModel.Card {
        FeedModel.Card(id: id, tone: "info", icon: "insight", title: I18n.t("profileProposal.\(keyStem).title"),
                       text: I18n.t("profileProposal.\(keyStem).text"), action: action, actionLabel: I18n.t("profileProposal.\(keyStem).actionLabel"))
    }

    public static func profileProposals(_ req: ProposalRequest) -> [FeedModel.Card] {
        let today = req.today
        // Quiet period: she was asked recently and either answered or declined.
        if let last = req.profile?.lastReviewedAt, DateCore.diff(last, today) < PROPOSAL_QUIET_DAYS { return [] }
        // A profile that predates the profile object: one clear ask, nothing stacked on it.
        // `profile == nil`, never completedAt (DECOY_PROFILE's completedAt is nil).
        guard let p = req.profile else { return [card("profileMissing", "openProfileSettings", "profileMissing")] }
        if p.lifeStage.isEmpty { return [] }
        let s = req.signals
        var out: [FeedModel.Card] = []
        if p.lifeStage == "pregnant", let since = s.pregnantSince, DateCore.diff(since, today) > PREGNANCY_REVIEW_DAYS {
            out.append(card("profileDriftPregnant", "openPregnancySettings", "driftPregnant"))
        }
        if p.lifeStage == "postpartum", let since = s.postpartumSince, DateCore.diff(since, today) > POSTPARTUM_REVIEW_DAYS {
            out.append(card("profileDriftPostpartum", "openProfileSettings", "driftPostpartum"))
        }
        // The stage she gave is no longer recorded at all (profileControls.js, 2026-11-29). Asks; never rewrites.
        if (p.lifeStage == "pregnant" && s.pregnantSince == nil) || (p.lifeStage == "postpartum" && s.postpartumSince == nil) {
            let stage = I18n.t(p.lifeStage == "pregnant" ? "lifeStageOption.pregnant.label" : "lifeStageOption.postpartum.label")
            out.append(FeedModel.Card(id: "profileDriftStageEnded", tone: "info", icon: "insight",
                                      title: I18n.t("profileProposal.driftStageEnded.title"),
                                      text: I18n.t("profileProposal.driftStageEnded.text", ["stage": stage]),
                                      action: "openProfileSettings", actionLabel: I18n.t("profileProposal.driftStageEnded.actionLabel")))
        }
        // «بلوغ» describes a span with an end (profileControls.js, 2026-11-30). Asks; never rewrites.
        // Anchor: her month of first period, else the later of completedAt / lastReviewedAt (never early).
        if p.lifeStage == "menarche" {
            let month = p.menarcheApprox.flatMap { m in m.range(of: #"^\d{4}-\d{2}$"#, options: .regularExpression) != nil ? "\(m)-01" : nil }
            if let anchor = month ?? [p.completedAt, p.lastReviewedAt].compactMap({ $0 }).max(),
               DateCore.diff(anchor, today) > MENARCHE_REVIEW_DAYS {
                out.append(FeedModel.Card(id: "profileDriftMenarche", tone: "info", icon: "insight",
                                          title: I18n.t("profileProposal.driftMenarche.title"),
                                          text: I18n.t("profileProposal.driftMenarche.text", ["stage": I18n.t("lifeStageOption.menarche.label")]),
                                          action: "openProfileSettings", actionLabel: I18n.t("profileProposal.driftMenarche.actionLabel")))
            }
        }
        if p.intents == ["undecided"] && s.priorCycles >= UNDECIDED_REVIEW_CYCLES {
            out.append(card("profileDriftUndecided", "openProfileSettings", "driftUndecided"))
        }
        if s.hasPremenstrualPattern && !p.intents.contains("symptoms") && !p.intents.contains("patterns") {
            out.append(card("profileDriftSymptoms", "openProfileSettings", "driftSymptoms"))
        }
        return out
    }

    public struct BreastCheckCardRequest: Sendable {
        public let schedule: BreastCheckTwinAndImporters.BreastCheckScheduleResult?
        /// notifSettings.breastCheck: she switched the reminder on.
        public let enabled: Bool
        /// a.developmentallyNormal: suppressed, as the push is.
        public let adolescent: Bool
        public let isDecoy: Bool
        public init(schedule: BreastCheckTwinAndImporters.BreastCheckScheduleResult?, enabled: Bool, adolescent: Bool, isDecoy: Bool) {
            self.schedule = schedule; self.enabled = enabled; self.adolescent = adolescent; self.isDecoy = isDecoy
        }
    }

    /// Stays in the centre every day of the window until she records a check; an unprompted surface, so never under decoy.
    public static func breastCheckCard(_ req: BreastCheckCardRequest) -> FeedModel.Card? {
        guard req.enabled, !req.adolescent, !req.isDecoy, let schedule = req.schedule, schedule.state == "due" else { return nil }
        return FeedModel.Card(id: "breastCheck", tone: "info", icon: "bell", title: I18n.t("feed.alert.breastCheck.title"),
                              text: I18n.t(schedule.mode == "cycle" ? "feed.alert.breastCheck.textCycle" : "feed.alert.breastCheck.textMonthly"),
                              action: "openBreastCheck", actionLabel: I18n.t("feed.alert.breastCheck.actionLabel"))
    }
}
