package com.dashtan.nativeapp

import androidx.compose.ui.graphics.toArgb
import com.dashtan.nativeapp.ui.model.AnalysisModel
import com.dashtan.nativeapp.ui.theme.DarkDashtanColors
import com.dashtan.nativeapp.ui.theme.LightDashtanColors
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** «تحلیل کامل سیکل»'s cycle bars (CycleAnalysis.jsx CycleBars, index.css .cycle-bar-fill), external UI report 2026-12-25. */
class CycleBarsTest {
    private fun shown(count: Int) = (0 until count).filter { AnalysisModel.barShowsMonth(it, count) }

    @Test fun everyBarNamesItsMonthWhileTheyFit() {
        (1..4).forEach { assertEquals((0 until it).toList(), shown(it)) }
    }

    @Test fun manyBarsNameSomeAndAlwaysTheNewest() {
        assertEquals(listOf(2, 5, 8, 11), shown(12))
        assertEquals(listOf(0, 2, 4), shown(5))
        for (n in 1..12) {
            assertTrue("newest named for $n", (n - 1) in shown(n))
            assertTrue("at most 4 names for $n", shown(n).size <= AnalysisModel.CYCLE_BARS_MONTH_LABELS)
        }
    }

    @Test fun barsAreAtLeastThreeToOneAgainstThePage() {
        val light = LightDashtanColors.bg.toArgb().toLong() and 0xFFFFFFFF
        val dark = DarkDashtanColors.bg.toArgb().toLong() and 0xFFFFFFFF
        assertTrue(AnalysisModel.contrast(AnalysisModel.BAR_FILL_LIGHT, light) >= 3.0)
        assertTrue(AnalysisModel.contrast(AnalysisModel.BAR_FILL_DARK, dark) >= 3.0)
        // The black (AMOLED) background, ShellControls' `bg = Color.Black`.
        assertTrue(AnalysisModel.contrast(AnalysisModel.BAR_FILL_DARK, 0xFF000000) >= 3.0)
        // The old fills fail the same check, so this test would have caught them.
        val oldLight = LightDashtanColors.surface2.toArgb().toLong() and 0xFFFFFFFF
        assertTrue(AnalysisModel.contrast(oldLight, light) < 3.0)
        assertTrue(AnalysisModel.contrast(0xFF333333, dark) < 3.0)
    }
}
