package com.dashtan.nativeapp.ui

import android.os.SystemClock
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.InfiniteAnimationPolicy
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import com.dashtan.nativeapp.core.Narengi
import com.dashtan.nativeapp.core.NarengiLooks
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/*
 * Narengi on screen: the port of src/NarengiMascot.jsx and the .narengi / .nr-* rules in index.css.
 * The rules (state, look, tap steps, log reaction) are core/Narengi.kt; this file is only timing and
 * motion. Decorative: no semantics, nothing to translate.
 *
 * - Tap sequence: taps 1–2 react standing (jump, wiggle; a yawn at night), tap 3 sits her down, tap 4
 *   goes deadpan (not on comfort, rest or night), then she gets up. A pause of TAP_RUN_GAP_MS while she
 *   stands starts a new run; taps during a pose change wait, taps on the deadpan do nothing.
 * - A pose change swaps the drawing at the low point of a squash (POSE_SWAP_MS).
 * - Logging today while she is on screen plays a reaction that fits the day (cheer, nod, or a peek at night).
 * - Blink on looks with a blink frame, every BLINK_EVERY_MS, never during a reaction or a pose, nor
 *   while the app is not in front.
 * - An idle bob (or a slower breath on comfort, rest, night and evening), none on the deadpan.
 * - Reduced motion (system animations off): nothing moves and nothing blinks, and a pose swaps at once;
 *   the sequence itself still works, as in the PWA.
 *
 * Every piece of state is keyed on (look, state): a new day, a log or decoy changes the look and drops
 * whatever she was doing, so a seated drawing of a decoy-hidden look can never outlive decoy.
 */

private const val REACTION_MS = 1200L
private const val POSE_SWAP_MS = 90L
private const val POSE_MS = 300L

private data class Shown(val look: String, val pose: String)
private data class Burst(val name: String, val n: Int)

/** A CSS keyframe: a fraction of the run and the transform there (translateY in dp, scale, rotate in deg). */
private data class Frame(val at: Float, val dy: Float = 0f, val sx: Float = 1f, val sy: Float = 1f, val rot: Float = 0f)
private class Motion(val ms: Int, val easing: Easing, vararg val frames: Frame)

private val SPRING = CubicBezierEasing(.3f, 1.4f, .5f, 1f)
private val EASE_IN_OUT = CubicBezierEasing(.42f, 0f, .58f, 1f)
private val EASE_OUT = CubicBezierEasing(0f, 0f, .58f, 1f)
private val REST = Frame(0f)

// index.css @keyframes nr-*, one to one.
private val MOTIONS = mapOf(
    "cheer" to Motion(1200, SPRING, REST, Frame(.2f, dy = -12f, sx = 1.04f, sy = 1.04f), Frame(.4f), Frame(.55f, dy = -6f), Frame(.7f), Frame(1f)),
    "jump" to Motion(800, SPRING, REST, Frame(.15f, sx = 1.06f, sy = .92f), Frame(.45f, dy = -12f), Frame(.75f, sx = 1.04f, sy = .96f), Frame(1f)),
    "wiggle" to Motion(800, EASE_IN_OUT, REST, Frame(.2f, rot = -6f), Frame(.4f, rot = 5f), Frame(.6f, rot = -3f), Frame(.8f, rot = 2f), Frame(1f)),
    "nod" to Motion(1100, EASE_IN_OUT, REST, Frame(.25f, dy = 2f, rot = -1.5f), Frame(.45f), Frame(.65f, dy = 2f, rot = -1.5f), Frame(1f)),
    "yawn" to Motion(1200, EASE_IN_OUT, REST, Frame(.45f, sx = .98f, sy = 1.04f), Frame(.7f, sx = 1.01f, sy = .99f), Frame(1f)),
    "peek" to Motion(1200, EASE_IN_OUT, REST, Frame(.3f, dy = -4f), Frame(.7f, dy = -4f), Frame(1f)),
    "sit" to Motion(300, EASE_OUT, REST, Frame(.3f, dy = 4f, sx = 1.04f, sy = .9f), Frame(.62f, sx = .99f, sy = 1.03f), Frame(1f)),
    "stand" to Motion(300, EASE_OUT, REST, Frame(.3f, dy = -5f, sx = .97f, sy = 1.05f), Frame(.65f, sx = 1.02f, sy = .97f), Frame(1f)),
    "deadpan" to Motion(300, LinearEasing, REST, Frame(.3f, dy = 1f, sy = .98f), Frame(1f)),
)
private val BOB = Motion(3200, EASE_IN_OUT, REST, Frame(.5f, dy = -2f), Frame(1f))
private val BREATHE = Motion(4800, EASE_IN_OUT, REST, Frame(.5f, sx = 1.015f, sy = .985f), Frame(1f))
private val BREATHING_STATES = setOf("rest", "night", "comfort", "evening")

/** The transform at `t` (0..1), each segment eased on its own, as a CSS animation does. */
private fun Motion.at(t: Float): Frame {
    val i = frames.indexOfLast { it.at <= t }.coerceIn(0, frames.size - 2)
    val (a, b) = frames[i] to frames[i + 1]
    val k = easing.transform(((t - a.at) / (b.at - a.at)).coerceIn(0f, 1f))
    fun mix(x: Float, y: Float) = x + (y - x) * k
    return Frame(t, mix(a.dy, b.dy), mix(a.sx, b.sx), mix(a.sy, b.sy), mix(a.rot, b.rot))
}

/** The mascot's height: `.narengi{height:112px}`, 96px up to 380px wide. */
@Composable
internal fun narengiHeight(): Dp = if (LocalConfiguration.current.screenWidthDp <= NARROW_SCREEN_DP) 96.dp else 112.dp

/** One look, in the current theme; an empty box of the same size if it has no drawing. */
@Composable
private fun NarengiDrawing(look: String, height: Dp, modifier: Modifier = Modifier) {
    val theme = if (DashtanTheme.colors.isDark) "dark" else "light"
    Box(modifier.height(height).aspectRatio(NarengiAssets.ASPECT)) {
        NarengiAssets.drawableFor(theme, look)?.let { Image(painterResource(it), contentDescription = null) }
    }
}

/** StillCharacter: one look, no state, no taps, no motion. Decorative; never next to clinical content. */
@Composable
fun NarengiStill(look: String, height: Dp, modifier: Modifier = Modifier) =
    NarengiDrawing(look, height, modifier.clearAndSetSemantics {})

/** The tap run of one (look, state): what the timers need, outside composition. */
private class TapRun(private val scope: CoroutineScope) {
    var taps = 0
    var last = 0L
    var busy = false   // a pose change is playing: taps wait
    private val jobs = mutableListOf<Job>()
    private var hold: Job? = null
    private var reaction: Job? = null

    fun after(ms: Long, block: suspend () -> Unit) { jobs += scope.launch { delay(ms); block() } }
    fun holdFor(ms: Long, then: () -> Unit) { hold?.cancel(); hold = scope.launch { delay(ms); then() } }
    fun cancelHold() { hold?.cancel() }
    fun reactionFor(ms: Long, then: () -> Unit) { reaction?.cancel(); reaction = scope.launch { delay(ms); then() } }
    fun cancelReaction() { reaction?.cancel() }
    fun reset() { taps = 0; last = 0L }
    fun cancelAll() { jobs.forEach(Job::cancel); jobs.clear(); hold?.cancel(); reaction?.cancel(); busy = false; reset() }
}

/**
 * The Calendar header mascot. `display` is core/Narengi.display(); `logged` is whether today is logged
 * (for the one-off reaction when she logs while Narengi is on screen).
 */
@Composable
fun NarengiMascot(display: Narengi.Display, logged: Boolean) {
    val state = display.state
    val dayLook = display.look
    val reduced = reducedMotion()
    val height = narengiHeight()
    val scope = rememberCoroutineScope()
    val run = remember(dayLook, state) { TapRun(scope) }
    DisposableEffect(run) { onDispose { run.cancelAll() } }
    var shown by remember(dayLook, state) { mutableStateOf(Shown(dayLook, "stand")) }
    var burst by remember(dayLook, state) { mutableStateOf<Burst?>(null) }
    var burstCount by remember { mutableStateOf(0) }
    var blinkOn by remember(dayLook) { mutableStateOf(false) }

    fun play(name: String) {
        val b = Burst(name, ++burstCount)
        burst = b
        run.reactionFor(REACTION_MS) { if (burst == b) burst = null }
    }
    fun changePose(look: String, pose: String, then: () -> Unit) {
        run.busy = true
        run.cancelReaction()
        burst = Burst(pose, ++burstCount)
        run.after(if (reduced) 0 else POSE_SWAP_MS) { shown = Shown(look, pose) }
        run.after(if (reduced) 0 else POSE_MS) { burst = null; run.busy = false; then() }
    }
    fun standUp() = changePose(dayLook, "stand") { run.reset() }

    fun onTap() {
        if (run.busy || shown.pose == "deadpan") return // the deadpan ignores you; that is the joke
        val now = SystemClock.uptimeMillis()
        if (shown.pose == "stand" && now - run.last > NarengiLooks.TAP_RUN_GAP_MS) run.taps = 0
        run.last = now
        val step = Narengi.tapStep(state, dayLook, ++run.taps)
        val (look, pose, holdMs) = when (step) {
            is Narengi.TapStep.Stand -> { play(step.reaction); return }
            is Narengi.TapStep.Sit -> Triple(step.look, "sit", NarengiLooks.SIT_HOLD_MS)
            is Narengi.TapStep.Deadpan -> Triple(step.look, "deadpan", NarengiLooks.DEADPAN_HOLD_MS)
        }
        if (look == shown.look) { run.holdFor(NarengiLooks.SIT_HOLD_MS, ::standUp); return } // seated, no deadpan today
        run.cancelHold()
        changePose(look, pose) { run.holdFor(holdMs, ::standUp) }
    }

    // The log reaction: keyed on today going from not logged to logged, not on a state change, so a log
    // at night (whose state never changes) is seen too. A log outranks a tap sequence.
    val prevLogged = remember { booleanArrayOf(logged) }
    LaunchedEffect(logged, state) {
        val reaction = Narengi.logReaction(prevLogged[0], logged, state)
        prevLogged[0] = logged
        if (reaction == null) return@LaunchedEffect
        run.cancelAll()
        shown = Shown(dayLook, "stand")
        play(reaction)
    }

    val blinkFrame = NarengiLooks.blinkLooks[dayLook]
    val lifecycle = androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle
    LaunchedEffect(dayLook, reduced) {
        if (blinkFrame == null || reduced) return@LaunchedEffect
        suspend fun blinkForever(): Nothing {
            while (true) {
                delay(NarengiLooks.BLINK_EVERY_MS)
                if (!lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) continue
                blinkOn = true
                delay(NarengiLooks.BLINK_MS)
                blinkOn = false
            }
        }
        // An endless loop: declared as one, so Compose UI tests (which pause infinite work) never hang on it.
        val policy = coroutineContext[InfiniteAnimationPolicy]
        if (policy != null) policy.onInfiniteOperation { blinkForever() } else blinkForever()
    }
    val blinking = blinkOn && blinkFrame != null && shown.look == dayLook && burst == null

    // Motion: the burst's keyframes while one plays, otherwise the idle loop; none at all when reduced.
    val progress = remember(dayLook, state) { Animatable(0f) }
    LaunchedEffect(burst) {
        val motion = burst?.let { MOTIONS[it.name] } ?: return@LaunchedEffect
        progress.snapTo(0f)
        if (!reduced) progress.animateTo(1f, tween(motion.ms, easing = LinearEasing))
    }
    // Read inside graphicsLayer (draw phase only), so the idle loop never recomposes the screen.
    val idle = if (BREATHING_STATES.contains(state)) BREATHE else BOB
    // No loop at all under reduced motion: nothing would move, and it would keep the frame clock busy.
    val idleT = if (reduced) null else rememberInfiniteTransition(label = "narengi-idle")
        .animateFloat(0f, 1f, infiniteRepeatable(tween(idle.ms, easing = LinearEasing), RepeatMode.Restart), label = "t")
    val playing = burst?.let { MOTIONS[it.name] }
    val still = idleT == null || (playing == null && shown.pose == "deadpan")
    fun frameNow(): Frame = when {
        still -> REST
        playing != null -> playing.at(progress.value)
        else -> idle.at(idleT!!.value)
    }

    // .narengi-tap:active: press feedback on the button, apart from the figure's own motion.
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val press by animateFloatAsState(if (pressed && !reduced) 1f else 0f, tween(80), label = "press")

    Box(
        Modifier
            .clearAndSetSemantics {}
            .graphicsLayer {
                transformOrigin = TransformOrigin(.5f, 1f)
                scaleX = 1f - .04f * press
                scaleY = 1f - .08f * press
            }
            .clickable(interaction, indication = null, onClick = ::onTap),
    ) {
        NarengiDrawing(
            if (blinking) blinkFrame!! else shown.look,
            height,
            Modifier.graphicsLayer {
                transformOrigin = TransformOrigin(.5f, 1f)
                val frame = frameNow()
                translationY = frame.dy.dp.toPx()
                scaleX = frame.sx
                scaleY = frame.sy
                rotationZ = frame.rot
            },
        )
    }
}
