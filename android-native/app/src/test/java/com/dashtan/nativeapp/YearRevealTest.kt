package com.dashtan.nativeapp

import android.graphics.Bitmap
import android.provider.Settings
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.DashtanDarkRtlTheme
import com.dashtan.nativeapp.ui.InsightsActions
import com.dashtan.nativeapp.ui.YearReports
import com.dashtan.nativeapp.ui.model.InsightsModel
import com.dashtan.nativeapp.ui.model.YearReportModel
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.After
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * G7 of the Android parity audit (2026-12-16): Insights.jsx's year stack rises in when it
 * is SCROLLED INTO VIEW (useScrollReveal), not when the tab opens. Android started the rise at composition, below
 * the fold, so it was over (~0.54 s) before she could scroll there and nobody ever saw it. Here the tab sits open
 * for two seconds with the stack off screen; the first frame after scrolling to it must still show the cards
 * hidden, and a second later they must be in. Negative control: riseIn started at composition (the pre-fix
 * `LaunchedEffect(Unit)` with no reveal) draws the first frame already finished, identical to the settled one.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xhdpi")
class YearRevealTest {
    @get:Rule val compose = createComposeRule()

    @Before fun setUp() {
        val context = ApplicationProvider.getApplicationContext<android.content.Context>()
        AppContent.init(context)
        I18n.setLocale("fa")
        Settings.Global.putFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
        DateCore.setToday("2026-12-16")
    }

    @After fun tearDown() = DateCore.setToday(null)

    private fun twoYears(): Map<String, DayEntry> {
        val d = mutableMapOf<String, DayEntry>()
        var s = "2024-11-18"
        while (s < "2026-12-10") {
            for (i in 0 until 5) d[DateCore.addISO(s, i)] = DayEntry(flow = if (i < 2) "heavy" else "medium")
            s = DateCore.addISO(s, 29)
        }
        return d
    }

    private fun image(name: String): Bitmap {
        val file = java.io.File("build/year-reveal-test/$name.png").apply { parentFile?.mkdirs(); delete() }
        compose.onNodeWithTag("years").captureRoboImage(file.path)
        return android.graphics.BitmapFactory.decodeFile(file.path)
    }

    @Test fun theYearCardsRiseOnlyOnceScrolledIntoView() {
        val days = twoYears()
        val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(days = days))
        val request = InsightsModel.Request(a, days, "2026-12-16", null, "track", "jalali", emptyList(), emptyMap())
        assertTrue("fixture spans several years", YearReportModel.years(a, "jalali").size >= 2)
        val scroll = ScrollState(0)
        compose.setContent {
            DashtanDarkRtlTheme {
                Column(Modifier.verticalScroll(scroll)) {
                    Spacer(Modifier.height(1800.dp))
                    Box(Modifier.testTag("years")) { YearReports(request, InsightsActions({}, {}, {})) }
                }
            }
        }
        compose.waitForIdle() // the tab has been open until idle; the stack is far below the fold
        compose.mainClock.autoAdvance = false
        compose.runOnUiThread { kotlinx.coroutines.runBlocking { scroll.scrollTo(scroll.maxValue) } }
        compose.mainClock.advanceTimeByFrame()
        compose.mainClock.advanceTimeByFrame()
        val firstSight = image("first-sight")
        compose.mainClock.advanceTimeBy(1_500)
        val settled = image("settled")
        compose.mainClock.advanceTimeBy(500)
        assertTrue("settled is settled (control)", settled.sameAs(image("settled-later")))
        assertFalse("the cards had already risen before she scrolled to them", firstSight.sameAs(settled))
    }
}
