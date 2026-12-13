package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.Narengi
import com.dashtan.nativeapp.core.NarengiLooks
import com.dashtan.nativeapp.core.NarengiWidget
import com.dashtan.nativeapp.core.NarengiWidget.TapRun
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime

/** The mascot widget (core/NarengiWidget.kt): the clock and the date only, and the app's tap sequence. */
class NarengiWidgetTest {
    private val start = "2026-03-21"
    private fun dates(n: Int) = (0 until n).map { DateCore.addISO(start, it) }

    /** A date on which `hour` draws `look`, so a sequence can be tested on a look with a known shape. */
    private fun dateWith(hour: Int, look: String): String =
        dates(800).first { NarengiWidget.dayLook(hour, it) == look }

    @Test fun onlyTheFourClockStatesAreEverDrawn() {
        assertEquals(setOf("night", "morning", "nudge", "evening"), NarengiWidget.STATES)
        for (h in 0..23) assertTrue("hour $h", Narengi.clockState(h) in NarengiWidget.STATES)
        val allowed = NarengiWidget.STATES.flatMap { NarengiLooks.dailyLooks.getValue(it) }.toSet() +
            NarengiLooks.occasions.values.flatMap { listOf(it.day, it.evening) }
        for (d in dates(400)) for (h in 0..23) {
            val look = NarengiWidget.dayLook(h, d)
            assertTrue("$d $h → $look", look in allowed)
            assertTrue("$look must have a tap entry, or tapStep throws on the home screen", look in NarengiLooks.tapLooks)
        }
    }

    @Test fun theBodyStatesAreUnreachable() {
        val bodyLooks = listOf("rest", "comfort", "firstDay", "bright", "welcomeBack")
            .flatMap { NarengiLooks.dailyLooks.getValue(it) }.toSet() - NarengiWidget.STATES.flatMap { NarengiLooks.dailyLooks.getValue(it) }.toSet()
        for (d in dates(400)) for (h in 0..23) {
            val look = NarengiWidget.dayLook(h, d)
            assertTrue("$d $h drew $look, a look only her data reaches", look !in bodyLooks)
        }
    }

    /** Structural: nothing in the widget's API can carry her data. A new parameter type fails here first. */
    @Test fun theWidgetTakesNoDataAtAll() {
        val ok = setOf(Int::class.javaPrimitiveType, Long::class.javaPrimitiveType, String::class.java,
            java.lang.Long::class.java, TapRun::class.java, LocalDateTime::class.java)
        for (m in NarengiWidget::class.java.declaredMethods) for (p in m.parameterTypes) {
            assertTrue("${m.name} takes ${p.name}", p in ok)
        }
        for (m in Narengi::class.java.declaredMethods.filter { it.name == "clockState" }) {
            assertEquals(listOf(Int::class.javaPrimitiveType), m.parameterTypes.toList())
        }
    }

    @Test fun theTapSequenceBlinksThenSitsThenDeadpansThenStandsUp() {
        val hour = 13 // nudge
        val d = dateWith(hour, "stand-open")
        val day = "stand-open"
        var now = 1_000_000L
        var run = NarengiWidget.tap(hour, d, null, null, now)
        assertEquals(1, run.count)
        assertEquals(NarengiLooks.blinkLooks.getValue(day), NarengiWidget.frame(hour, d, run, null, now).look)
        assertEquals(NarengiWidget.REACTION_MS, NarengiWidget.frame(hour, d, run, null, now).redrawInMs)
        assertEquals(day, NarengiWidget.frame(hour, d, run, null, now + NarengiWidget.REACTION_MS).look)

        now += 1000; run = NarengiWidget.tap(hour, d, run, null, now)
        assertEquals(2, run.count)
        now += 1000; run = NarengiWidget.tap(hour, d, run, null, now)
        assertEquals(3, run.count)
        assertEquals("sit-open", NarengiWidget.frame(hour, d, run, null, now).look)
        assertEquals(NarengiLooks.SIT_HOLD_MS, NarengiWidget.frame(hour, d, run, null, now).redrawInMs)

        now += 3000; run = NarengiWidget.tap(hour, d, run, null, now) // still seated: the run goes on
        assertEquals(4, run.count)
        assertEquals("sit-deadpan", NarengiWidget.frame(hour, d, run, null, now).look)

        val ignored = NarengiWidget.tap(hour, d, run, null, now + 500) // the deadpan ignores you
        assertEquals(run, ignored)

        now += NarengiLooks.DEADPAN_HOLD_MS
        assertEquals(day, NarengiWidget.frame(hour, d, run, null, now).look) // she stands up
        assertNull(NarengiWidget.frame(hour, d, run, null, now).redrawInMs)
        assertEquals(1, NarengiWidget.tap(hour, d, run, null, now + 100).count) // a new run
    }

    @Test fun aSlowSecondTapStartsANewRun() {
        val hour = 13
        val d = dateWith(hour, "stand-open")
        val run = NarengiWidget.tap(hour, d, null, null, 0L)
        assertEquals(2, NarengiWidget.tap(hour, d, run, null, NarengiLooks.TAP_RUN_GAP_MS).count)
        assertEquals(1, NarengiWidget.tap(hour, d, run, null, NarengiLooks.TAP_RUN_GAP_MS + 1).count)
    }

    @Test fun atNightSheSitsButNeverGoesDeadpan() {
        val hour = 23
        val d = dateWith(hour, "asleep-v1")
        var run: TapRun? = null
        var now = 0L
        repeat(3) { now += 500; run = NarengiWidget.tap(hour, d, run, null, now) }
        assertEquals("sit-asleep", NarengiWidget.frame(hour, d, run, null, now).look)
        now += 1000; run = NarengiWidget.tap(hour, d, run, null, now)
        assertEquals("sit-asleep", NarengiWidget.frame(hour, d, run, null, now).look)
    }

    @Test fun aLogTapReactsBrieflyAndNeverAtNight() {
        val d = start
        assertEquals(NarengiWidget.LOG_LOOK, NarengiWidget.frame(13, d, null, 10_000L, 10_000L).look)
        assertEquals(NarengiWidget.dayLook(13, d), NarengiWidget.frame(13, d, null, 10_000L, 10_000L + NarengiWidget.LOG_REACTION_MS).look)
        assertEquals(NarengiWidget.dayLook(23, d), NarengiWidget.frame(23, d, null, 10_000L, 10_000L).look)
    }

    @Test fun aRunFromAnotherLookIsDropped() {
        val d = dateWith(13, "stand-open")
        val stale = TapRun("asleep-v1", 3, 0L)
        assertEquals("stand-open", NarengiWidget.frame(13, d, stale, null, 100L).look)
        assertEquals(1, NarengiWidget.tap(13, d, stale, null, 100L).count)
    }

    @Test fun theNextRedrawIsTheNextClockBoundary() {
        fun at(s: String) = LocalDateTime.parse(s)
        assertEquals(at("2026-12-02T06:00"), NarengiWidget.nextBoundary(at("2026-12-02T05:59")))
        assertEquals(at("2026-12-02T18:00"), NarengiWidget.nextBoundary(at("2026-12-02T11:00")))
        assertEquals(at("2026-12-03T00:00"), NarengiWidget.nextBoundary(at("2026-12-02T22:30")))
        for (h in 0..23) {
            val now = at("2026-12-02T00:00").plusHours(h.toLong()).plusMinutes(17)
            val next = NarengiWidget.nextBoundary(now)
            assertTrue(next.isAfter(now))
            // nothing the widget draws changes between now and the boundary it waits for
            assertEquals(Narengi.clockState(now.hour), Narengi.clockState(next.minusMinutes(1).hour))
        }
    }
}
