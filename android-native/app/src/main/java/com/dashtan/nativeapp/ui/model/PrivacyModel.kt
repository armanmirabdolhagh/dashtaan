package com.dashtan.nativeapp.ui.model

/**
 * The in-app privacy page (components.jsx PrivacyPolicy), cut to what is TRUE of the native apps.
 * A privacy page that promises something the app does not do is worse than a shorter page, so the
 * PWA's `privacyPolicy.pushRelay.*` section is left out (the native apps have no push relay and no
 * diagnostic path), and the intro is [INTRO], the Persian sentence without its push-relay clause.
 *
 * Until 2026-11-05 `deviceOnly` was left out and `lockScreenHiding` was shown only on Android 13+,
 * because the ENGLISH text of both described other things (browser storage; hiding the app in the task
 * switcher). The Persian source says: everything stays in this device's local storage, and notification
 * content can be hidden from the lock screen (on by default, in «تنظیم اعلان‌ها»). Both are true here
 * (the vault is app-private files; hideContent and the channels' public versions), so both are shown.
 * Swift twin: PrivacyModel.swift.
 */
object PrivacyModel {
    data class Item(val labelKey: String, val textKey: String)

    /** components.jsx's items, in its order, minus none: each one is true of this app. */
    val ITEMS: List<Item> = listOf(
        Item("privacyPolicy.item.noAccount.label", "privacyPolicy.item.noAccount.text"),
        Item("privacyPolicy.item.offline.label", "privacyPolicy.item.offline.text"),
        Item("privacyPolicy.item.deviceOnly.label", "privacyPolicy.item.deviceOnly.text"),
        Item("privacyPolicy.item.noTracking.label", "privacyPolicy.item.noTracking.text"),
        Item("privacyPolicy.item.localErrors.label", "privacyPolicy.item.localErrors.text"),
        Item("privacyPolicy.item.lockScreenHiding.label", "privacyPolicy.item.lockScreenHiding.text"),
    )

    /** The paragraphs after the list, in the PWA's order (the safety note follows them). */
    // screeningParagraph (2026-12-16): screening results are kept only when she taps save.
    // autoBackupParagraph (2026-12-18): what the monthly backup sends, and who sends it. Native only.
    val PARAGRAPHS = listOf("privacyPolicy.dialog.backupParagraph", "privacyPolicy.dialog.autoBackupParagraph", "privacyPolicy.dialog.pinParagraph", "privacyPolicy.dialog.screeningParagraph")

    /** The intro without the PWA's clause about a push relay this app does not have («…نه حتی اگر … اعلان پس‌زمینه از طریق سرور…»). */
    const val INTRO = "privacyPolicy.dialog.introNative"

    /** App.jsx `onboarded:false`, natively: the restart row is ABSENT under decoy, because finishing
     *  onboarding writes the real profile from a session that can only see DECOY_PROFILE. */
    fun canRestartOnboarding(isDecoy: Boolean): Boolean = !isDecoy

    /** Onboarding shows on a first run (no DISPLAY profile) or after a restart, never under decoy. */
    fun showsOnboarding(needsProfileSetup: Boolean, onboardingPending: Boolean, isDecoy: Boolean): Boolean =
        needsProfileSetup || (onboardingPending && !isDecoy)
}
