package com.dashtan.nativeapp.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.ui.model.ReportModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import com.dashtan.nativeapp.ui.theme.Vazirmatn

/*
 * The report's and the full-screen pages' shared pieces, each a port of one index.css rule or one
 * components.jsx drawing, named after it (as SheetControls.kt does for the day sheet):
 *   NotifPage / NotifPageHead  .notif-page, .notif-page-head, .notif-page-title, .notif-page .iconbtn
 *   Paper                      .med-report's inks (the report is paper in either theme)
 *   MedCard                    .med-card
 *   MedTable                   .med-table (an auto-layout table: columns sized by their content)
 *   BbtChart / BbtInk          components.jsx BBTChart (its SVG geometry, unit for unit)
 * Words come from i18n keys and icons from the generators; nothing here is a default Material part.
 */

// ── .notif-page ──

/** index.css .notif-page's padding: max(safe-area-top + 14px, 56px) at the top, 16px at the sides, 48px below. */
private val NotifPageTopMin = 56.dp
private val NotifPageTopExtra = 14.dp
private val NotifPageSide = 16.dp
private val NotifPageBottom = 48.dp

/**
 * .notif-page: a full-screen page over the app header and nav (MainActivity drops both while it is open),
 * on the page palette (PageSurface.Cream: almond in light, #1A150E in dark), scrolling as one column.
 */
@Composable
internal fun NotifPage(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())
        .padding(start = NotifPageSide, end = NotifPageSide, top = notifPageTop(), bottom = NotifPageBottom),
        content = content)
}

/**
 * .notif-page's top: max(safe-area-top + 14px, 56px). The ONE copy, used by every full-screen page over the header
 * (the report, «پروفایل من», MRS, the wiki page). QuickLockCoverageTest reads a function that calls it as a page that
 * covers the header, so it must carry the quick-lock.
 */
@Composable
internal fun notifPageTop(): androidx.compose.ui.unit.Dp {
    val statusTop = with(LocalDensity.current) { WindowInsets.statusBars.getTop(this).toDp() }
    return maxOf(statusTop + NotifPageTopExtra, NotifPageTopMin)
}

/**
 * .notif-page-head: `flex-direction:row-reverse; justify-content:space-between` — the title at the start
 * (.notif-page-title: --fs-lg, weight 800, letter-spacing -.3px), the close button at the far end
 * (.iconbtn as .notif-page overrides it: 44px, borderless, transparent, round, the page's text colour),
 * 10px above what follows. The glyph is the PWA's own, through i18n ([glyphKey]).
 */
@Composable
internal fun NotifPageHead(title: String, closeAria: String, glyphKey: String, onClose: () -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(title, Modifier.weight(1f).semantics { heading() }, fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.ExtraBold,
            letterSpacing = (-0.3).sp, color = c.text)
        // A .notif-page covers the header and its lock (QuickLock.kt).
        QuickLockButton()
        Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClose).semantics { contentDescription = closeAria },
            contentAlignment = Alignment.Center) {
            Text(tr(glyphKey), fontSize = 22.sp, lineHeight = 22.sp, color = c.text)
        }
    }
}

// ── .med-report ──

/** index.css .med-report: the paper's own inks, fixed whatever the app theme. */
internal object Paper {
    val sheet = Color(0xFFFFFFFF)
    val ink = Color(0xFF000000)
    val dim = Color(0xFF555555)
    val border = Color(0xFFCCCCCC)
    val rule = Color(0xFFEEEEEE)
    val headRule = Color(0xFF999999)
    val zebra = Color(0xFFFAFAF8)
    val alertBorder = Color(0xFFCC7777)
    val alertFill = Color(0xFFFFF9F9)
    val accent = Color(0xFFD9442B)
}

/** .med-card: `border:1px solid #CCC; border-radius:6px; padding:8px 6px; background:#FFF; margin-bottom:24px`. */
@Composable
internal fun MedCard(content: @Composable () -> Unit) {
    Box(Modifier.fillMaxWidth().padding(bottom = 24.dp).clip(RoundedCornerShape(6.dp)).background(Paper.sheet)
        .border(1.dp, Paper.border, RoundedCornerShape(6.dp)).padding(horizontal = 6.dp, vertical = 8.dp)) { content() }
}

/** .med-table's cell padding (8px all round) and type (11px; the head row 600). */
private val MedCellPad = 8.dp
private val MedFont = 11.sp

/**
 * .med-table: `width:100%; border-collapse:collapse`, every cell centred with 8px padding, a 1px #EEE
 * rule under each row, a 2px #999 rule under the head (weight 600), even body rows on #FAFAF8. Laid out
 * the way a browser lays out an auto table: each column gets at least its longest word and at most its
 * longest line, and the spare width is shared in proportion to how much more each column could use, so
 * every column stays on the page and long cells wrap (a wide table never scrolls sideways).
 */
@Composable
internal fun MedTable(head: List<String>, rows: List<List<String>>, phases: List<String?>? = null, marks: List<List<String?>>? = null) {
    require(rows.all { it.size == head.size }) { "MedTable: every row needs ${head.size} cells" }
    val all = listOf(head) + rows
    Layout(content = {
        all.forEachIndexed { r, row ->
            row.forEachIndexed { col, cell ->
                // DrspReportGrid: the column's phase fills header and cells alike; a cell's mark sets its ink.
                val fill = ReportModel.DrspPaper.fill(phases?.getOrNull(col))?.let { Color(it) }
                val mark = if (r > 0) marks?.getOrNull(r - 1)?.getOrNull(col) else null
                MedCell(cell, isHead = r == 0, zebra = r > 0 && r % 2 == 0, fill = fill, mark = mark)
            }
        }
    }, modifier = Modifier.fillMaxWidth()) { measurables, constraints ->
        val cols = head.size
        val grid = measurables.chunked(cols)
        val minW = IntArray(cols) { c -> grid.maxOf { it[c].minIntrinsicWidth(Constraints.Infinity) } }
        val maxW = IntArray(cols) { c -> grid.maxOf { it[c].maxIntrinsicWidth(Constraints.Infinity) } }
        val widths = autoTableWidths(minW, maxW, constraints.maxWidth)
        val heights = grid.map { row -> row.indices.maxOf { c -> row[c].maxIntrinsicHeight(widths[c]) } }
        val placeables = grid.mapIndexed { r, row -> row.mapIndexed { c, m -> m.measure(Constraints.fixed(widths[c], heights[r])) } }
        layout(widths.sum(), heights.sum()) {
            var y = 0
            placeables.forEachIndexed { r, row ->
                var x = 0
                row.forEachIndexed { c, p -> p.placeRelative(x, y); x += widths[c] }
                y += heights[r]
            }
        }
    }
}

/**
 * CSS 2.1 §17.5.2.2 auto table layout, reduced to what .med-table needs: every column gets its minimum;
 * when the longest lines fit, columns grow past them in proportion to those lines; otherwise the spare
 * width goes to each column in proportion to (max - min).
 */
internal fun autoTableWidths(minW: IntArray, maxW: IntArray, available: Int): IntArray {
    val sumMin = minW.sum(); val sumMax = maxW.sum()
    if (sumMin >= available || sumMax <= 0) return minW.copyOf()
    val out = if (sumMax <= available) IntArray(minW.size) { maxW[it] + ((available - sumMax).toLong() * maxW[it] / sumMax).toInt() }
        else IntArray(minW.size) { minW[it] + ((available - sumMin).toLong() * (maxW[it] - minW[it]) / (sumMax - sumMin)).toInt() }
    out[out.lastIndex] += available - out.sum()     // the rounding remainder, so the rules span the whole width
    return out
}

@Composable
private fun MedCell(text: String, isHead: Boolean, zebra: Boolean, fill: Color? = null, mark: String? = null) {
    Box(Modifier.background(fill ?: if (zebra) Paper.zebra else Color.Transparent).drawBehind {
        val w = (if (isHead) 2 else 1).dp.toPx()
        drawLine(if (isHead) Paper.headRule else Paper.rule, Offset(0f, size.height - w / 2), Offset(size.width, size.height - w / 2), w)
    }.padding(MedCellPad), contentAlignment = Alignment.Center) {
        Text(text, fontSize = MedFont, lineHeight = 16.sp,
            fontWeight = if (isHead) FontWeight.SemiBold else if (ReportModel.DrspPaper.bold(mark)) FontWeight.Bold else FontWeight.Normal,
            color = ReportModel.DrspPaper.ink(mark)?.let { Color(it) } ?: Paper.ink, textAlign = TextAlign.Center)
    }
}

/** DrspLegend: a 10dp swatch per window, then the scale line; wraps, 4dp between lines and 16dp between items. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun MedLegend(items: List<Pair<String?, String>>) {
    androidx.compose.foundation.layout.FlowRow(Modifier.fillMaxWidth().padding(top = 4.dp, bottom = 10.dp),
        horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(16.dp),
        verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(4.dp)) {
        items.forEach { (phase, text) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                ReportModel.DrspPaper.fill(phase)?.let { argb ->
                    Box(Modifier.padding(end = 4.dp).size(10.dp).clip(RoundedCornerShape(2.dp)).background(Color(argb)))
                }
                Text(text, fontSize = 10.sp, lineHeight = 15.sp, color = Color(0xFF555555))
            }
        }
    }
}

// ── BBTChart ──

/**
 * BBTChart's inks: `mono` (the report: black on white, greys) or the app theme (Analysis). The baseline
 * band is --line at half opacity in the theme and #f0f0f0 solid in mono; a disturbed reading is hollow,
 * filled with the page colour.
 */
internal data class BbtInk(val line: Color, val base: Color, val grid: Color, val warn: Color, val band: Color, val text: Color, val hollow: Color) {
    companion object {
        val Mono = BbtInk(Color.Black, Color(0xFF888888), Color(0xFFDDDDDD), Color.Black, Color(0xFFF0F0F0), Color(0xFF555555), Color.White)

        /** --signal for the line and --warning for the ovulation marker (the same tangerine), --text-dim, --line. */
        @Composable
        fun themed(): BbtInk {
            val c = DashtanTheme.colors
            return BbtInk(c.signal, c.textDim, c.line, c.signal, c.line.copy(alpha = c.line.alpha * 0.5f), c.textDim, c.bg)
        }
    }
}

/** BBTChart's viewBox: 340 wide, 190 tall plus the mucus lane; its padding, lane and mark sizes (components.jsx). */
private object Bbt {
    const val W = 340f
    const val H = 190f
    const val PAD_L = 34f
    const val PAD_R = 10f
    const val PAD_T = 14f
    const val PAD_B = 22f
    const val LANE_H = 22f
    const val LANE_INSET = 6f
    const val TICK = 0.2
    /** MUCUS_MARK: radius and opacity per rung (dry → moist → sticky → creamy → eggwhite). */
    val MARK = listOf(2f to 0.30f, 2.3f to 0.40f, 2.6f to 0.50f, 3.2f to 0.72f, 3.8f to 1f)
}

/**
 * components.jsx BBTChart, drawn in its own 340-wide viewBox scaled to the width it is given: the
 * baseline band with its «پایهٔ N روزه» label, a gridline and value every 0.2°, the dashed coverline
 * with its label, the dotted ovulation marker on the first high day, the joined readings (high ones
 * larger in the line ink; disturbed ones hollow under a ×), the mucus lane, and «روز ۱» … «روز N».
 * Not mirrored in RTL: day 1 is on the left, as in the PWA. The labels sit where the SVG's coordinates
 * place them in a left-to-right reading (in the PWA's RTL page Chromium flips text-anchor, which clips
 * the coverline label: the Android parity audit).
 */
@Composable
internal fun BbtChart(chart: ReportModel.Block.Chart, ink: BbtInk) {
    val p = requireNotNull(chart.bbt) { "BbtChart needs a BBT chart block" }
    val measurer = rememberTextMeasurer()
    val laneH = if (p.mucus.isNotEmpty()) Bbt.LANE_H else 0f
    val h = Bbt.H + laneH
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
        BoxWithConstraints(Modifier.fillMaxWidth().semantics { contentDescription = chart.label }) {
            val k = maxWidth / Bbt.W
            Canvas(Modifier.fillMaxWidth().height(k * h)) { drawBbt(p, ink, measurer, laneH, h) }
        }
    }
}

/** Text anchors, as SVG's text-anchor in a left-to-right reading. */
private enum class Anchor { START, MIDDLE, END }

private fun DrawScope.drawBbt(p: ReportModel.BbtPlot, ink: BbtInk, measurer: TextMeasurer, laneH: Float, h: Float) {
    val s = size.width / Bbt.W                       // viewBox unit → px
    val plotB = Bbt.PAD_B + laneH
    fun x(day: Int) = (Bbt.PAD_L + (day - 1f) / (p.maxDay - 1f) * (Bbt.W - Bbt.PAD_L - Bbt.PAD_R)) * s
    fun y(t: Double) = (Bbt.PAD_T + ((p.hi - t) / (p.hi - p.lo)).toFloat() * (h - Bbt.PAD_T - plotB)) * s
    fun u(v: Float) = v * s
    fun label(text: String, atX: Float, baselineY: Float, size: Float, color: Color, anchor: Anchor) {
        val style = TextStyle(fontFamily = Vazirmatn, fontSize = (u(size) / density / fontScale).sp, color = color)
        val laid = measurer.measure(text, style)
        val left = when (anchor) { Anchor.START -> atX; Anchor.MIDDLE -> atX - laid.size.width / 2f; Anchor.END -> atX - laid.size.width }
        drawText(laid, topLeft = Offset(left, baselineY - laid.firstBaseline))
    }

    // The baseline band first, so gridlines, the coverline and every point sit on top of it.
    if (p.baselineDays.isNotEmpty()) {
        val bx = x(p.baselineDays.min())
        drawRect(ink.band, Offset(bx, u(Bbt.PAD_T)), Size(maxOf(x(p.baselineDays.max()) - bx, u(1f)), u(h - Bbt.PAD_T - plotB)))
        label(p.words.baseline, bx, u(Bbt.PAD_T - 4), 7.5f, ink.text, Anchor.START)
    }
    generateSequence(p.lo) { it + Bbt.TICK }.takeWhile { it <= p.hi + 1e-9 }.map { Math.round(it * 10) / 10.0 }.forEach { tv ->
        drawLine(ink.grid, Offset(u(Bbt.PAD_L), y(tv)), Offset(u(Bbt.W - Bbt.PAD_R), y(tv)), u(1f))
        label(LocaleDigits.toLocaleDigits(String.format(java.util.Locale.ROOT, "%.1f", tv)), u(Bbt.PAD_L - 4), y(tv) + u(3f), 8f, ink.text, Anchor.END)
    }
    p.cover?.let { cv ->
        drawLine(ink.line.copy(alpha = 0.9f), Offset(u(Bbt.PAD_L), y(cv)), Offset(u(Bbt.W - Bbt.PAD_R), y(cv)), u(1.4f),
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(u(5f), u(4f))))
        label(p.words.cover, u(Bbt.W - Bbt.PAD_R), y(cv) - u(4f), 8f, ink.line, Anchor.END)
    }
    p.firstHighDay?.let { d ->
        drawLine(ink.warn.copy(alpha = 0.7f), Offset(x(d), u(Bbt.PAD_T)), Offset(x(d), u(h - plotB)), u(1f),
            pathEffect = PathEffect.dashPathEffect(floatArrayOf(u(2f), u(3f))))
    }
    val path = Path()
    p.reads.forEachIndexed { i, r -> if (i == 0) path.moveTo(x(r.day), y(r.temp)) else path.lineTo(x(r.day), y(r.temp)) }
    drawPath(path, ink.base, style = Stroke(u(1.6f)))
    p.reads.forEach { r ->
        val at = Offset(x(r.day), y(r.temp))
        if (r.disturbed) {
            drawCircle(ink.hollow, u(3.4f), at)
            drawCircle(ink.base, u(3.4f), at, style = Stroke(u(1.3f)))
            label(p.words.disturbedMark, at.x, at.y - u(6f), 8f, ink.text, Anchor.MIDDLE)
        } else {
            val elevated = p.cover != null && p.firstHighDay != null && r.day >= p.firstHighDay && r.temp > p.cover
            drawCircle(if (elevated) ink.line else ink.base, u(if (elevated) 4f else 3f), at)
        }
    }
    // The mucus lane: height within the lane IS the rung; the peak rung gets an outer ring.
    if (p.mucus.isNotEmpty()) {
        val laneBottom = h - Bbt.PAD_B
        label(p.words.mucus, u(Bbt.PAD_L - 4), u(laneBottom - Bbt.LANE_H / 2 + 3), 7.5f, ink.text, Anchor.END)
        p.mucus.forEach { (day, rung) ->
            val (r, opacity) = Bbt.MARK[rung]
            val cy = u(laneBottom - Bbt.LANE_INSET - rung / (Bbt.MARK.size - 1f) * (Bbt.LANE_H - 2 * Bbt.LANE_INSET))
            drawCircle(ink.line.copy(alpha = opacity), u(r), Offset(x(day), cy))
            if (rung == Bbt.MARK.lastIndex) drawCircle(ink.line, u(r + 2), Offset(x(day), cy), style = Stroke(u(1f)))
        }
    }
    label(p.words.dayOne, u(Bbt.PAD_L), u(h - 6), 8f, ink.text, Anchor.START)
    label(p.words.dayN, u(Bbt.W - Bbt.PAD_R), u(h - 6), 8f, ink.text, Anchor.END)
}
