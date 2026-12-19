package com.dashtan.nativeapp

import android.graphics.Color
import android.view.View
import android.view.Window
import android.view.WindowManager
import androidx.activity.ComponentActivity
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.window.DialogWindowProvider
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.dashtan.nativeapp.ui.PwaDrawer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * K2 (2026-12-18): every drawer's last button («بی‌خیال», «انصراف») ran under the gesture handle. The drawer's
 * Dialog window kept the platform's default `fitInsetsTypes`, so on a device its frame stopped between the bars
 * ([0,136]-[1079,2337] on a 1080x2400 screen) while Compose drew a full-height layout into it: the sheet sat one
 * status bar too low and its foot ran off the screen. Robolectric does not clamp frames, so this asserts the
 * window settings that stop the clamping, read from the real PwaDrawer's window, and that the last row clears a
 * navigation bar handed to that window.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w400dp-h800dp-xxhdpi")
class DrawerWindowTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    private fun openDrawer(): Pair<Window, View> {
        var window: Window? = null
        var view: View? = null
        compose.setContent {
            PwaDrawer("drawer", onDismiss = {}) {
                view = LocalView.current
                window = (LocalView.current.parent as? DialogWindowProvider)?.window
                Text("last row", Modifier.testTag(LAST))
            }
        }
        compose.waitForIdle()
        return window!! to view!!
    }

    @Test fun theDrawersWindowCoversTheWholeScreen() {
        val (window, _) = openDrawer()
        val a = window.attributes
        assertEquals("the frame must not stop at the bars", 0, a.fitInsetsTypes)
        assertTrue("the window must draw its own (transparent) bars, or the system paints them black over the sheet",
            a.flags and WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS != 0)
        @Suppress("DEPRECATION")
        assertEquals(Color.TRANSPARENT, window.navigationBarColor)
    }

    @Test fun theLastRowClearsTheNavigationBar() {
        val (_, view) = openDrawer()
        val navPx = 144 // 48dp at xxhdpi: a 3-button bar, the tallest
        compose.runOnUiThread {
            val insets = WindowInsetsCompat.Builder()
                .setInsets(WindowInsetsCompat.Type.navigationBars(), Insets.of(0, 0, 0, navPx))
                .build()
            ViewCompat.dispatchApplyWindowInsets(view.rootView, insets)
        }
        compose.waitForIdle()
        val density = compose.activity.resources.displayMetrics.density
        val barTopDp = (view.rootView.height - navPx) / density
        val bottom = compose.onNodeWithTag(LAST, useUnmergedTree = true).getBoundsInRoot().bottom.value
        assertTrue("the last row ($bottom dp) must end above the navigation bar ($barTopDp dp)", bottom <= barTopDp)
    }

    private companion object { const val LAST = "last" }
}
