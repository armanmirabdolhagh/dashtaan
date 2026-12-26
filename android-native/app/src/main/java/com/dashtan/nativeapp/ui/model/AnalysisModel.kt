package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.DrspAndMrsEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.DateText
import kotlinx.serialization.Serializable

/**
 * «تحلیل کامل سیکل» (src/tabs/CycleAnalysis.jsx) as an ordered list of blocks: the red notes, each
 * section and the irregular-cycle guide's trigger, in the PWA's order and under its rules — which
 * section appears when, and every sentence in it. Golden-tested against the rendered PWA page
 * (analysis-golden.json): each block's [Block.tokens] are what the golden records. The screen paints
 * the blocks; it decides nothing. Twin of `AnalysisModel.swift`.
 */
object AnalysisModel {
    enum class Style { NOTE, SUBNOTE, SECTION_TITLE, BOX_TITLE, BOX_TEXT, SAFETY, PLAIN }
    data class Run(val text: String, val bold: Boolean)
    data class Tile(val value: String, val unit: String, val numeric: Boolean)
    /** [confirmed]: she said this cycle really was this long (`noMissedPeriod`); its detail offers the undo. */
    /** [month]: the month the cycle began in, drawn under its bar; null where it is left out to fit (2026-12-25). */
    data class Bar(val aria: String, val length: Int, val start: String, val periodLen: Int?, val confirmed: Boolean = false, val month: String? = null)

    /** CycleAnalysis.jsx CYCLE_BARS_MONTH_LABELS: the month names that fit side by side under the bars. */
    const val CYCLE_BARS_MONTH_LABELS = 4

    /**
     * CycleAnalysis.jsx `showsMonth` (2026-12-25): every bar names its month while they fit, then every second
     * or third, always counting from the NEWEST one so the latest month is always named.
     */
    fun barShowsMonth(i: Int, count: Int): Boolean {
        val step = (count + CYCLE_BARS_MONTH_LABELS - 1) / CYCLE_BARS_MONTH_LABELS
        return step > 0 && (count - 1 - i) % step == 0
    }

    /**
     * The bars' fill (index.css `.cycle-bar-fill`, 2026-12-25): at least 3:1 against the page in both themes
     * (WCAG 1.4.11). They were --surface-2 / #333, about 1.1:1 light and 1.5:1 dark.
     */
    const val BAR_FILL_LIGHT = 0xFF8A8A8A
    const val BAR_FILL_DARK = 0xFF757575

    /** WCAG contrast ratio of two opaque ARGB colours. */
    fun contrast(a: Long, b: Long): Double {
        fun lum(c: Long): Double {
            fun ch(v: Long): Double { val x = v / 255.0; return if (x <= 0.03928) x / 12.92 else Math.pow((x + 0.055) / 1.055, 2.4) }
            return 0.2126 * ch((c shr 16) and 0xFF) + 0.7152 * ch((c shr 8) and 0xFF) + 0.0722 * ch(c and 0xFF)
        }
        val (hi, lo) = listOf(lum(a), lum(b)).sortedDescending()
        return (hi + 0.05) / (lo + 0.05)
    }
    data class Meter(val label: String, val count: String, val fill: Double, val warning: Boolean, val toggle: String?, val explainer: String?)

    /** One piece of a block. [tokens] are the strings she reads and the spoken labels («@…»), in order. */
    sealed interface Item {
        val tokens: List<String>
        data class Head(val text: String, val icon: String?) : Item { override val tokens get() = listOf(text) }
        data class Text(val text: String, val style: Style) : Item { override val tokens get() = listOf(text) }
        /** Text with bold runs (the trend sentence): each run is its own token. */
        data class Rich(val runs: List<Run>) : Item { override val tokens get() = runs.map { it.text } }
        data class Tiles(val tiles: List<Tile>) : Item { override val tokens get() = tiles.flatMap { listOf(it.value, it.unit) } }
        data class Bars(val aria: String, val bars: List<Bar>, val average: Int) : Item {
            override val tokens get() = listOf("@$aria") + bars.map { "@${it.aria}" }
        }
        data class Series(val aria: String, val values: List<Double?>, val axis: List<String>, val energy: Boolean) : Item {
            override val tokens get() = listOf("@$aria") + axis
        }
        data class Chips(val chips: List<String>) : Item { override val tokens get() = chips }
        /** The BBT chart: its spoken summary and points, or the sentence shown under three readings. */
        data class Chart(val block: ReportModel.Block) : Item {
            override val tokens get() = when (block) {
                is ReportModel.Block.Chart -> listOf("@${block.label}")
                is ReportModel.Block.Note -> listOf(block.text)
                else -> emptyList()
            }
        }
        data class MeterRow(val meter: Meter) : Item { override val tokens get() = listOfNotNull(meter.label, meter.count, meter.toggle) }
        data class Row(val label: String, val count: String) : Item { override val tokens get() = listOf(label, count) }
        /** The skipped-cycle question: the sentence, both answers, and the hint "yes" reveals. */
        data class SkippedQuestion(val start: String, val text: String, val yes: String, val yesHint: String, val no: String) : Item {
            override val tokens get() = listOf(text, yes, no)
        }
        /** The irregular-cycle guide: the trigger line, and what it opens (adolescent variant when developmentally normal). */
        data class Guide(val header: String, val body: IrregularGuide, val adolescent: Boolean) : Item { override val tokens get() = listOf(header) }
        data object LineBreak : Item { override val tokens get() = emptyList<String>() }
    }

    enum class Kind(val id: String) { NOTE("note"), SECTION("section"), BOX("box"), GUIDE("guide") }
    data class Block(val kind: Kind, val items: List<Item>) {
        val tokens: List<String> get() = items.flatMap { it.tokens }.map(::norm).filter { it.isNotEmpty() }
    }

    /** content.<l>.js IRREGULAR_CYCLE_GUIDE (assets/content/irregularGuide.<l>.json). */
    @Serializable data class IrregularGuide(
        val title: String, val intro: String, val adultRange: String, val adolescentNote: String,
        val flagPoints: List<String>, val closing: String, val adolescentFlagPoints: List<String>, val adolescentClosing: String,
    )

    private val guideJson = kotlinx.serialization.json.Json { ignoreUnknownKeys = true }
    /** Parses a locale's guide JSON; the caller reads the asset (falling back to Persian, as the PWA's loader does). */
    fun parseGuide(text: String?): IrregularGuide? = text?.let { runCatching { guideJson.decodeFromString<IrregularGuide>(it) }.getOrNull() }

    data class Request(
        val a: CycleEngine.AnalyzeResult,
        val days: Map<String, DayEntry>,
        val calSystem: String,
        val drspEnabled: Boolean,
        val catalog: Catalog,
        val guide: IrregularGuide?,
    )

    /** CycleAnalysis.jsx constants. */
    const val CYCLE_BARS_MAX = 12
    const val SENSIPLAN_BASELINE_READINGS = 6
    private val SHIFT_RULE_NOTE_KEYS = mapOf("lowThirdValue" to "insights.bbtChart.ruleLowThird", "transientDrop" to "insights.bbtChart.ruleTransientDrop")
    private val JUDGED_STATES = setOf("pattern", "persistent", "no-pattern")
    private val COMMA_LOCALES = setOf("fa", "ar", "ur", "ps")

    private fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())
    private fun digits(v: Any): String = LocaleDigits.toLocaleDigits(v.toString(), I18n.locale)
    fun norm(s: String): String = s.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
    private fun fill(part: Int, whole: Int): Double = maxOf(8, CycleEngine.jsRound(part.toDouble() / whole * 100)) / 100.0

    fun symptomLabel(id: String, catalog: Catalog): String = catalog.symptomLabelKey(id)?.let { I18n.t(it) } ?: id

    fun build(req: Request): List<Block> {
        val a = req.a
        val days = req.days
        val catalog = req.catalog
        val out = mutableListOf<Block>()
        val completed = a.cycles.filter { it.cycleLen != null }
        // CycleAnalysis.jsx 2026-10-31: an unanswered skip-looking cycle stays out of the summary.
        val unconfirmedStarts = a.unconfirmedSkippedCycles.map { it.start }.toSet()
        val last3 = completed.filter { it.start !in unconfirmedStarts }.takeLast(3)
        val last3Periods = last3.mapNotNull { it.periodLen }
        val barRows = completed.takeLast(CYCLE_BARS_MAX)
        val cyc = ReportModel.pickChartCycle(a, days, DateCore.todayISO())
        val showOvulatory = a.priorCycles >= 2 && cyc != null

        if (a.cycleTrend != null || showOvulatory) {
            val items = mutableListOf<Item>()
            a.cycleTrend?.let { items += Item.Rich(trendRuns(it, a.regularity)) }
            if (a.cycleTrend != null && showOvulatory) items += Item.LineBreak
            if (showOvulatory) items += Item.Text(t("insights.cycleTrends.priorOvulatorySummary", "prior" to a.priorCycles, "ovulatory" to a.ovulatoryCycles, "count" to a.priorCycles), Style.PLAIN)
            out += Block(Kind.NOTE, items)
        }

        if (last3.size >= 2) {
            val avgCL = CycleEngine.jsRound(last3.mapNotNull { it.cycleLen }.average())
            val avgPL = if (last3Periods.isEmpty()) null else CycleEngine.jsRound(last3Periods.average())
            out += Block(Kind.SECTION, listOf(
                Item.Head(t("insights.summary3Cycles.title"), null),
                Item.Tiles(listOf(
                    Tile(digits(avgCL), t("insights.summary3Cycles.unitCycle"), true),
                    Tile(avgPL?.let { digits(it) } ?: "—", t("insights.summary3Cycles.unitPeriod"), avgPL != null),
                    Tile(SettingsModel.regularityLabel(a.regularity), t("insights.summary3Cycles.unitRegularity"), false))),
            ))
        }

        if (barRows.size >= 2) {
            val lens = barRows.mapNotNull { it.cycleLen }
            val bars = barRows.mapIndexed { i, r ->
                Bar(t("cycleHistoryChart.bar.ariaLabel", "index" to i + 1, "days" to (r.cycleLen ?: 0), "count" to (r.cycleLen ?: 0)), r.cycleLen ?: 0, r.start, r.periodLen,
                    confirmed = days[r.start]?.noMissedPeriod == true,
                    month = if (barShowsMonth(i, barRows.size)) com.dashtan.nativeapp.ui.DateText.month(r.start, req.calSystem) else null)
            }
            out += Block(Kind.SECTION, listOf(
                Item.Head(t("insights.cycleLength.title"), "drop"),
                Item.Bars(t("cycleHistoryChart.svg.ariaLabel", "avg" to a.cycleLength, "count" to a.cycleLength), bars, a.cycleLength),
                Item.Tiles(listOf(
                    Tile(digits(lens.min()), t("insights.analysis.shortestUnit"), true),
                    Tile(digits(a.cycleLength), t("insights.analysis.averageUnit"), true),
                    Tile(digits(lens.max()), t("insights.analysis.longestUnit"), true))),
            ))
        }

        // A cycle the engine sets aside as a probable missed log is ASKED about, newest first, between
        // the cycle-length section and the accuracy note (CycleAnalysis.jsx SkippedCycleQuestion).
        a.unconfirmedSkippedCycles.reversed().forEach { s ->
            out += Block(Kind.SECTION, listOf(
                Item.Head(t("insights.skippedCycle.title"), null),
                Item.SkippedQuestion(s.start,
                    t("insights.skippedCycle.text", "from" to DateText.format(s.start, req.calSystem, withYear = true), "days" to s.length, "multiple" to s.multiple, "count" to s.length),
                    t("insights.skippedCycle.yes"), t("insights.skippedCycle.yesHint"), t("insights.skippedCycle.no")),
            ))
        }

        val (accTitle, accSub) = accuracyNote(a)
        out += Block(Kind.NOTE, listOf(Item.Rich(listOf(Run(accTitle, true))), Item.LineBreak, Item.Text(accSub, Style.PLAIN)))

        val intensity = CycleAnalysisModel.periodIntensityByDay(a, days)
        if (intensity.count { it != null } >= 2) {
            out += Block(Kind.SECTION, listOf(
                Item.Head(t("insights.summary.periodIntensityLabel"), "bleeding"),
                Item.Series(t("insights.analysis.intensityAria"), intensity, listOf(digits(1), digits(intensity.size)), energy = false),
            ))
        }

        val energy = if (a.hasData) CycleAnalysisModel.energyByCycleDay(a, days) else emptyList()
        if (energy.any { it != null }) {
            val mid = CycleEngine.jsRound(energy.size / 2.0)
            out += Block(Kind.SECTION, listOf(
                Item.Head(t("insights.analysis.energyTitle"), "battery"),
                Item.Series(t("insights.analysis.energyAria"), energy, listOf(digits(1), digits(mid), digits(energy.size)), energy = true),
            ))
        }

        val top = CycleAnalysisModel.topSymptoms(days)
        if (top.isNotEmpty()) out += Block(Kind.SECTION, listOf(Item.Head(t("insights.analysis.topSymptomsTitle"), null), Item.Chips(top.map { symptomLabel(it, catalog) })))

        cyc?.let { out += bbtSection(days, it, req.calSystem) }

        val drsp = if (req.drspEnabled) VisitBriefModel.summarizeDrsp(a.drspItems, catalog) else emptyList()
        val judged = drsp.filter { it.state in JUDGED_STATES }
            .flatMap { s -> catalog.symptoms.drspIdToN.filterValues { it == s.n }.keys }.toSet()
        val chipPatterns = a.symptomPatterns.filter { CycleEngine.canonSym(it.id) !in judged }
        if (chipPatterns.isNotEmpty()) out += patternSection(chipPatterns, catalog)
        if (req.drspEnabled && drsp.isNotEmpty()) out += drspSection(drsp, a.drspSpans.lastOrNull(), catalog)
        if (a.symptomPatterns.isNotEmpty()) clusterSection(a.symptomPatterns, catalog)?.let { out += it }
        req.guide?.let { out += Block(Kind.GUIDE, listOf(Item.Guide(it.title + " " + t("irregularCycleGuide.trigger.suffix"), it, a.developmentallyNormal))) }
        return out
    }

    /** TrendSentence: the template with its numbers as bold runs, split where the placeholders sit. */
    fun trendRuns(trend: CycleEngine.CycleTrend, regularity: String): List<Run> {
        val marker = ""
        val from = digits(trend.olderAvg)
        val to = digits(trend.newerAvg)
        val (key, values) = when (trend.dir) {
            "shortening" -> "insights.trend.shortening" to listOf(from, to)
            "lengthening" -> "insights.trend.lengthening" to listOf(from, to)
            else -> (if (regularity == "irregular") "insights.trend.stableIrregular" else "insights.trend.stable") to listOf(to)
        }
        val sentence = if (values.size == 2) t(key, "from" to "${marker}0$marker", "to" to "${marker}1$marker", "count" to trend.newerAvg) else t(key, "avg" to "${marker}0$marker", "count" to trend.newerAvg)
        return sentence.split(marker).mapIndexedNotNull { i, part ->
            val k = part.toIntOrNull()
            when {
                i % 2 == 1 && k != null && k < values.size -> Run(values[k], true)
                part.isEmpty() -> null
                else -> Run(part, false)
            }
        }
    }

    /** accuracyNote: three states, about THE APP's accuracy, never her regularity. */
    fun accuracyNote(a: CycleEngine.AnalyzeResult): Pair<String, String> {
        val acc = ForecastAndProfile.summarizeCycleAccuracy(a.cycleIntervals)
        val err = acc.meanAbsError ?: 0.0
        return when {
            !acc.enoughData -> t("insights.accuracy.learningTitle") to t("insights.accuracy.learningSub")
            !a.predictionPending -> t("insights.accuracy.anchoredTitle") to t("insights.accuracy.anchoredSub", "days" to err, "count" to err)
            !acc.canPredict -> t("insights.accuracy.unreliableTitle") to t("insights.accuracy.unreliableSub", "days" to err, "count" to err)
            else -> t("insights.accuracy.title", "days" to err, "count" to err) to t("insights.accuracy.sub", "count" to acc.cycles, "tight" to acc.withinTight)
        }
    }

    private fun bbtSection(days: Map<String, DayEntry>, cyc: Pair<String, String>, calSystem: String): Block {
        val (start, end) = cyc
        val sh = CycleEngine.detectThermalShift(days, start, end)
        val notes = mutableListOf<Item>(Item.Text(
            sh?.let { t("insights.bbtChart.shiftConfirmedNote", "strength" to t(if (it.strength == "clear") "insights.bbtChart.shiftConfirmedClear" else "insights.bbtChart.shiftConfirmedWeak")) }
                ?: t("insights.bbtChart.shiftPendingNote"), Style.SUBNOTE))
        sh?.let { SHIFT_RULE_NOTE_KEYS[it.rule] }?.let { notes += Item.Text(t(it), Style.SUBNOTE) }
        if (sh != null && sh.baselineDates.size < SENSIPLAN_BASELINE_READINGS) {
            notes += Item.Text(t("insights.bbtChart.ruleThinBaseline", "count" to sh.baselineDates.size), Style.SUBNOTE)
        }
        var d = start
        var mucus = false
        while (d < end) { if (days[d]?.mucus != null) { mucus = true; break }; d = DateCore.addISO(d, 1) }
        if (mucus) notes += Item.Text(t("insights.bbtChart.mucusHint"), Style.SUBNOTE)
        return Block(Kind.SECTION, listOf(
            Item.Head(t("insights.bbtChart.title"), "thermo"),
            Item.Text(t("insights.bbtChart.cycleStart", "date" to DateText.format(start, calSystem, withYear = true)), Style.SUBNOTE),
            Item.Chart(ReportModel.bbtChart(days, start, end)),
        ) + notes)
    }

    private fun patternSection(patterns: List<CycleEngine.SymptomPattern>, catalog: Catalog): Block {
        val prem = patterns.filter { it.pattern == "premenstrual" }
        val mid = patterns.filter { it.pattern == "midcycle" }
        val recur = patterns.filter { it.pattern == "recurring" }
        val items = mutableListOf<Item>(Item.Head(t("insights.symptomPattern.title"), null), Item.Text(t("insights.symptomPattern.note"), Style.NOTE))
        if (prem.isNotEmpty()) {
            items += Item.Text(t("insights.symptomPattern.premTitle"), Style.SECTION_TITLE)
            for (p in prem) {
                val meta = catalog.symptomMetabolicNoteKeys[p.id]?.let { I18n.t(it) }
                val fill = maxOf(8, CycleEngine.jsRound((p.premMean ?: 0.0) * 100)) / 100.0
                items += Item.MeterRow(Meter(symptomLabel(p.id, catalog), t("insights.symptomPattern.inCycles", "count" to p.cycles),
                    fill, warning = false, toggle = meta?.let { t("insights.symptomPattern.toggleClose") }, explainer = meta))
            }
        }
        if (mid.isNotEmpty()) {
            items += Item.Text(t("insights.symptomPattern.midTitle"), Style.SECTION_TITLE)
            items += Item.Text(t("insights.symptomPattern.midNote"), Style.NOTE)
            for (p in mid) items += Item.Row(symptomLabel(p.id, catalog), t("insights.symptomPattern.inCycles", "count" to p.cycles))
        }
        if (recur.isNotEmpty()) {
            items += Item.Text(t("insights.symptomPattern.recurringTitle"), Style.SECTION_TITLE)
            items += Item.Text(t("insights.symptomPattern.recurringNote"), Style.NOTE)
            for (p in recur) items += Item.Row(symptomLabel(p.id, catalog), t("insights.symptomPattern.inCycles", "count" to p.cycles))
        }
        // every symptom 'insufficient' (CycleAnalysis.jsx, 2026-11-24)
        if (prem.isEmpty() && mid.isEmpty() && recur.isEmpty()) items += Item.Text(t("insights.symptomPattern.notYetNote"), Style.NOTE)
        return Block(Kind.SECTION, items)
    }

    private fun drspSection(summaries: List<VisitBriefModel.DrspSummary>, lastSpan: DrspAndMrsEngine.DrspSpanMeta?, catalog: Catalog): Block {
        val pattern = summaries.filter { it.state == "pattern" }
        val persistent = summaries.filter { it.state == "persistent" }
        val noPattern = summaries.filter { it.state == "no-pattern" }
        if (pattern.isEmpty() && persistent.isEmpty() && noPattern.isEmpty()) {
            val items = mutableListOf<Item>(Item.Text(t("insights.drsp.moreDetailsTitle"), Style.BOX_TITLE), Item.Text(t("insights.drsp.moreDetailsBody"), Style.BOX_TEXT))
            if (lastSpan != null && !lastSpan.adherent) {
                items += Item.Text(t("insights.drsp.progressPrem", "rated" to lastSpan.premRatedDays, "required" to lastSpan.premRequired, "count" to lastSpan.premRequired) + " " +
                    t("insights.drsp.progressPost", "rated" to lastSpan.postRatedDays, "required" to lastSpan.postRequired, "count" to lastSpan.postRequired), Style.BOX_TEXT)
            }
            return Block(Kind.BOX, items)
        }
        val flagged = (pattern + persistent).mapNotNull { it.domain }.toSet()
        val clear = noPattern.mapNotNull { it.domain }.filter { it !in flagged }.distinct()
        val items = mutableListOf<Item>(Item.Head(t("insights.drsp.title"), null), Item.Text(t("insights.drsp.note"), Style.NOTE))
        if (pattern.isNotEmpty() || persistent.isNotEmpty()) items += Item.Text(t("insights.drsp.safetyNote"), Style.SAFETY)
        for (s in pattern) items += Item.MeterRow(Meter(t(s.labelKey), t("insights.drsp.patternCount", "passed" to s.passed, "evaluated" to digits(s.evaluated), "count" to s.passed),
            fill(s.passed, s.evaluated), warning = false, toggle = null, explainer = null))
        for (s in persistent) items += Item.MeterRow(Meter(t(s.labelKey), t("insights.drsp.persistentCount", "persistent" to digits(s.persistent), "evaluated" to s.evaluated, "count" to s.evaluated),
            fill(s.persistent, s.evaluated), warning = true, toggle = null, explainer = null))
        if (persistent.isNotEmpty()) items += Item.Text(t("insights.drsp.persistentAdvice"), Style.NOTE)
        if (clear.isNotEmpty()) {
            val sep = if (I18n.baseLanguage(I18n.locale) in COMMA_LOCALES) "، " else ", "
            val names = clear.map { d -> catalog.drspDomainLabelKeys[d]?.let { I18n.t(it) } ?: d }
            items += Item.Text(t("insights.drsp.noPatternSummary", "domains" to names.joinToString(sep)), Style.NOTE)
        }
        val scale = catalog.drspScale.reversed().associate { it.v to it.labelKey }
        for (s in noPattern) {
            items += Item.Text(t("insights.drsp.noPatternItem", "name" to t(s.labelKey),
                "premLevel" to (s.typicalPremLevel?.let { scale[it] }?.let { t(it) } ?: ""),
                "postLevel" to (s.typicalPostLevel?.let { scale[it] }?.let { t(it) } ?: "")), Style.NOTE)
            items += Item.Text(t("insights.drsp.noPatternBasis", "premDays" to (s.typicalPremRatedDays ?: 0), "postDays" to (s.typicalPostRatedDays ?: 0), "count" to (s.typicalPremRatedDays ?: 0)), Style.SUBNOTE)
        }
        if (summaries.any { it.state == "insufficient" }) items += Item.Text(t("insights.drsp.insufficient"), Style.NOTE)
        return Block(Kind.SECTION, items)
    }

    /** ClusterNotes: a cluster shows once two or more of its symptoms have any cycle pattern on record. */
    private fun clusterSection(patterns: List<CycleEngine.SymptomPattern>, catalog: Catalog): Block? {
        val logged = patterns.map { it.id }.toSet()
        val matches = catalog.symptomClusterNotes.filter { c -> c.symptomIds.count { it in logged } >= 2 }
        if (matches.isEmpty()) return null
        return Block(Kind.SECTION, matches.flatMap { listOf(Item.Text(t(it.labelKey), Style.BOX_TITLE), Item.Text(t(it.textKey), Style.BOX_TEXT)) })
    }
}
