package com.dashtan.nativeapp.ui

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChangeIgnoreConsumed
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import com.dashtan.nativeapp.ui.model.SwipeStep
import kotlinx.coroutines.launch
import kotlin.math.abs

private val SwipeEase = CubicBezierEasing(0.22f, 0.68f, 0.3f, 1f)

/**
 * SwipeArea.jsx on Android (G1/G2 of the Android parity audit, 2026-12-04): a horizontal swipe between items,
 * beside the buttons that already do it. Give it the whole surface the gesture belongs to (the calendar's title,
 * legend and grid; the yoga pose and its dots), not only the part that changes: SwipeArea.jsx's third lesson.
 *
 * It watches the pointer in the INITIAL pass and takes nothing until the drag is past the touch slop and more across
 * than down, so the page's vertical scroll and every tap inside stay theirs. From then on it consumes the movement:
 * the day the swipe started on sees a consumed gesture and does not open, as a browser drops the click after a drag.
 * `onPrev`/`onNext` return false for "nothing that way" (the first or last pose): the content eases back. With
 * animations removed nothing follows the finger and nothing slides in; the step still happens. Pointer positions and
 * `translationX` are both physical (left to right), so the follow needs no mirroring under RTL.
 */
@Composable
fun Modifier.swipeArea(onPrev: () -> Boolean, onNext: () -> Boolean): Modifier {
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    val reduced = reducedMotion()
    val minPx = with(LocalDensity.current) { SwipeStep.MIN_DISTANCE_DP.dp.toPx() }
    val offset = remember { Animatable(0f) }
    val scope = rememberCoroutineScope()
    var width by remember { mutableIntStateOf(0) }
    val prev by rememberUpdatedState(onPrev)
    val next by rememberUpdatedState(onNext)

    fun release(dx: Float, dy: Float) {
        val step = SwipeStep.decide(dx, dy, rtl, minPx)
        val accepted = when (step) { SwipeStep.NEXT -> next(); SwipeStep.PREV -> prev(); null -> false }
        scope.launch {
            when {
                reduced -> offset.snapTo(0f)
                step == null || !accepted -> offset.animateTo(0f, tween(240, easing = SwipeEase))
                else -> {
                    // The new item is already drawn: place it on the side the finger came from and let it finish.
                    offset.snapTo(-(if (dx > 0) 1f else -1f) * width * SwipeStep.ENTER)
                    offset.animateTo(0f, tween(240, easing = SwipeEase))
                }
            }
        }
    }

    return this
        .onSizeChanged { width = it.width }
        .graphicsLayer { translationX = offset.value }
        .pointerInput(rtl, reduced, minPx) {
            awaitEachGesture {
                val down = awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
                val slop = viewConfiguration.touchSlop
                var dx = 0f
                var dy = 0f
                var across = false
                while (true) {
                    val ev = awaitPointerEvent(PointerEventPass.Initial)
                    // Two fingers is a pinch, not a navigation.
                    if (ev.changes.count { it.pressed } > 1) { if (across) scope.launch { offset.animateTo(0f) }; return@awaitEachGesture }
                    val c = ev.changes.firstOrNull { it.id == down.id } ?: return@awaitEachGesture
                    val d = c.positionChangeIgnoreConsumed()
                    dx += d.x; dy += d.y
                    if (!c.pressed) { if (across) release(dx, dy); return@awaitEachGesture }
                    if (!across) {
                        if (abs(dy) > slop && abs(dy) >= abs(dx)) return@awaitEachGesture   // a scroll: not ours
                        if (abs(dx) > slop && abs(dx) > abs(dy)) across = true
                    }
                    if (across) {
                        c.consume()
                        if (!reduced) { val x = SwipeStep.follow(dx, dy, width.toFloat()); scope.launch { offset.snapTo(x) } }
                    }
                }
            }
        }
}
