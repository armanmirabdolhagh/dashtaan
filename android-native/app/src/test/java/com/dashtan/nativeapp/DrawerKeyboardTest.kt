package com.dashtan.nativeapp

import android.view.View
import androidx.activity.ComponentActivity
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.test.getBoundsInRoot
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.unit.dp
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.dashtan.nativeapp.ui.PwaDrawer
import com.dashtan.nativeapp.ui.drawerKeyboardLift
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * 2026-12-18: the soft keyboard covered PassphraseDialog's fields, because PwaDrawer padded only for the
 * navigation bar. The IME inset is handed to the drawer's own window (where the focused field lives) and the
 * drawer's last row must then sit above the keyboard's top edge.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], qualifiers = "w400dp-h800dp-xxhdpi")
class DrawerKeyboardTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test fun theLiftIsTheKeyboardAboveTheNavigationBar() {
        assertEquals(0.dp, drawerKeyboardLift(0.dp, 48.dp))       // no keyboard: no lift
        assertEquals(0.dp, drawerKeyboardLift(30.dp, 48.dp))      // never negative
        assertEquals(252.dp, drawerKeyboardLift(300.dp, 48.dp))   // the nav bar is padded once, not twice
    }

    @Test fun theDrawerSitsAboveTheKeyboard() {
        var dialogView: View? = null
        compose.setContent {
            PwaDrawer("drawer", onDismiss = {}) {
                dialogView = LocalView.current
                Text("last row", Modifier.testTag(LAST))
            }
        }
        compose.waitForIdle()
        val screenH = dialogView!!.rootView.height.toFloat()
        val bottomBefore = compose.onNodeWithTag(LAST, useUnmergedTree = true).getBoundsInRoot().bottom
        assertTrue("without a keyboard the drawer sits at the bottom", bottomBefore.value > 400f)

        val imePx = 1200 // 400dp at xxhdpi: half the screen
        compose.runOnUiThread {
            val insets = WindowInsetsCompat.Builder()
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.of(0, 0, 0, imePx))
                .setVisible(WindowInsetsCompat.Type.ime(), true)
                .build()
            ViewCompat.dispatchApplyWindowInsets(dialogView!!.rootView, insets)
        }
        compose.waitForIdle()
        val density = compose.activity.resources.displayMetrics.density
        val keyboardTopDp = (screenH - imePx) / density
        val bottomAfter = compose.onNodeWithTag(LAST, useUnmergedTree = true).getBoundsInRoot().bottom.value
        assertTrue("the last row ($bottomAfter dp) must sit above the keyboard's top ($keyboardTopDp dp)", bottomAfter <= keyboardTopDp)
    }

    private companion object { const val LAST = "last" }
}
