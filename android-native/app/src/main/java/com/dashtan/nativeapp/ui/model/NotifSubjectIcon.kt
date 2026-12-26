package com.dashtan.nativeapp.ui.model

/**
 * What a notification card is ABOUT, by its id (src/NotifCenter.jsx SUBJECT_ICONS, 2026-12-25). feed.js marks
 * most cards `insight`, so nearly every card wore the Insights tab's bar chart. This is only a picture, so it
 * lives in the UI: the feed's own `icon` field is pinned by the golden tests and stays as it is. An id that is
 * not listed keeps the feed's icon, and an icon the bubble does not know falls back to `insight`.
 */
object NotifSubjectIcon {
    val SUBJECT_ICONS: Map<String, String> = mapOf(
        "phase" to "cal", "missingData" to "cal", "predictionPending" to "cal", "unusuallyLongCycle" to "cal",
        "noPeriodAsk" to "cal", "noPeriodLong" to "cal",
        "periodAlert" to "drop", "blood_color_period" to "drop", "blood_color_spotting" to "drop", "bleedAfterLongGap" to "drop",
        "pmsAlert" to "pms", "fertileAlert" to "ovulation", "fertileUnconfirmed" to "ovulation",
        "contraception" to "pill", "injectableLate" to "pill", "missedDoseNoBleed" to "pill", "emergencyPillLate" to "pill",
        "bbt_action" to "thermo", "lowAdherence" to "thermo", "doctorVisit" to "briefcase",
    )
    private val FEED_ICONS = setOf("insight", "moon", "sun", "bell", "note")

    fun iconFor(id: String, feedIcon: String): String =
        SUBJECT_ICONS[id] ?: feedIcon.takeIf { it in FEED_ICONS } ?: "insight"
}
