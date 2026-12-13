package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.SexEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.ui.model.CalendarGrid
import com.dashtan.nativeapp.ui.model.CalendarGrid.RunKind
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The cell and range-pill rules of src/tabs/Calendar.jsx, as ported to CalendarGrid. */
class CalendarGridTest {
    // 1 Aban 1405 is Friday 2026-10-23, so its first row holds only Saturday-first column 6.
    private val aban = ForecastAndProfile.jalaliMonthView(1405, 8)
    private fun iso(day: Int) = aban.cellIso(day)
    private fun range(from: Int, to: Int) = (from..to).map(::iso).toSet()
    private val none = ForecastAndProfile.ForecastWindowSets(emptySet(), emptySet(), emptySet(), emptySet())

    private fun build(
        forecast: ForecastAndProfile.ForecastWindowSets = none,
        days: Map<String, DayEntry> = emptyMap(),
        today: String = iso(15),
    ) = CalendarGrid.build(CalendarGrid.Request(aban, forecast, days, today))

    private fun cell(rows: List<CalendarGrid.Row>, day: Int) = rows.flatMap { it.cells }.first { it.iso == iso(day) }

    @Test fun gridHasWholeWeeksWithNeighbourDaysInert() {
        val rows = build()
        assertTrue(rows.all { it.cells.size == 7 })
        val all = rows.flatMap { it.cells }
        assertEquals(aban.firstDow + aban.total + aban.trailDays.size, all.size)
        assertEquals(aban.leadDays, all.take(aban.firstDow).map { it.dayNumber })
        assertTrue(all.take(aban.firstDow).all { it.isAdjacent })
        assertEquals((1..aban.total).toList(), all.filter { !it.isAdjacent }.map { it.dayNumber })
    }

    @Test fun loggedFlowBeatsPredictionAndPms() {
        val day = 10
        val rows = build(
            forecast = none.copy(predictedPeriod = setOf(iso(day)), pms = setOf(iso(day)), fertile = setOf(iso(day))),
            days = mapOf(iso(day) to DayEntry(flow = "light")),
        )
        val c = cell(rows, day)
        assertTrue(c.period)
        assertFalse(c.predicted); assertFalse(c.pms); assertFalse(c.fertile)
    }

    // Worklist 2026-12-05 item 7: spotting is its own state (Calendar.jsx stateOf), not a period day, and
    // a fertile window over it is still drawn, inset inside the spotting pill, instead of vanishing.
    @Test fun spottingIsItsOwnStateAndKeepsTheFertileWindow() {
        val rows = build(
            forecast = none.copy(fertile = range(11, 12), pms = setOf(iso(11))),
            days = mapOf(iso(11) to DayEntry(flow = "spotting"), iso(12) to DayEntry(flow = "spotting")),
        )
        val c = cell(rows, 11)
        assertTrue(c.spotting); assertFalse(c.period); assertFalse(c.pms)
        assertTrue(c.fertile)
        val pills = rows.flatMap { it.pills }
        assertTrue(pills.any { it.kind == RunKind.SPOTTING })
        assertFalse(pills.any { it.kind == RunKind.PERIOD })
        val fertile = pills.filter { it.kind == RunKind.FERTILE }
        // As a period day it had no fertile key at all, so the window vanished under it.
        assertEquals(1, fertile.size)
        assertTrue(fertile.single().inset)
        assertTrue(cell(rows, 12).inRun)
    }

    @Test fun predictionBeatsPms() {
        val c = cell(build(forecast = none.copy(predictedPeriod = setOf(iso(10)), pms = setOf(iso(10)))), 10)
        assertTrue(c.predicted); assertFalse(c.pms)
    }

    @Test fun aRunBreaksAtTheWeekEdgeAndASingleDayIsNoPill() {
        // Aban 1405 rows: [.. .. .. .. .. .. 1] [2..8] [9..15] … so days 8..14 split into day 8 alone
        // at the end of row 2 and days 9..14 in row 3.
        val rows = build(forecast = none.copy(predictedPeriod = range(8, 14)))
        val pills = rows.flatMap { r -> r.pills.map { p -> (p.colStart..p.colEnd).map { r.cells[it].dayNumber } } }
        assertEquals(listOf((9..14).toList()), pills)
        assertFalse(cell(rows, 8).inRun)
        assertTrue(cell(rows, 8).predicted)
        (9..14).forEach { assertTrue(cell(rows, it).inRun) }
    }

    @Test fun fertileInsidePmsOrPredictionIsInset() {
        val rows = build(forecast = none.copy(pms = range(16, 19), fertile = range(16, 19)))
        val pills = rows.flatMap { it.pills }
        val fertilePills = pills.filter { it.kind == RunKind.FERTILE }
        assertTrue(fertilePills.isNotEmpty())
        assertTrue(fertilePills.all { it.inset })
        assertTrue(pills.any { it.kind == RunKind.PMS && !it.inset })
    }

    @Test fun unconfirmedTailIsItsOwnDashedRun() {
        val rows = build(forecast = none.copy(fertile = range(2, 6), fertileUnconfirmed = range(5, 6)))
        val kinds = rows.flatMap { it.pills }.map { it.kind }.toSet()
        assertTrue(RunKind.FERTILE in kinds)
        assertTrue(RunKind.FERTILE_OPEN in kinds)
        assertTrue(cell(rows, 6).fertileOpen)
    }

    @Test fun todayFutureNoteAndHeart() {
        val rows = build(
            days = mapOf(
                iso(3) to DayEntry(notes = "x"),
                iso(4) to DayEntry(sex = SexEntry(happened = true)),
                iso(5) to DayEntry(notes = ""),
            ),
            today = iso(15),
        )
        assertTrue(cell(rows, 15).isToday)
        assertFalse(cell(rows, 15).future)
        assertTrue(cell(rows, 16).future)
        assertTrue(cell(rows, 3).hasNote)
        assertFalse(cell(rows, 5).hasNote)
        assertTrue(cell(rows, 4).hasHeart)
    }

    @Test fun firstDowMatchesTheRealWeekday() {
        // 1 Aban 1405 = 2026-10-23, a Friday → Saturday-first column 6.
        assertEquals("2026-10-23", aban.firstIso)
        assertEquals(6, aban.firstDow)
        assertEquals(DateCore.addISO(aban.firstIso, 29), iso(30))
    }
}
