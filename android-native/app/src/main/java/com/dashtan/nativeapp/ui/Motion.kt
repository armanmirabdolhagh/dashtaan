package com.dashtan.nativeapp.ui

import android.provider.Settings
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.keyframes
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.boundsInWindow
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlin.math.PI
import kotlin.math.cos

/**
 * Android's "remove animations" (animator duration scale 0): the PWA's prefers-reduced-motion. One place for every
 * motion to ask (the Android parity audit, gestures and motion, 2026-12-01); lifted out of NarengiMascot.kt.
 *
 * The PWA's small motions (rows G4–G8, 2026-12-04; iOS twin `UI/Motion.swift`) live here too, and each one asks
 * [reducedMotion] itself, as index.css's global `prefers-reduced-motion` block cuts every animation: a call site
 * never animates on its own, so it cannot forget the check. Under reduced motion the end state shows at once.
 */
@Composable
internal fun reducedMotion(): Boolean {
    val resolver = LocalContext.current.contentResolver
    return remember(resolver) { Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }
}

internal object MotionSpec {
    /** habit-pop: .28 s, scale .8 → 1.12 (60%) → 1. */
    const val POP_MS = 280
    /** ghub-in: the Rest hub, 40 ms apart, 8 px, .35 s. */
    const val HUB_STEP_MS = 40L
    const val HUB_RISE_MS = 350
    /** yr-card-in: the year cards, 70 ms apart, 10 px, .4 s. */
    const val YEAR_STEP_MS = 70L
    const val YEAR_RISE_MS = 400
    /** useScrollReveal(threshold=0.15): how much of the year stack must be in view before it rises in. */
    const val REVEAL_THRESHOLD = 0.15f

    /** eq-bounce at `t` seconds for a bar `delay` seconds late: .4 at 0 and 1 s, 1 at .5 s, eased. */
    fun eqScale(t: Double, delay: Double): Double {
        val raw = (t - delay) % 1.0
        val p = if (raw < 0) raw + 1 else raw
        return 0.4 + 0.6 * (0.5 - 0.5 * cos(2 * PI * p))
    }

    /** .ambient-eq spans (height, delay): 10, 14 (nth-child 2, .2 s), 8 (nth-child 3, .4 s). */
    val EQ_BARS = listOf(10 to 0.0, 14 to 0.2, 8 to 0.4)
}

/** habit-pop, once, when the view first appears (the PWA's check appears with `is-done`); still when reduced. */
internal fun Modifier.motionPop(): Modifier = composed {
    val reduced = reducedMotion()
    val scale = remember { Animatable(if (reduced) 1f else 0.8f) }
    LaunchedEffect(Unit) {
        if (!reduced) scale.animateTo(1f, keyframes {
            durationMillis = MotionSpec.POP_MS
            0.8f at 0
            1.12f at (MotionSpec.POP_MS * 0.6).toInt()
            1f at MotionSpec.POP_MS
        })
    }
    graphicsLayer { scaleX = scale.value; scaleY = scale.value }
}

/**
 * Fades and rises the view in once, `index` steps of `stepMs` after `start` first holds (until then it is hidden,
 * as `.yr-card{opacity:0}`); in place when reduced.
 */
internal fun Modifier.riseIn(index: Int, stepMs: Long, distance: Dp, durationMs: Int, start: Boolean = true): Modifier = composed {
    val reduced = reducedMotion()
    val shown = remember { Animatable(if (reduced) 1f else 0f) }
    val px = with(LocalDensity.current) { distance.toPx() }
    LaunchedEffect(start) {
        if (start && !reduced && shown.value < 1f) {
            delay(index * stepMs)
            shown.animateTo(1f, tween(durationMs, easing = FastOutSlowInEasing))
        }
    }
    graphicsLayer { alpha = shown.value; translationY = (1f - shown.value) * px }
}

internal fun Modifier.hubRiseIn(index: Int) = riseIn(index, MotionSpec.HUB_STEP_MS, 8.dp, MotionSpec.HUB_RISE_MS)
internal fun Modifier.yearCardRiseIn(index: Int, revealed: Boolean) = riseIn(index, MotionSpec.YEAR_STEP_MS, 10.dp, MotionSpec.YEAR_RISE_MS, revealed)

/**
 * Insights.jsx useScrollReveal: calls [onSeen] once, the first time at least `threshold` of this view's height is
 * inside the window (and every scrolling parent), as its one-shot IntersectionObserver(threshold .15). The year
 * stack sits below the fold, so a rise started at composition is over before she scrolls there (G7, seen on an
 * emulator 2026-12-16).
 */
internal fun Modifier.onScrolledIntoView(threshold: Float = MotionSpec.REVEAL_THRESHOLD, onSeen: () -> Unit): Modifier = composed {
    var seen by remember { mutableStateOf(false) }
    onGloballyPositioned { coords ->
        if (seen || coords.size.height == 0) return@onGloballyPositioned
        if (coords.boundsInWindow().height >= threshold * coords.size.height) { seen = true; onSeen() }
    }
}

/** `.ambient-eq.on`: three bars that bounce while a sound plays; still and full height when reduced. */
@Composable
internal fun EqualiserBars(color: Color, modifier: Modifier = Modifier) {
    val reduced = reducedMotion()
    val t = if (reduced) null else rememberInfiniteTransition(label = "eq").animateFloat(
        0f, 1f, infiniteRepeatable(tween(1000, easing = LinearEasing), RepeatMode.Restart), label = "eqT",
    )
    Row(modifier.height(14.dp).clearAndSetSemantics { }, horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.Bottom) {
        MotionSpec.EQ_BARS.forEach { (h, d) ->
            Box(Modifier.width(3.dp).height(h.dp)
                .graphicsLayer {
                    scaleY = t?.let { MotionSpec.eqScale(it.value.toDouble(), d).toFloat() } ?: 1f
                    transformOrigin = TransformOrigin(0.5f, 1f)
                }
                .background(color, RoundedCornerShape(2.dp)))
        }
    }
}
