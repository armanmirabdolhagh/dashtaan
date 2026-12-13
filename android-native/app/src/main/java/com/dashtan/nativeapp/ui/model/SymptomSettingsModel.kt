package com.dashtan.nativeapp.ui.model

/**
 * «انتخاب علائم قابل ثبت» (src/SymptomSettings.jsx): which symptom chips the day sheet offers.
 * `null` means ALL (the PWA's own encoding, and what a vault without the field means); a chip she has
 * already logged on a day is shown there whatever this says (the day sheet's rule). Device-only, like
 * the PWA's `enabledSymptoms`. Swift twin: SymptomSettingsModel.swift.
 */
object SymptomSettingsModel {
    fun isOn(enabled: Set<String>?, id: String): Boolean = enabled == null || id in enabled

    /** SymptomSettings.jsx's chip tap: from "all" the list starts as every id; a full list is stored as null. */
    fun toggled(enabled: Set<String>?, id: String, allIds: List<String>): Set<String>? {
        val cur = enabled ?: allIds.toSet()
        val next = if (id in cur) cur - id else cur + id
        return if (next.size == allIds.size && next.containsAll(allIds)) null else next
    }
}
