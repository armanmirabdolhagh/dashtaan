package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.autoTableWidths
import com.dashtan.nativeapp.ui.model.ReportModel
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/** ReportControls.kt's rules: the .med-table auto layout, and the BBT plot ReportModel hands BbtChart. */
class ReportControlsTest {
    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    @Test fun autoTableColumnsGrowPastTheirLongestLineWhenEverythingFits() {
        // Room to spare: each column keeps its longest line and shares the rest in proportion to it.
        assertArrayEquals(intArrayOf(200, 100, 100), autoTableWidths(intArrayOf(10, 10, 10), intArrayOf(100, 50, 50), 400))
    }

    @Test fun autoTableColumnsShareTheSpareWidthByHowMuchMoreTheyCouldUse() {
        // The longest lines do not fit (sum 300 > 200): every column keeps its longest word (sum 60) and the
        // remaining 140 goes in proportion to (max - min) = 190, 20, 30.
        val w = autoTableWidths(intArrayOf(20, 20, 20), intArrayOf(210, 40, 50), 200)
        assertEquals(200, w.sum())
        assertTrue("the wordy column gets most of it", w[0] > w[1] + w[2])
        assertTrue("no column below its longest word", w.zip(intArrayOf(20, 20, 20)).all { (a, b) -> a >= b })
    }

    @Test fun autoTableNeverSqueezesAColumnBelowItsLongestWord() {
        // Too narrow even for the words: the table keeps them (and overflows), as a browser does.
        assertArrayEquals(intArrayOf(80, 80), autoTableWidths(intArrayOf(80, 80), intArrayOf(200, 200), 100))
    }

    @Test fun bbtPlotCarriesWhatBbtChartDraws() {
        val start = "2026-09-01"
        val temps = listOf(36.2, 36.25, 36.2, 36.3, 36.25, 36.2, 36.3, 36.25, 36.2, 36.3, 36.25, 36.2, 36.7, 36.75, 36.8, 36.75, 36.7)
        val days = temps.mapIndexed { i, t -> DateCore.addISO(start, i) to DayEntry(bbt = t, disturbances = if (i == 3) listOf("illness") else emptyList()) }
            .toMap() + mapOf(DateCore.addISO(start, 11) to DayEntry(bbt = 36.2, mucus = "eggwhite"))
        val chart = ReportModel.bbtChart(days, start, DateCore.addISO(start, 20)) as ReportModel.Block.Chart
        assertNotNull(chart.bbt)
        val p = chart.bbt!!
        assertEquals(temps.size, p.reads.size)
        assertTrue("day 4's disturbance is marked", p.reads.single { it.day == 4 }.disturbed)
        assertEquals("the day axis spans at least BBTChart's 14 days", maxOf(17, ReportModel.BBT_MIN_DAYS), p.maxDay)
        assertEquals(listOf(12 to 4), p.mucus) // eggwhite is rung 4 since moist joined the ladder (2026-12-05)
        if (p.cover != null) {
            assertNotNull(p.firstHighDay)
            assertTrue("the baseline band is the days the coverline was taken from", p.baselineDays.isNotEmpty() && p.baselineDays.all { it < p.firstHighDay!! })
        } else assertNull(p.firstHighDay)
        assertTrue(p.lo < temps.min() && p.hi > temps.max())
        assertEquals("×", p.words.disturbedMark)
    }

    @Test fun aDrspChartHasNoBbtPlot() {
        // Only BBTChart's block carries a plot; the DRSP item charts keep the point chart.
        val few = mapOf("2026-09-01" to DayEntry(bbt = 36.2), "2026-09-02" to DayEntry(bbt = 36.3))
        assertTrue("fewer than three readings is a sentence, not a chart", ReportModel.bbtChart(few, "2026-09-01", "2026-09-10") is ReportModel.Block.Note)
    }
}
