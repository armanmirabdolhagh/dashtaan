package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile

/**
 * Settings' lists and status lines (src/tabs/Settings.jsx). Keys are written out in full so the
 * key-existence test sees every one. Swift twin: Model/SettingsModel.swift.
 */
object SettingsModel {
    /** «قمری» only when the Hijri table is here (Settings.jsx gates it on hijri.isAvailable()). */
    val CAL_SYSTEMS: List<String> get() = CalendarMonth.offeredCalSystems()

    /** A stored choice this build cannot show is drawn as what the app really shows. */
    fun shownCalSystem(stored: String): String = when {
        stored == "jalali" -> "jalali"
        stored == "hijri" && "hijri" in CAL_SYSTEMS -> "hijri"
        else -> "gregorian"
    }

    fun calSystemLabel(id: String): String = when (id) {
        "gregorian" -> I18n.t("settings.calendar.gregorian")
        "hijri" -> I18n.t("settings.calendar.hijri")
        else -> I18n.t("settings.calendar.jalali")
    }

    val GOALS = listOf("track", "prevent", "conceive")

    fun goalLabel(id: String): String = when (id) {
        "prevent" -> I18n.t("profileSettings.goal.prevent")
        "conceive" -> I18n.t("profileSettings.goal.conceive")
        else -> I18n.t("profileSettings.goal.track")
    }

    val TAB_ICONS = mapOf("games" to "game", "screening" to "checklist")

    fun tabLabel(id: String): String = when (id) {
        "games" -> I18n.t("app.tabs.games")
        else -> I18n.t("app.tabs.screening")
    }

    fun tabDesc(id: String): String = when (id) {
        "games" -> I18n.t("settings.tabs.gamesDesc")
        else -> I18n.t("settings.tabs.screeningDesc")
    }

    /** Settings.jsx LANGUAGE_LABELS: the language named in itself, whatever the interface locale. */
    fun nativeName(catalog: Catalog, l: String): String = catalog.languageLabels[I18n.baseLanguage(l)] ?: l

    /** The interface's own name for [l], or null when it only repeats [nativeName] (always true of the current one). */
    fun localName(catalog: Catalog, l: String): String? =
        catalog.languageNameKeys[I18n.baseLanguage(l)]?.let { I18n.t(it) }?.takeIf { it != nativeName(catalog, l) }

    fun regularityLabel(v: String): String = when (v) {
        "regular" -> I18n.t("regularity.label.regular")
        "fairlyRegular" -> I18n.t("regularity.label.fairlyRegular")
        "irregular" -> I18n.t("regularity.label.irregular")
        else -> I18n.t("regularity.label.unknown")
    }

    /** Settings.jsx profileRowDesc: something true about HER, not a generic description. */
    fun profileRowDesc(profile: UserProfile?): String {
        if (profile == null) return I18n.t("settings.profileRowDesc.noProfile")
        val stage = when (profile.lifeStage) {
            "menarche" -> I18n.t("settings.profileRowDesc.stage.menarche")
            "reproductive" -> I18n.t("settings.profileRowDesc.stage.reproductive")
            "perimenopause" -> I18n.t("settings.profileRowDesc.stage.perimenopause")
            "pregnant" -> I18n.t("settings.profileRowDesc.stage.pregnant")
            "postpartum" -> I18n.t("settings.profileRowDesc.stage.postpartum")
            else -> I18n.t("settings.profileRowDesc.stage.undisclosed")
        }
        val n = profile.intents.size
        return if (n > 0) I18n.t("settings.profileRowDesc.withCount", mapOf("stage" to stage, "count" to n)) else stage
    }
}
