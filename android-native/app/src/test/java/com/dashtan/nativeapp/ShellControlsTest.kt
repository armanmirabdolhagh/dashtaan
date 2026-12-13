package com.dashtan.nativeapp

import androidx.compose.ui.unit.dp
import com.dashtan.nativeapp.ui.shellInsetsFor
import org.junit.Assert.assertEquals
import org.junit.Test

/** index.css's shell expressions (`.head`, `.cycle-headline-block`, `.cal-section`, `.insights-page`) as [shellInsetsFor] computes them. */
class ShellControlsTest {
    private val tolerance = 0.01f

    @Test
    fun aPhoneAsWideAsThePwasFrameTakesTheFullInsets() {
        val i = shellInsetsFor(widthDp = 411f, heightDp = 891f)
        assertEquals(16.dp, i.gutter)
        assertEquals(22.74f, i.headInline.value, tolerance)      // 6% of the 379px column
        assertEquals(28.dp, i.blockInline)
        assertEquals(24.dp, i.insightsInline)                    // 10vw - 16 = 25.1, capped at 24
        assertEquals(89.1f, i.headMinHeight.value, tolerance)
        assertEquals(151.47f, i.headlineMinHeight.value, tolerance)
        assertEquals(374.22f, i.monthMinHeight.value, tolerance)
    }

    @Test
    fun upTo380WideTheHeadlineAndTheMonthGiveTheirInsetBack() {
        assertEquals(12.dp, shellInsetsFor(380f, 800f).blockInline)   // @media(max-width:380px)
        assertEquals(28.dp, shellInsetsFor(381f, 800f).blockInline)
    }

    @Test
    fun theInsightsInsetIsClampedAtBothEnds() {
        assertEquals(4.dp, shellInsetsFor(160f, 600f).insightsInline)             // 10vw - 16 = 0, floored at 4
        assertEquals(20f, shellInsetsFor(360f, 800f).insightsInline.value, tolerance)
    }
}
