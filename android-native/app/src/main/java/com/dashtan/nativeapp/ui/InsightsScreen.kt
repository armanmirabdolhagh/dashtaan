package com.dashtan.nativeapp.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.InsightsModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/** Where a note's button leads; the screen itself never decides navigation. */
data class InsightsActions(
    val onDismissNote: (String) -> Unit,
    val onOpenTab: (String) -> Unit,
    val onOpenAnalysis: () -> Unit,
    /** Deletes a year's days and returns how many went; null under decoy, so the trashcan is absent there. */
    val onDeleteYear: ((Int) -> Int)? = null,
    /** Shows an already-translated line in the snackbar. */
    val onPing: (String) -> Unit = {},
    /** «سؤال داری؟»: opens the wiki page with the caret in its search box. Null while the wiki tab is on, and under decoy. */
    val onOpenWikiSearch: (() -> Unit)? = null,
)

/**
 * The Insights tab, painted to the PWA's frames (src/tabs/Insights.jsx + index.css .insights-page).
 * Every word and every which-card-when decision comes from [InsightsModel], whose golden test
 * replays the rendered PWA; this file only lays it out.
 */
@Composable
fun InsightsScreen(request: InsightsModel.Request, actions: InsightsActions) {
    var historyExpanded by remember { mutableStateOf(false) }
    val empty = remember(request.a) { InsightsModel.empty(request.a) }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter)) {
        if (empty != null) {
            EmptyCard(empty) { actions.onOpenTab("calendar") }
        } else {
            val page = remember(request, historyExpanded) { InsightsModel.build(request.copy(historyExpanded = historyExpanded)) }
            InsightsPage(page, request, actions) { historyExpanded = !historyExpanded }
        }
        Spacer(Modifier.height(NavClearance))
    }
}

@Composable
private fun InsightsPage(page: InsightsModel.Page, request: InsightsModel.Request, actions: InsightsActions, onToggleHistory: () -> Unit) {
    val c = DashtanTheme.colors
    Text(
        page.title, modifier = Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 30.dp).semantics { heading() },
        textAlign = TextAlign.Center, fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text,
    )
    // The one way into the wiki for a woman who never turns the tab on (Insights.jsx, 2026-11-01).
    InsightsWikiEntry(actions.onOpenWikiSearch)
    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), horizontalArrangement = Arrangement.spacedBy(9.dp)) {
        page.chips.forEach { (value, label) -> HeroChip(value, label, Modifier.weight(1f)) }
    }
    PhaseCard(page, actions.onOpenTab)
    Text(page.summaryTitle, modifier = Modifier.padding(top = 27.dp, bottom = 29.dp).semantics { heading() },
        fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text)
    Tiles(page.tiles)
    FullAnalysisButton(page.fullAnalysis, actions.onOpenAnalysis)
    page.notes.forEach { NoteCard(it, actions) }
    HistoryCard(page, request, onToggleHistory)
    YearReports(request, actions)
    Disclaimer(page)
}

// ── Hero chips and the phase card (.cycle-chip, .cycle-card) ─────────────────────────────────

@Composable
private fun HeroChip(value: String, label: String, modifier: Modifier) {
    val c = DashtanTheme.colors
    Column(
        modifier.heightIn(min = 53.dp).clip(RoundedCornerShape(17.dp)).background(c.surface2)
            .border(1.dp, if (c.isDark) c.signalLine else c.line, RoundedCornerShape(17.dp)).padding(vertical = 6.dp, horizontal = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Text(value, fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.SemiBold, color = c.text, lineHeight = 24.sp)
        Text(label, fontSize = DashtanDimens.fsXs, color = c.text.copy(alpha = 0.7f), lineHeight = 14.sp)
    }
}

@Composable
private fun PhaseCard(page: InsightsModel.Page, onOpenTab: (String) -> Unit) {
    val c = DashtanTheme.colors
    var explainerOpen by remember { mutableStateOf(false) }
    var phaseOpen by remember(page.phaseId) { mutableStateOf(false) }
    val catalog = AppContent.catalog(LocalContext.current)
    val usualLine = remember(page) { InsightsModel.usualSymptomsLine(page, catalog) }
    Column(Modifier.fillMaxWidth().border(1.dp, c.line, RoundedCornerShape(17.dp)).padding(start = 20.dp, end = 20.dp, top = 17.dp, bottom = 28.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            page.phaseChip?.let {
                Text(it, fontSize = DashtanDimens.fsSm, color = c.text,
                    modifier = Modifier.border(1.dp, c.lineStrong, CircleShape).padding(horizontal = 13.dp, vertical = 6.dp)) // .phase-chip 12/5 + border
                if (page.phaseExplanation != null) PhaseInfoButton { phaseOpen = !phaseOpen }
            }
            Spacer(Modifier.weight(1f))
            ConfidenceBadge(page, onClick = { explainerOpen = !explainerOpen })
        }
        // PhaseChip's «؟» tooltip (.phase-tooltip): the phase explanation, and under the PMS one her
        // own usual premenstrual symptoms (2026-11-24). Inline here rather than a floating overlay.
        if (phaseOpen && page.phaseExplanation != null) {
            Column(
                Modifier.padding(top = 12.dp).fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(c.surface)
                    .border(1.dp, c.lineStrong, RoundedCornerShape(12.dp)).padding(horizontal = 16.dp, vertical = 14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(page.phaseExplanation, fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.sp)
                usualLine?.let { Text(it, fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.sp) }
            }
        }
        if (explainerOpen) {
            Column(Modifier.padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                page.confidenceExplainer.forEach { Text(it, fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 20.sp) }
                // «ثبت پریودهای قبلی» (.conf-past-periods): opens the Calendar to log what she remembers.
                page.confidencePastPeriods?.let { pp ->
                    Text(pp.hint, fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 20.sp, modifier = Modifier.padding(top = 4.dp))
                    PwaButton(pp.action, null, BtnKind.Ghost, small = true) { onOpenTab(pp.opensTab) }
                }
            }
        }
        PhaseTrack(page.track)
        Legend(page)
    }
}

/** .phase-info-btn: a 20px «؟» disc with a 44px hit area. */
@Composable
private fun PhaseInfoButton(onClick: () -> Unit) {
    val c = DashtanTheme.colors
    val q = if (isRtlLocale(I18n.locale)) "؟" else "?"
    val label = tr("phaseChip.info.ariaLabel")
    Box(
        Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClickLabel = label, onClick = onClick)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center,
    ) {
        Box(Modifier.size(20.dp).clip(CircleShape).background(c.surface2).border(1.dp, c.lineStrong, CircleShape), contentAlignment = Alignment.Center) {
            Text(q, fontSize = DashtanDimens.fsXs, color = c.textDim, lineHeight = 12.sp)
        }
    }
}

@Composable
private fun ConfidenceBadge(page: InsightsModel.Page, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    // .conf-high / .conf-mid / .conf-low: violet when high, PMS blue when middling, dim when low.
    val (tint, border, fill) = when (page.confidenceTier) {
        "high" -> Triple(c.fertileLine, c.fertileLine, c.fertileSoft)
        "mid" -> Triple(c.pms, c.pms, c.pmsSoft)
        else -> Triple(c.textDim, c.line, c.surface2)
    }
    val q = if (isRtlLocale(com.dashtan.nativeapp.i18n.I18n.locale)) "؟" else "?"
    Row(
        Modifier.heightIn(min = 44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClick),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Row(
            Modifier.clip(CircleShape).background(fill).border(1.dp, border, CircleShape).padding(horizontal = 10.dp, vertical = 4.dp), // .conf-badge 9/3 + border
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Text(page.confidence, fontSize = DashtanDimens.fsXs, fontWeight = FontWeight.Medium, color = tint)
            Text(q, fontSize = DashtanDimens.fsXs, fontWeight = FontWeight.Medium, color = tint)
        }
    }
}

/** The segmented cycle bar with today's caret. Percentages run from the start edge (right in RTL). */
@Composable
private fun PhaseTrack(t: InsightsModel.PhaseTrack) {
    val c = DashtanTheme.colors
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    BoxWithConstraints(Modifier.fillMaxWidth().padding(top = 26.dp)) {
        val w = maxWidth
        fun startOffset(pct: Double): Dp = w * (pct / 100).toFloat()
        Column {
            // The caret: a numbered disc on a line, standing over today.
            Box(Modifier.fillMaxWidth().height(52.dp)) {
                Column(
                    Modifier.offset(x = startOffset(t.todayPct) - 18.dp).width(36.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                ) {
                    Box(Modifier.size(32.dp).clip(CircleShape).background(c.text), contentAlignment = Alignment.Center) {
                        Text(t.todayLabel, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Bold, color = c.bg)
                    }
                    Box(Modifier.width(2.dp).height(20.dp).background(c.text))
                }
            }
            Canvas(Modifier.fillMaxWidth().height(16.dp)) {
                fun x(pct: Double) = (size.width * pct / 100).toFloat().let { if (rtl) size.width - it else it }
                fun seg(startPct: Double, widthPct: Double, color: Color, dashed: Boolean = false) {
                    if (widthPct <= 0) return
                    val a = x(startPct); val b = x(startPct + widthPct)
                    val left = minOf(a, b)
                    drawSegment(Offset(left, 0f), Size(kotlin.math.abs(b - a), size.height), color, dashed)
                }
                drawRoundRect(c.surface2, cornerRadius = CornerRadius(size.height / 2))
                seg(0.0, t.periodW, c.signal)
                seg(t.fertileStart, t.fertileW, c.fertileLine)
                seg(t.fertileOpenStart, t.fertileOpenW, c.fertileLine, dashed = true)
                seg(t.pmsStart, t.pmsW, c.pms)
            }
            Box(Modifier.fillMaxWidth().height(25.dp).padding(top = 10.dp)) {
                t.ticks.forEach { (pct, label) ->
                    Text(label, fontSize = 12.sp, fontWeight = FontWeight.SemiBold, color = c.text,
                        modifier = Modifier.offset(x = startOffset(pct).coerceAtMost(w - 16.dp)))
                }
            }
        }
    }
}

private fun DrawScope.drawSegment(topLeft: Offset, size: Size, color: Color, dashed: Boolean) {
    val r = CornerRadius(size.height / 2)
    if (!dashed) { drawRoundRect(color, topLeft, size, r); return }
    drawRoundRect(color, topLeft, size, r, style = Stroke(1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(6f, 5f))))
}

@Composable
private fun Legend(page: InsightsModel.Page) {
    val c = DashtanTheme.colors
    val marks = mapOf(
        I18n.t("insights.legend.fertile") to (c.fertileLine to true),
        I18n.t("insights.legend.fertileOpen") to (c.fertileLine to false),
        I18n.t("calendar.legend.pms") to (c.pms to true),
        I18n.t("insights.legend.today") to (c.text to false),
        I18n.t("insights.legend.period") to (c.signal to true),
    )
    @OptIn(ExperimentalLayoutApi::class)
    FlowRow(Modifier.fillMaxWidth().padding(top = 27.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalArrangement = Arrangement.spacedBy(10.dp)) {
        page.legend.forEach { label ->
            val (color, filled) = marks[label] ?: (c.text to false)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Canvas(Modifier.size(16.dp)) {
                    if (filled) drawCircle(color) else drawCircle(color, radius = size.minDimension / 2 - 1.dp.toPx(), style = Stroke(1.5.dp.toPx()))
                }
                Text(label, fontSize = DashtanDimens.fsSm, color = c.text)
            }
        }
    }
}

// ── Summary tiles and the analysis CTA (.cycle-tile, .full-analysis-btn) ─────────────────────

// L6 (2026-12-26): Insights.jsx's tiles draw IcoBleeding (--signal), IcoPms (--pms-color), IcoOvulation (--ovulation, the
// same violet as --fertile-line in both themes) and IcoBolt (--pms-color), at 22px. Same as iOS's L5.
private val TILE_ICONS = listOf("bleeding", "pms", "ovulation", "bolt")

@Composable
private fun Tiles(tiles: List<Pair<String, String>>) {
    Column(Modifier.padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        tiles.chunked(2).forEachIndexed { row, pair ->
            Row(horizontalArrangement = Arrangement.spacedBy(9.dp)) {
                pair.forEachIndexed { i, (label, value) -> Tile(TILE_ICONS[row * 2 + i], label, value, Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun Tile(icon: String, label: String, value: String, modifier: Modifier) {
    val c = DashtanTheme.colors
    Column(
        modifier.heightIn(min = 104.dp).clip(RoundedCornerShape(17.dp)).background(c.surface2).padding(vertical = 16.dp, horizontal = 10.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(bottom = 8.dp)) {
            DIcon(icon, 22.dp, tint = when (icon) { "bleeding" -> c.signal; "ovulation" -> c.fertileLine; else -> c.pms })
            Text(label, fontSize = DashtanDimens.fsXs, color = c.text, lineHeight = 14.sp)
        }
        Text(value, fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.SemiBold, color = c.text, lineHeight = 24.sp, textAlign = TextAlign.Center)
    }
}

@Composable
private fun FullAnalysisButton(label: String, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Row(
        Modifier.fillMaxWidth().padding(bottom = 28.dp).heightIn(min = 53.dp).clip(RoundedCornerShape(17.dp))
            .background(c.signal).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 24.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(label, modifier = Modifier.weight(1f), style = cssButtonLine(DashtanDimens.fsMd), fontWeight = FontWeight.Bold, color = Color.White)
        // The chevron points forward in the reading direction: left in RTL, right in LTR.
        val ltr = LocalLayoutDirection.current == LayoutDirection.Ltr
        Box(Modifier.graphicsLayer { scaleX = if (ltr) -1f else 1f }) { DIcon("chevron_left", 20.dp, tint = Color.White) }
    }
}

// ── Note cards ───────────────────────────────────────────────────────────────────────────────

@Composable
private fun InsightCard(content: @Composable () -> Unit) {
    val c = DashtanTheme.colors
    Column(
        Modifier.fillMaxWidth().padding(bottom = 16.dp).border(1.dp, c.line, RoundedCornerShape(DashtanDimens.rCard)).padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) { content() }
}

@Composable
private fun NoteCard(note: InsightsModel.Note, actions: InsightsActions) {
    val c = DashtanTheme.colors
    InsightCard {
        // L3 (2026-12-06): every note's title is an `.eyebrow` with IcoBell (Insights.jsx), its body a dim `.note` at 1.9;
        // the eyebrow's 16dp margin is the card's 10 + 6.
        IconEyebrow("bell", note.title, Modifier.padding(bottom = 6.dp))
        note.pbacTotal?.let { PbacBar(it) }
        note.lines.forEach { Text(it, fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.8.sp) }
        note.items.forEach { Text("• $it", fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 22.8.sp) }
        if (note.buttons.isNotEmpty()) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                note.buttons.forEach { b ->
                    NoteButton(b.label, primary = b.kind != InsightsModel.ActionKind.DISMISS) {
                        when (b.kind) {
                            InsightsModel.ActionKind.DISMISS -> actions.onDismissNote(note.id)
                            InsightsModel.ActionKind.SCREENING -> actions.onOpenTab("screening")
                            // No native doctor report yet: the nearest real place is Data (export).
                            InsightsModel.ActionKind.DOCTOR -> actions.onOpenTab("data")
                            InsightsModel.ActionKind.SETTINGS -> actions.onOpenTab("settings")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun NoteButton(label: String, primary: Boolean, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Box(
        Modifier.heightIn(min = 44.dp).clip(CircleShape)
            .then(if (primary) Modifier.background(c.cta) else Modifier.border(1.dp, c.lineStrong, CircleShape))
            .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = if (primary) c.ctaText else c.text) }
}

/** PBAC score on a 0–200 bar with the 100 line (Higham's threshold) marked. */
@Composable
private fun PbacBar(total: Int) {
    val c = DashtanTheme.colors
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    Canvas(Modifier.fillMaxWidth().height(10.dp).semantics { contentDescription = "PBAC $total" }) {
        fun x(v: Float) = (size.width * (v / PBAC_SCALE_MAX).coerceIn(0f, 1f)).let { if (rtl) size.width - it else it }
        val r = CornerRadius(size.height / 2)
        drawRoundRect(c.surface2, cornerRadius = r)
        val end = x(total.toFloat()); val start = x(0f)
        drawRoundRect(if (total >= PBAC_THRESHOLD) c.signal else c.pms, Offset(minOf(start, end), 0f), Size(kotlin.math.abs(end - start), size.height), r)
        val t = x(PBAC_THRESHOLD.toFloat())
        drawLine(c.text, Offset(t, -2f), Offset(t, size.height + 2f), strokeWidth = 2.dp.toPx())
    }
}

private const val PBAC_THRESHOLD = 100
private const val PBAC_SCALE_MAX = 200f

// ── Cycle history (.hist-card) ───────────────────────────────────────────────────────────────

@Composable
private fun HistoryCard(page: InsightsModel.Page, request: InsightsModel.Request, onToggle: () -> Unit) {
    val c = DashtanTheme.colors
    var open by remember { mutableStateOf<String?>(null) }
    InsightCard {
        Text(page.historyTitle, modifier = Modifier.semantics { heading() }, fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text)
        // L7 (2026-12-26): the rows and their hairlines sit in their own Column, so the card's 10dp spacing does not land
        // on both sides of every hairline (it made each row ~97dp; the PWA's is 82: `.hist-row{padding:17px 0 18px}`,
        // a 22px header line, 7 above the stats, an 18px stats line). The first row starts 6dp higher, so title to
        // first date is the PWA's 4 + 17.
        Column {
            page.history.forEachIndexed { i, row ->
                if (i > 0) Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
                HistoryRowView(row, request, open == row.start, top = if (i == 0) 11.dp else 17.dp) { open = if (open == row.start) null else row.start }
            }
        }
        page.historyToggle?.let { NoteButton(it, primary = false, onClick = onToggle) }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun HistoryRowView(row: InsightsModel.HistoryRow, request: InsightsModel.Request, isOpen: Boolean, top: Dp, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Column(Modifier.fillMaxWidth().clickable(role = Role.Button, onClick = onClick).padding(top = top, bottom = 18.dp)) {
        // L7 (2026-12-26): `.hist-row-btn` holds only the date and the chevron (16px in a 4px pad), so the chevron is
        // level with the date line, not with the middle of the row; the stats sit under both. Same as iOS's L6. The
        // 22dp line keeps the chevron's 24dp box inside it, as the PWA's -11px margins keep a 44px button in 22px.
        Row(Modifier.height(22.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(row.title, Modifier.weight(1f), fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text, lineHeight = 22.sp)
            Box(Modifier.wrapContentSize(unbounded = true).padding(4.dp)) { DisclosureChevron(isOpen, 16.dp, c.text) }
        }
        FlowRow(Modifier.padding(top = 7.dp), horizontalArrangement = Arrangement.spacedBy(20.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            row.stats.forEach { s -> Text(s.text, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 18.sp) }
        }
        if (isOpen) HistoryDetail(row, request)
    }
}


@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun HistoryDetail(row: InsightsModel.HistoryRow, request: InsightsModel.Request) {
    val c = DashtanTheme.colors
    val catalog = AppContent.catalog(LocalContext.current)
    val (symptoms, notes) = remember(row, request.days) { InsightsModel.historyDetail(row, request.days) }
    Column(Modifier.padding(top = 19.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(tr("insights.history.symptomsLabel"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.text)
        if (symptoms.isEmpty()) {
            Text(tr("insights.history.noSymptoms"), fontSize = DashtanDimens.fsSm, color = c.textDim)
        } else {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(7.dp)) {
                symptoms.forEach { id ->
                    val label = catalog.symptomLabelKey(catalog.canonSym(id))?.let { I18n.t(it) } ?: id
                    Text(label, fontSize = DashtanDimens.fsSm, color = c.text,
                        modifier = Modifier.clip(RoundedCornerShape(23.dp)).background(c.surface2).padding(horizontal = 12.dp, vertical = 4.dp))
                }
            }
        }
        Text(tr("insights.history.notesLabel"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.text)
        if (notes.isEmpty()) Text(tr("insights.history.noNotes"), fontSize = DashtanDimens.fsSm, color = c.textDim)
        notes.forEach { Text(it, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 21.sp) }
    }
}

// ── Disclaimer and the empty state ───────────────────────────────────────────────────────────

/**
 * The safety line (Insights.jsx `.safety-note`, 2026-12-25): a box with its own title, because 11px grey text
 * under the last card was easy to miss and this is the one sentence here that prevents harm. 1px --signal-line
 * edge, --r-md, --surface-2, 16 inside, 20 above and 24 below; the info icon at 20 in --signal, 10 before the
 * text; the title on its own line at --fs-base 700, the body 13 at 1.9. The body is the full text, unchanged.
 */
@Composable
private fun Disclaimer(page: InsightsModel.Page) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rMd)
    Row(
        Modifier.padding(top = 20.dp, bottom = 24.dp).fillMaxWidth().clip(shape).background(c.surface2).border(1.dp, c.signalLine, shape)
            .padding(17.dp).semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Box(Modifier.padding(top = 2.dp)) { DIcon("info", 20.dp, tint = c.signal) }
        Column(Modifier.weight(1f)) {
            Text(page.disclaimerTitle, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text, lineHeight = 26.sp)
            Text(page.disclaimerBody, fontSize = 13.sp, color = c.text, lineHeight = 24.7.sp)
        }
    }
}

@Composable
private fun EmptyCard(empty: InsightsModel.Empty, onGoToCalendar: () -> Unit) {
    val c = DashtanTheme.colors
    Spacer(Modifier.height(24.dp))
    InsightCard {
        // .insights-empty-row: she is thinking too, beside the text (Insights.jsx, 2026-11-23). Decorative;
        // she never reads her data here.
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            // L4 (2026-12-06): «تحلیل» as an `.eyebrow` with IcoInsight; the body at `.empty` (--fs-base, dim, centred,
            // 1.9, 14 above and 8 below); then a full-width `.btn.btn-ghost`, 12 under the row, as the PWA.
            Column(Modifier.weight(1f)) {
                IconEyebrow("insight", empty.title, Modifier.padding(bottom = 16.dp))
                Text(empty.body, Modifier.fillMaxWidth().padding(top = 14.dp, bottom = 8.dp), fontSize = DashtanDimens.fsBase,
                    color = c.textDim, lineHeight = 26.6.sp, textAlign = androidx.compose.ui.text.style.TextAlign.Center)
            }
            NarengiStill("thinking", 96.dp)
        }
        PwaButton(empty.button, icon = null, kind = BtnKind.Ghost, modifier = Modifier.fillMaxWidth().padding(top = 2.dp), onClick = onGoToCalendar)
    }
}
