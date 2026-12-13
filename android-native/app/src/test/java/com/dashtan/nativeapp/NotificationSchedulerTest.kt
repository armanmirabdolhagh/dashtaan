package com.dashtan.nativeapp

import android.app.AlarmManager
import android.content.Context
import android.os.Looper
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.notifications.DashtanNotificationScheduler
import com.dashtan.nativeapp.notifications.NativeVaultCipher
import com.dashtan.nativeapp.notifications.NativeVaultPersistence
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.security.InMemoryVaultCipher
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.File
import java.util.Calendar
import java.util.TimeZone

/**
 * The daily checks are one-shot, Doze-allowed alarms that re-arm themselves (2026-11-12). A daily
 * setInexactRepeating may be delivered up to ~18 hours late, which can land outside her hours.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class NotificationSchedulerTest {
    private val ctx: Context get() = ApplicationProvider.getApplicationContext()
    private val alarms get() = shadowOf(ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager)
    private val tehran = TimeZone.getTimeZone("Asia/Tehran")

    @Before fun setUp() {
        NativeVaultCipher.testOverride = InMemoryVaultCipher()
        NativeVaultPersistence.wipe(ctx)
    }

    @After fun tearDown() {
        NativeVaultPersistence.wipe(ctx)
        NativeVaultCipher.testOverride = null
    }

    private fun at(y: Int, mo: Int, d: Int, h: Int, mi: Int, zone: TimeZone = tehran): Long =
        Calendar.getInstance(zone).apply { clear(); set(y, mo - 1, d, h, mi, 0) }.timeInMillis

    @Test fun nextTriggerIsTodayWhenStillAheadOtherwiseTomorrow() {
        val s = DashtanNotificationScheduler
        assertEquals(at(2026, 11, 12, 9, 5), s.nextTriggerMillis(at(2026, 11, 12, 8, 0), 9, 5, tehran))
        assertEquals(at(2026, 11, 13, 9, 5), s.nextTriggerMillis(at(2026, 11, 12, 9, 5), 9, 5, tehran))
        assertEquals(at(2026, 11, 13, 9, 5), s.nextTriggerMillis(at(2026, 11, 12, 23, 59), 9, 5, tehran))
        // Across a month and a year end.
        assertEquals(at(2027, 1, 1, 20, 5), s.nextTriggerMillis(at(2026, 12, 31, 21, 0), 20, 5, tehran))
        // A zone with a DST change still lands on the local hour.
        val berlin = TimeZone.getTimeZone("Europe/Berlin")
        assertEquals(at(2026, 3, 29, 9, 5, berlin), s.nextTriggerMillis(at(2026, 3, 28, 22, 0, berlin), 9, 5, berlin))
    }

    @Test fun schedulesTwoOneShotAlarmsThatRunInDoze() {
        DashtanNotificationScheduler.scheduleDailyChecks(ctx, NotificationsAndWidgets.NotificationSettings())
        val scheduled = alarms.scheduledAlarms
        assertEquals(2, scheduled.size)
        for (a in scheduled) {
            assertEquals("must not repeat (an inexact repeat may be ~18h late)", 0L, a.intervalMs)
            assertTrue("must run in Doze", a.isAllowWhileIdle)
            assertEquals(AlarmManager.RTC_WAKEUP, a.getType())
        }
        val hours = scheduled.map { Calendar.getInstance().apply { timeInMillis = it.triggerAtMs }.let { c -> c[Calendar.HOUR_OF_DAY] to c[Calendar.MINUTE] } }.toSet()
        val (from, log) = DashtanNotificationScheduler.alarmHours(NotificationsAndWidgets.NotificationSettings())
        assertEquals(setOf(from to 5, log to 5), hours)
    }

    @Test fun aFiredCheckArmsTheNextOne() {
        DashtanNotificationScheduler.scheduleDailyChecks(ctx, NotificationsAndWidgets.NotificationSettings())
        val first = alarms.scheduledAlarms.minByOrNull { it.triggerAtMs }!!
        alarms.fireAlarm(first)
        assertEquals(1, alarms.scheduledAlarms.size)
        com.dashtan.nativeapp.notifications.DashtanNotificationReceiver.onCheckAlarm(ctx)
        assertEquals("the check did not re-arm the chain", 2, alarms.scheduledAlarms.size)
        assertTrue(alarms.scheduledAlarms.all { it.triggerAtMs > System.currentTimeMillis() })
    }

    /** Robolectric does not run the manifest receiver from fireAlarm, so the receiver's own branch is read. */
    @Test fun theReceiverRunsTheCheckThroughOnCheckAlarm() {
        val src = File("src/main/java/com/dashtan/nativeapp/notifications/NativeAndroidCapabilities.kt").readText()
        val branch = Regex("""ACTION_EVALUATE_NOTIFICATIONS -> \{([\s\S]*?)\n            \}""").find(src)
        assertTrue("receiver branch not found", branch != null)
        assertTrue("the alarm branch must call onCheckAlarm", branch!!.groupValues[1].contains("onCheckAlarm(context)"))
    }

    @Test fun noRepeatingAlarmIsLeftInTheAppSource() {
        val offenders = File("src/main/java").walkTopDown().filter { it.isFile && it.extension == "kt" }
            .filter { Regex("""\.set(Inexact)?Repeating\(""").containsMatchIn(it.readText()) }.map { it.name }.toList()
        assertEquals(emptyList<String>(), offenders)
    }
}
