package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.notifications.DashtanNotificationScheduler
import com.dashtan.nativeapp.notifications.NotificationPlan
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File
import java.util.TimeZone

/**
 * The 14-day plan (NotificationPlan, 2026-11-12): every entry is exactly what the background check would
 * compute on that day and hour from the same vault, and computing it never moves "today" for anyone else.
 */
class NotificationPlanTest {
    private val tehran = TimeZone.getTimeZone("Asia/Tehran")

    @Before fun bundles() { I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() } }
    @After fun clock() { DateCore.setToday(null) }

    /** Six regular cycles, the last starting 2026-10-20; the daily-log reminder on. */
    private fun state(): VaultState {
        val days = mutableMapOf<String, DayEntry>()
        var start = "2026-06-02"
        repeat(6) {
            for (d in 0 until 5) days[DateCore.addISO(start, d)] = DayEntry(flow = "medium", modifiedAt = 1L)
            start = DateCore.addISO(start, 28)
        }
        return VaultState(days = days, notifSettings = NotificationsAndWidgets.NotificationSettings(dailyLog = true, pms = true, hideContent = false),
            lastOpenedAtMillis = NotificationPlan.millisAt("2026-11-12", 9, tehran))
    }

    private fun build(s: VaultState) = NotificationPlan.build(NotificationPlan.BuildRequest(s, "2026-11-12", emptyList(), tehran))

    @Test fun everyEntryIsWhatTheLiveCheckWouldSendThatDayAndHour() {
        val s = state()
        val plan = build(s)
        val hours = DashtanNotificationScheduler.alarmHours(s.notifSettings).toList().distinct().sorted()
        assertEquals(NotificationPlan.DAYS * hours.size, plan.entries.size)
        var cadence = s.notifCadence
        for (day in plan.entries.map { it.date }.distinct()) {
            DateCore.setToday(day)            // the live check's "today", as the alarm would see it
            val fired = mutableSetOf<String>()
            for (hour in hours) {
                val live = NotificationPlan.evaluate(s, day, hour, NotificationPlan.millisAt(day, hour, tehran), fired, emptyList(), cadence)
                cadence = live.nextCadence
                fired += live.notifications.map { it.id }
                val entry = plan.entries.single { it.date == day && it.hour == hour }
                assertEquals("$day $hour", live.notifications.map(NotificationPlan.Payload::of), entry.payloads)
                assertEquals("$day $hour", cadence, entry.cadenceAfter)
            }
        }
        val ids = plan.entries.flatMap { e -> e.payloads.map { it.id } }.toSet()
        assertTrue("the plan must not be vacuous: $ids", "daily_log" in ids)
        // The backup nudge runs on the cadence, so it proves the cadence is carried from entry to entry;
        // the stale-app warning is PWA-only and must never be planned (2026-11-28). (Period and PMS pushes
        // need a confirmed temperature shift, predictionPending = false, which this history does not have.)
        assertTrue("backup_nudge" in ids && "stale_app_warning" !in ids)
    }

    @Test fun computingThePlanNeverMovesTodayForAnyoneElse() {
        DateCore.setToday("2026-11-12")
        val seenElsewhere = mutableListOf<String>()
        val watcher = Thread { repeat(200) { seenElsewhere += DateCore.todayISO(); Thread.sleep(1) } }
        watcher.start()
        build(state())
        watcher.join()
        assertEquals("2026-11-12", DateCore.todayISO())
        assertEquals(setOf("2026-11-12"), seenElsewhere.toSet())
    }

    @Test fun dueTakesTodaysEntriesUpToThisHour() {
        val plan = build(state())
        val (morning, evening) = DashtanNotificationScheduler.alarmHours(state().notifSettings)
        assertEquals(listOf(morning), NotificationPlan.due(plan, "2026-11-13", morning).map { it.hour })
        assertEquals(listOf(morning, evening), NotificationPlan.due(plan, "2026-11-13", 23).map { it.hour })
        assertTrue(NotificationPlan.due(plan, "2026-11-13", morning - 1).isEmpty())
        assertTrue("past the plan, nothing", NotificationPlan.due(plan, "2026-12-30", 23).isEmpty())
    }

    @Test fun thePlanSurvivesItsOwnEncoding() {
        val plan = build(state()).copy(firedCadence = NotificationsAndWidgets.NotifCadence(breastCheckKey = "k"))
        assertEquals(plan, NotificationPlan.decode(NotificationPlan.encode(plan)))
        assertNotEquals(plan.copy(firedCadence = null), NotificationPlan.decode(NotificationPlan.encode(plan)))
    }
}
