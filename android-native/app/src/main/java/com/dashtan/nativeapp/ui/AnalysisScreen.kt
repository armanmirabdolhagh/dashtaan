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
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.invisibleToUser
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.ui.model.AnalysisModel
import com.dashtan.nativeapp.ui.model.AnalysisModel.Item
import com.dashtan.nativeapp.ui.model.AnalysisModel.Style
import com.dashtan.nativeapp.ui.model.ReportModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/**
 * «تحلیل کامل سیکل», painted to src/tabs/CycleAnalysis.jsx + index.css .analysis-*. Every block, its
 * order and every sentence come from [AnalysisModel] (golden-tested against the rendered PWA); this
 * file only lays them out. Swift twin: AnalysisScreen.swift.
 */
@Composable
fun CycleAnalysisScreen(blocks: List<AnalysisModel.Block>, calSystem: String,
                        onNoMissedPeriod: ((start: String, on: Boolean) -> Unit)? = null, onBack: () -> Unit) {
    val c = DashtanTheme.colors
    // .insights-page.analysis-page: the page column, then `padding-inline:clamp(4px, calc(10vw - 16px), 24px)`.
    val insets = shellInsets()
    Column(Modifier.fillMaxSize().background(c.bg).verticalScroll(rememberScrollState()).padding(horizontal = insets.gutter + insets.insightsInline)) {
        TitleRow(onBack)
        blocks.forEach { AnalysisBlock(it, calSystem, onNoMissedPeriod) }
        Spacer(Modifier.height(NavClearance))
    }
}

/** .analysis-title-row: the back chevron points to the start edge, then the title. */
@Composable
private fun TitleRow(onBack: () -> Unit) {
    val c = DashtanTheme.colors
    val back = tr("insights.analysis.backAria")
    Row(Modifier.padding(top = 2.dp, bottom = 18.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.offset(x = (-12).dp).size(44.dp).clickable(onClick = onBack).semantics { contentDescription = back }, contentAlignment = Alignment.Center) {
            Box(Modifier.mirrorInRtl()) { DIcon("chevron_left", 20.dp, c.text) }
        }
        Text(tr("insights.fullAnalysis.title"), fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text,
            modifier = Modifier.offset(x = (-8).dp).semantics { heading() })
    }
}

@Composable
private fun AnalysisBlock(b: AnalysisModel.Block, calSystem: String, onNoMissedPeriod: ((String, Boolean) -> Unit)?) {
    val c = DashtanTheme.colors
    when (b.kind) {
        // .analysis-note: the signal-coloured line with an info icon, no card.
        AnalysisModel.Kind.NOTE -> Row(Modifier.padding(bottom = 28.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Box(Modifier.padding(top = 3.dp)) { DIcon("info", 14.dp, c.signalText) }
            Column { b.items.forEach { AnalysisItem(it, calSystem, onNoMissedPeriod, tint = c.signalText) } }
        }
        AnalysisModel.Kind.BOX -> Column(
            Modifier.padding(bottom = 32.dp).fillMaxWidth().background(c.surface2, RoundedCornerShape(12.dp)).padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp),
        ) { b.items.forEach { AnalysisItem(it, calSystem, onNoMissedPeriod) } }
        else -> Column(Modifier.fillMaxWidth().padding(bottom = 32.dp)) { b.items.forEach { AnalysisItem(it, calSystem, onNoMissedPeriod) } }
    }
}

@Composable
private fun AnalysisItem(i: Item, calSystem: String, onNoMissedPeriod: ((String, Boolean) -> Unit)?, tint: Color? = null) {
    val c = DashtanTheme.colors
    when (i) {
        is Item.Head -> Row(Modifier.padding(bottom = 14.dp).semantics(mergeDescendants = true) { heading() },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            i.icon?.let { DIcon(it, 22.dp, c.signal) }
            Text(i.text, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
        }
        is Item.Text -> Styled(i.text, i.style, tint)
        is Item.Rich -> Text(buildAnnotatedString {
            i.runs.forEach { r -> if (r.bold) withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(r.text) } else append(r.text) }
        }, fontSize = DashtanDimens.fsSm, color = tint ?: c.text, lineHeight = 20.sp)
        Item.LineBreak -> Unit
        is Item.Tiles -> Tiles(i.tiles)
        is Item.Bars -> CycleBars(i, calSystem, onNoMissedPeriod)
        is Item.SkippedQuestion -> SkippedQuestion(i, onNoMissedPeriod)
        is Item.Series -> Series(i)
        is Item.Chips -> Chips(i.chips)
        is Item.Chart -> when (val b = i.block) {
            is ReportModel.Block.Chart -> if (b.bbt != null) BbtChart(b, BbtInk.themed()) else PointChart(b, ChartInk(c.signal, c.textDim, c.line))
            is ReportModel.Block.Note -> Styled(b.text, Style.SUBNOTE)
            else -> Unit
        }
        is Item.MeterRow -> MeterRow(i.meter)
        is Item.Row -> Row(Modifier.fillMaxWidth().padding(bottom = 10.dp)) {
            Text(i.label, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = c.text, modifier = Modifier.weight(1f))
            Text(i.count, fontSize = DashtanDimens.fsSm, color = c.textDim)
        }
        is Item.Guide -> Guide(i)
    }
}

@Composable
private fun Styled(text: String, style: Style, tint: Color? = null) {
    val c = DashtanTheme.colors
    data class Look(val size: TextUnit, val weight: FontWeight, val color: Color, val bottom: Int)
    val look = when (style) {
        Style.NOTE -> Look(DashtanDimens.fsSm, FontWeight.Normal, c.textDim, 14)
        Style.SUBNOTE -> Look(DashtanDimens.fsXs, FontWeight.Normal, c.textDim, 10)
        Style.SECTION_TITLE -> Look(13.sp, FontWeight.Bold, c.text, 10)
        Style.BOX_TITLE -> Look(13.sp, FontWeight.Medium, c.text, 0)
        Style.BOX_TEXT -> Look(DashtanDimens.fsSm, FontWeight.Normal, c.textDim, 0)
        Style.SAFETY -> Look(DashtanDimens.fsSm, FontWeight.Normal, c.text, 14)
        Style.PLAIN -> Look(DashtanDimens.fsSm, FontWeight.Normal, tint ?: c.text, 0)
    }
    val frame = if (style == Style.SAFETY) Modifier.fillMaxWidth().border(1.dp, c.line, RoundedCornerShape(8.dp)).padding(horizontal = 12.dp, vertical = 10.dp) else Modifier
    Box(Modifier.padding(bottom = look.bottom.dp)) {
        Text(text, fontSize = look.size, fontWeight = look.weight, color = look.color, lineHeight = 20.sp, modifier = frame)
    }
}

@Composable
private fun Tiles(tiles: List<AnalysisModel.Tile>) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        tiles.forEach { t ->
            Column(Modifier.weight(1f).heightIn(min = 68.dp).background(c.surface2, RoundedCornerShape(17.dp)).padding(horizontal = 6.dp, vertical = 12.dp),
                horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                // .analysis-tile-val (--fs-lg, or --fs-base for a word) at line-height 1.2; .analysis-tile-unit --fs-2xs at 1.4, 4px under it.
                val size = if (t.numeric) DashtanDimens.fsLg else DashtanDimens.fsBase
                Text(t.value, Modifier.cssTightLines(size, 1.2.em), style = cssLine(size, 1.2.em), fontWeight = FontWeight.SemiBold, color = c.text, maxLines = 1)
                Text(t.unit, style = cssLine(DashtanDimens.fs2xs, 1.4.em), color = c.textDim, textAlign = TextAlign.Center,
                    modifier = Modifier.padding(top = 4.dp).cssTightLines(DashtanDimens.fs2xs, 1.4.em))
            }
        }
    }
}

/** .cycle-bars: grey pills over a baseline, her average as a red rule; a tap opens that cycle's dates. */
@Composable
private fun CycleBars(item: Item.Bars, calSystem: String, onNoMissedPeriod: ((String, Boolean) -> Unit)?) {
    val c = DashtanTheme.colors
    var active by remember { mutableStateOf<Int?>(null) }
    val maxLen = maxOf(item.average, item.bars.maxOfOrNull { it.length } ?: item.average).toFloat()
    val plot = 130.dp
    // At least 3:1 against the page in both themes (AnalysisModel.BAR_FILL_*, 2026-12-25).
    val fill = Color(if (c.isDark) AnalysisModel.BAR_FILL_DARK else AnalysisModel.BAR_FILL_LIGHT)
    Column(Modifier.padding(bottom = 16.dp)) {
        Box(Modifier.fillMaxWidth().height(plot).semantics { contentDescription = item.aria }
            .drawBehind {
                drawLine(c.line, Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
                val y = size.height * (1 - item.average / maxLen)
                drawLine(c.signal, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
            }) {
            Row(Modifier.fillMaxSize(), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.Bottom) {
                item.bars.forEachIndexed { i, bar ->
                    Box(Modifier.weight(1f).fillMaxHeight().clickable { active = if (active == i) null else i }
                        .semantics { contentDescription = bar.aria; selected = active == i }, contentAlignment = Alignment.BottomCenter) {
                        Box(Modifier.widthIn(max = 46.dp).fillMaxWidth().height(maxOf(16.dp, plot * (bar.length / maxLen)))
                            .clip(RoundedCornerShape(999.dp)).background(fill)
                            .then(if (active == i) Modifier.border(1.5.dp, c.text, RoundedCornerShape(999.dp)) else Modifier))
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp).semantics { invisibleToUser() }, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            item.bars.forEach { Text(LocaleDigits.toLocaleDigits(it.length), fontSize = DashtanDimens.fsXs, fontWeight = FontWeight.Light, color = c.text,
                textAlign = TextAlign.Center, modifier = Modifier.weight(1f)) }
        }
        // `.cycle-bars-months`: the month each cycle began in, 2 below the numbers. A name is wider than a bar once
        // there are many, so it may spill past its slot (no wrap), and the model leaves some out.
        Row(Modifier.fillMaxWidth().padding(top = 2.dp).semantics { invisibleToUser() }, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            item.bars.forEach { bar ->
                Box(Modifier.weight(1f).wrapContentWidth(Alignment.CenterHorizontally, unbounded = true)) {
                    Text(bar.month ?: "", fontSize = DashtanDimens.fsXs, color = c.textDim, maxLines = 1, softWrap = false)
                }
            }
        }
    }
    active?.let { item.bars.getOrNull(it) }?.let { bar ->
        Column(Modifier.padding(bottom = 16.dp).fillMaxWidth().background(c.surface2, RoundedCornerShape(12.dp)).padding(horizontal = 11.dp, vertical = 9.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(tr("cycleHistoryChart.detail.dateRange", "from" to DateText.format(bar.start, calSystem, withYear = true),
                    "to" to DateText.format(DateCore.addISO(bar.start, bar.length), calSystem, withYear = true)),
                    fontSize = DashtanDimens.fsSm, color = c.text, modifier = Modifier.weight(1f))
                val close = tr("cycleHistoryChart.detail.closeAriaLabel")
                Text("×", fontSize = DashtanDimens.fsMd, color = c.textDim, modifier = Modifier.clickable { active = null }
                    .semantics { contentDescription = close }.padding(horizontal = 8.dp))
            }
            Text(tr("cycleHistoryChart.detail.cycleLength", "n" to bar.length, "count" to bar.length) + " · " + tr("cycleHistoryChart.detail.periodLength", "n" to bar.periodLen, "count" to bar.periodLen),
                fontSize = DashtanDimens.fsSm, color = c.text)
            if (bar.confirmed && onNoMissedPeriod != null) {
                Row(Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(tr("cycleHistoryChart.detail.lengthConfirmed"), fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.weight(1f, fill = false))
                    Text(tr("cycleHistoryChart.detail.undoLengthConfirmed"), fontSize = DashtanDimens.fsSm, color = c.signalText,
                        textDecoration = androidx.compose.ui.text.style.TextDecoration.Underline,
                        modifier = Modifier.heightIn(min = 44.dp).clickable { onNoMissedPeriod(bar.start, false) }.padding(horizontal = 4.dp, vertical = 12.dp))
                }
            }
        }
    }
}

/** The skipped-cycle question (CycleAnalysis.jsx SkippedCycleQuestion). "Yes" only reveals what to log:
 *  the split happens when she logs that period. "No" saves `noMissedPeriod` on the cycle's start. Without
 *  a writer nothing is offered: a button that cannot save is a dead button. */
@Composable
private fun SkippedQuestion(q: Item.SkippedQuestion, onNoMissedPeriod: ((String, Boolean) -> Unit)?) {
    if (onNoMissedPeriod == null) return
    val c = DashtanTheme.colors
    var saidYes by remember(q.start) { mutableStateOf(false) }
    Text(q.text, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 22.sp, modifier = Modifier.padding(bottom = 12.dp))
    if (saidYes) {
        Text(q.yesHint, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 22.sp)
    } else {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            AnswerButton(q.yes) { saidYes = true }
            AnswerButton(q.no) { onNoMissedPeriod(q.start, true) }
        }
    }
}

/** .btn.btn-ghost: full width, surface-2, line border, 44dp minimum. */
@Composable
private fun AnswerButton(label: String, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Box(Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(RoundedCornerShape(10.dp)).background(c.surface2)
        .border(1.dp, c.line, RoundedCornerShape(10.dp)).clickable(onClick = onClick).padding(horizontal = 14.dp, vertical = 12.dp),
        contentAlignment = Alignment.Center) {
        Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Medium, color = c.text, textAlign = TextAlign.Center)
    }
}

/** IntensityArea (a smooth area; an unlogged day is bridged, never dropped to zero) or EnergyBars. */
@Composable
private fun Series(item: Item.Series) {
    val c = DashtanTheme.colors
    Column(Modifier.padding(top = 4.dp)) {
        if (item.energy) {
            Row(Modifier.fillMaxWidth().height(96.dp).semantics { contentDescription = item.aria }
                .drawBehind { drawLine(c.text, Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx()) },
                horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.Bottom) {
                item.values.forEach { v ->
                    Box(Modifier.weight(1f).fillMaxHeight(), contentAlignment = Alignment.BottomCenter) {
                        if (v != null) Box(Modifier.fillMaxWidth().height(maxOf(8.dp, 96.dp * (v / 5).toFloat())).clip(RoundedCornerShape(999.dp)).background(c.pms))
                    }
                }
            }
        } else {
            Canvas(Modifier.fillMaxWidth().height(110.dp).mirrorInRtl().semantics { contentDescription = item.aria }) {
                val top = 6.dp.toPx()
                val n = item.values.size
                val pts = item.values.mapIndexedNotNull { i, v ->
                    v?.let { Offset(if (n == 1) size.width / 2 else i.toFloat() / (n - 1) * size.width, size.height - (it / 4).toFloat() * (size.height - top)) }
                }
                if (pts.isNotEmpty()) {
                    val p = Path().apply {
                        moveTo(pts[0].x, pts[0].y)
                        pts.zipWithNext { p0, p1 -> val mx = (p0.x + p1.x) / 2; cubicTo(mx, p0.y, mx, p1.y, p1.x, p1.y) }
                        lineTo(pts.last().x, size.height); lineTo(pts[0].x, size.height); close()
                    }
                    drawPath(p, c.signal)
                }
                drawLine(c.text, Offset(0f, size.height), Offset(size.width, size.height), 1.dp.toPx())
            }
        }
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), horizontalArrangement = Arrangement.SpaceBetween) {
            item.axis.forEach { Text(it, fontSize = DashtanDimens.fsXs, fontWeight = FontWeight.Light, color = c.text) }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Chips(chips: List<String>) {
    val c = DashtanTheme.colors
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        chips.forEach { Text(it, fontSize = DashtanDimens.fsSm, color = c.text, modifier = Modifier.background(c.line, RoundedCornerShape(999.dp)).padding(horizontal = 16.dp, vertical = 3.dp)) }
    }
}

@Composable
private fun MeterRow(m: AnalysisModel.Meter) {
    val c = DashtanTheme.colors
    var open by remember { mutableStateOf(false) }
    Column(Modifier.padding(bottom = 18.dp)) {
        Row(Modifier.fillMaxWidth().padding(bottom = 6.dp)) {
            Text(m.label, fontSize = 13.sp, fontWeight = FontWeight.Medium, color = c.text, modifier = Modifier.weight(1f))
            Text(m.count, fontSize = DashtanDimens.fsSm, color = c.textDim)
        }
        Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(3.dp)).background(c.surface2).border(1.dp, c.line, RoundedCornerShape(3.dp))) {
            Box(Modifier.fillMaxWidth(m.fill.toFloat().coerceIn(0f, 1f)).fillMaxHeight().clip(RoundedCornerShape(3.dp)).background(c.signal.copy(alpha = 0.75f)))
        }
        if (m.explainer != null) {
            Text(if (open) tr("insights.symptomPattern.toggleOpen") else m.toggle.orEmpty(), fontSize = DashtanDimens.fsSm, color = c.signal,
                modifier = Modifier.padding(top = 6.dp).heightIn(min = 32.dp).clickable { open = !open })
            if (open) Text(m.explainer, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 20.sp,
                modifier = Modifier.padding(top = 8.dp).fillMaxWidth().background(c.surface2, RoundedCornerShape(12.dp)).padding(horizontal = 14.dp, vertical = 12.dp))
        }
    }
}

/** GuideCard: an outlined row that opens the irregular-cycle guide in place. */
@Composable
private fun Guide(item: Item.Guide) {
    val c = DashtanTheme.colors
    var open by remember { mutableStateOf(false) }
    // The copy drawn: Latin runs isolated in RTL (Bidi.kt, the twin of src/bidi.js).
    val rtl = isRtlLocale(LocalLocale.current)
    val g = remember(item.body, rtl) { com.dashtan.nativeapp.ui.model.Bidi.isolate(item.body, com.dashtan.nativeapp.ui.model.AnalysisModel.IrregularGuide.serializer(), rtl) }
    val header = remember(item.header, rtl) { com.dashtan.nativeapp.ui.model.Bidi.isolateLatin(item.header, rtl) }
    val teen = item.adolescent
    Column(Modifier.fillMaxWidth().background(c.surface2, RoundedCornerShape(12.dp)).padding(horizontal = 14.dp)) {
        Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable { open = !open }.semantics { selected = open },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            DIcon("info_mark", 16.dp, tint = c.text)
            Text(header, fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.weight(1f))
            DisclosureChevron(open, 18.dp, c.textDim)
        }
        if (open) Column(Modifier.padding(bottom = 12.dp)) {
            Text(g.title, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text, modifier = Modifier.padding(bottom = 10.dp))
            TranslationBadge() // Urdu/Pashto: «آزمایشی» (translationReview.js)
            GuideText(g.intro, dim = true, bottom = 10)
            GuideText(if (teen) g.adolescentNote else g.adultRange, dim = teen, bottom = if (teen) 10 else 6)
            Text(tr("irregularCycleGuide.flagPoints.heading"), fontSize = 13.sp, fontWeight = FontWeight.Medium, color = c.text, modifier = Modifier.padding(bottom = 6.dp))
            (if (teen) g.adolescentFlagPoints else g.flagPoints).forEach { GuideText("• $it", dim = true, bottom = 6) }
            Text(if (teen) g.adolescentClosing else g.closing, fontSize = DashtanDimens.fsSm, color = c.signal, lineHeight = 20.sp, modifier = Modifier.padding(top = 4.dp))
        }
    }
}

@Composable
private fun GuideText(s: String, dim: Boolean, bottom: Int) {
    val c = DashtanTheme.colors
    Text(s, fontSize = DashtanDimens.fsSm, color = if (dim) c.textDim else c.text, lineHeight = 20.sp, modifier = Modifier.padding(bottom = bottom.dp))
}

/** The chart's three inks: the highlight (high readings, coverline), the ordinary readings and labels, the baseline. */
internal data class ChartInk(val accent: Color, val dim: Color, val rule: Color)

/**
 * A report chart on screen (BBT or a DRSP item), as BBTChart draws it: NOT mirrored in RTL — day 1 on the
 * left, the values on the left, a gridline every [CHART_TICK] — readings joined by a line, those above the
 * coverline in the accent, the coverline dashed.
 */
@Composable
internal fun PointChart(chart: ReportModel.Block.Chart, ink: ChartInk) {
    // A DRSP chart names its own step (whole ratings) and axis end (the cycle's last day, at least 14), as
    // DrspCoreDomainChart does; a BBT chart keeps 0.2° and ends at its last reading.
    val lastDay = chart.lastDay ?: maxOf(chart.points.maxOfOrNull { it.first } ?: 1, 2)
    val lo = chart.range.start
    val hi = chart.range.endInclusive
    val step = chart.tick ?: CHART_TICK
    // The first gridline: unchanged for BBT (the first tenth of a degree); whole ratings for DRSP.
    val first = if (chart.tick != null) Math.ceil(lo / step - 1e-6) * step else Math.ceil(lo * 10 - 1e-6) / 10
    val ticks = generateSequence(first) { it + step }.takeWhile { it <= hi + 1e-6 }.toList()
    fun fmt(v: Double) = LocaleDigits.toLocaleDigits(String.format(java.util.Locale.ROOT, if (step >= 1.0) "%.0f" else "%.1f", v))
    val height = 150.dp
    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
        Column(Modifier.padding(bottom = 10.dp).semantics(mergeDescendants = true) { contentDescription = chart.label }) {
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Box(Modifier.height(height)) {
                    ticks.forEach { v ->
                        val y = height * ((hi - v) / (hi - lo)).toFloat()
                        Text(fmt(v), fontSize = DashtanDimens.fs2xs, color = ink.dim, modifier = Modifier.offset(y = y - 7.dp))
                    }
                }
                Box(Modifier.weight(1f).height(height)) {
                    Canvas(Modifier.fillMaxSize()) {
                        fun yOf(v: Double) = size.height - ((v - lo) / (hi - lo)).toFloat() * size.height
                        fun pt(day: Int, v: Double) = Offset((day - 1f) / (lastDay - 1f) * size.width, yOf(v))
                        fun xOf(day: Int) = (day - 1f) / (lastDay - 1f) * size.width
                        // DrspCoreDomainChart's windows, under everything else.
                        chart.bands.forEach { b ->
                            ReportModel.DrspPaper.fill(b.phase)?.let { argb ->
                                drawRect(Color(argb), Offset(xOf(b.from), 0f), androidx.compose.ui.geometry.Size(xOf(b.to) - xOf(b.from), size.height))
                            }
                        }
                        ticks.forEach { v -> drawLine(ink.rule, Offset(0f, yOf(v)), Offset(size.width, yOf(v)), 1.dp.toPx()) }
                        chart.line?.let { line ->
                            drawLine(ink.accent, Offset(0f, yOf(line)), Offset(size.width, yOf(line)), 1.5.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(12f, 8f)))
                        }
                        val p = Path()
                        chart.points.forEachIndexed { i, (d, v) -> val o = pt(d, v); if (i == 0) p.moveTo(o.x, o.y) else p.lineTo(o.x, o.y) }
                        drawPath(p, ink.dim, style = androidx.compose.ui.graphics.drawscope.Stroke(1.5.dp.toPx()))
                        chart.points.forEach { (d, v) -> drawCircle(if (chart.line?.let { v > it } == true) ink.accent else ink.dim, 4.dp.toPx(), pt(d, v)) }
                    }
                    // «آستانه C-PASS»: at the right end, just above the dashed line, as the PWA's <text>.
                    if (chart.lineLabel != null && chart.line != null) {
                        Text(chart.lineLabel, fontSize = DashtanDimens.fs2xs, color = ink.dim,
                            modifier = Modifier.align(Alignment.TopEnd).offset(y = height * ((hi - chart.line) / (hi - lo)).toFloat() - 14.dp))
                    }
                }
            }
            Row(Modifier.fillMaxWidth().padding(start = 30.dp, top = 4.dp), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(LocaleDigits.toLocaleDigits(1), fontSize = DashtanDimens.fs2xs, color = ink.dim)
                Text(LocaleDigits.toLocaleDigits(lastDay), fontSize = DashtanDimens.fs2xs, color = ink.dim)
            }
        }
    }
}

/** BBTChart's gridline step, in °C. */
private const val CHART_TICK = 0.2

/** Charts are drawn day 1 → last left to right; in RTL the PWA flips them (scaleX(-1)), so do we. */
@Composable
private fun Modifier.mirrorInRtl(): Modifier =
    if (LocalLayoutDirection.current == LayoutDirection.Rtl) this.graphicsLayer(scaleX = -1f) else this
