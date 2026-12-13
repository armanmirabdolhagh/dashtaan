package com.dashtan.nativeapp.ui.model

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * The day sheet's guides and self-checks: the ones content.<l>.js carries, copied verbatim by
 * scripts/native-content.mjs into assets/content/dayGuides.<l>.json. Clinical prose under review
 * (the clinical-copy review list): rendered as written, never re-worded here. Swift twin: DayGuides.swift.
 */
object DayGuides {
    /** A self-check row: a label, its text, and the CSS colour token its side rule takes. */
    @Serializable data class Tier(val key: String, val label: String, val color: String, val text: String)
    @Serializable data class Bbt(val title: String, val why: String, val howTo: List<String>, val whatShiftMeans: String, val caveat: String)
    @Serializable data class Fever(val title: String, val reassurance: String, val redFlags: List<String>, val action: String, val prevention: String)
    @Serializable data class Dose(val name: String, val dose: String, val note: String)
    /** PAIN_RELIEF_GUIDE carries `contraindications`; EMERGENCY_CONTRACEPTION_GUIDE carries `dos` and `donts`. */
    @Serializable data class Medicine(
        val title: String, val disclaimer: String, val options: List<Dose>, val timingTip: String,
        val contraindications: String? = null, val dos: List<String> = emptyList(), val donts: List<String> = emptyList(),
    )
    @Serializable data class Method(val name: String, val typical: String, val perfect: String)
    @Serializable data class MethodTier(val label: String, val methods: List<Method>)
    @Serializable data class BirthControl(val title: String, val intro: String, val dashtanDisclaimer: String, val tiers: List<MethodTier>, val sourceNote: String)

    @Serializable data class Content(
        val dischargeSelfCheck: List<Tier>, val painSelfCheck: List<Tier>, val bleedSelfCheck: List<Tier>,
        val bbtGuide: Bbt, val feverTssGuide: Fever, val painReliefGuide: Medicine,
        val emergencyContraceptionGuide: Medicine, val birthControlComparisonGuide: BirthControl,
    )

    /** Which ink a tier's rule takes: the PWA's `var(--text-dim)` is the quiet one, everything else the signal. */
    fun isQuiet(t: Tier): Boolean = t.color == "var(--text-dim)"

    private val json = Json { ignoreUnknownKeys = true }
    /** Parses a locale's file; the caller reads the asset, falling back to Persian as the PWA's loader does. */
    fun parse(text: String?): Content? = text?.let { runCatching { json.decodeFromString<Content>(it) }.getOrNull() }
}
