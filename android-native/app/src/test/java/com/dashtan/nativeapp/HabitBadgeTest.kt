package com.dashtan.nativeapp

import android.provider.Settings
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import com.github.takahirom.roborazzi.captureRoboImage
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import androidx.test.core.app.ApplicationProvider
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.AppContent
import com.dashtan.nativeapp.ui.DashtanDarkRtlTheme
import com.dashtan.nativeapp.ui.HabitIcon
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/**
 * G4 of the Android parity audit (2026-12-16): the habit card's done badge overhangs the
 * icon by 4dp at the inline end and 2dp below, as `.habit-check{bottom:-2px;inset-inline-end:-4px}`. The icon
 * is dimmed to .55, and a Compose alpha layer clips to its own bounds, so the badge showed as a circle cut flat
 * on two sides (and the habit-pop peak was cut further). Both overhang strips must carry the badge's colour.
 * Negative control: the pre-fix HabitIcon (alpha on the 32dp box, badge offset out of it) fails both points.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [34], qualifiers = "w411dp-h891dp-xhdpi")
class HabitBadgeTest {
    @get:Rule val compose = createComposeRule()

    @Before fun setUp() {
        val context = ApplicationProvider.getApplicationContext<android.content.Context>()
        AppContent.init(context)
        I18n.setLocale("fa")
        Settings.Global.putFloat(context.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 0f)
    }

    @Test fun theDoneBadgeOverhangsTheIconUnclipped() {
        compose.setContent {
            DashtanDarkRtlTheme {
                Box(Modifier.testTag("icon").background(DashtanTheme.colors.bg).padding(20.dp)) { HabitIcon("leaf", done = true) }
            }
        }
        compose.waitForIdle()
        // Roborazzi draws the node into a bitmap; captureToImage waits on a frame Robolectric never delivers.
        val file = java.io.File("build/habit-badge-test/icon.png").apply { parentFile?.mkdirs(); delete() }
        compose.onNodeWithTag("icon").captureRoboImage(file.path)
        val bmp = android.graphics.BitmapFactory.decodeFile(file.path)
        val d = 2f // xhdpi
        fun violet(xDp: Float, yDp: Float): Boolean {
            val c = bmp.getPixel((xDp * d).toInt(), (yDp * d).toInt())
            val r = android.graphics.Color.red(c); val g = android.graphics.Color.green(c); val b = android.graphics.Color.blue(c)
            return b - g > 30 && r - g > 12
        }
        // RTL: the 32dp icon spans x 20..52dp, y 20..52dp; the badge (16dp) sits at its bottom-left, 4dp out and 2dp down.
        assertTrue("background is not violet (control)", !violet(4f, 4f))
        assertTrue("badge inside the icon box is drawn", violet(24f, 46f))
        assertTrue("badge overhang at the inline end (left in RTL) is clipped", violet(17.5f, 46f))
        assertTrue("badge overhang below the icon is clipped", violet(24f, 53f))
    }
}
