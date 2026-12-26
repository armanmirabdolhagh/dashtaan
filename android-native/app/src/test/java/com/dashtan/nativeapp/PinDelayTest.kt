package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.PinDelay
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.ui.model.CalendarGrid
import com.dashtan.nativeapp.ui.model.FeedModel
import com.dashtan.nativeapp.ui.model.NotifPermissionPrompt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The growing wait after wrong PINs (src/pinDelay.js, 2026-12-23), and the other decoy and lock fixes of that day. */
class PinDelayTest {
    @Test fun `four tries are free, then 30 s, 1, 5 and 15 minutes`() {
        assertEquals(listOf(0L, 0L, 30L, 60L, 300L, 900L, 900L), listOf(1, 4, 5, 6, 7, 8, 50).map { PinDelay.waitAfter(it) / 1000 })
    }

    @Test fun `the wait ends on time, and a clock set back cannot stretch it`() {
        val now = 1_000_000_000L
        val tries = (1..5).fold(PinDelay.Tries()) { t, _ -> PinDelay.afterWrongPin(t, now) }
        assertEquals(20_000L, PinDelay.waitLeft(tries, now + 10_000))
        assertEquals(0L, PinDelay.waitLeft(tries, now + 30_000))
        assertEquals(30_000L, PinDelay.waitLeft(tries, now - 86_400_000))
        assertEquals("5:00" to "0:04", PinDelay.format(299_100) to PinDelay.format(4_000))
    }

    @Test fun `under decoy the read list holds only today's decoy cards, in their own words`() {
        val today = "2026-12-23"
        val card = FeedModel.Card("preventWarning", "signal", "insight", "decoy", "decoy text")
        val read = mapOf(
            "2026-12-22:possiblePregnancy" to NotificationsAndWidgets.NotifReadEntry(title = "pregnancy", readAt = "2026-12-22", text = "test"),
            card.key(today) to NotificationsAndWidgets.NotifReadEntry(title = "real", readAt = today, text = "real text"),
        )
        assertEquals(listOf("decoy"), FeedModel.decoyReadHistory(listOf(card), read, today).map { it.second.title })
        assertEquals(2, FeedModel.readHistory(read, today).size)
    }

    @Test fun `a screen reader hears the legend's words for a day`() {
        assertTrue(CalendarGrid.Cell("2026-12-23", 2).stateKeys().isEmpty())
        assertEquals(listOf("insights.legend.today", "calendar.legend.period"), CalendarGrid.Cell("2026-12-23", 2, isToday = true, period = true).stateKeys())
        assertEquals(listOf("calendar.legend.fertileOpen"), CalendarGrid.Cell("2026-12-24", 3, fertile = true, fertileOpen = true).stateKeys())
    }

    @Test fun `notification permission is asked once, after setup, never under decoy or without a reminder on`() {
        val due = NotifPermissionPrompt.State(isLocked = false, isDecoy = false, setupDone = true, seen = emptySet(), settings = NotificationsAndWidgets.NotificationSettings())
        val allOff = NotificationsAndWidgets.NotificationSettings(period = false, doctorVisit = false, backupNudge = false, coOccurrence = false)
        assertTrue(NotifPermissionPrompt.isDue(due))
        listOf(due.copy(isLocked = true), due.copy(isDecoy = true), due.copy(setupDone = false), due.copy(seen = setOf(NotifPermissionPrompt.ASKED)), due.copy(settings = allOff))
            .forEach { assertFalse(NotifPermissionPrompt.isDue(it)) }
    }
}
