package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.notifications.DashtanNotificationScheduler
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings
import com.dashtan.nativeapp.ui.model.FeedModel
import com.dashtan.nativeapp.ui.model.NotifSettingsModel
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Her notification hours (2026-10-29): test/reminder-hours.test.js's vectors, plus what only the native
 * app has: the two alarms move with her hours, and a vault saved before the fields existed still loads.
 * The evaluation itself is also pinned case by case by NotifModelGoldenTest (notif-golden.json).
 */
class ReminderHoursTest {
    private val base = NotificationSettings(period = true, dailyLog = true, doctorVisit = false, backupNudge = false,
        staleAppWarning = false, coOccurrence = false)
    private val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = emptyMap())).copy(
        hasData = true, predictionsSuspended = false, predictionPending = false, daysToNext = 0, pmsDays = 5)

    private fun fired(hour: Int, s: NotificationSettings) = NotificationsAndWidgets.evaluateAllNotifications(
        NotificationsAndWidgets.NotificationEvaluationRequest(analysis = a, settings = s, todayIso = "2026-01-10", currentHour = hour)
    ).notifications.map { it.id }

    @Test fun defaultsAndValuesThePickersNeverOffer() {
        assertEquals(NotificationsAndWidgets.ReminderHours(9, 22, 20), NotificationsAndWidgets.reminderHours(NotificationSettings()))
        assertEquals(NotificationsAndWidgets.ReminderHours(9, 22, 20),
            NotificationsAndWidgets.reminderHours(NotificationSettings(reminderFrom = 3, reminderUntil = 19, dailyLogHour = 30)))
        assertEquals(19, NotificationsAndWidgets.reminderHours(NotificationSettings(reminderUntil = 20, dailyLogHour = 22)).dailyLog)
    }

    @Test fun nothingFiresAfterTheEndUnlessThereIsNoLimit() {
        assertEquals(emptyList<String>(), fired(23, base))
        assertTrue(fired(23, base.copy(reminderUntil = 24)).containsAll(listOf("period_today", "daily_log")))
    }

    @Test fun anEarlierStartAndHerDailyLogHour() {
        assertFalse("period_today" in fired(7, base))
        assertTrue("period_today" in fired(7, base.copy(reminderFrom = 7)))
        assertFalse("daily_log" in fired(18, base))
        assertTrue("daily_log" in fired(18, base.copy(dailyLogHour = 18)))
    }

    @Test fun theQuoteKeepsItsOldHoursAtTheDefaults() {
        val h = NotificationsAndWidgets.reminderHours(NotificationSettings())
        for (i in 0 until 400) {
            val seed = NotificationsAndWidgets.seededDailyHash("2026-$i")
            assertEquals(9 + (seed % 12).toInt(), NotificationsAndWidgets.dailyQuoteHour(seed, h))
        }
    }

    @Test fun theInAppDailyLogCardFollowsHerHour() {
        fun ids(s: NotificationSettings) = FeedModel.cardsForToday(FeedModel.Request(
            a = a, days = emptyMap(), today = "2026-01-10", visitDue = false, calSystem = "jalali", lastExportMillis = 0L,
            nowMillis = 0L, localHour = 18, localDayOfMonth = 10, hours = NotificationsAndWidgets.reminderHours(s))).map { it.id }
        assertFalse("dailyLogAlert" in ids(NotificationSettings()))
        assertTrue("dailyLogAlert" in ids(NotificationSettings(dailyLogHour = 18)))
    }

    @Test fun theAlarmsMoveWithHerHours() {
        assertEquals(9 to 20, DashtanNotificationScheduler.alarmHours(NotificationSettings()))
        assertEquals(7 to 18, DashtanNotificationScheduler.alarmHours(NotificationSettings(reminderFrom = 7, dailyLogHour = 18)))
        assertEquals(9 to 19, DashtanNotificationScheduler.alarmHours(NotificationSettings(reminderUntil = 20)))
    }

    @Test fun thePickersWriteOnlyWhatTheyOffer() {
        assertEquals(24, NotifSettingsModel.withHour(NotificationSettings(), "reminderUntil", 24).reminderUntil)
        assertThrows(IllegalArgumentException::class.java) { NotifSettingsModel.withHour(NotificationSettings(), "reminderFrom", 3) }
        assertEquals(listOf(17, 18, 19), NotifSettingsModel.dailyLogOptions(NotificationsAndWidgets.reminderHours(NotificationSettings(reminderUntil = 20))))
    }

    private val lenient = Json { ignoreUnknownKeys = true }

    @Test fun aVaultSavedBeforeTheHoursExistedStillLoads() {
        val old = lenient.decodeFromString<NotificationSettings>("""{"period":true,"dailyLog":true}""")
        assertEquals(NotificationsAndWidgets.ReminderHours(9, 22, 20), NotificationsAndWidgets.reminderHours(old))
    }
}
