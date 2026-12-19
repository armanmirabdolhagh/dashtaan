package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.DateText

/**
 * The doctor report (components.jsx MedicalReport and its tables: PbacReportTable, MrsReportTable,
 * DrspSummaryTable, DrspReportGrid, BBTChart's summary) as an ordered list of [Block]s — the same
 * blocks scripts/native-parity-report-golden.mjs reads off the rendered PWA report. Every rule about
 * WHAT the report says lives here and is golden-tested; [ReportPdf] only lays the blocks out on paper.
 * The sensitive parts (sex column, DRSP) appear only when switched on in the preview. Swift twin: ReportModel.swift.
 */
object ReportModel {
    sealed interface Block {
        data class Title(val text: String) : Block
        data class Meta(val text: String) : Block
        data class Stats(val items: List<Pair<String, String>>) : Block
        data class Alert(val text: String) : Block
        data class Heading(val text: String) : Block
        data class Subheading(val text: String) : Block
        data class Note(val text: String) : Block
        /**
         * A table. The DRSP grid also carries each column's phase («pre» / «post» / «mid», null for the item
         * and domain columns: the column fill) and each cell's mark («threshold» / «clear» / «midElevated»:
         * bold or tinted text), components.jsx DrspReportGrid's classes. Null for every other table.
         */
        data class Table(val head: List<String>, val rows: List<List<String>>,
                         val phases: List<String?>? = null, val marks: List<List<String?>>? = null) : Block
        /** DrspLegend: each item with the phase its swatch shows (null for the scale line, which has none). */
        data class Legend(val items: List<Pair<String?, String>>) : Block
        /**
         * A chart: its spoken summary (the golden compares this), and the points to draw. A BBT chart also
         * carries [bbt], everything BBTChart draws; the screens draw that ([com.dashtan.nativeapp.ui.BbtChart]),
         * the PDF still draws the points.
         */
        data class Chart(val label: String, val points: List<Pair<Int, Double>>, val range: ClosedFloatingPointRange<Double>, val line: Double?,
                         val bbt: BbtPlot? = null,
                         /** DrspCoreDomainChart: the words beside [line], the shaded windows, the gridline step, the last day on the axis. */
                         val lineLabel: String? = null, val bands: List<Band> = emptyList(), val tick: Double? = null, val lastDay: Int? = null) : Block
    }

    /** A shaded window on a DRSP chart, days [from]..[to] of the cycle. */
    data class Band(val phase: String, val from: Int, val to: Int)

    /** DrspReportGrid's colours (index.css .drsp-report-*), shared by the screen and the PDF. ARGB. */
    object DrspPaper {
        const val PRE = 0xFFFFF7F0; const val POST = 0xFFF0F4FF; const val MID = 0xFFF2F2F0
        const val THRESHOLD = 0xFFB04000; const val CLEAR = 0xFF4A7A4A; const val MID_ELEVATED = 0xFF6B5B00
        fun fill(phase: String?): Long? = when (phase) { "pre" -> PRE; "post" -> POST; "mid" -> MID; else -> null }
        fun ink(mark: String?): Long? = when (mark) { "threshold" -> THRESHOLD; "clear" -> CLEAR; "midElevated" -> MID_ELEVATED; else -> null }
        /** Bold for the two flagged marks; «clear» is tinted only. */
        fun bold(mark: String?) = mark == "threshold" || mark == "midElevated"
    }

    /** One temperature reading on the chart; [disturbed] = a logged disturbance or hormonal contraception that day. */
    data class BbtRead(val day: Int, val temp: Double, val disturbed: Boolean)

    /** BBTChart's words, already in her language. */
    data class BbtWords(val baseline: String, val cover: String, val mucus: String, val dayOne: String, val dayN: String, val disturbedMark: String)

    /**
     * components.jsx BBTChart's inputs, in the chart's own units (cycle days, °C): the readings, the mucus
     * lane (day to rung, dry 0 … eggwhite 4), the coverline and first high day from detectThermalShift, the baseline days
     * the coverline was taken from, and the axis range.
     */
    data class BbtPlot(
        val reads: List<BbtRead>,
        val mucus: List<Pair<Int, Int>>,
        val cover: Double?,
        val firstHighDay: Int?,
        val baselineDays: List<Int>,
        val lo: Double,
        val hi: Double,
        val maxDay: Int,
        val words: BbtWords,
    )

    /** ReportPreview.jsx's switches: everything sensitive is off unless she turns it on. */
    data class Include(val sex: Boolean = false, val drsp: Boolean = false, val drspDetail: Boolean = false)

    data class Request(
        val a: CycleEngine.AnalyzeResult,
        val days: Map<String, DayEntry>,
        val today: String,
        val calSystem: String,
        val include: Include,
        val drspEnabled: Boolean,
        val mrs: List<MrsArchive.Assessment>,
        val catalog: Catalog,
    )

    /** components.jsx: how much of the daily log and pain history the report carries. */
    const val LOG_WINDOW_CYCLES = 2
    const val LOG_ROW_CAP = 45
    const val PAIN_WINDOW_CYCLES = 3
    const val PAIN_ROW_CAP = 30
    const val PBAC_REPORT_PERIODS = 6
    /** BBTChart: the day axis always spans at least this many days (`Math.max(..., 14)`). */
    const val BBT_MIN_DAYS = 14
    const val MRS_REPORT_ROWS = 4
    const val HISTORY_ROWS = 6
    const val DRSP_REPORT_SPANS = 4
    const val DRSP_BLOCK_DAYS = 14
    /** engine.js ADOLESCENT_CYCLE_MIN_DAYS / MAX_DAYS. */
    const val ADOLESCENT_CYCLE_MIN_DAYS = 21
    const val ADOLESCENT_CYCLE_MAX_DAYS = 45

    private fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())
    private fun digits(v: Any): String = LocaleDigits.toLocaleDigits(v.toString(), I18n.locale)
    /** A number as JS prints it: 36.6, not 36.60; 37, not 37.0. */
    private fun jsNumber(d: Double): String = if (d == Math.floor(d) && kotlin.math.abs(d) < 1e15) d.toLong().toString() else d.toString()
    private fun join(vararg parts: String?): String = parts.filterNot { it.isNullOrBlank() }.joinToString(" ").replace(Regex("\\s+"), " ").trim()

    fun build(req: Request): List<Block> {
        val a = req.a
        val out = mutableListOf<Block>()
        out += Block.Title(t("medicalReport.header.title"))
        out += Block.Meta(t("medicalReport.header.meta", "date" to DateText.format(req.today, req.calSystem, withYear = true)))
        out += Block.Meta(t("medicalReport.header.disclaimer"))
        val intervals = a.cycleHistory.mapNotNull { it.cycleLen }.filter { it != 0 }
        out += Block.Stats(listOf(
            (if (!a.cycleLengthMeasured) "—" else digits(a.cycleLength)) to t("medicalReport.stat.avgCycleLength"),
            (if (!a.periodLengthMeasured) "—" else digits(a.periodLength)) to t("medicalReport.stat.avgPeriodLength"),
            SettingsModel.regularityLabel(a.regularity) to t("medicalReport.stat.regularityStatus"),
            digits(intervals.size) to t("medicalReport.stat.recordedCycles"),
        ))
        val ov = a.ovulationEvaluation
        val luteal = a.reportLuteal
        out += Block.Stats(listOf(
            (if (ov.evaluated > 0) "${digits(ov.confirmed)} / ${digits(ov.evaluated)}" else "—") to t("medicalReport.stat.confirmedOvulations"),
            (if (luteal.samples > 0 && luteal.avg != null) join(digits(luteal.avg) + t("medicalReport.stat.samplesSuffix", "n" to luteal.samples, "count" to luteal.samples)) else "—") to t("medicalReport.stat.lutealPhaseLength"),
            (if (intervals.isNotEmpty()) "${digits(intervals.min())}–${digits(intervals.max())}" else "-") to t("medicalReport.stat.cycleLengthRange"),
            (if (ForecastAndProfile.measuredIrregularity(a)) t(when (a.cycleLengthBand) { "short" -> "medicalReport.stat.frequent"; "long" -> "medicalReport.stat.infrequent"; else -> "medicalReport.stat.irregular" })
                else t("medicalReport.stat.normalRange")) to t("medicalReport.stat.regularityPattern"),
        ))
        irregularityAlert(a, intervals)?.let { out += it }
        a.noPeriodNote?.let { out += Block.Alert(join(t("medicalReport.alert.irregularLabel"), t("medicalReport.alert.noPeriodText", "days" to it.daysSince, "count" to it.daysSince))) }
        val chartCycle = pickChartCycle(a, req.days, req.today)
        chartCycle?.let { (s, e) -> out += Block.Heading(t("medicalReport.chart.heading")); out += bbtChart(req.days, s, e) }

        out += Block.Heading(t("medicalReport.history.heading"))
        out += historyTable(req)
        pbacTable(req)?.let { out.addAll(it) }
        mrsTable(req)?.let { out.addAll(it) }
        out.addAll(dailyLog(req, chartCycle != null))
        if (req.drspEnabled && req.include.drsp) {
            drspSummary(req)?.let { out.addAll(it) }
            if (req.include.drspDetail) out.addAll(drspGrid(req))
        }
        out.addAll(painTable(req))
        return out
    }

    private fun irregularityAlert(a: CycleEngine.AnalyzeResult, intervals: List<Int>): Block.Alert? {
        // Measured only (2026-12-16): the alert states "high variance", which her onboarding answer never measured.
        if (!(ForecastAndProfile.measuredIrregularity(a) || a.perimenopauseEarlySignal || a.perimenopauseLateSignal)) return null
        if (a.isHighlyIrregular && a.developmentallyNormal) {
            val outOfRange = intervals.any { it < ADOLESCENT_CYCLE_MIN_DAYS || it > ADOLESCENT_CYCLE_MAX_DAYS }
            return Block.Alert(join(t("medicalReport.alert.developmentalLabel"),
                if (a.pbacMenorrhagiaSignal) t("medicalReport.alert.developmentalHeavyBleeding") else null,
                t("medicalReport.alert.developmentalText"),
                if (outOfRange) t("medicalReport.alert.developmentalOutOfRange", "min" to ADOLESCENT_CYCLE_MIN_DAYS, "max" to ADOLESCENT_CYCLE_MAX_DAYS) else null))
        }
        val body = when {
            a.perimenopauseEarlySignal -> t("medicalReport.alert.perimenopauseEarlyText")
            a.perimenopauseLateSignal -> t("medicalReport.alert.perimenopauseLateText")
            a.cycleLengthBand == "short" -> t("medicalReport.alert.frequentText")
            a.cycleLengthBand == "long" -> t("medicalReport.alert.infrequentText")
            a.ovulationEvaluation.evaluated > 0 -> t("medicalReport.alert.irregularText")
            else -> t("medicalReport.alert.irregularTextNoBbt")
        }
        return Block.Alert(join(t("medicalReport.alert.irregularLabel"), body))
    }

    /** components.jsx pickChartCycle: the latest cycle with a confirmed shift, else the latest with any temperature. */
    fun pickChartCycle(a: CycleEngine.AnalyzeResult, days: Map<String, DayEntry>, today: String): Pair<String, String>? {
        val starts = a.starts
        if (starts.isEmpty()) return null
        val bounds = starts.mapIndexed { i, s -> s to (starts.getOrNull(i + 1) ?: DateCore.addISO(today, 1)) }
        bounds.lastOrNull { (s, e) -> CycleEngine.detectThermalShift(days, s, e) != null }?.let { return it }
        return bounds.lastOrNull { (s, e) -> days.any { (iso, d) -> iso >= s && iso < e && d.bbt != null } }
    }

    /** BBTChart: fewer than three readings is a sentence; otherwise the chart and its spoken summary. */
    fun bbtChart(days: Map<String, DayEntry>, start: String, end: String): Block {
        val reads = mutableListOf<Pair<Int, Double>>()
        val bbtReads = mutableListOf<BbtRead>()
        val mucus = mutableListOf<Pair<Int, Int>>()
        val mucusIds = listOf("dry", "moist", "sticky", "creamy", "eggwhite") // MUCUS_TYPES order
        var d = start
        while (d < end) {
            val dd = days[d]
            val day = DateCore.diff(start, d) + 1
            dd?.bbt?.let {
                reads += day to it
                bbtReads += BbtRead(day, it, dd.disturbances.isNotEmpty() || dd.hormonalContraception)
            }
            dd?.mucus?.let { m -> mucusIds.indexOf(m).takeIf { it >= 0 }?.let { mucus += day to it } }
            d = DateCore.addISO(d, 1)
        }
        if (reads.size < 3) return Block.Note(t("bbtChart.empty.text"))
        val shift = CycleEngine.detectThermalShift(days, start, end)
        val cover = shift?.coverline
        val peak = mucus.filter { it.second == mucusIds.size - 1 }.map { it.first }.lastOrNull()
        val label = t("bbtChart.aria.summary", "count" to reads.size) +
            (if (shift != null) t("bbtChart.aria.shiftConfirmed", "day" to DateCore.diff(start, shift.firstHigh) + 1, "cover" to digits(String.format(java.util.Locale.ROOT, "%.1f", cover)))
                else t("bbtChart.aria.shiftPending")) +
            (if (mucus.isNotEmpty()) t("bbtChart.aria.mucusTrack", "count" to mucus.size) else "") +
            (if (peak != null) t("bbtChart.aria.mucusPeak", "day" to peak) else "")
        val temps = reads.map { it.second } + listOfNotNull(cover)
        var lo = Math.floor((temps.min() - 0.1) * 10) / 10
        var hi = Math.ceil((temps.max() + 0.1) * 10) / 10
        if (hi - lo < 0.6) { val mid = (hi + lo) / 2; lo = mid - 0.3; hi = mid + 0.3 }
        val maxDay = (reads.map { it.first } + mucus.map { it.first } + BBT_MIN_DAYS).max()
        val baseline = shift?.baselineDates?.map { DateCore.diff(start, it) + 1 } ?: emptyList()
        val words = BbtWords(t("bbtChart.chart.baselineLabel", "count" to baseline.size), t("bbtChart.chart.coverLabel"),
            t("bbtChart.legend.mucus"), t("bbtChart.axis.dayOne"), t("bbtChart.axis.dayN", "day" to maxDay), t("bbtChart.chart.disturbedMark"))
        val plot = BbtPlot(bbtReads, mucus, cover, shift?.let { DateCore.diff(start, it.firstHigh) + 1 }, baseline, lo, hi, maxDay, words)
        return Block.Chart(join(label), reads, lo..hi, cover, plot)
    }

    private fun historyTable(req: Request): Block.Table {
        val a = req.a
        val rows = a.starts.mapIndexed { i, s -> Triple(s, a.lens.getOrNull(i), a.starts.getOrNull(i + 1)) }.takeLast(HISTORY_ROWS).reversed().map { (start, periodLen, next) ->
            val postpartum = a.bleedEpisodes.any { it.start == start && it.reason == "postpartum-lochia" }
            val ends = a.pregnancyEndBleedStarts
            val cycleCell = when {
                postpartum -> t("medicalReport.history.postpartumBleed")
                start in ends -> t("medicalReport.history.pregnancyEndBleed")
                next != null && next in ends -> t("medicalReport.history.pregnancy")
                next != null -> digits(DateCore.diff(start, next))
                else -> t("medicalReport.history.inProgress")
            }
            listOf(DateText.format(start, req.calSystem, withYear = true), cycleCell, periodLen?.let(::digits) ?: "-")
        }
        return Block.Table(listOf(t("medicalReport.history.startDate"), t("medicalReport.history.cycleLength"), t("medicalReport.history.periodLength")), rows)
    }

    private fun pbacTable(req: Request): List<Block>? {
        val periods = req.a.bleedEpisodes.filter { it.classification == "period" && it.pbacTotal != null }.takeLast(PBAC_REPORT_PERIODS).reversed()
        if (periods.isEmpty()) return null
        return listOf(
            Block.Heading(t("medicalReport.pbac.heading")),
            Block.Table(listOf(t("medicalReport.pbac.periodStart"), t("medicalReport.pbac.score"), t("medicalReport.pbac.reached")), periods.map { e ->
                listOf(DateText.format(e.start, req.calSystem, withYear = true), digits(e.pbacTotal!!),
                    t(if (e.pbacTotal!! >= CycleEngine.PBAC_MENORRHAGIA_THRESHOLD) "medicalReport.pbac.yes" else "medicalReport.pbac.no"))
            }),
            Block.Note(t("medicalReport.pbac.note")),
        )
    }

    private fun mrsTable(req: Request): List<Block>? {
        val rows = req.mrs.sortedByDescending { it.date }.take(MRS_REPORT_ROWS)
        if (rows.isEmpty()) return null
        return listOf(
            Block.Heading(t("insights.mrs.title")),
            Block.Table(listOf(t("medicalReport.mrs.date"), t("medicalReport.mrs.somatic"), t("medicalReport.mrs.psychological"), t("medicalReport.mrs.urogenital"), t("medicalReport.mrs.total")),
                rows.map { r -> val s = r.score; listOf(DateText.format(r.date, req.calSystem, withYear = true), digits(s.somatic), digits(s.psychological), digits(s.urogenital), digits(s.total)) }),
        )
    }

    private fun cycleDay(starts: List<String>, iso: String): String =
        starts.lastOrNull { iso >= it }?.let { digits(DateCore.diff(it, iso) + 1) } ?: "-"

    private fun dailyLog(req: Request, hasChart: Boolean): List<Block> {
        val a = req.a
        val days = req.days
        val includeSex = req.include.sex
        fun hasNonBbt(e: DayEntry) = !e.flow.isNullOrEmpty() || !e.lh.isNullOrEmpty() || e.symptoms.isNotEmpty() || e.pmsSymptoms.isNotEmpty() ||
            e.postSymptoms.isNotEmpty() || (includeSex && e.sex?.happened == true)
        val logFrom = if (a.starts.size >= LOG_WINDOW_CYCLES) a.starts[a.starts.size - LOG_WINDOW_CYCLES] else ""
        val logged = days.keys.sortedDescending().filter { d -> days[d]!!.let { hasNonBbt(it) || (it.bbt != null && it.bbt != 0.0) } }
        val window = logged.filter { it >= logFrom }
        val recent = window.filter { hasNonBbt(days[it]!!) || !hasChart }.take(LOG_ROW_CAP)
        val labels = (req.catalog.symptoms.all + req.catalog.symptoms.period + req.catalog.symptoms.pms + req.catalog.symptoms.postPeriod)
        fun symptomLabel(id: String) = labels.firstOrNull { it.id == id }?.labelKey?.let(I18n::t).orEmpty()
        val flowLabel = mapOf("spotting" to t("flow.label.spotting"), "light" to t("flow.label.light"), "medium" to t("flow.label.medium"), "heavy" to t("flow.label.heavy"))
        val lhLabel = mapOf("negative" to t("lhPicker.result.negative"), "positive" to t("lhPicker.result.positive"), "peak" to t("medicalReport.lhLabel.peak"))
        val head = listOf(t("medicalReport.dailyLog.date"), t("medicalReport.dailyLog.cycleDay"), t("medicalReport.dailyLog.bleedStatus"), t("medicalReport.dailyLog.bbt"),
            t("medicalReport.dailyLog.lh"), t("medicalReport.dailyLog.symptoms")) + (if (includeSex) listOf(t("medicalReport.dailyLog.sexActivity")) else emptyList())
        val rows = recent.map { iso ->
            val d = days[iso]!!
            fun level(id: String): Int? = d.sympLevels[id] ?: d.sympLevels.entries.firstOrNull { CycleEngine.canonSym(it.key) == id }?.value
            val symptoms = (d.symptoms + d.pmsSymptoms + d.postSymptoms).map(CycleEngine::canonSym).distinct().mapNotNull { id ->
                symptomLabel(id).takeIf { it.isNotEmpty() }?.let { label ->
                    label + when (level(id)) { 1 -> t("medicalReport.symptomSeverity.mild"); 3 -> t("medicalReport.symptomSeverity.severe"); else -> "" }
                }
            }.joinToString(t("medicalReport.symptomList.separator"))
            listOf(DateText.format(iso, req.calSystem), cycleDay(a.starts, iso), d.flow?.let { flowLabel[it] } ?: "-",
                d.bbt?.takeIf { it != 0.0 }?.let { digits(jsNumber(it)) } ?: "-", d.lh?.let { lhLabel[it] } ?: "-", symptoms.ifEmpty { "-" }) +
                (if (includeSex) listOf(if (d.sex?.happened == true) t("medicalReport.sex.logged") + when (d.sex.protection) {
                    "protected" -> t("medicalReport.sex.protected"); "unprotected" -> t("medicalReport.sex.unprotected"); else -> "" } else "-") else emptyList())
        }
        val out = mutableListOf<Block>(Block.Heading(t("medicalReport.dailyLog.heading")), Block.Table(head, rows.map { r -> r.map { join(it) } }))
        if (window.size < logged.size) out += Block.Note(t("medicalReport.dailyLog.windowNote"))
        if (hasChart && window.any { !hasNonBbt(days[it]!!) }) out += Block.Note(t("medicalReport.dailyLog.bbtOnlyNote"))
        return out
    }

    private fun drspSummary(req: Request): List<Block>? {
        val rows = VisitBriefModel.summarizeDrsp(req.a.drspItems, req.catalog).filter { it.domain != null }
        if (rows.none { it.state != "insufficient" }) return null
        fun result(s: VisitBriefModel.DrspSummary) = when (s.state) {
            "pattern" -> t("medicalReport.drspSummary.pattern", "passed" to s.passed, "evaluated" to s.evaluated, "count" to s.evaluated)
            "persistent" -> t("medicalReport.drspSummary.persistent", "persistent" to s.persistent, "evaluated" to s.evaluated, "count" to s.evaluated)
            "no-pattern" -> t("medicalReport.drspSummary.noPattern", "evaluated" to s.evaluated, "count" to s.evaluated)
            else -> t("medicalReport.drspSummary.insufficient")
        }
        return listOf(
            Block.Heading(t("medicalReport.drspSummary.heading")),
            Block.Table(listOf(t("drsp.reportGrid.itemColHeader"), t("drsp.reportGrid.domainColHeader"), t("medicalReport.drspSummary.result")),
                rows.map { s -> listOf(t(s.labelKey), req.catalog.drspDomainLabelKeys[s.domain]?.let(I18n::t) ?: "", result(s)) }),
            Block.Note(t("medicalReport.drspSummary.note")),
        )
    }

    /** buildDrspSpanLayout's phase rule: days 4–10 are the follicular window, the last 7 before the next onset the premenstrual one. */
    fun drspDayPhase(day: Int, length: Int?): String = when {
        day in 4..10 -> "post"
        length != null && day > 10 && day >= length - 7 -> "pre"
        else -> "mid"
    }

    /**
     * DrspReportGrid's cell emphasis: «pre» flags ≥4 (C-PASS dimension 1/2); «post» flags ≥4 (no clearance)
     * and tints ≤3 (cleared); «mid» is not part of C-PASS, so ≥4 gets its OWN mark, never «threshold».
     */
    fun drspCellMark(phase: String, rating: Int?): String? = when {
        rating == null -> null
        phase == "pre" -> if (rating >= 4) "threshold" else null
        phase == "post" -> if (rating <= 3) "clear" else "threshold"
        else -> if (rating >= 4) "midElevated" else null
    }

    private fun drspLegend() = Block.Legend(listOf(
        "pre" to t("drsp.reportGrid.legend.pre"), "post" to t("drsp.reportGrid.legend.post"),
        "mid" to t("drsp.reportGrid.legend.mid"), null to t("drsp.reportGrid.legend.scale")))

    private fun drspDayLabel(day: Int, phase: String, length: Int?): String = when (phase) {
        "post" -> "+" + digits(day)
        "pre" -> digits(day - length!!)
        else -> t("drsp.coreChart.dayAxisLabel", "day" to day)
    }

    private fun drspGrid(req: Request): List<Block> {
        val starts = req.a.starts
        if (starts.isEmpty()) return emptyList()
        val days = req.days
        val catalog = req.catalog
        data class Span(val onset: String, val next: String?, val length: Int?, val dayNums: List<Int>)
        val spans = starts.mapIndexed { i, onset ->
            val next = starts.getOrNull(i + 1)
            val last = if (next != null) DateCore.diff(onset, next) - 1 else DateCore.diff(onset, req.today) + 1
            Span(onset, next, next?.let { DateCore.diff(onset, it) }, (1..maxOf(0, last)).toList())
        }.filter { s -> s.dayNums.any { n -> days[DateCore.addISO(s.onset, n - 1)]?.drsp?.isNotEmpty() == true } }
        if (spans.isEmpty()) return listOf(Block.Heading(t("drsp.reportGrid.emptyHeading")), Block.Note(t("drsp.reportGrid.emptyBody")))
        val byN = catalog.drspItems.associateBy { it.n }
        val ordered = catalog.drspSourceOrder.mapNotNull { byN[it] }
        val groups = catalog.drspDomainOrder.mapNotNull { d -> ordered.filter { it.domain == d }.takeIf { it.isNotEmpty() }?.let { d to it } } +
            listOfNotNull(ordered.filter { it.domain == null }.takeIf { it.isNotEmpty() }?.let { "_unscored" to it })
        val out = mutableListOf<Block>(Block.Heading(t("drsp.reportGrid.introHeading")), Block.Note(t("drsp.reportGrid.introBody")))
        for (s in spans.takeLast(DRSP_REPORT_SPANS).reversed()) {
            out += Block.Subheading(join(t("drsp.reportGrid.spanTitle", "date" to DateText.format(s.onset, req.calSystem, withYear = true)) +
                (if (s.next == null) t("drsp.reportGrid.inProgressBadge") else "")))
            out += drspLegend()
            // DrspCoreDomainChart: the postmenstrual window always; the premenstrual one once the cycle has ended.
            val bands = listOf(Band("post", 4, 10)) + listOfNotNull(s.length?.let { l -> Band("pre", maxOf(1, l - 7), maxOf(1, l - 1)) })
            val lastDay = maxOf(s.dayNums.maxOrNull() ?: 1, 14)
            for (item in ordered.filter { it.core }.sortedBy { it.n }.let { core -> listOf(1, 4, 5, 7).mapNotNull { n -> core.firstOrNull { it.n == n } } }) {
                val reads = s.dayNums.mapNotNull { n -> days[DateCore.addISO(s.onset, n - 1)]?.drsp?.get(item.n)?.let { n to it.toDouble() } }
                val label = I18n.t(item.labelKey)
                out += if (reads.size < 2) Block.Note(t("drsp.coreChart.insufficientData", "item" to label))
                    else Block.Chart(t("drsp.coreChart.ariaSummary", "item" to label, "count" to reads.size), reads, 1.0..6.0, 3.5,
                        lineLabel = t("drsp.coreChart.cpassThreshold"), bands = bands, tick = 1.0, lastDay = lastDay)
            }
            for (block in s.dayNums.chunked(DRSP_BLOCK_DAYS)) {
                out += Block.Subheading(t("drsp.reportGrid.blockTitle", "from" to block.first(), "to" to block.last()))
                val head = listOf(t("drsp.reportGrid.itemColHeader"), t("drsp.reportGrid.domainColHeader")) + block.map { drspDayLabel(it, drspDayPhase(it, s.length), s.length) }
                val phases = block.map { drspDayPhase(it, s.length) }
                val rated = groups.flatMap { (key, items) -> items.mapIndexed { idx, item -> Triple(key, idx, item) } }
                val ratings = rated.map { (_, _, item) -> block.map { n -> days[DateCore.addISO(s.onset, n - 1)]?.drsp?.get(item.n) } }
                val rows = rated.mapIndexed { r, (key, idx, item) ->
                    val domainLabel = if (key == "_unscored") t("drsp.reportGrid.unscoredDomainLabel") else catalog.drspDomainLabelKeys[key]?.let(I18n::t) ?: key
                    listOf(join(I18n.t(item.labelKey) + (if (!item.scored) t("drsp.reportGrid.unscoredNote") else "")), if (idx == 0) domainLabel else "") +
                        ratings[r].map { it?.let(::digits) ?: "—" }
                }
                val marks = ratings.map { row -> listOf<String?>(null, null) + row.mapIndexed { i, v -> drspCellMark(phases[i], v) } }
                out += Block.Table(head, rows, phases = listOf<String?>(null, null) + phases, marks = marks)
            }
        }
        return out
    }

    private fun painTable(req: Request): List<Block> {
        val days = req.days
        val starts = req.a.starts
        // Any field, as the PWA's `Object.keys(pain).length > 0`: a day with only radiatesToLeg is a pain day.
        fun hasPain(p: CycleEngine.PainEntry?) = p != null && listOf(p.severity, p.location, p.side, p.duration, p.impact, p.relief, p.note, p.radiatesToLeg).any { it != null }
        val painDays = days.keys.sorted().filter { hasPain(days[it]?.pain) }
        val from = if (starts.size >= PAIN_WINDOW_CYCLES) starts[starts.size - PAIN_WINDOW_CYCLES] else ""
        val recent = painDays.filter { it >= from }
        if (recent.isEmpty()) return emptyList()
        fun label(prefix: String, v: String?) = v?.let { I18n.t("$prefix.$it").takeIf { s -> s != "$prefix.$it" } ?: it } ?: "-"
        val head = listOf(t("medicalReport.dailyLog.date"), t("medicalReport.dailyLog.cycleDay"), t("painCard.side.label"), t("medicalReport.pain.location"),
            t("medicalReport.pain.severity"), t("medicalReport.pain.duration"), t("medicalReport.pain.relief"), t("medicalReport.pain.impact"), t("medicalReport.pain.note"))
        val rows = recent.takeLast(PAIN_ROW_CAP).reversed().map { iso ->
            val p = days[iso]!!.pain!!
            listOf(DateText.format(iso, req.calSystem), cycleDay(starts, iso), label("pain.side", p.side),
                painLocationCell(if (p.location == "lower_back") t("medicalReport.painLocation.lowerBack") else label("pain.location", p.location), p.radiatesToLeg),
                p.severity?.let { label("pain.severity", it.toString()) } ?: "-", label("pain.duration", p.duration),
                label("pain.relief", p.relief), label("pain.impact", p.impact), join(p.note).ifEmpty { "-" })
        }
        val out = mutableListOf<Block>(Block.Heading(t("medicalReport.pain.heading")), Block.Table(head, rows))
        if (recent.size < painDays.size) out += Block.Note(t("medicalReport.pain.windowNote"))
        return out
    }

    /**
     * The pain table's location cell: the location, and under it «به پا تیر می‌کشه» when she marked
     * it (components.jsx MedicalReport: a <div> under the location in the same cell; added on the
     * PWA 2026-11-18, ported 2026-11-24). Only `true` is ever stored.
     */
    internal fun painLocationCell(location: String, radiatesToLeg: Boolean?): String =
        if (radiatesToLeg == true) "$location\n${t("painCard.radiatesToLeg.label")}" else location
}
