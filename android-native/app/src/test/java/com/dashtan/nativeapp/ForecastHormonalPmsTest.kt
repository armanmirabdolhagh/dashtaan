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
 * Mirror of test/forecast.test.js "no PMS band on a working hormonal method". No band
 * while `contraception && !missedDoseActive && !emergencyContraceptionActive`; a missed dose or EC brings it
 * back; a copper IUD (contraceptionActive only) keeps it; the fertile tint and predicted bleed are unchanged.
 */
class ForecastHormonalPmsTest {
    private val days: Map<String, DayEntry> = buildMap {
        for (s in listOf("2026-05-10", "2026-06-07", "2026-07-05", "2026-08-02", "2026-08-30")) {
            for (i in 0 until 5) put(addISO(s, i), DayEntry(flow = "medium"))
        }
    }

    @After fun resetToday() = DateCore.setToday(null)

    @Test fun noPmsBandOnAWorkingHormonalMethod() {
        DateCore.setToday("2026-09-10")
        val off = CycleEngine.analyze(days, "track", null)
        assertTrue("fixture sanity: no method, a band", ForecastAndProfile.forecastWindows(off).pms.isNotEmpty())
        val working = off.copy(contraception = true, contraceptionActive = true)
        val w = ForecastAndProfile.forecastWindows(working)
        assertTrue("a working hormonal method draws no PMS band", w.pms.isEmpty())
        assertEquals("the fertile tint is unchanged", ForecastAndProfile.forecastWindows(off).fertile, w.fertile)
        assertEquals("the predicted bleed is unchanged", ForecastAndProfile.forecastWindows(off).predictedPeriod, w.predictedPeriod)
        assertTrue("a missed dose brings it back", ForecastAndProfile.forecastWindows(working.copy(missedDoseActive = true)).pms.isNotEmpty())
        assertTrue("EC brings it back", ForecastAndProfile.forecastWindows(working.copy(emergencyContraceptionActive = true)).pms.isNotEmpty())
        assertTrue("copper IUD keeps it", ForecastAndProfile.forecastWindows(off.copy(contraceptionActive = true)).pms.isNotEmpty())
    }

    /** Mirror of test/forecast.test.js C3: no fertile window while the injection is late. */
    @Test fun noFertileTintWhileTheInjectionIsLate() {
        DateCore.setToday("2026-09-10")
        val off = CycleEngine.analyze(days, "track", null)
        val onTime = off.copy(contraception = true, contraceptionActive = true)
        val late = onTime.copy(injectableLate = com.dashtan.nativeapp.engine.DrspAndMrsEngine.InjectableLateInfo(108))
        val w = ForecastAndProfile.forecastWindows(late)
        assertTrue("no fertile day while late", w.fertile.isEmpty())
        assertTrue("no dashed tail", w.fertileUnconfirmed.isEmpty())
        assertEquals("no calendar window, so no legend or note", null, ForecastAndProfile.calendarFertileWindow(late))
        assertEquals("predicted bleeds unchanged", ForecastAndProfile.forecastWindows(onTime).predictedPeriod, w.predictedPeriod)
        assertTrue("control: on time, the tint stays", ForecastAndProfile.forecastWindows(onTime).fertile.isNotEmpty())
        // The Insights gauge (and the cycle widget, which draws the same track): no fertile segment while late.
        val lateTrack = com.dashtan.nativeapp.ui.model.InsightsModel.phaseTrack(late, "2026-09-10")
        assertEquals("gauge: no solid fertile segment", 0.0, lateTrack.fertileW, 0.0)
        assertEquals("gauge: no dashed fertile segment", 0.0, lateTrack.fertileOpenW, 0.0)
        assertTrue("control: on time the gauge has one",
            com.dashtan.nativeapp.ui.model.InsightsModel.phaseTrack(onTime, "2026-09-10").let { it.fertileW + it.fertileOpenW } > 0.0)
        assertTrue("fertileTintApplies is false while late", !ForecastAndProfile.fertileTintApplies(late))
    }
}
