package com.dashtan.nativeapp.ui

import android.content.Context
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.MrsArchive
import com.dashtan.nativeapp.ui.model.ReportModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import java.io.FileOutputStream

/** What the report preview reads and writes: the analysis and days are the DISPLAY ones (decoy-stripped). */
data class ReportRequest(
    val vault: VaultState,
    val isDecoy: Boolean,
    val analysis: CycleEngine.AnalyzeResult,
    val displayDays: Map<String, CycleEngine.DayEntry>,
    val onReplaceVault: (VaultState) -> Unit,
    /** The header's ×: back to where she opened the report from. */
    val onClose: () -> Unit = {},
)

/** ReportPreview.jsx's switches, in its order: DRSP only when the form is on, the daily grid only under DRSP. */
fun reportOptions(drspEnabled: Boolean, include: Set<String>): List<Pair<String, String>> =
    listOf("sex" to "dataTab.pdf.sexLabel") +
        (if (drspEnabled) listOf("drsp" to "dataTab.pdf.drspLabel") else emptyList()) +
        (if (drspEnabled && "drsp" in include) listOf("drspDetail" to "dataTab.pdf.drspDetailLabel") else emptyList())

private fun ReportRequest.blocks(ctx: Context): List<ReportModel.Block> = ReportModel.build(ReportModel.Request(
    analysis, displayDays, DateCore.todayISO(), vault.displayPrefs.calSystem,
    ReportModel.Include("sex" in vault.reportInclude, "drsp" in vault.reportInclude, "drspDetail" in vault.reportInclude),
    vault.drspEnabled == true, MrsArchive.visible(vault.backupPassthroughJson, isDecoy), AppContent.catalog(ctx)))

/**
 * «گزارش پزشکی» (ReportPreview.jsx): the switches for what is sensitive (all off by default), the report
 * itself as she will hand it over, and only then the export button — the order is the argument: she has
 * seen what she is about to share. Export opens the phone's print window, from which she saves a PDF or
 * sends it, as the PWA's does.
 */
@Composable
fun ReportScreen(req: ReportRequest) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    val blocks = req.blocks(ctx)
    // A .notif-page: full screen over the header and nav (MainActivity), the head, then the page.
    NotifPage {
        NotifPageHead(tr("reportPreview.header.title"), tr("reportPreview.header.closeAriaLabel"), "reportPreview.header.closeGlyph", req.onClose)
        Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
            PageText(tr("reportPreview.header.intro"), dim = true)
            // .report-options: an outlined box with a checkbox per sensitive section.
            Column(Modifier.fillMaxWidth().border(1.dp, c.line, RoundedCornerShape(DashtanDimens.rSm)).padding(horizontal = 12.dp, vertical = 10.dp)) {
                Text(tr("dataTab.pdf.sensitiveTitle"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.text, modifier = Modifier.padding(bottom = 4.dp))
                reportOptions(req.vault.drspEnabled == true, req.vault.reportInclude).forEach { (key, label) ->
                    val on = key in req.vault.reportInclude
                    val text = tr(label)
                    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Checkbox) {
                        val next = if (!on) req.vault.reportInclude + key else req.vault.reportInclude - key - (if (key == "drsp") setOf("drspDetail") else emptySet())
                        req.onReplaceVault(req.vault.copy(reportInclude = next))
                    }.semantics { contentDescription = text; selected = on }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Box(Modifier.size(18.dp).clip(RoundedCornerShape(4.dp)).background(if (on) c.signal else Color.Transparent)
                            .border(1.5.dp, if (on) c.signal else c.textDim, RoundedCornerShape(4.dp)), contentAlignment = Alignment.Center) {
                            if (on) DIcon("check", 12.dp, Color.White)
                        }
                        Text(text, fontSize = DashtanDimens.fsSm, color = c.text)
                    }
                }
                Text(tr("dataTab.pdf.defaultNote"), fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 20.sp, modifier = Modifier.padding(top = 4.dp))
            }
            // .report-sheet: the document on white paper, in either theme, as it will print.
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(DashtanDimens.rSm)).background(Paper.sheet).padding(horizontal = 12.dp, vertical = 16.dp)) {
                ReportBlocks(blocks)
            }
            PageButton(tr("reportPreview.action.export"), primary = true) { printReport(ctx, blocks) }
            PageText(tr("reportPreview.action.hint"), dim = true)
        }
    }
}

/** The report on paper: the same blocks the PDF lays out, drawn with ReportControls.kt's .med-* pieces. */
@Composable
private fun ReportBlocks(blocks: List<ReportModel.Block>) {
    blocks.forEachIndexed { i, b ->
        when (b) {
            is ReportModel.Block.Title -> Text(b.text, fontSize = 22.sp, fontWeight = FontWeight.Medium, color = Paper.ink, lineHeight = 30.sp)
            is ReportModel.Block.Meta -> {
                Text(b.text, fontSize = 11.sp, color = Paper.dim, lineHeight = 18.sp, modifier = Modifier.padding(top = 6.dp))
                // .med-header ends in a heavy rule under the last meta line.
                if (blocks.getOrNull(i + 1) !is ReportModel.Block.Meta) Box(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 24.dp).height(2.dp).background(Paper.ink))
            }
            is ReportModel.Block.Heading -> Text(b.text, fontSize = 15.sp, fontWeight = FontWeight.Medium, color = Paper.ink, modifier = Modifier.padding(bottom = 10.dp))
            is ReportModel.Block.Subheading -> Text(b.text, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = Color(0xFF222222), modifier = Modifier.padding(bottom = 6.dp))
            is ReportModel.Block.Note -> Text(b.text, fontSize = 12.sp, color = Paper.dim, lineHeight = 20.sp, modifier = Modifier.padding(bottom = 12.dp))
            is ReportModel.Block.Alert -> Text(b.text, fontSize = 12.sp, color = Paper.ink, lineHeight = 22.sp,
                modifier = Modifier.fillMaxWidth().padding(bottom = 24.dp).clip(RoundedCornerShape(6.dp)).background(Paper.alertFill)
                    .border(1.dp, Paper.alertBorder, RoundedCornerShape(6.dp)).padding(horizontal = 12.dp, vertical = 10.dp))
            is ReportModel.Block.Chart -> MedCard {
                if (b.bbt != null) BbtChart(b, BbtInk.Mono) else PointChart(b, ChartInk(Paper.accent, Paper.dim, Paper.border))
            }
            // `.med-grid` (2026-11-15, product decision): two tiles a row, 10dp apart, padding 10/8, so no label or
            // number is split. Same in the PDF (ReportPdf.kt).
            is ReportModel.Block.Stats -> Column(Modifier.padding(bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                b.items.chunked(2).forEach { row ->
                    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        row.forEach { (v, l) ->
                            Column(Modifier.weight(1f).fillMaxHeight().border(1.dp, Paper.border, RoundedCornerShape(6.dp)).padding(horizontal = 8.dp, vertical = 10.dp),
                                horizontalAlignment = Alignment.CenterHorizontally) {
                                // A worded value («نوسان شدید (Irregular)») steps down so its Latin word is not split mid-word.
                                Text(v, fontSize = if (v.length > 8) 14.sp else 18.sp, fontWeight = FontWeight.Medium, color = Paper.ink, textAlign = TextAlign.Center,
                                    lineHeight = if (v.length > 8) 20.sp else 24.sp)
                                Text(l, fontSize = 10.sp, color = Paper.dim, textAlign = TextAlign.Center, lineHeight = 14.sp, modifier = Modifier.padding(top = 4.dp))
                            }
                        }
                        repeat(2 - row.size) { Spacer(Modifier.weight(1f)) }
                    }
                }
            }
            is ReportModel.Block.Table -> MedCard { MedTable(b.head, b.rows, b.phases, b.marks) }
            is ReportModel.Block.Legend -> MedLegend(b.items)
        }
    }
}

/** Hands the PDF to Android's print window (save as PDF, print, or send), as the PWA's window.print() does. */
private fun printReport(ctx: Context, blocks: List<ReportModel.Block>) {
    val name = "dashtan-report-${DateCore.todayISO()}"
    val rtl = isRtlLocale(I18n.locale)
    val adapter = object : PrintDocumentAdapter() {
        override fun onLayout(old: PrintAttributes?, new: PrintAttributes, cancel: CancellationSignal, cb: LayoutResultCallback, extras: Bundle?) {
            if (cancel.isCanceled) { cb.onLayoutCancelled(); return }
            cb.onLayoutFinished(PrintDocumentInfo.Builder("$name.pdf").setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), true)
        }
        override fun onWrite(pages: Array<out PageRange>, dest: ParcelFileDescriptor, cancel: CancellationSignal, cb: WriteResultCallback) {
            runCatching { FileOutputStream(dest.fileDescriptor).use { ReportPdf(ctx, rtl).write(blocks, it) } }
                .onSuccess { cb.onWriteFinished(arrayOf(PageRange.ALL_PAGES)) }
                .onFailure { cb.onWriteFailed(it.message) }
        }
    }
    (ctx.getSystemService(Context.PRINT_SERVICE) as PrintManager).print(name, adapter, PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build())
}
