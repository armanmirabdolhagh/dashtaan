package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Mirror of test/forecast.test.js "no current-cycle PMS band once the expected date has passed without a
 * period" (2026-12-05, worklist item 6). While pending, nextStart is floored at today, so cycle 0's PMS band
 * slid backwards over lived days; forecastWindows now skips it from the day after the expected date.
 */
class ForecastPastExpectedTest {
    private val last = "2026-08-30"
    private val days: Map<String, DayEntry> = buildMap {
        for (s in listOf("2026-05-10", "2026-06-07", "2026-07-05", "2026-08-02", last)) {
            for (i in 0 until 5) put(addISO(s, i), DayEntry(flow = "medium"))
        }
    }

    private fun at(cycleDay: Int): CycleEngine.AnalyzeResult {
        DateCore.setToday(addISO(last, cycleDay - 1))
        return CycleEngine.analyze(days, "track", null)
    }

    @After fun resetToday() = DateCore.setToday(null)

    @Test fun noCycleZeroPmsBandPastTheExpectedDate() {
        for (cd in listOf(30, 33, 40)) {
            val a = at(cd)
            val today = addISO(last, cd - 1)
            assertTrue("fixture sanity (cycle day $cd)", a.predictionPending)
            assertEquals("fixture sanity (cycle day $cd): nextStart floored at today", today, a.nextStart)
            val pms = ForecastAndProfile.forecastWindows(a).pms
            for (iso in pms) assertTrue("cycle day $cd: $iso is a lived day painted PMS", iso > today)
            assertTrue("cycle day $cd: the next cycle keeps its band", addISO(a.nextStart!!, a.cycleLength - 1) in pms)
        }
    }

    @Test fun beforeAndOnTheExpectedDateTheBandIsUnchanged() {
        val expected = addISO(last, 28)
        for (cd in listOf(25, 29)) {
            val a = at(cd)
            assertEquals("fixture sanity (cycle day $cd)", expected, a.nextStart)
            val pms = ForecastAndProfile.forecastWindows(a).pms
            for (i in 1..a.pmsDays) assertTrue("cycle day $cd: ${addISO(expected, -i)} is PMS", addISO(expected, -i) in pms)
        }
    }
}
