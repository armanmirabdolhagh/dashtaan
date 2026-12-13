package com.dashtan.nativeapp

import android.graphics.Bitmap
import android.provider.Settings
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.core.Narengi
import com.dashtan.nativeapp.core.NarengiLooks
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.DashtanDarkRtlTheme
import com.dashtan.nativeapp.ui.NarengiMascot
import com.dashtan.nativeapp.ui.NarengiStill
import com.dashtan.nativeapp.ui.narengiHeight
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * The Calendar mascot as drawn (ui/NarengiMascot.kt), driven by real taps. Motion is switched off
 * (system animations off = the PWA's reduced motion), so every frame is the bare drawing and each
 * step is checked pixel for pixel against NarengiStill of the look core/Narengi.kt says she should
 * wear. The rules themselves are held to narengi.js by NarengiGoldenTest; this checks the timing
 * and that the screen follows them.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h1600dp-xxhdpi")
class NarengiMascotTest {
    @get:Rule val compose = createComposeRule()

    private var display by mutableStateOf(Narengi.Display("nudge", 0, "stand-open"))
    private val references = listOf(
        "stand-open", "sit-open", "sit-deadpan", "hold-soft-mug", "sit-soft-mug",
        "hold-resting-hot-water-bottle", "sit-resting-hot-water-bottle", "stand-resting",
    )

    @Before fun setUp() {
        val context = ApplicationProvider.getApplicationContext<android.content.Context>()
        AppContent.init(context)
        I18n.setLocale("fa")
        Settings.Global.putFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 0f)
        compose.mainClock.autoAdvance = false
        compose.setContent {
            DashtanDarkRtlTheme {
                Column {
                    Box(Modifier.testTag("mascot")) { NarengiMascot(display, logged = false) }
                    references.forEach { look -> Box(Modifier.testTag("ref:$look")) { NarengiStill(look, narengiHeight()) } }
                }
            }
        }
        settle()
    }

    // The Compose clock drives the timers; SystemClock (which the tap-run gap reads) moves with it.
    private fun settle(ms: Long = 50) {
        org.robolectric.shadows.ShadowSystemClock.advanceBy(java.time.Duration.ofMillis(ms))
        compose.mainClock.advanceTimeBy(ms)
        compose.waitForIdle()
    }
    private fun show(d: Narengi.Display) {
        compose.runOnUiThread { display = d; androidx.compose.runtime.snapshots.Snapshot.sendApplyNotifications() }
        settle()
    }
    // Roborazzi draws the node straight into a bitmap, without waiting on the (paused) frame clock.
    private fun image(tag: String): Bitmap {
        val file = java.io.File("build/narengi-mascot-test/${tag.replace(':', '-')}.png").apply { parentFile?.mkdirs(); delete() }
        compose.onNodeWithTag(tag).captureRoboImage(file.path)
        return android.graphics.BitmapFactory.decodeFile(file.path)
    }
    private fun tap() { compose.onNodeWithTag("mascot").performClick(); settle() }

    private fun assertShows(look: String, why: String) {
        assertTrue("$why: she should be drawn as $look", image("mascot").sameAs(image("ref:$look")))
    }

    @Test fun tapsMakeHerSitThenGoDeadpanThenStandBackUp() {
        assertShows("stand-open", "before any tap")
        tap(); assertShows("stand-open", "tap 1 reacts standing")
        tap(); assertShows("stand-open", "tap 2 reacts standing")
        tap(); assertShows("sit-open", "tap 3")
        tap(); assertShows("sit-deadpan", "tap 4")
        tap(); assertShows("sit-deadpan", "taps on the deadpan do nothing")
        settle(NarengiLooks.DEADPAN_HOLD_MS); assertShows("stand-open", "after the deadpan she gets up")
    }

    @Test fun aPauseStartsANewRun() {
        tap(); tap()
        settle(NarengiLooks.TAP_RUN_GAP_MS + 100)
        tap(); assertShows("stand-open", "the third tap after a pause is a first tap")
    }

    @Test fun noDeadpanOnAHardDayAndSheGetsUpAlone() {
        show(Narengi.Display("comfort", 1, "hold-soft-mug"))
        repeat(3) { tap() }; assertShows("sit-soft-mug", "tap 3 on comfort")
        tap(); assertShows("sit-soft-mug", "tap 4 on comfort keeps her seated")
        settle(NarengiLooks.SIT_HOLD_MS); assertShows("hold-soft-mug", "seated with no tap, she gets up")
    }

    @Test fun aNewLookDropsTheSequence() {
        // The decoy case: seated in a look decoy hides, then decoy changes her look for the day.
        show(Narengi.Display("rest", 3, "hold-resting-hot-water-bottle"))
        repeat(3) { tap() }; assertShows("sit-resting-hot-water-bottle", "seated with the bottle")
        show(Narengi.Display("rest", 1, "stand-resting"))
        assertShows("stand-resting", "a new look must never keep the old seated drawing")
    }
}
