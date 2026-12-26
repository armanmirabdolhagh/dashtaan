package com.dashtan.nativeapp

import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings
import com.dashtan.nativeapp.ui.model.NotifPermissionPrompt
import com.dashtan.nativeapp.ui.model.NotifSettingsModel
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The notification ask (web NotifPermissionCard.jsx `notifPermissionAskDue`, test/tester-report-fixes.test.js),
 * ported 2026-12-26: explained first, on Calendar, once, and only while the phone has not decided.
 */
class NotifPermissionPromptTest {
    private val due = NotifPermissionPrompt.State(
        isLocked = false, isDecoy = false, setupDone = true, seen = emptySet(), settings = NotificationSettings(),
        permissionUndecided = true, tab = "calendar",
    )

    @Test fun dueOnCalendarForAnUndecidedPhone() = assertTrue(NotifPermissionPrompt.isDue(due))

    @Test fun neverUnderDecoyLockedOrDuringOnboarding() {
        assertFalse(NotifPermissionPrompt.isDue(due.copy(isDecoy = true)))
        assertFalse(NotifPermissionPrompt.isDue(due.copy(isLocked = true)))
        assertFalse(NotifPermissionPrompt.isDue(due.copy(setupDone = false)))
    }

    @Test fun onceEverAndNotForSomeoneAlreadyAsked() {
        // The 2026-12-23 prompt stamped the same key: she was asked, she is not asked again.
        assertFalse(NotifPermissionPrompt.isDue(due.copy(seen = setOf(NotifPermissionPrompt.ASKED))))
    }

    @Test fun notWhenThePhoneHasDecidedOrOnAnotherTab() {
        assertFalse(NotifPermissionPrompt.isDue(due.copy(permissionUndecided = false)))
        listOf("insights", "data", "settings", "notifications", "games", "screening")
            .forEach { assertFalse(it, NotifPermissionPrompt.isDue(due.copy(tab = it))) }
    }

    @Test fun notWhenSheWantsNoReminders() {
        val allOff = NotifSettingsModel.TOGGLES.fold(NotificationSettings()) { s, t -> NotifSettingsModel.with(s, t.key, false) }
        assertFalse(NotifPermissionPrompt.isDue(due.copy(settings = allOff)))
    }

    // «فعلاً نه» must not leave a reminder switch showing on while the phone has given no permission.
    @Test fun aReminderShowsOffWithoutPermission() {
        NotifSettingsModel.TOGGLES.forEach { t ->
            assertFalse(t.key, NotifPermissionPrompt.shownOn(true, t.key, permitted = false))
            assertTrue(t.key, NotifPermissionPrompt.shownOn(true, t.key, permitted = true))
            assertFalse(t.key, NotifPermissionPrompt.shownOn(false, t.key, permitted = true))
        }
        // Hiding the text is not a reminder: it keeps her choice either way.
        assertTrue(NotifPermissionPrompt.shownOn(true, "hideContent", permitted = false))
    }
}
