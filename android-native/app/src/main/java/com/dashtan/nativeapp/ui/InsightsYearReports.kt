package com.dashtan.nativeapp.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.zIndex
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.ui.model.InsightsModel
import com.dashtan.nativeapp.ui.model.VisitBriefModel
import com.dashtan.nativeapp.ui.model.YearReportModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

private val TAB_STEP = 30.dp

/**
 * Insights.jsx «گزارش‌های سالانه» (FileCard): a folder stack, one card per year, the chosen one in front with
 * its summary, «مشاهده گزارش» and the trashcan; the others show only their tabs above it. The words and the
 * year rule are [YearReportModel]'s. Swift twin: InsightsYearReports in InsightsScreen.swift.
 */
@Composable
internal fun YearReports(request: InsightsModel.Request, actions: InsightsActions) {
    val c = DashtanTheme.colors
    val years = remember(request.a, request.calSystem) { YearReportModel.years(request.a, request.calSystem) }
    if (years.isEmpty()) return
    var selected by remember { mutableStateOf<Int?>(null) }
    var briefYear by remember { mutableStateOf<Int?>(null) }
    var confirmYear by remember { mutableStateOf<Int?>(null) }
    var revealed by remember { mutableStateOf(false) }
    val active = selected?.takeIf { it in years } ?: years.first()
    val back = years.filter { it != active }.sorted()
    fun brief(y: Int) = YearReportModel.brief(YearReportModel.Request(request.a, request.days, y, request.calSystem))

    Column(Modifier.fillMaxWidth().padding(top = 36.dp, bottom = 16.dp)) {
        val title = tr("insights.annualReports.title")
        Box(Modifier.fillMaxWidth().zIndex(30f).padding(bottom = if (back.isEmpty()) 8.dp else 0.dp),
            contentAlignment = if (back.isEmpty()) Alignment.CenterStart else Alignment.CenterEnd) {
            // .insights-page .yr-title{line-height:21px}: the same 21 the back tabs' offset is measured in.
            Text(title, style = cssLine(DashtanDimens.fsMd, 21.sp), fontWeight = FontWeight.Bold, color = c.text, modifier = Modifier.semantics { heading() })
        }
        // yr-in (G7): the cards wait, hidden, until the stack is scrolled into view, then rise in.
        Box(Modifier.fillMaxWidth().offset(y = if (back.isEmpty()) 0.dp else (-21).dp).onScrolledIntoView { revealed = true }) {
            back.forEachIndexed { i, y ->
                val label = tr("insights.annualReports.viewYearAria", "year" to LocaleDigits.toLocaleDigits(y.toString()))
                Box(Modifier.fillMaxWidth().offset(y = TAB_STEP * i).zIndex(i.toFloat()).yearCardRiseIn(i, revealed).aspectRatio(295f / 181f)
                    .clickable { selected = y }.semantics { contentDescription = label }) {
                    FileTab(fill = c.surface, stroke = c.line, stretch = false, modifier = Modifier.matchParentSize())
                    Text(LocaleDigits.toLocaleDigits(y.toString()), fontSize = DashtanDimens.fsXs, color = c.textDim,
                        modifier = Modifier.padding(start = 16.dp, top = 8.dp))
                }
            }
            // yr-card-in (G7): the stacked cards rise in once, 70 ms apart, the front card last.
            Box(Modifier.fillMaxWidth().padding(top = TAB_STEP * back.size).zIndex(back.size + 2f).yearCardRiseIn(back.size, revealed)) {
                FrontCard(active, brief(active), actions.onDeleteYear != null, onView = { briefYear = active }, onDelete = { confirmYear = active })
            }
        }
    }

    briefYear?.let { y -> brief(y)?.let { YearBriefSheet(it.brief) { briefYear = null } } }
    confirmYear?.let { y ->
        val count = YearReportModel.datesInYear(request.days, y, request.calSystem).size
        ConfirmDrawer(
            ConfirmQuestion(tr("insights.annualReports.deleteYearConfirm", "year" to y, "count" to count), tr("insights.annualReports.deleteYearAria", "year" to y),
                tr("lockSettings.panel.cancelButton"), destructive = true),
            onConfirm = {
                confirmYear = null
                // The refusal under decoy lives in the action (null there); 0 is a real answer and never reads as success.
                val n = actions.onDeleteYear?.invoke(y) ?: 0
                if (n > 0) {
                    actions.onPing(com.dashtan.nativeapp.i18n.I18n.t("insights.annualReports.deleteYearDone", mapOf("year" to y, "count" to n)))
                    selected = null
                } else actions.onPing(com.dashtan.nativeapp.i18n.I18n.t("insights.annualReports.deleteYearNothing"))
            },
            onCancel = { confirmYear = null })
    }
}

@Composable
private fun FrontCard(year: Int, brief: YearReportModel.YearBrief?, canDelete: Boolean, onView: () -> Unit, onDelete: () -> Unit) {
    val c = DashtanTheme.colors
    Box(Modifier.fillMaxWidth().heightIn(min = 190.dp)) {
        FileTab(fill = c.surface, stroke = c.text, stretch = true, modifier = Modifier.matchParentSize())
        // The PWA's year label: top:18px with lineHeight:'18px' (Insights.jsx FileCard).
        Text(LocaleDigits.toLocaleDigits(year.toString()), style = cssLine(DashtanDimens.fsBase, 18.sp), fontWeight = FontWeight.Bold, color = c.text,
            modifier = Modifier.padding(start = 16.dp, top = 18.dp))
        Column(Modifier.fillMaxWidth().padding(start = 18.dp, end = 18.dp, top = 70.dp, bottom = 16.dp)) {
            if (brief != null) {
                Text(tr("insights.annualReports.doctorReport"), fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text,
                    modifier = Modifier.padding(bottom = 6.dp))
                Text(brief.summary, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 19.sp, modifier = Modifier.padding(bottom = 12.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.End), verticalAlignment = Alignment.CenterVertically) {
                    if (canDelete) Trash(year, onDelete)
                    Box(Modifier.heightIn(min = 44.dp).clickable(onClick = onView), contentAlignment = Alignment.Center) {
                        Text(tr("insights.annualReports.viewReport"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.ctaText,
                            modifier = Modifier.clip(CircleShape).background(c.cta).padding(horizontal = 22.dp, vertical = 6.dp))
                    }
                }
            } else {
                Text(tr("insights.annualReports.noData"), fontSize = 13.sp, color = c.textDim)
                if (canDelete) Row(Modifier.fillMaxWidth().padding(top = 14.dp), horizontalArrangement = Arrangement.End) { Trash(year, onDelete) }
            }
        }
    }
}

@Composable
private fun Trash(year: Int, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    val label = tr("insights.annualReports.deleteYearAria", "year" to year)
    Box(Modifier.size(44.dp).clip(CircleShape).background(c.surface2).clickable(onClick = onClick).semantics { contentDescription = label },
        contentAlignment = Alignment.Center) { DIcon("trash", 16.dp, c.textDim) }
}

/**
 * The folder silhouette (Insights.jsx FILE_TAB_PATH, viewBox 295×181), its tab on the leading top edge.
 * Stretched, the tab and corners keep their size and only the body grows, so a tall card is not distorted.
 */
@Composable
private fun FileTab(fill: Color, stroke: Color, stretch: Boolean, modifier: Modifier) {
    val rtl = androidx.compose.ui.platform.LocalLayoutDirection.current == androidx.compose.ui.unit.LayoutDirection.Rtl
    Canvas(modifier) {
        val s = size.width / 295f
        val grow = if (stretch) maxOf(0f, size.height - 181f * s) else 0f
        fun x(v: Float) = if (rtl) size.width - v * s else v * s
        fun y(v: Float) = v * s + if (v > 60f) grow else 0f
        val p = Path().apply {
            moveTo(x(0.5f), y(166.5f))
            lineTo(x(0.5f), y(14.5f))
            cubicTo(x(0.5f), y(6.768f), x(6.768f), y(0.5f), x(14.5f), y(0.5f))
            lineTo(x(86.4651f), y(0.5f))
            cubicTo(x(91.5821f), y(0.5f), x(96.2914f), y(3.29159f), x(98.7472f), y(7.78062f))
            lineTo(x(113.78f), y(35.2589f))
            cubicTo(x(116.236f), y(39.7479f), x(120.945f), y(42.5395f), x(126.062f), y(42.5395f))
            lineTo(x(280.5f), y(42.5395f))
            cubicTo(x(288.232f), y(42.5395f), x(294.5f), y(48.8075f), x(294.5f), y(56.5395f))
            lineTo(x(294.5f), y(166.5f))
            cubicTo(x(294.5f), y(174.232f), x(288.232f), y(180.5f), x(280.5f), y(180.5f))
            lineTo(x(14.5f), y(180.5f))
            cubicTo(x(6.768f), y(180.5f), x(0.5f), y(174.232f), x(0.5f), y(166.5f))
            close()
        }
        drawPath(p, fill)
        drawPath(p, stroke, style = Stroke(1.dp.toPx()))
    }
}

/** VisitBrief (deferredPanels.jsx) for a year: the facts, the numbered questions and their evidence, where the full report lives, copy and close. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun YearBriefSheet(brief: VisitBriefModel.Brief, onClose: () -> Unit) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    // V2 (2026-12-06): `.drawer-overlay`'s rgba(0,0,0,.6) behind the sheet; Material's default scrim barely dimmed the page.
    ModalBottomSheet(onDismissRequest = onClose, containerColor = c.surface, scrimColor = Color.Black.copy(alpha = 0.6f)) {
        QuickLockBar()
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter).padding(bottom = 24.dp)) {
            Text(tr("visitBrief.dialog.title"), fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text, modifier = Modifier.padding(bottom = 14.dp))
            // V2 (2026-12-06): `.kv`, 10 above and below and a --line rule under every row (the facts are followed by
            // other divs, so the CSS's last-of-type exemption never matches: the last fact keeps its rule too).
            brief.facts.forEach { (k, v) ->
                Row(Modifier.fillMaxWidth().padding(vertical = 10.dp)) {
                    Text(k, Modifier.weight(1f), fontSize = DashtanDimens.fsSm, color = c.textDim)
                    Text(v, fontSize = DashtanDimens.fsSm, color = c.text)
                }
                Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
            }
            Text(tr("visitBrief.panel.questionsHeading"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text,
                modifier = Modifier.padding(top = 16.dp, bottom = 8.dp))
            brief.questions.forEachIndexed { i, (q, ev) ->
                Column(Modifier.padding(bottom = 12.dp)) {
                    Text("${LocaleDigits.toLocaleDigits((i + 1).toString())}. $q", fontSize = 13.sp, fontWeight = FontWeight.Bold, color = c.text)
                    ev?.let { Text(tr("visitBrief.panel.evidence", "ev" to it), fontSize = DashtanDimens.fsSm, color = c.textDim, modifier = Modifier.padding(top = 4.dp)) }
                }
            }
            Text(tr("visitBrief.panel.pointerNote", "reportTab" to tr("insights.annualReports.dataTabLabel")), fontSize = DashtanDimens.fsSm, color = c.textDim,
                lineHeight = 19.sp, modifier = Modifier.padding(vertical = 8.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.weight(1f)) { PageButton(tr("visitBrief.actions.copyButton")) { copyBrief(ctx, brief) } }
                Box(Modifier.weight(1f)) { PageButton(tr("visitBrief.actions.closeButton"), onClick = onClose) }
            }
        }
    }
}

/** The same text the PWA copies: header, facts, then the numbered questions and their evidence. */
private fun copyBrief(ctx: Context, brief: VisitBriefModel.Brief) {
    val lines = mutableListOf(com.dashtan.nativeapp.i18n.I18n.t("visitBrief.copy.header", mapOf("date" to DateCore.todayISO())), "")
    brief.facts.forEach { (k, v) -> lines += "$k: $v" }
    lines += listOf("", com.dashtan.nativeapp.i18n.I18n.t("visitBrief.copy.questionsHeader"))
    brief.questions.forEachIndexed { i, (q, ev) ->
        lines += "${LocaleDigits.toLocaleDigits((i + 1).toString())}. $q"
        ev?.let { lines += com.dashtan.nativeapp.i18n.I18n.t("visitBrief.copy.evidence", mapOf("ev" to it)) }
    }
    (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("brief", lines.joinToString("\n")))
    Haptics.pulse(ctx, com.dashtan.nativeapp.ui.model.HapticRule.COPY)
}
