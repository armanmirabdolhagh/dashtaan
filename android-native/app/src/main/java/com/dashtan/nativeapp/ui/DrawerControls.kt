package com.dashtan.nativeapp.ui

import android.os.Build
import android.view.Window
import android.view.WindowManager
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.DialogWindowProvider
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The PWA's bottom drawer (index.css .drawer-overlay / .drawer / .drawer-handle / .drawer-inner /
 * .drawer-title / .drawer-sub), as a window of its own so it covers the whole screen from any screen:
 *   PwaDrawer      the .6 black overlay (a tap on it dismisses), the --surface sheet at most 480 wide and
 *                  90% tall, the 28px top corners (--r-sheet), a --line edge, the 40×4 --line-strong handle
 *                  12 above and 20 below, and the 16/20/8 inner padding
 *   DrawerTitle    16px weight 500, 4 below
 *   DrawerSub      12px --text-dim at 1.7, 18 below
 *   ConfirmDrawer  the drawer for a yes/no question. The PWA asks these with the browser's confirm(),
 *                  which has no design of its own to port, so Android asks in this drawer instead of a
 *                  Material AlertDialog (2026-11-12). Whether the PWA should stop using confirm() is open.
 * Replaces every Material AlertDialog on the Data tab and in the lock panel.
 */

/** .drawer-sub's line box: 1.7 of 12px. */
private val DrawerSubLine = 20.4.sp

@Composable
internal fun PwaDrawer(ariaLabel: String?, onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    // Read in the activity's window: inside the Dialog's own window the navigation-bar inset can arrive
    // as 0 while the sheet still runs under the bar, which hid the last button (2026-11-30).
    val hostNavBottom = WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding()
    val hostStatusTop = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false, decorFitsSystemWindows = false, dismissOnClickOutside = false)) {
        // The overlay draws its own .6 black, so the window's dim is switched off rather than stacked on it.
        val window = (LocalView.current.parent as? DialogWindowProvider)?.window
        SideEffect { window?.setDimAmount(0f) }
        // Once per window: the IME inset recomposes this every frame of the keyboard's animation.
        LaunchedEffect(window) { window?.let(::coverWholeScreen) }
        val c = DashtanTheme.colors
        val shape = RoundedCornerShape(topStart = DashtanDimens.rSheet, topEnd = DashtanDimens.rSheet)
        val navBottom = maxOf(hostNavBottom, WindowInsets.navigationBars.asPaddingValues().calculateBottomPadding())
        // The keyboard is read HERE, in the Dialog's own window: a field in the drawer focuses this window, so
        // the IME inset arrives on it, not on the activity's (the opposite of the nav bar above). Without it the
        // keyboard covered the passphrase fields and taps meant for the repeat field landed on keys (2026-12-18).
        val imeBottom = WindowInsets.ime.asPaddingValues().calculateBottomPadding()
        BoxWithConstraints(
            Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.6f))
                .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onDismiss)
                .semantics { ariaLabel?.let { paneTitle = it } }
                // After the dim, so the dim still fills the screen; maxHeight then shrinks with the keyboard.
                .padding(bottom = drawerKeyboardLift(imeBottom, navBottom)),
            contentAlignment = Alignment.BottomCenter,
        ) {
            Column(
                Modifier.widthIn(max = 480.dp).fillMaxWidth().heightIn(max = maxHeight * 0.9f).clip(shape).background(c.surface).border(1.dp, c.line, shape)
                    .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {}
                    .verticalScroll(rememberScrollState())
                    .padding(bottom = navBottom + 12.dp),
            ) {
                Box(Modifier.padding(top = 12.dp, bottom = 20.dp).width(40.dp).height(4.dp).clip(RoundedCornerShape(2.dp)).background(c.lineStrong)
                    .align(Alignment.CenterHorizontally))
                Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 16.dp, bottom = 8.dp), content = content)
            }
            // The drawer covers the header and its lock: every drawer carries one (QuickLock.kt), over the dim.
            QuickLockOverHeader(hostStatusTop)
        }
    }
}

/**
 * Lays the drawer's window over the WHOLE screen, status and navigation bars included. `decorFitsSystemWindows =
 * false` alone left the platform's default `fitInsetsTypes` in place, so the window's frame stopped between the
 * bars (measured [0,136]-[1079,2337] on a 1080x2400 screen) while Compose drew a full-height layout into it: the
 * sheet sat one status bar too low and its last button («بی‌خیال», «انصراف») ran under the gesture handle and off
 * the edge, whatever padding it carried (K2, 2026-12-18). Covering the screen also lets the dim reach the status
 * bar, as the PWA's overlay does, and makes the window's own insets real.
 */
internal fun coverWholeScreen(window: Window) {
    val a = window.attributes
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        a.fitInsetsTypes = 0
        a.isFitInsetsIgnoringVisibility = true
    } else {
        @Suppress("DEPRECATION")
        window.addFlags(WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS)
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
        a.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
    }
    window.attributes = a
    // Without this flag the system paints both bars opaque black over this window, hiding the dim at the top and
    // the sheet's foot at the bottom; with it, the bars take this window's (transparent) colours.
    window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
    @Suppress("DEPRECATION")
    run {
        window.statusBarColor = android.graphics.Color.TRANSPARENT
        window.navigationBarColor = android.graphics.Color.TRANSPARENT
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false
}

/**
 * How far the drawer rises over the keyboard. The IME inset is measured from the screen's bottom edge and
 * already contains the navigation bar, which the sheet pads for itself, so only the part above it is added.
 */
internal fun drawerKeyboardLift(imeBottom: Dp, navBottom: Dp): Dp = (imeBottom - navBottom).coerceAtLeast(0.dp)

@Composable
internal fun DrawerTitle(text: String) =
    Text(text, Modifier.fillMaxWidth().padding(bottom = 4.dp), fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Medium, color = DashtanTheme.colors.text)

@Composable
internal fun DrawerSub(text: String, bottom: Dp = 18.dp) =
    Text(text, Modifier.fillMaxWidth().padding(bottom = bottom), style = cssLine(DashtanDimens.fsSm, DrawerSubLine), color = DashtanTheme.colors.textDim)

/** What a [ConfirmDrawer] asks and what its two buttons say. [destructive] draws the yes as .btn-danger. */
internal data class ConfirmQuestion(val message: String, val confirmLabel: String, val cancelLabel: String, val destructive: Boolean)

/** A yes/no question in the drawer: the question, then the answer as the full-width button, then cancel. */
@Composable
internal fun ConfirmDrawer(question: ConfirmQuestion, onConfirm: () -> Unit, onCancel: () -> Unit) {
    PwaDrawer(question.message, onCancel) {
        Text(question.message, Modifier.fillMaxWidth().padding(bottom = 18.dp), style = cssLine(DashtanDimens.fsBase), color = DashtanTheme.colors.text,
            textAlign = TextAlign.Start)
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            PwaButton(question.confirmLabel, null, if (question.destructive) BtnKind.Danger else BtnKind.Signal, onClick = onConfirm)
            PwaButton(question.cancelLabel, null, BtnKind.Ghost, onClick = onCancel)
        }
    }
}
