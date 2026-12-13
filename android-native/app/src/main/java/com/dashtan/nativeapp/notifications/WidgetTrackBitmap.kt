package com.dashtan.nativeapp.notifications

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.DashPathEffect
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import androidx.core.content.res.ResourcesCompat
import com.dashtan.nativeapp.R
import com.dashtan.nativeapp.ui.model.InsightsModel

/**
 * The cycle widget's bar: the Insights phase track (InsightsScreen.kt `PhaseTrack`), drawn into a
 * bitmap because a widget cannot run Compose. Same geometry source (`InsightsModel.phaseTrack`), same
 * order and colours (period, fertile, the unconfirmed fertile tail dashed, PMS), and the numbered
 * "today" disc on its line, in Vazirmatn. Percentages run from the START edge: right in RTL.
 * Dark colours only: the widget's own background is the app's dark ink (widget_bg.xml).
 */
object WidgetTrackBitmap {
    /** The bar's width when the launcher has not said how wide the widget is (four cells less padding). */
    const val DEFAULT_WIDTH_DP = 226f
    const val HEIGHT_DP = 50f

    // DarkDashtanColors (ui/theme): surface2, signal, fertileLine, pms, text, bg.
    private const val SURFACE_2 = 0xFF242424.toInt()
    private const val SIGNAL = 0xFFCC4429.toInt()
    private const val FERTILE = 0xFFB07FF7.toInt()
    private const val PMS = 0xFF5E97DD.toInt()
    private const val TEXT = 0xFFF5F5F5.toInt()
    private const val INK = 0xFF141414.toInt()

    private const val DISC_DP = 22f
    private const val STEM_W_DP = 2f
    private const val STEM_H_DP = 5f
    private const val BAR_H_DP = 10f
    private const val TICK_GAP_DP = 2f
    private const val DISC_TEXT_SP = 11f
    private const val TICK_TEXT_SP = 9f

    /**
     * Drawn at the widget's own width (`widthDp`), never scaled afterwards: a scaled bitmap shrank the
     * disc and its number on a narrow widget. Its height is fixed ([HEIGHT_DP]).
     */
    fun draw(ctx: Context, t: InsightsModel.PhaseTrack, rtl: Boolean, widthDp: Float = DEFAULT_WIDTH_DP): Bitmap {
        val d = ctx.resources.displayMetrics.density
        val sp = ctx.resources.displayMetrics.scaledDensity
        val w = widthDp.coerceIn(80f, 600f) * d
        val bmp = Bitmap.createBitmap(w.toInt(), (HEIGHT_DP * d).toInt(), Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val bold = runCatching { ResourcesCompat.getFont(ctx, R.font.vazirmatn_bold) }.getOrNull() ?: Typeface.DEFAULT_BOLD
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)

        val disc = DISC_DP * d
        val barTop = disc + STEM_H_DP * d
        val barH = BAR_H_DP * d
        fun x(pct: Double): Float = (w * pct / 100).toFloat().let { if (rtl) w - it else it }

        // The bar: a full-radius track, then the segments in the app's order.
        val r = barH / 2
        paint.color = SURFACE_2
        c.drawRoundRect(RectF(0f, barTop, w, barTop + barH), r, r, paint)
        fun seg(startPct: Double, widthPct: Double, color: Int, dashed: Boolean = false) {
            if (widthPct <= 0) return
            val a = x(startPct); val b = x(startPct + widthPct)
            val rect = RectF(minOf(a, b), barTop, maxOf(a, b), barTop + barH)
            paint.color = color
            if (dashed) {
                paint.style = Paint.Style.STROKE
                paint.strokeWidth = 1.5f * d
                paint.pathEffect = DashPathEffect(floatArrayOf(6f, 5f), 0f)
                c.drawRoundRect(rect, r, r, paint)
                paint.style = Paint.Style.FILL; paint.pathEffect = null
            } else c.drawRoundRect(rect, r, r, paint)
        }
        seg(0.0, t.periodW, SIGNAL)
        seg(t.fertileStart, t.fertileW, FERTILE)
        seg(t.fertileOpenStart, t.fertileOpenW, FERTILE, dashed = true)
        seg(t.pmsStart, t.pmsW, PMS)

        // Today: a numbered disc on a stem, standing over its day; kept whole inside the bitmap.
        val cx = x(t.todayPct).coerceIn(disc / 2, w - disc / 2)
        paint.color = TEXT
        c.drawRect(cx - STEM_W_DP * d / 2, disc - 1, cx + STEM_W_DP * d / 2, barTop + 1, paint)
        c.drawCircle(cx, disc / 2, disc / 2, paint)
        paint.color = INK
        paint.typeface = bold
        paint.textSize = DISC_TEXT_SP * sp
        paint.textAlign = Paint.Align.CENTER
        val fm = paint.fontMetrics
        c.drawText(t.todayLabel, cx, disc / 2 - (fm.ascent + fm.descent) / 2, paint)

        // The first and last day under the bar's two ends.
        paint.color = TEXT
        paint.textSize = TICK_TEXT_SP * sp
        val tickY = barTop + barH + TICK_GAP_DP * d - paint.fontMetrics.ascent
        t.ticks.forEach { (pct, label) ->
            val atStart = pct < 50
            val alignLeft = atStart != rtl
            paint.textAlign = if (alignLeft) Paint.Align.LEFT else Paint.Align.RIGHT
            c.drawText(label, if (alignLeft) 0f else w, tickY, paint)
        }
        return bmp
    }
}
