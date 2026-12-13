package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckScheduleResult
import com.dashtan.nativeapp.engine.CycleEngine.AnalyzeResult
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile

/**
 * The notification centre's two "extra" cards, which App.jsx builds outside feed.js's alert and feed
 * generators and passes to notifItemsForToday as `extraItems` (placed between the alerts and the
 * daily feed):
 *
 * - [profileProposals]: src/profileControls.js `profileProposals` — «پروفایل من» drift proposals.
 *   PROPOSE, NEVER SILENTLY ADAPT: each card only opens the profile; nothing here writes.
 * - [breastCheckCard]: src/feed.js `breastCheckFeedItem` — the in-app half of the breast self-check
 *   reminder.
 *
 * Checked card-for-card against test/fixtures/native-parity/feedextras-golden.json
 * (scripts/native-parity-feedextras-golden.mjs, FeedExtrasGoldenTest). The copy is the PWA's keys.
 */
object FeedExtras {
    /** PROFILE_PROPOSAL_ACTIONS: [FeedModel.actionTab] handles exactly these. */
    val PROFILE_PROPOSAL_ACTIONS = listOf("openProfileSettings", "openPregnancySettings")

    // profileControls.js's constants, with its own reasons.
    /** ~10 months: past a full term plus a margin; predictions have been suspended the whole time. */
    private const val PREGNANCY_REVIEW_DAYS = 305
    /** PROFILE_ONBOARDING_SPEC §10: after 12 months, offer graduation. */
    private const val POSTPARTUM_REVIEW_DAYS = 365
    /** §10: re-ask 'undecided' after 2 completed cycles. */
    private const val UNDECIDED_REVIEW_CYCLES = 2
    /** The «بلوغ» option's own "less than three years since my first period"; the engine's developmental window. */
    private const val MENARCHE_REVIEW_DAYS = 1095
    private val MENARCHE_MONTH = Regex("^\\d{4}-\\d{2}$")
    /** Days between re-showing a proposal, so "propose don't adapt" does not become nagging. */
    private const val PROPOSAL_QUIET_DAYS = 30

    /** The four engine outputs profileProposals reads, so the thresholds can be tested on their own. */
    data class Signals(
        val pregnantSince: String? = null,
        val postpartumSince: String? = null,
        val priorCycles: Int = 0,
        val hasPremenstrualPattern: Boolean = false,
    ) {
        companion object {
            fun of(a: AnalyzeResult) = Signals(
                pregnantSince = a.pregnantSince, postpartumSince = a.postpartumSince, priorCycles = a.priorCycles,
                hasPremenstrualPattern = a.symptomPatterns.any { it.pattern == "premenstrual" },
            )
        }
    }

    /** `profile` is the DISPLAY profile (DECOY_PROFILE under decoy), as App.jsx passes displayProfile. */
    data class ProposalRequest(val profile: UserProfile?, val signals: Signals, val today: String)

    private fun card(id: String, action: String, keyStem: String) = FeedModel.Card(
        id = id, tone = "info", icon = "insight",
        title = I18n.t("profileProposal.$keyStem.title"), text = I18n.t("profileProposal.$keyStem.text"),
        action = action, actionLabel = I18n.t("profileProposal.$keyStem.actionLabel"),
    )

    fun profileProposals(req: ProposalRequest): List<FeedModel.Card> {
        val p = req.profile
        val today = req.today
        // Quiet period: she was asked recently and either answered or declined.
        if (p?.lastReviewedAt != null && DateCore.diff(p.lastReviewedAt, today) < PROPOSAL_QUIET_DAYS) return emptyList()
        // A profile that predates the profile object: one clear ask, nothing stacked on it.
        // `profile == null`, never completedAt (DECOY_PROFILE's completedAt is null).
        if (p == null) return listOf(card("profileMissing", "openProfileSettings", "profileMissing"))
        if (p.lifeStage.isEmpty()) return emptyList()

        val s = req.signals
        val out = mutableListOf<FeedModel.Card>()
        if (p.lifeStage == "pregnant" && s.pregnantSince != null && DateCore.diff(s.pregnantSince, today) > PREGNANCY_REVIEW_DAYS) {
            out += card("profileDriftPregnant", "openPregnancySettings", "driftPregnant")
        }
        if (p.lifeStage == "postpartum" && s.postpartumSince != null && DateCore.diff(s.postpartumSince, today) > POSTPARTUM_REVIEW_DAYS) {
            out += card("profileDriftPostpartum", "openProfileSettings", "driftPostpartum")
        }
        // The stage she gave is no longer recorded at all (profileControls.js, 2026-11-29). Asks; never rewrites.
        if ((p.lifeStage == "pregnant" && s.pregnantSince == null) || (p.lifeStage == "postpartum" && s.postpartumSince == null)) {
            val stage = I18n.t(if (p.lifeStage == "pregnant") "lifeStageOption.pregnant.label" else "lifeStageOption.postpartum.label")
            out += FeedModel.Card(
                id = "profileDriftStageEnded", tone = "info", icon = "insight",
                title = I18n.t("profileProposal.driftStageEnded.title"),
                text = I18n.t("profileProposal.driftStageEnded.text", mapOf("stage" to stage)),
                action = "openProfileSettings", actionLabel = I18n.t("profileProposal.driftStageEnded.actionLabel"),
            )
        }
        // «بلوغ» describes a span with an end (profileControls.js, 2026-11-30). Asks; never rewrites.
        // Anchor: her month of first period, else the later of completedAt / lastReviewedAt (never early).
        if (p.lifeStage == "menarche") {
            val anchor = p.menarcheApprox?.takeIf { MENARCHE_MONTH.matches(it) }?.let { "$it-01" }
                ?: listOfNotNull(p.completedAt, p.lastReviewedAt).maxOrNull()
            if (anchor != null && DateCore.diff(anchor, today) > MENARCHE_REVIEW_DAYS) {
                out += FeedModel.Card(
                    id = "profileDriftMenarche", tone = "info", icon = "insight",
                    title = I18n.t("profileProposal.driftMenarche.title"),
                    text = I18n.t("profileProposal.driftMenarche.text", mapOf("stage" to I18n.t("lifeStageOption.menarche.label"))),
                    action = "openProfileSettings", actionLabel = I18n.t("profileProposal.driftMenarche.actionLabel"),
                )
            }
        }
        if (p.intents == listOf("undecided") && s.priorCycles >= UNDECIDED_REVIEW_CYCLES) {
            out += card("profileDriftUndecided", "openProfileSettings", "driftUndecided")
        }
        if (s.hasPremenstrualPattern && "symptoms" !in p.intents && "patterns" !in p.intents) {
            out += card("profileDriftSymptoms", "openProfileSettings", "driftSymptoms")
        }
        return out
    }

    data class BreastCheckCardRequest(
        val schedule: BreastCheckScheduleResult?,
        /** notifSettings.breastCheck: she switched the reminder on. */
        val enabled: Boolean,
        /** a.developmentallyNormal: suppressed, as the push is. */
        val adolescent: Boolean,
        val isDecoy: Boolean,
    )

    /** Stays in the centre every day of the window until she records a check; an unprompted surface, so never under decoy. */
    fun breastCheckCard(req: BreastCheckCardRequest): FeedModel.Card? {
        val schedule = req.schedule
        if (!req.enabled || req.adolescent || req.isDecoy || schedule == null || schedule.state != "due") return null
        return FeedModel.Card(
            id = "breastCheck", tone = "info", icon = "bell",
            title = I18n.t("feed.alert.breastCheck.title"),
            text = I18n.t(if (schedule.mode == "cycle") "feed.alert.breastCheck.textCycle" else "feed.alert.breastCheck.textMonthly"),
            action = "openBreastCheck", actionLabel = I18n.t("feed.alert.breastCheck.actionLabel"),
        )
    }
}
