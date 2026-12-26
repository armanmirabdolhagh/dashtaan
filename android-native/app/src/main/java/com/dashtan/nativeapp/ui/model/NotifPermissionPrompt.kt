package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings

/**
 * The ask for notification permission (web NotifPermissionCard.jsx, 2026-12-25). Android 13+ delivers no
 * reminder until she allows it, and reminders are on by default. From 2026-12-23 (fix list P15) the app
 * opened the system dialog by itself after setup, with no word on what it was for; Android remembers a
 * refusal, so an unexplained first ask could cost her every reminder for good. Now a card on Calendar
 * explains first and only her tap on «روشن کن» opens the dialog.
 *
 * Shown once ever, never under decoy, never while locked, never before the setup questions are done, only
 * on Calendar, and only while the phone has not decided. Someone already asked (the 2026-12-23 prompt set
 * [ASKED]) is not asked again.
 */
object NotifPermissionPrompt {
    /** Kept with `seenTours`: device-only UI state, reset by a wipe, never in a backup. Same key as the web. */
    const val ASKED = "notifPermission"

    data class State(
        val isLocked: Boolean,
        val isDecoy: Boolean,
        val setupDone: Boolean,
        val seen: Set<String>,
        val settings: NotificationSettings,
        /** Android 13+ without POST_NOTIFICATIONS: the system dialog can still be shown. */
        val permissionUndecided: Boolean = true,
        val tab: String = "calendar",
    )

    /** Fails closed: anything but an undecided phone, in her own vault, on Calendar, with a reminder wanted, is «no». */
    fun isDue(s: State): Boolean = !s.isLocked && !s.isDecoy && s.setupDone && ASKED !in s.seen && s.settings.anyReminderOn &&
        s.permissionUndecided && s.tab == "calendar"

    /**
     * What a reminder switch SHOWS in Settings: on only when she wants it AND the phone lets it through, so
     * «فعلاً نه» (or a refusal) never leaves a switch showing on that delivers nothing. Her stored choice is
     * kept: allowing notifications later brings back the reminders she had on. hideContent is not a reminder.
     */
    fun shownOn(wanted: Boolean, key: String, permitted: Boolean): Boolean = wanted && (permitted || key == "hideContent")
}
