package com.dashtan.nativeapp.ui

import com.dashtan.nativeapp.ui.model.HapticRule
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.onClick
import androidx.compose.foundation.layout.absoluteOffset
import android.content.Intent
import android.net.Uri
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.R
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.GamesModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import kotlinx.coroutines.delay
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin

private val Almond = Color(0xFFEDDCC6)
private val SimonBlue = Color(0xFF2F68FA)
private val SimonGrey = Color(0xFFD9D9D9)

/**
 * The Rest tab, «وقت آرامش» (src/games/GamesHub.jsx and its eight pages), to the PWA's frames. Scores
 * and choices persist in the vault's device-only `gamesJson` (GamesModel.read/write, the PWA's
 * sanitizeGames). The ambient engine lives here, not on the Listen page, so sound outlives the page.
 */
@Composable
fun RestScreen(gamesJson: String?, onGamesJson: (String) -> Unit) {
    val ctx = LocalContext.current
    val locale = LocalLocale.current
    val content = remember(locale) { AppContent.readAsset(ctx, "content/games.${I18n.baseLanguage(locale)}.json")?.let(GamesModel::parseContent) }
    val state = GamesModel.read(gamesJson)
    fun update(next: GamesModel.State) = onGamesJson(GamesModel.write(next))
    val sound = remember { AmbientSound(ctx.applicationContext) }
    DisposableEffect(Unit) { onDispose { sound.stop() } }
    var open by remember { mutableStateOf<String?>(null) }
    // The tile she chose last stays tangerine on the hub (GamesHub.jsx `chosen`); session-only.
    var chosen by remember { mutableStateOf<String?>(null) }
    // GamesHub.jsx useFitBoard: the open game's board gets the height left above the bottom nav, once
    // everything that is not the board (close button, toggles, scores) is measured. Boards read it from
    // LocalBoardFit and report their own height back; a board never goes below a tappable floor.
    val scroll = rememberScrollState()
    val density = LocalDensity.current
    val viewH = LocalView.current.height
    var detailTop by remember(open) { mutableFloatStateOf(0f) }
    var detailH by remember(open) { mutableIntStateOf(0) }
    var boardH by remember(open) { mutableIntStateOf(0) }
    LaunchedEffect(open) { scroll.scrollTo(0) }
    val boardMax: Dp = if (detailH == 0 || boardH == 0) Dp.Infinity
        else with(density) { (viewH - NavClearance.toPx() - detailTop - (detailH - boardH) - 12.dp.toPx()).toDp() }

    Column(Modifier.fillMaxSize().verticalScroll(scroll).padding(horizontal = DashtanDimens.gutter)) {
        if (open == null || content == null) {
            Hub(state, sound.playing, chosen, onOpen = { chosen = it; open = it }, onReset = { update(GamesModel.resetScores(state)) })
        } else CompositionLocalProvider(LocalBoardFit provides BoardFit(boardMax) { boardH = it }) {
          Column(Modifier.fillMaxWidth().onGloballyPositioned { detailTop = it.positionInRoot().y; detailH = it.size.height }) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button) { open = null }
                    .semantics { contentDescription = I18n.t("gamesHub.actions.close") }, contentAlignment = Alignment.Center) {
                    DIcon("close", 22.dp, tint = DashtanTheme.colors.text)
                }
            }
            when (open) {
                "breathing" -> Breathing(content.breath, state.breathingPattern) { update(state.copy(breathingPattern = it)) }
                "yoga" -> Yoga(content.poses)
                "grounding" -> Grounding(content.grounding)
                "listen" -> Listen(content.tracks, state, sound, ::update)
                "versus" -> Versus(state, ::update)
                "simon" -> Simon(state.simonBest) { update(state.copy(simonBest = it)) }
                "memory" -> Memory(state.memoryBest) { update(state.copy(memoryBest = it)) }
                "care" -> Care(content.orgs)
            }
          }
        }
        Spacer(Modifier.height(NavClearance))
    }
}

// ── The hub (.games-hub, .game-card) ─────────────────────────────────────────────────────────

@Composable
private fun Hub(state: GamesModel.State, playing: Boolean, chosen: String?, onOpen: (String) -> Unit, onReset: () -> Unit) {
    val c = DashtanTheme.colors
    var confirmReset by remember { mutableStateOf(false) }
    // .card.games-tab: straight under the header, 20px 16px 100px padding; .games-hub-head (margin 4px 4px 16px)
    // with the --fs-xl title at line-height 1.2; .games-grid two columns 12px apart.
    Column(
        Modifier.fillMaxWidth().border(1.dp, c.line, RoundedCornerShape(DashtanDimens.rCard)).padding(start = 16.dp, end = 16.dp, top = 20.dp, bottom = 100.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        // ghub-in (G6): the title, then each tile 40 ms apart, then the reset link.
        Text(trName("gamesHub.header.title.named", "gamesHub.header.title"), style = cssLine(DashtanDimens.fsXl, 1.2.em), fontWeight = FontWeight.Bold, color = c.text,
            modifier = Modifier.hubRiseIn(0).padding(start = 4.dp, end = 4.dp, top = 4.dp, bottom = 4.dp).cssTightLines(DashtanDimens.fsXl, 1.2.em))
        GamesModel.HUB.chunked(2).forEachIndexed { r, pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                pair.forEachIndexed { k, id -> HubTile(id, id == chosen, playing && id == "listen", Modifier.weight(1f).hubRiseIn(1 + r * 2 + k)) { onOpen(id) } }
            }
        }
        if (GamesModel.hasScores(state)) {
            Row(Modifier.fillMaxWidth().hubRiseIn(1 + GamesModel.HUB.size).heightIn(min = 44.dp).clickable(role = Role.Button) { confirmReset = true },
                horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                DIcon("trash", 14.dp, tint = c.textDim); Spacer(Modifier.width(6.dp))
                Text(tr("gamesHub.resetScores.button"), fontSize = DashtanDimens.fsSm, color = c.textDim)
            }
        }
    }
    // The drawer, as every other question (2026-11-15; the PWA's ConfirmDialog.jsx asks the same way).
    if (confirmReset) ConfirmDrawer(
        ConfirmQuestion(tr("gamesHub.resetScores.confirm"), tr("gamesHub.resetScores.button"), tr("lockSettings.panel.cancelButton"), destructive = true),
        onConfirm = { confirmReset = false; onReset() }, onCancel = { confirmReset = false })
}

@Composable
private fun HubTile(id: String, chosen: Boolean, playing: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    // .game-card.accent / .game-card:active: tangerine while pressed and when it is the tile chosen last.
    val interaction = remember { MutableInteractionSource() }
    val accent = chosen || interaction.collectIsPressedAsState().value
    Box(
        modifier.aspectRatio(145f / 130f).clip(RoundedCornerShape(17.dp)).background(if (accent) c.signal else Color(0xFF141414))
            .border(1.dp, if (accent) c.signal else if (c.isDark) c.line else Color(0xFF141414), RoundedCornerShape(17.dp))
            .clickable(interactionSource = interaction, indication = null, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            // The tile's own glyph (hubTileIcons.jsx), at HUB_TILE_ICON_SIZE.
            DIcon("game_tile_$id", 72.dp, tint = Color.White)
            // .game-card-title (2026-12-25): --fs-base 500 at line-height 1.3.
            Text(GamesText.title(id), Modifier.cssTightLines(DashtanDimens.fsBase, 1.3.em), style = cssLine(DashtanDimens.fsBase, 1.3.em),
                fontWeight = FontWeight.Medium, color = Color.White)
        }
        // .game-card .ambient-eq.on: bounces while the sound plays (eq-bounce, G6), still when motion is reduced.
        if (playing) EqualiserBars(Color.White, Modifier.align(Alignment.TopEnd).padding(12.dp))
    }
}

/** Literal keys (a template key is invisible to the key-existence test). */
private object GamesText {
    fun title(id: String) = when (id) {
        "breathing" -> I18n.t("gamesHub.titles.breathing"); "yoga" -> I18n.t("gamesHub.titles.yoga")
        "grounding" -> I18n.t("gamesHub.titles.grounding"); "listen" -> I18n.t("gamesHub.titles.listen")
        "versus" -> I18n.t("gamesHub.titles.versus"); "simon" -> I18n.t("gamesHub.titles.simon")
        "memory" -> I18n.t("gamesHub.titles.memory"); else -> I18n.t("gamesHub.titles.care")
    }
}

// ── Shared bits ──────────────────────────────────────────────────────────────────────────────

@Composable
private fun Seg(ids: List<String>, selected: String, label: (String) -> String, onSelect: (String) -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 16.dp), horizontalArrangement = Arrangement.Center) {
        ids.forEach { id ->
            val on = id == selected
            Box(Modifier.heightIn(min = 44.dp).clip(CircleShape).clickable(role = Role.Button) { onSelect(id) }.padding(horizontal = 2.dp), contentAlignment = Alignment.Center) {
                Text(label(id), fontSize = DashtanDimens.fsSm, color = if (on) Color.White else c.text,
                    modifier = Modifier.clip(CircleShape).background(if (on) c.signal else Color.Transparent).padding(horizontal = 16.dp, vertical = 7.dp))
            }
        }
    }
}

@Composable
private fun Pill(label: String, primary: Boolean = true, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Box(
        Modifier.widthIn200().heightIn(min = 48.dp).clip(CircleShape)
            .then(if (primary) Modifier.background(c.signal) else Modifier.border(1.dp, c.line, CircleShape))
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 24.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Medium, color = if (primary) Color.White else c.text) }
}

private fun Modifier.widthIn200() = this.then(Modifier.width(200.dp))

@Composable
private fun Centered(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp), content = content)

private fun digits(n: Int) = LocaleDigits.toLocaleDigits(n.toString(), I18n.locale)

/** The height a board may take (Dp.Infinity until measured) and where it reports its own height. */
private class BoardFit(val maxH: Dp, val report: (Int) -> Unit)
private val LocalBoardFit = compositionLocalOf { BoardFit(Dp.Infinity) {} }
@Composable private fun Modifier.gameBoard(): Modifier { val fit = LocalBoardFit.current; return this.onSizeChanged { fit.report(it.height) } }
private fun Dp.atLeast(floor: Dp) = if (this < floor) floor else this
private fun Dp.atMost(cap: Dp) = if (this > cap) cap else this

// ── تنفس (BreathingGuide.jsx): six petals open on the in-breath and close on the out-breath ─

@Composable
private fun Breathing(patterns: List<GamesModel.BreathPattern>, patternId: String, onPattern: (String) -> Unit) {
    val c = DashtanTheme.colors
    val def = patterns.firstOrNull { it.id == patternId } ?: patterns.first()
    var running by remember { mutableStateOf(false) }
    var finished by remember { mutableStateOf(false) }
    val haptic = rememberHaptic()
    var step by remember { mutableIntStateOf(0) }
    val phase = def.phases[step % def.phases.size]
    val roundsDone = minOf(GamesModel.BREATH_ROUNDS, step / def.phases.size)
    LaunchedEffect(running, step, def.id) {
        if (!running) return@LaunchedEffect
        haptic(HapticRule.Game.PHASE)                        // BreathingGuide.jsx: as each phase starts
        delay(phase.ms)
        if (step + 1 >= GamesModel.BREATH_ROUNDS * def.phases.size) { running = false; finished = true }
        step += 1
    }
    // index.css cuts every transition under prefers-reduced-motion: the petals snap open and shut.
    val reduced = reducedMotion()
    val open by animateFloatAsState(
        targetValue = if (!running) 1f else if (phase.key == "in" || phase.key == "hold1") 1.25f else 0.12f,
        animationSpec = tween(if (reduced) 0 else if (running) phase.ms.toInt() else 600), label = "petals",
    )
    Seg(patterns.map { it.id }, def.id, { id -> patterns.first { it.id == id }.label }) { running = false; step = 0; onPattern(it) }
    val label = if (running) phase.label else if (finished) trName("breathingGuide.done.message.named", "breathingGuide.done.message") else tr("breathingGuide.circle.ready")
    // .breathe-circle: 220dp, down to 150dp on a short screen; the petals keep their 62:220 proportion.
    val flower = LocalBoardFit.current.maxH.atMost(220.dp).atLeast(150.dp)
    Centered {
        Canvas(
            Modifier.size(flower).padding(top = 4.dp).gameBoard().semantics { contentDescription = label }
                .then(if (running) Modifier else Modifier.clickable(role = Role.Button) { step = 0; finished = false; running = true }),
        ) {
            val petal = (flower * 62f / 220f).toPx()
            for (k in 0 until 6) {
                val a = Math.toRadians(k * 60.0)
                val d = petal * open
                drawCircle(c.text, radius = petal, center = Offset(center.x + (d * sin(a)).toFloat(), center.y - (d * cos(a)).toFloat()), style = Stroke(1.2.dp.toPx()))
            }
        }
        Text(label, fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.Bold, color = c.text, textAlign = TextAlign.Center)
        Row(Modifier.semantics { contentDescription = I18n.t("breathingGuide.rounds.ariaLabel", mapOf("done" to roundsDone, "total" to GamesModel.BREATH_ROUNDS)) },
            horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            repeat(GamesModel.BREATH_ROUNDS) { r ->
                Box(Modifier.size(22.dp).clip(CircleShape).background(if (r < roundsDone) c.text else Color.Transparent).border(1.dp, c.text, CircleShape))
            }
        }
        if (running) Pill(tr("breathingGuide.actions.stop"), primary = false) { running = false; step = 0 }
    }
}

// ── کشش (YogaFlow.jsx) ───────────────────────────────────────────────────────────────────────

private val POSE_IMAGES = mapOf(
    "child" to R.drawable.pose_child, "catcow" to R.drawable.pose_catcow, "supinetwist" to R.drawable.pose_supinetwist,
    "reclinebound" to R.drawable.pose_reclinebound, "legsupwall" to R.drawable.pose_legsupwall,
)

@Composable
private fun Yoga(poses: List<GamesModel.Pose>) {
    val c = DashtanTheme.colors
    var i by remember { mutableIntStateOf(0) }
    val pose = poses[i]
    var remaining by remember(i) { mutableIntStateOf(pose.holdSec) }
    var timerRunning by remember(i) { mutableStateOf(false) }
    LaunchedEffect(timerRunning, remaining) {
        if (!timerRunning) return@LaunchedEffect
        delay(1000)
        if (remaining <= 1) { remaining = 0; timerRunning = false } else remaining -= 1
    }
    // YogaFlow.jsx goPrev/goNext: false past the first or the last pose, so the swipe eases back. A swipe never
    // restarts a finished walkthrough; «شروع دوباره» stays a tap.
    fun go(k: Int): Boolean { if (k !in poses.indices) return false; i = k; return true }
    Centered {
      // .yoga-swipe: the dots, the count and the pose; «قبلی» and «بعدی» stay.
      Column(Modifier.fillMaxWidth().swipeArea(onPrev = { go(i - 1) }, onNext = { go(i + 1) }),
          horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            poses.indices.forEach { k -> Box(Modifier.size(if (k == i) 10.dp else 8.dp).clip(CircleShape).background(if (k <= i) c.text else c.line)) }
        }
        Text(I18n.t("yogaFlow.progress.label", mapOf("current" to digits(i + 1), "total" to digits(poses.size))), fontSize = DashtanDimens.fsSm, color = c.textDim)
        Column(Modifier.fillMaxWidth().border(1.dp, c.line, RoundedCornerShape(17.dp)).padding(18.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(10.dp)) {
            POSE_IMAGES[pose.id]?.let { Image(painterResource(it), contentDescription = pose.label, contentScale = ContentScale.Fit, modifier = Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(12.dp))) }
            Text(pose.label, fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text, textAlign = TextAlign.Center)
            Text(pose.cue, fontSize = DashtanDimens.fsSm, color = c.text, textAlign = TextAlign.Center, lineHeight = 22.sp)
            pose.note?.let { Text(it, fontSize = DashtanDimens.fsSm, color = c.signalText, textAlign = TextAlign.Center) }
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                val aria = I18n.t(if (timerRunning) "yogaFlow.timer.stop" else "yogaFlow.timer.start")
                Box(Modifier.size(44.dp).clip(CircleShape).background(c.surface2).semantics { contentDescription = aria }
                    .clickable(role = Role.Button) { if (remaining <= 0) { remaining = pose.holdSec; timerRunning = true } else timerRunning = !timerRunning },
                    contentAlignment = Alignment.Center) { DIcon(if (timerRunning) "pause" else "play", 18.dp, tint = c.text) }
                Text(if (remaining > 0) I18n.t("yogaFlow.hold.remaining", mapOf("value" to digits(remaining))) else tr("yogaFlow.hold.done"),
                    fontSize = DashtanDimens.fsBase, color = c.text)
            }
        }
      }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            if (i > 0) Box(Modifier.width(130.dp)) { PillFull(tr("yogaFlow.nav.previous"), primary = false) { i -= 1 } }
            Box(Modifier.width(130.dp)) {
                if (i < poses.size - 1) PillFull(tr("yogaFlow.nav.next")) { i += 1 } else PillFull(tr("yogaFlow.nav.restart")) { i = 0 }
            }
        }
    }
}

@Composable
private fun PillFull(label: String, primary: Boolean = true, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Box(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(CircleShape)
            .then(if (primary) Modifier.background(c.signal) else Modifier.border(1.dp, c.line, CircleShape))
            .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Medium, color = if (primary) Color.White else c.text) }
}

// ── حس کن (Grounding.jsx): 5-4-3-2-1 ─────────────────────────────────────────────────────────

@Composable
private fun Grounding(steps: List<GamesModel.Step>) {
    val c = DashtanTheme.colors
    val haptic = rememberHaptic()
    var index by remember { mutableIntStateOf(0) }
    Centered {
        if (index >= steps.size) {
            Text(trName("grounding.done.message.named", "grounding.done.message"), fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.Bold, color = c.text, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 40.dp))
            Pill(tr("games.common.restartButton"), primary = false) { index = 0 }
            return@Centered
        }
        val step = steps[index]
        Text(step.prompt, fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.Bold, color = c.text, textAlign = TextAlign.Center, modifier = Modifier.padding(top = 24.dp))
        Text(digits(step.n), fontSize = 96.sp, fontWeight = FontWeight.Black, color = c.signalText)
        val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(18.dp)) {
            // «previous» sits at the inline start and points that way; «next» points forward.
            Arrow(tr("grounding.nav.previous"), pointsStart = true, rtl = rtl, enabled = index > 0) { haptic(HapticRule.Game.PHASE); index -= 1 }
            Text(step.sense, fontSize = DashtanDimens.fsMd, color = c.text, modifier = Modifier.width(120.dp), textAlign = TextAlign.Center)
            Arrow(tr("grounding.nav.next"), pointsStart = false, rtl = rtl, enabled = true) { haptic(HapticRule.Game.PHASE); index += 1 }
        }
    }
}

@Composable
private fun Arrow(label: String, pointsStart: Boolean, rtl: Boolean, enabled: Boolean, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    // chevron_left points left: towards the start in RTL, so it is flipped for «start» in LTR and for «end» in RTL.
    val flip = pointsStart != rtl
    Box(Modifier.size(48.dp).clip(CircleShape).border(1.dp, if (enabled) c.text else c.line, CircleShape)
        .clickable(enabled = enabled, role = Role.Button, onClick = onClick).semantics { contentDescription = label }, contentAlignment = Alignment.Center) {
        Box(Modifier.graphicsLayer { scaleX = if (flip) -1f else 1f }) { DIcon("chevron_left", 22.dp, tint = if (enabled) c.text else c.line) }
    }
}

// ── گوش بده (AmbientPlayer.jsx ListenPlayer) ─────────────────────────────────────────────────

@Composable
private fun Listen(all: List<GamesModel.Track>, state: GamesModel.State, sound: AmbientSound, update: (GamesModel.State) -> Unit) {
    val c = DashtanTheme.colors
    val ordered = GamesModel.orderTracks(all.map { it.id }, state.favorites).map { id -> all.first { it.id == id } }
    var currentId by remember { mutableStateOf(state.lastTrack ?: ordered.first().id) }
    val index = ordered.indexOfFirst { it.id == currentId }.coerceAtLeast(0)
    val current = ordered[index]
    val fav = current.id in state.favorites
    fun select(step: Int) {
        val next = ordered[(index + step + ordered.size) % ordered.size]
        currentId = next.id
        if (sound.playing) sound.play(next.id)
        update(state.copy(lastTrack = next.id))
    }
    Centered {
        Row(Modifier.fillMaxWidth().padding(top = 24.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(current.tagline, fontSize = DashtanDimens.fsSm, color = c.textDim)
                Text(current.label, fontSize = DashtanDimens.fsXl, fontWeight = FontWeight.Bold, color = c.text)
            }
            val favLabel = I18n.t(if (fav) "ambientPlayer.favorite.remove" else "ambientPlayer.favorite.add")
            Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button) { update(GamesModel.toggleFavorite(state, current.id)) }
                .semantics { contentDescription = favLabel }, contentAlignment = Alignment.Center) {
                DIcon("heart", 22.dp, tint = if (fav) c.signalText else c.text)
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(24.dp), modifier = Modifier.padding(vertical = 18.dp)) {
            RoundIcon("skip_prev", I18n.t("ambientPlayer.skip.previous"), 52) { select(-1) }
            RoundIcon(if (sound.playing) "pause" else "play", I18n.t(if (sound.playing) "ambientPlayer.toggle.stop" else "ambientPlayer.toggle.play"), 72, filled = true) {
                if (sound.playing) sound.stop() else { sound.setVolume(state.volume); sound.play(current.id); update(state.copy(lastTrack = current.id)) }
            }
            RoundIcon("skip_next", I18n.t("ambientPlayer.skip.next"), 52) { select(1) }
        }
        var vol by remember { androidx.compose.runtime.mutableFloatStateOf(state.volume.toFloat()) }
        Slider(
            value = vol, onValueChange = { vol = it; sound.setVolume(it.toDouble()) }, onValueChangeFinished = { update(state.copy(volume = vol.toDouble())) },
            valueRange = 0f..1f, steps = 19, modifier = Modifier.fillMaxWidth().semantics { contentDescription = I18n.t("ambientPlayer.volume.ariaLabel") },
            colors = SliderDefaults.colors(thumbColor = c.signal, activeTrackColor = c.signal, inactiveTrackColor = c.surface2, activeTickColor = Color.Transparent, inactiveTickColor = Color.Transparent),
        )
    }
}

@Composable
private fun RoundIcon(icon: String, label: String, size: Int, filled: Boolean = false, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Box(Modifier.size(size.dp).clip(CircleShape).background(if (filled) c.signal else c.surface2).clickable(role = Role.Button, onClick = onClick)
        .semantics { contentDescription = label }, contentAlignment = Alignment.Center) {
        DIcon(icon, 22.dp, tint = if (filled) Color.White else c.text)
    }
}

// ── رقابت: dots-and-boxes and tic-tac-toe against Dashtan ────────────────────────────────────

@Composable
private fun Versus(state: GamesModel.State, update: (GamesModel.State) -> Unit) {
    var mode by remember { mutableStateOf("dots") }
    Seg(listOf("dots", "ttt"), mode, { if (it == "dots") I18n.t("versus.mode.dots") else I18n.t("versus.mode.ttt") }) { mode = it }
    if (mode == "dots") Dots(state.dots) { update(state.copy(dots = state.dots.counted(it))) }
    else TicTacToe(state, update)
}

@Composable
private fun Dots(stats: GamesModel.Record, onResult: (String) -> Unit) {
    val c = DashtanTheme.colors
    val haptic = rememberHaptic()
    var game by remember { mutableStateOf(BreastCheckTwinAndImporters.DotsGameState()) }
    var reported by remember { mutableStateOf(false) }
    val boxes = (BreastCheckTwinAndImporters.DOTS_ROWS - 1) * (BreastCheckTwinAndImporters.DOTS_COLS - 1)
    val you = game.owners.values.count { it == "you" }
    val dashtan = game.owners.size - you
    val over = game.owners.size == boxes
    LaunchedEffect(game, over) {
        if (over || game.turn != "dashtan") return@LaunchedEffect
        delay(420)
        BreastCheckTwinAndImporters.chooseDotsAiEdge(game.drawn.keys)?.let { game = BreastCheckTwinAndImporters.applyDotsMove(game, it, "dashtan") }
    }
    LaunchedEffect(over) {
        if (over && !reported) { reported = true; onResult(if (you > dashtan) "win" else if (you < dashtan) "loss" else "draw") }
    }
    val status = when {
        over && you > dashtan -> trName("dotsGame.status.win.named", "dotsGame.status.win"); over && you < dashtan -> tr("dotsGame.status.loss"); over -> tr("dotsGame.status.draw")
        game.turn == "you" -> trName("dotsGame.status.yourTurn.named", "dotsGame.status.yourTurn"); else -> tr("dotsGame.status.dashtanTurn")
    }
    Centered {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text("${com.dashtan.nativeapp.i18n.NameCopy.shortName(LocalProfileName.current).ifEmpty { tr("dotsGame.score.you") }}  ${digits(you)}", fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
                Text("${tr("dotsGame.score.dashtan")}  ${digits(dashtan)}", fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.signalText)
            }
            Text(status, fontSize = DashtanDimens.fsSm, color = c.textDim)
        }
        DotsBoard(game, enabled = !over && game.turn == "you") { edge ->
            val before = game.owners.size
            game = BreastCheckTwinAndImporters.applyDotsMove(game, edge, "you")
            haptic(if (game.owners.size > before) HapticRule.Game.BOX else HapticRule.Game.MOVE)
        }
        if (over) Pill(tr("dotsGame.actions.playAgain")) { reported = false; game = BreastCheckTwinAndImporters.DotsGameState() }
        Text(I18n.t("dotsGame.stats.summary", mapOf("wins" to stats.wins, "losses" to stats.losses, "draws" to stats.draws)), fontSize = DashtanDimens.fsSm, color = c.textDim)
    }
}

/** dotsLogic.js geometry: 8 × 10 dots; a tap picks the nearest free edge. Drawn left-to-right in both directions, as the PWA's SVG is. */
@Composable
private fun DotsBoard(game: BreastCheckTwinAndImporters.DotsGameState, enabled: Boolean, onEdge: (String) -> Unit) {
    val c = DashtanTheme.colors
    val cols = BreastCheckTwinAndImporters.DOTS_COLS; val rows = BreastCheckTwinAndImporters.DOTS_ROWS
    val tag = I18n.t("dotsGame.board.ariaLabel")
    val maxH = LocalBoardFit.current.maxH
    BoxWithConstraints(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        // As wide as the column, narrower when the screen is short (never under 200dp).
        val w = (if (maxH == Dp.Infinity) maxWidth else (maxH * ((cols - 1).toFloat() / (rows - 1))).atLeast(200.dp)).atMost(maxWidth)
        val h = w * ((rows - 1).toFloat() / (cols - 1)) + 0.dp
        // Absolute top-left: the canvas is never mirrored, so neither are the line nodes over it (RTL included).
        Box(Modifier.width(w).height(h), contentAlignment = androidx.compose.ui.AbsoluteAlignment.TopLeft) {
            Canvas(
                Modifier.fillMaxSize().gameBoard().semantics { contentDescription = tag }.pointerInput(enabled, game) {
                    detectTapGestures { p ->
                        if (!enabled) return@detectTapGestures
                        val pad = 10.dp.toPx(); val gap = (size.width - 2 * pad) / (cols - 1)
                        val x = (p.x - pad) / gap; val y = (p.y - pad) / gap
                        var best: String? = null; var bestD = Float.MAX_VALUE
                        for (r in 0 until rows) for (col in 0 until cols - 1) {
                            val d = abs(y - r) + abs(x - (col + 0.5f)); val e = "h-$r-$col"
                            if (d < bestD && e !in game.drawn) { bestD = d; best = e }
                        }
                        for (r in 0 until rows - 1) for (col in 0 until cols) {
                            val d = abs(x - col) + abs(y - (r + 0.5f)); val e = "v-$r-$col"
                            if (d < bestD && e !in game.drawn) { bestD = d; best = e }
                        }
                        if (best != null && bestD < 0.6f) onEdge(best)
                    }
                },
            ) {
                val pad = 10.dp.toPx(); val gap = (size.width - 2 * pad) / (cols - 1)
                fun pt(r: Int, col: Int) = Offset(pad + col * gap, pad + r * gap)
                game.owners.forEach { (k, owner) ->
                    val (r, col) = k.split("-").map(String::toInt)
                    drawRect(if (owner == "you") c.surface2 else c.signalSoft, pt(r, col), androidx.compose.ui.geometry.Size(gap, gap))
                }
                game.drawn.forEach { (e, owner) ->
                    val (kind, rs, cs) = e.split("-"); val r = rs.toInt(); val col = cs.toInt()
                    val a = pt(r, col); val b = if (kind == "h") pt(r, col + 1) else pt(r + 1, col)
                    drawLine(if (owner == "you") c.text else c.signal, a, b, strokeWidth = 3.dp.toPx())
                }
                for (r in 0 until rows) for (col in 0 until cols) drawCircle(c.text, 5.dp.toPx(), pt(r, col))
            }
            // DotsGame.jsx: every free line is a button named «کشیدن خط» (2026-11-24; before, the board was one canvas
            // and a screen-reader user could not pick a line). Semantics only, laid over the middle of each free
            // line: no touch handling, so taps still reach the canvas above. Only on her turn, so a screen reader
            // is never offered a line it cannot draw.
            if (enabled) {
                val lineLabel = tr("dotsGame.line.ariaLabel")
                val pad = 10.dp; val gap = (w - pad * 2) / (cols - 1)
                val long = gap * 0.5f; val thick = gap * 0.4f
                for (r in 0 until rows) for (col in 0 until cols - 1) {
                    val e = "h-$r-$col"
                    if (e !in game.drawn) DotsLineNode(lineLabel, pad + gap * (col + 0.5f) - long / 2, pad + gap * r - thick / 2, long, thick) { onEdge(e) }
                }
                for (r in 0 until rows - 1) for (col in 0 until cols) {
                    val e = "v-$r-$col"
                    if (e !in game.drawn) DotsLineNode(lineLabel, pad + gap * col - thick / 2, pad + gap * (r + 0.5f) - long / 2, thick, long) { onEdge(e) }
                }
            }
        }
    }
}

/** One free line as a screen reader sees it: a named button activated by the reader's double-tap. */
@Composable
private fun DotsLineNode(label: String, x: Dp, y: Dp, w: Dp, h: Dp, onPick: () -> Unit) {
    Box(Modifier.absoluteOffset(x, y).size(w, h).semantics {
        contentDescription = label; role = Role.Button
        onClick(label) { onPick(); true }
    })
}

@Composable
private fun TicTacToe(state: GamesModel.State, update: (GamesModel.State) -> Unit) {
    val c = DashtanTheme.colors
    val haptic = rememberHaptic()
    val board = remember { mutableStateListOf<String?>(*arrayOfNulls(9)) }
    var turn by remember { mutableStateOf("X") }
    var locked by remember { mutableStateOf(false) }
    val winner = GamesModel.winnerOf(board)
    LaunchedEffect(turn) {
        if (turn != "O") return@LaunchedEffect
        delay(350) // so Dashtan's move doesn't feel instant
        val move = GamesModel.bestMove(board.toList(), state.tttDifficulty)
        if (move >= 0) board[move] = "O"
        val w = GamesModel.winnerOf(board)
        if (w != null) { haptic(if (w == "draw") HapticRule.Game.DRAW else HapticRule.Game.WIN); update(state.copy(ttt = state.ttt.counted(GamesModel.tttResult(w)))) } else { turn = "X"; locked = false }
    }
    Seg(listOf("normal", "hard"), state.tttDifficulty, { if (it == "normal") I18n.t("ticTacToe.difficulty.normal") else I18n.t("ticTacToe.difficulty.hard") }) {
        update(state.copy(tttDifficulty = it))
    }
    Centered {
        // Square board, 264dp or less so it fits; never below three 44dp cells and two 8dp gaps.
        val tttW = LocalBoardFit.current.maxH.atMost(264.dp).atLeast(148.dp)
        Column(Modifier.width(tttW).gameBoard().semantics { contentDescription = I18n.t("ticTacToe.board.ariaLabel") }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            for (r in 0 until 3) Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                for (col in 0 until 3) {
                    val i = r * 3 + col
                    val v = board[i]
                    val aria = I18n.t(when (v) { "X" -> "ticTacToe.cell.mine"; "O" -> "ticTacToe.cell.opponent"; else -> "ticTacToe.cell.empty" })
                    Box(
                        Modifier.weight(1f).aspectRatio(1f).clip(RoundedCornerShape(DashtanDimens.rSm)).background(c.surface2).border(1.dp, c.line, RoundedCornerShape(DashtanDimens.rSm))
                            .semantics { contentDescription = aria }
                            .clickable(enabled = v == null && winner == null && !locked && turn == "X", role = Role.Button) {
                                haptic(HapticRule.Game.TAP)
                                board[i] = "X"
                                val w = GamesModel.winnerOf(board)
                                if (w != null) { locked = true; haptic(if (w == "draw") HapticRule.Game.DRAW else HapticRule.Game.WIN); update(state.copy(ttt = state.ttt.counted(GamesModel.tttResult(w)))) } else { locked = true; turn = "O" }
                            },
                        contentAlignment = Alignment.Center,
                    ) { v?.let { Text(it, fontSize = DashtanDimens.fsXl, fontWeight = FontWeight.Bold, color = if (it == "X") c.text else c.signalText) } }
                }
            }
        }
        Text(when (winner) {
            "X" -> trName("ticTacToe.status.win.named", "ticTacToe.status.win"); "O" -> tr("ticTacToe.status.loss"); "draw" -> tr("ticTacToe.status.draw")
            else -> if (turn == "X") trName("ticTacToe.status.yourTurn.named", "ticTacToe.status.yourTurn") else tr("ticTacToe.status.opponentTurn")
        }, fontSize = DashtanDimens.fsBase, color = c.text)
        Text(I18n.t("ticTacToe.stats.summary", mapOf("wins" to state.ttt.wins, "losses" to state.ttt.losses, "draws" to state.ttt.draws)), fontSize = DashtanDimens.fsSm, color = c.textDim)
        if (winner != null) Pill(tr("ticTacToe.actions.playAgain"), primary = false) { haptic(HapticRule.Game.RESET); for (k in 0 until 9) board[k] = null; turn = "X"; locked = false }
    }
}

// ── به خاطر بسپار (SimonGame.jsx) ────────────────────────────────────────────────────────────

@Composable
private fun Simon(best: Int, onBest: (Int) -> Unit) {
    val c = DashtanTheme.colors
    val haptic = rememberHaptic()
    val seq = remember { mutableStateListOf<Int>() }
    var step by remember { mutableIntStateOf(0) }
    var phase by remember { mutableStateOf("idle") } // idle | show | pause | input | over
    var lit by remember { mutableStateOf<Int?>(null) }
    var flash by remember { mutableIntStateOf(0) }
    LaunchedEffect(phase, seq.size) {
        when (phase) {
            "show" -> {
                for (p in seq.toList()) { delay(560); lit = p; PadTone.play(p); delay(340); lit = null }
                delay(220); step = 0; phase = "input"
            }
            "pause" -> { delay(650); seq.add((0..3).random()); phase = "show" }
        }
    }
    LaunchedEffect(flash) { if (flash > 0) { delay(220); lit = null } }
    val score = when (phase) { "idle" -> 0; "pause" -> seq.size; else -> maxOf(seq.size - 1, 0) }
    Centered {
        Text(when (phase) {
            "idle" -> tr("simonGame.status.idle"); "show" -> tr("simonGame.status.show"); "pause" -> tr("simonGame.status.pause")
            "input" -> I18n.t("simonGame.status.inputTurn", mapOf("value" to digits(seq.size)))
            else -> trName("simonGame.status.overResult.named", "simonGame.status.overResult", "value" to digits(score))
        }, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.textDim, textAlign = TextAlign.Center)
        val colors = listOf(c.signal, SimonBlue, Almond, SimonGrey)
        val padSize = ((LocalBoardFit.current.maxH - 12.dp) / 2).atMost(131.dp).atLeast(72.dp)
        Column(Modifier.padding(top = 28.dp).gameBoard().semantics { contentDescription = I18n.t("simonGame.pads.ariaLabel") }, verticalArrangement = Arrangement.spacedBy(12.dp)) {
            for (r in 0 until 2) Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                for (col in 0 until 2) {
                    val p = r * 2 + col
                    val label = I18n.t("simonGame.pad.ariaLabel", mapOf("value" to digits(p + 1)))
                    Box(Modifier.size(padSize).graphicsLayer { val s = if (lit == p) 1.06f else 1f; scaleX = s; scaleY = s }
                        .clip(RoundedCornerShape(10.dp)).background(if (lit == p) colors[p] else colors[p].copy(alpha = 0.78f))
                        .semantics { contentDescription = label }
                        .clickable(enabled = phase == "input", role = Role.Button) {
                            PadTone.play(p); lit = p; flash += 1; haptic(HapticRule.Game.TAP)
                            if (p != seq[step]) { phase = "over"; return@clickable }
                            if (step + 1 == seq.size) { if (seq.size > best) onBest(seq.size); phase = "pause" } else step += 1
                        })
                }
            }
        }
        Text(digits(score), fontSize = 48.sp, fontWeight = FontWeight.Black, color = c.text)
        Text(tr("simonGame.score.label"), fontSize = DashtanDimens.fsSm, color = c.textDim)
        if (phase == "idle" || phase == "over") Pill(tr(if (phase == "over") "games.common.restartButton" else "games.common.startButton")) {
            seq.clear(); seq.add((0..3).random()); step = 0; phase = "show"
        }
        if (best > 0) Text("★ " + I18n.t("games.common.recordLabel", mapOf("value" to digits(best))), fontSize = DashtanDimens.fsSm, color = c.textDim)
    }
}

// ── کارت‌ها (MemoryMatch.jsx): 12 pairs ──────────────────────────────────────────────────────

@Composable
private fun Memory(best: Int?, onBest: (Int) -> Unit) {
    val haptic = rememberHaptic()
    val c = DashtanTheme.colors
    var deck by remember { mutableStateOf(GamesModel.memoryDeck()) }
    val up = remember { mutableStateListOf<Int>() }
    val matched = remember { mutableStateListOf<String>() }
    var moves by remember { mutableIntStateOf(0) }
    var reported by remember { mutableStateOf(false) }
    val won = matched.size == GamesModel.MEMORY_PAIRS
    LaunchedEffect(up.toList()) {
        if (up.size != 2) return@LaunchedEffect
        val (a, b) = up.toList()
        if (deck[a] == deck[b]) { haptic(HapticRule.Game.MATCH); delay(350); matched.add(deck[a]) } else delay(800)
        up.clear()
    }
    LaunchedEffect(won) { if (won && !reported) { reported = true; if (GamesModel.isNewMemoryBest(best, moves)) onBest(moves) } }
    Centered {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(I18n.t("memoryMatch.status.moves", mapOf("value" to digits(moves))), fontSize = DashtanDimens.fsSm, color = c.text,
                modifier = Modifier.clip(CircleShape).background(c.surface2).padding(horizontal = 12.dp, vertical = 6.dp))
            best?.let { Text("★ " + I18n.t("memoryMatch.status.record", mapOf("value" to digits(it))).trim(), fontSize = DashtanDimens.fsSm, color = c.text,
                modifier = Modifier.clip(CircleShape).background(c.surface2).padding(horizontal = 12.dp, vertical = 6.dp)) }
        }
        // 6 rows of 0.8-wide cards with 8dp gaps: width = (H - 40) * 3.2 / 6 + 24, never under 200dp.
        val memMaxH = LocalBoardFit.current.maxH
        val memW = if (memMaxH == Dp.Infinity) Dp.Infinity else ((memMaxH - 40.dp) * (3.2f / 6f) + 24.dp).atLeast(200.dp)
        Column(Modifier.widthIn(max = memW).gameBoard().semantics { contentDescription = I18n.t("memoryMatch.grid.ariaLabel") }, verticalArrangement = Arrangement.spacedBy(8.dp)) {
            deck.indices.chunked(4).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { i ->
                        val id = deck[i]
                        val isMatched = id in matched
                        val isUp = i in up || isMatched
                        val aria = I18n.t(if (isUp) "memoryMatch.card.faceUp" else "memoryMatch.card.faceDown")
                        Box(Modifier.weight(1f).aspectRatio(0.8f).clip(RoundedCornerShape(10.dp))
                            .background(if (isMatched) (if (c.isDark) c.text else Color(0xFF141414)) else if (isUp) c.surface else c.surface2)
                            .border(1.dp, c.line, RoundedCornerShape(10.dp)).semantics { contentDescription = aria }
                            .clickable(role = Role.Button) {
                                if (up.size == 2 || i in up || isMatched) return@clickable
                                up.add(i); haptic(HapticRule.Game.MOVE); if (up.size == 2) moves += 1
                            }, contentAlignment = Alignment.Center) {
                            if (isUp) DIcon(id, 24.dp, tint = if (isMatched) c.bg else c.text)
                        }
                    }
                }
            }
        }
        if (won) {
            Text("🎉 " + trName("memoryMatch.win.message.named", "memoryMatch.win.message", "value" to digits(moves)), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.SemiBold, color = c.text)
            Pill(tr("games.common.restartButton")) { deck = GamesModel.memoryDeck(); up.clear(); matched.clear(); moves = 0; reported = false }
        }
    }
}

// ── مراقبت (CarePage.jsx) ────────────────────────────────────────────────────────────────────

@Composable
private fun Care(orgs: List<GamesModel.Org>) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    fun open(url: String) = runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(tr("careOrgs.intro.text"), fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.sp)
        orgs.forEach { org ->
            Row(Modifier.fillMaxWidth().border(1.dp, c.text, RoundedCornerShape(10.dp)).padding(horizontal = 14.dp, vertical = 12.dp), horizontalArrangement = Arrangement.spacedBy(14.dp)) {
                Box(Modifier.size(52.dp).border(1.dp, c.text, CircleShape), contentAlignment = Alignment.Center) {
                    DIcon(GamesModel.CARE_ICONS[org.group] ?: "heart", 24.dp, tint = c.text)
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Column {
                        Text(org.name, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
                        Text(org.about, fontSize = DashtanDimens.fs2xs, color = c.textDim)
                    }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Box(Modifier.heightIn(min = 44.dp).clip(CircleShape).background(if (c.isDark) Color.White else Color(0xFF141414))
                            .clickable(role = Role.Button) { open(org.donate) }.padding(horizontal = 18.dp), contentAlignment = Alignment.Center) {
                            Text(tr("careOrgs.actions.donate"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.SemiBold, color = if (c.isDark) Color(0xFF141414) else Color.White)
                        }
                        Spacer(Modifier.weight(1f))
                        if (org.instagram != null && org.handle != null) {
                            Row(Modifier.heightIn(min = 44.dp).clickable(role = Role.Button) { open(org.instagram) }, verticalAlignment = Alignment.CenterVertically) {
                                DIcon("arrow_out", 14.dp, tint = c.text); Spacer(Modifier.width(4.dp))
                                Text("@${org.handle}", fontSize = DashtanDimens.fsXs, color = c.text)
                            }
                        }
                    }
                }
            }
        }
    }
}
