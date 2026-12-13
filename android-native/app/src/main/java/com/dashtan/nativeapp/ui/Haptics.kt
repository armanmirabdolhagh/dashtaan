package com.dashtan.nativeapp.ui

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.os.Build
import android.view.HapticFeedbackConstants
import android.view.View
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalView
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.ui.model.HapticRule

/**
 * The app's one haptic helper (G3 of the Android parity audit, 2026-12-04): the PWA's `haptic(ms)` (lib.js) on
 * Android. No call site vibrates by itself; each passes the PWA's duration here, and `HapticRule` says when.
 *
 * `View.performHapticFeedback` needs no VIBRATE permission and follows her system "touch feedback" setting, so a
 * phone set to silence haptics stays silent.
 */
object Haptics {
    fun constantFor(ms: Int): Int = when (HapticRule.feel(ms)) {
        HapticRule.Feel.TICK -> HapticFeedbackConstants.CLOCK_TICK
        HapticRule.Feel.TAP -> HapticFeedbackConstants.KEYBOARD_TAP
        HapticRule.Feel.CONFIRM ->
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) HapticFeedbackConstants.CONFIRM else HapticFeedbackConstants.VIRTUAL_KEY
    }

    fun pulse(view: View, ms: Int = HapticRule.COPY) { view.performHapticFeedback(constantFor(ms)) }

    /** For code that holds only a Context (the clipboard helpers): the activity's window. */
    fun pulse(ctx: Context, ms: Int = HapticRule.COPY) {
        var c: Context? = ctx
        while (c is ContextWrapper && c !is Activity) c = c.baseContext
        (c as? Activity)?.window?.decorView?.let { pulse(it, ms) }
    }

    /** The pulse for a day write, if the PWA gives one. */
    fun dayWrite(view: View, old: DayEntry?, new: DayEntry?) { HapticRule.forDayWrite(old, new)?.let { pulse(view, it) } }
}

/** `haptic(ms)` for a composable: the helper bound to this screen's view. */
@Composable
fun rememberHaptic(): (Int) -> Unit {
    val view = LocalView.current
    return remember(view) { { ms: Int -> Haptics.pulse(view, ms) } }
}
