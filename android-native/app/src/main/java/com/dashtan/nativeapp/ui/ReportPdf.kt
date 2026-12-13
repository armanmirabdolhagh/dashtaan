package com.dashtan.nativeapp.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Typeface
import android.graphics.pdf.PdfDocument
import android.text.Layout
import android.text.StaticLayout
import android.text.TextDirectionHeuristics
import android.text.TextPaint
import androidx.core.content.res.ResourcesCompat
import com.dashtan.nativeapp.R
import com.dashtan.nativeapp.ui.model.ReportModel
import java.io.OutputStream

/**
 * Lays [ReportModel]'s blocks out as an A4 PDF (the PWA prints the same report through the browser).
 * Black on white, Vazirmatn, right-to-left for an RTL locale; tables repeat nothing and break between
 * rows; a chart is a polyline in a box with its dashed reference line. Nothing here decides WHAT the
 * report says — that is ReportModel, golden-tested against the PWA.
 */
class ReportPdf(private val context: Context, private val rtl: Boolean) {
    private val pageW = 595
    private val pageH = 842
    private val margin = 36f
    private val width get() = pageW - 2 * margin

    private val regular: Typeface = ResourcesCompat.getFont(context, R.font.vazirmatn_regular) ?: Typeface.DEFAULT
    private val bold: Typeface = ResourcesCompat.getFont(context, R.font.vazirmatn_bold) ?: Typeface.DEFAULT_BOLD
    private fun paint(size: Float, isBold: Boolean = false, grey: Boolean = false) = TextPaint(Paint.ANTI_ALIAS_FLAG).apply {
        textSize = size; typeface = if (isBold) bold else regular; color = if (grey) Color.rgb(85, 85, 85) else Color.BLACK
    }
    private val line = Paint().apply { color = Color.rgb(200, 200, 200); strokeWidth = 0.6f; style = Paint.Style.STROKE }

    private val doc = PdfDocument()
    private var page: PdfDocument.Page? = null
    private var canvas: Canvas? = null
    private var y = 0f
    private var pageNo = 0

    private fun newPage() {
        page?.let(doc::finishPage)
        pageNo += 1
        page = doc.startPage(PdfDocument.PageInfo.Builder(pageW, pageH, pageNo).create())
        canvas = page!!.canvas
        y = margin
    }

    private fun ensure(h: Float) { if (canvas == null || y + h > pageH - margin) newPage() }

    private fun layout(text: String, p: TextPaint, w: Float): StaticLayout =
        StaticLayout.Builder.obtain(text, 0, text.length, p, w.toInt().coerceAtLeast(1))
            .setAlignment(Layout.Alignment.ALIGN_NORMAL)
            .setTextDirection(if (rtl) TextDirectionHeuristics.RTL else TextDirectionHeuristics.LTR)
            .setLineSpacing(2f, 1f).build()

    private fun text(s: String, p: TextPaint, gapAfter: Float = 6f) {
        val l = layout(s, p, width)
        ensure(l.height.toFloat())
        canvas!!.save(); canvas!!.translate(margin, y); l.draw(canvas!!); canvas!!.restore()
        y += l.height + gapAfter
    }

    fun write(blocks: List<ReportModel.Block>, out: OutputStream) {
        newPage()
        for (b in blocks) when (b) {
            is ReportModel.Block.Title -> text(b.text, paint(16f, isBold = true), 4f)
            is ReportModel.Block.Meta -> text(b.text, paint(9f, grey = true), 2f)
            is ReportModel.Block.Heading -> { y += 8f; text(b.text, paint(11f, isBold = true), 4f) }
            is ReportModel.Block.Subheading -> text(b.text, paint(9.5f, isBold = true), 3f)
            is ReportModel.Block.Note -> text(b.text, paint(8f, grey = true), 6f)
            is ReportModel.Block.Alert -> { y += 4f; text(b.text, paint(9f, isBold = true), 8f) }
            // Two to a row, as the PWA's printed `.med-grid` (2026-11-15): one line per label and value.
            is ReportModel.Block.Stats -> b.items.chunked(2).forEach { pair -> table(listOf(pair.map { it.second }), listOf(pair.map { it.first }), 9f) }
            is ReportModel.Block.Table -> table(listOf(b.head), b.rows, 7.5f, b.phases, b.marks)
            is ReportModel.Block.Legend -> legend(b.items)
            is ReportModel.Block.Chart -> chart(b)
        }
        page?.let(doc::finishPage)
        doc.writeTo(out)
        doc.close()
    }

    /** Equal columns; the first column runs from the reading side. Breaks between rows, never inside one. */
    private fun table(head: List<List<String>>, rows: List<List<String>>, size: Float,
                      phases: List<String?>? = null, marks: List<List<String?>>? = null) {
        val cols = (head + rows).maxOfOrNull { it.size } ?: return
        val colW = width / cols
        fun row(cells: List<String>, isHead: Boolean, rowMarks: List<String?>?) {
            // DrspReportGrid: a cell's mark sets its ink and weight; the column's phase fills it.
            val ls = cells.mapIndexed { i, s ->
                val mark = rowMarks?.getOrNull(i)
                val p = paint(size, isBold = isHead || ReportModel.DrspPaper.bold(mark))
                ReportModel.DrspPaper.ink(mark)?.let { p.color = it.toInt() }
                layout(s, p, colW - 6f)
            }
            val h = (ls.maxOfOrNull { it.height } ?: 0) + 6f
            ensure(h)
            val c = canvas!!
            ls.forEachIndexed { i, l ->
                val x = if (rtl) margin + width - (i + 1) * colW else margin + i * colW
                ReportModel.DrspPaper.fill(phases?.getOrNull(i))?.let { argb ->
                    c.drawRect(x, y, x + colW, y + h, Paint().apply { color = argb.toInt(); style = Paint.Style.FILL })
                }
                c.save(); c.translate(x + 3f, y + 3f); l.draw(c); c.restore()
            }
            c.drawLine(margin, y + h, margin + width, y + h, line)
            y += h
        }
        head.forEach { row(it, true, null) }
        rows.forEachIndexed { r, cells -> row(cells, false, marks?.getOrNull(r)) }
        y += 6f
    }

    /** DrspLegend: one line per item, a 7pt swatch at its reading start for the three windows. */
    private fun legend(items: List<Pair<String?, String>>) {
        for ((phase, s) in items) {
            val sw = if (phase != null) 11f else 0f
            val l = layout(s, paint(7.5f, grey = true), width - sw)
            ensure(l.height.toFloat())
            val c = canvas!!
            ReportModel.DrspPaper.fill(phase)?.let { argb ->
                val x = if (rtl) margin + width - 7f else margin
                c.drawRect(x, y + 2f, x + 7f, y + 9f, Paint().apply { color = argb.toInt(); style = Paint.Style.FILL })
                c.drawRect(x, y + 2f, x + 7f, y + 9f, line)
            }
            c.save(); c.translate(if (rtl) margin else margin + sw, y); l.draw(c); c.restore()
            y += l.height + 2f
        }
        y += 4f
    }

    private fun chart(b: ReportModel.Block.Chart) {
        val h = 120f
        ensure(h + 24f)
        val c = canvas!!
        val left = margin; val top = y; val w = width
        c.drawRect(left, top, left + w, top + h, line)
        val maxDay = b.lastDay ?: maxOf(b.points.maxOf { it.first }, 14)
        val lo = b.range.start; val hi = b.range.endInclusive
        fun px(day: Int) = left + 8 + (day - 1f) / (maxDay - 1f) * (w - 16)
        fun py(v: Double) = (top + 8 + (hi - v) / (hi - lo) * (h - 16)).toFloat()
        // DrspCoreDomainChart's windows, under the line.
        b.bands.forEach { band ->
            ReportModel.DrspPaper.fill(band.phase)?.let { argb ->
                c.drawRect(px(band.from), top + 1f, px(band.to), top + h - 1f, Paint().apply { color = argb.toInt(); style = Paint.Style.FILL })
            }
        }
        b.line?.let { ref ->
            c.drawLine(left, py(ref), left + w, py(ref), Paint().apply { color = Color.GRAY; strokeWidth = 0.8f; style = Paint.Style.STROKE; pathEffect = DashPathEffect(floatArrayOf(4f, 3f), 0f) })
            // «آستانه C-PASS», right-aligned just above the line (the chart itself is never mirrored).
            b.lineLabel?.let { s ->
                val p = paint(6.5f, grey = true)
                c.drawText(s, left + w - 4f - p.measureText(s), py(ref) - 3f, p)
            }
        }
        val path = Path()
        b.points.forEachIndexed { i, (d, v) -> if (i == 0) path.moveTo(px(d), py(v)) else path.lineTo(px(d), py(v)) }
        c.drawPath(path, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK; strokeWidth = 1.2f; style = Paint.Style.STROKE })
        val dot = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.BLACK }
        b.points.forEach { (d, v) -> c.drawCircle(px(d), py(v), 1.8f, dot) }
        y += h + 4f
        text(b.label, paint(7.5f, grey = true), 8f)
    }
}
