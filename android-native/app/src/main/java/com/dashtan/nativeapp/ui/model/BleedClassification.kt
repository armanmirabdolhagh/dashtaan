package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.engine.CycleEngine.BleedEpisode

/**
 * components.jsx `BleedClassificationCard`'s words, as keys: the line it always shows, the reason and
 * colour note it opens to, and which of its two links applies. Swift twin: BleedClassification.swift.
 */
object BleedClassification {
    enum class Action(val labelKey: String?) {
        EXCLUDE("bleed.classification.excludeButton"),
        RESTORE("bleed.classification.restoreButton"),
        /** «This was my period», and undoing it (PWA 2026-12-23, E3). */
        CONFIRM("bleed.classification.confirmButton"),
        UNCONFIRM("bleed.classification.unconfirmButton"),
        NONE(null),
    }
    data class Card(val isPeriod: Boolean, val headerKey: String, val reasonKey: String, val colorNoteKey: String, val action: Action)

    private val REASON_KEYS = mapOf(
        "spotting-only" to "bleed.classification.reason.spotting_only",
        "ovulation-anchored" to "bleed.classification.reason.ovulation_anchored",
        "fertile-signal" to "bleed.classification.reason.fertile_signal",
        "personal-baseline" to "bleed.classification.reason.personal_baseline",
        "personal-baseline-coldstart" to "bleed.classification.reason.personal_baseline_coldstart",
        "luteal-anchored" to "bleed.classification.reason.luteal_anchored",
        "premenstrual-precursor" to "bleed.classification.reason.premenstrual_precursor",
        "postpartum-lochia" to "bleed.classification.reason.postpartum_lochia",
        "confirmed" to "bleed.classification.reason.confirmed",
    )

    /** The card for the day [iso] inside [e]. */
    fun card(iso: String, e: BleedEpisode): Card {
        val isPeriod = e.classification == "period"
        val manual = e.reason == "manual" || e.manual
        val lochia = e.reason == "postpartum-lochia"
        val reasonKey = if (manual) "bleed.classification.reason.manual" else REASON_KEYS[e.reason] ?: "bleed.classification.reason.default"
        val headerKey = when {
            isPeriod -> if (iso == e.start) "bleed.classification.header.period_start" else "bleed.classification.header.period_continuation"
            lochia -> "bleed.classification.header.lochia"
            manual -> "bleed.classification.header.manual"
            e.reason == "premenstrual-precursor" -> "bleed.classification.header.premenstrual_precursor"
            e.reason == "ovulation-anchored" || e.reason == "fertile-signal" -> "bleed.classification.header.mid_cycle"
            e.reason == "personal-baseline" || e.reason == "personal-baseline-coldstart" -> "bleed.classification.header.shorter_than_pattern"
            else -> "bleed.classification.header.default"
        }
        val action = when {
            manual -> Action.RESTORE
            e.reason == "confirmed" -> Action.UNCONFIRM
            isPeriod -> Action.EXCLUDE
            lochia -> Action.NONE
            else -> Action.CONFIRM
        }
        val colorNoteKey = if (isPeriod) "bleed.classification.colorNote.period" else "bleed.classification.colorNote.spotting"
        return Card(isPeriod, headerKey, reasonKey, colorNoteKey, action)
    }

    /**
     * DayEditor's gate: shown once a flow is logged, except when SHE said spotting and the engine agrees
     * (then the card would explain her own classification back to her).
     */
    fun shows(flow: String?, e: BleedEpisode?): Boolean =
        flow != null && e != null && !(flow == "spotting" && e.classification != "period")

    /** Calendar.jsx `selEpisode`: the episode containing [iso]. */
    fun episodeOn(iso: String, episodes: List<BleedEpisode>): BleedEpisode? = episodes.firstOrNull { iso >= it.start && iso <= it.end }
}
