package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.engine.DrspAndMrsEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.DateText

/**
 * «آماده‌سازی برای ویزیت» (deferredPanels.jsx generateMedicalBrief + components.jsx buildDoctorQuestions +
 * drsp.jsx summarizeDrspItems): a few facts and up to three questions for her doctor, each with the
 * evidence it rests on. The candidates are in the PWA's PRIORITY ORDER — the order is the clinical
 * judgement, so it is ported line for line and golden-tested (report-golden.json `brief`).
 * The postcoital question appears only when the report's sex switch is on. Swift twin: VisitBriefModel.swift.
 */
object VisitBriefModel {
    data class Brief(val facts: List<Pair<String, String>>, val questions: List<Pair<String, String?>>)

    data class Request(
        val a: CycleEngine.AnalyzeResult,
        val days: Map<String, DayEntry>,
        val today: String,
        val calSystem: String,
        val includeSex: Boolean,
        val catalog: Catalog,
    )

    private fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())

    /** generateMedicalBrief: null before the first logged period. */
    fun brief(req: Request): Brief? {
        val a = req.a
        if (!a.hasData || a.periodsCount < 1) return null
        val facts = mutableListOf<Pair<String, String>>()
        a.starts.lastOrNull()?.let { last ->
            facts += t("medicalBrief.fact.lastPeriod") to DateText.format(last, req.calSystem, withYear = true)
            facts += t("medicalBrief.fact.currentCycleDayLabel") to t("medicalBrief.fact.currentCycleDayValue", "days" to DateCore.diff(last, req.today) + 1, "count" to DateCore.diff(last, req.today) + 1)
        }
        val intervals = a.cycleHistory.mapNotNull { it.cycleLen }.filter { it != 0 }
        var cycle = t("medicalBrief.fact.cycleLengthValue", "avg" to a.cycleLength, "count" to a.cycleLength)
        if (intervals.size >= 2) cycle += t("medicalBrief.fact.cycleLengthRangeSuffix", "min" to intervals.min(), "max" to intervals.max())
        facts += t("medicalBrief.fact.cycleLength") to cycle
        facts += t("medicalBrief.fact.periodLength") to t("medicalBrief.fact.periodLengthValue", "avg" to a.periodLength, "count" to a.periodLength)
        facts += t("medicalBrief.fact.loggedCycles") to LocaleDigits.toLocaleDigits(a.cycleHistory.count { (it.cycleLen ?: 0) != 0 }.toString(), I18n.locale)
        return Brief(facts, questions(req, intervals))
    }

    /** Spotting the engine already explains (buildDoctorQuestions ATTRIBUTED_SPOTTING_REASONS). */
    private val ATTRIBUTED_SPOTTING_REASONS = setOf("ovulation-anchored", "fertile-signal", "personal-baseline",
        "personal-baseline-coldstart", "manual", "premenstrual-precursor", "postpartum-lochia")

    /** drsp.jsx DRSP_DOCTOR_PRECEDENCE_TIER: core emotional, then functional, then physical. */
    private val DRSP_TIER = mapOf("depression" to 1, "anxiety" to 1, "mood_lability" to 1, "anger" to 1,
        "interest" to 2, "concentration" to 2, "lethargy" to 2, "appetite" to 2, "sleep" to 2, "overwhelm" to 2, "physical" to 3)

    /** typical*: drsp.jsx summarizeDrspItem's typical levels (1–6, rounded mean over evaluated spans) and rated-day counts. */
    data class DrspSummary(val n: Int, val state: String, val passed: Int, val evaluated: Int, val persistent: Int, val domain: String?, val labelKey: String,
        val typicalPremLevel: Int? = null, val typicalPostLevel: Int? = null, val typicalPremRatedDays: Int? = null, val typicalPostRatedDays: Int? = null)

    private fun mean(xs: List<Double>): Double? = if (xs.isEmpty()) null else xs.average()
    /** drsp.jsx typicalLevel: the nearest anchor 1…6. */
    private fun level(m: Double?): Int? = m?.let { CycleEngine.jsRound(it).coerceIn(1, 6) }

    /** summarizeDrspItems: per item, its verdict across evaluated spans ('pattern' > 'persistent' > 'no-pattern'; < 2 spans: 'insufficient'). */
    fun summarizeDrsp(items: List<DrspAndMrsEngine.DrspItemSummary>, catalog: Catalog): List<DrspSummary> = items.mapNotNull { item ->
        val meta = catalog.drspItems.firstOrNull { it.n == item.n } ?: return@mapNotNull null
        val evaluated = item.spans.filter { it.verdict != "insufficient" }
        val passed = evaluated.count { it.verdict == "pass" }
        val persistent = evaluated.count { it.verdict != "pass" && it.dims?.severity == true && it.dims.clearance == false }
        val state = when {
            evaluated.size < 2 -> "insufficient"
            passed > 0 -> "pattern"
            persistent > 0 -> "persistent"
            else -> "no-pattern"
        }
        val any = evaluated.isNotEmpty()
        DrspSummary(item.n, state, passed, evaluated.size, persistent, meta.domain, meta.labelKey,
            typicalPremLevel = if (any) level(mean(evaluated.mapNotNull { it.premMean })) else null,
            typicalPostLevel = if (any) level(mean(evaluated.mapNotNull { it.postMean })) else null,
            typicalPremRatedDays = if (any) mean(evaluated.map { it.premRatedDays.toDouble() })?.let { CycleEngine.jsRound(it) } else null,
            typicalPostRatedDays = if (any) mean(evaluated.map { it.postRatedDays.toDouble() })?.let { CycleEngine.jsRound(it) } else null)
    }

    private fun questions(req: Request, intervals: List<Int>): List<Pair<String, String?>> {
        val a = req.a
        val days = req.days
        val out = mutableListOf<Pair<String, String?>>()

        severePainQuestion(days, days.keys.toList())?.let { out += it }
        a.noPeriodNote?.let { out += t("doctorQuestions.noPeriod.question") to t("doctorQuestions.noPeriod.ev", "days" to it.daysSince, "count" to it.daysSince) }
        a.offPeriodPainNote?.let {
            out += t("doctorQuestions.offPeriodPain.question") to
                (if (it.allMonths) t("doctorQuestions.offPeriodPain.evAll") else t("doctorQuestions.offPeriodPain.ev", "months" to it.months, "count" to it.months))
        }
        prolongedQuestion(a.cycles)?.let { out += it }
        if (req.includeSex) a.postcoitalBleedNote?.let { out += t("doctorQuestions.postcoital.question") to t("doctorQuestions.postcoital.ev", "count" to it.episodes) }

        val menorrhagia = menorrhagiaQuestion(a.bleedEpisodes, nearMenarche = a.pbacMenorrhagiaNearMenarche == true)
        menorrhagia?.let { out += it }
        if (menorrhagia == null) a.heavyFlowNote?.let {
            out += t("doctorQuestions.heavyFlow.question") to t("doctorQuestions.heavyFlow.ev", "periods" to it.periods, "evaluated" to it.evaluated, "count" to it.evaluated)
        }

        val perimenopause = a.perimenopauseEarlySignal || a.perimenopauseLateSignal
        // Not for her onboarding answer alone (2026-12-16): see ForecastAndProfile.measuredIrregularity.
        if (ForecastAndProfile.measuredIrregularity(a) && !a.developmentallyNormal && !perimenopause) {
            out += irregularityQuestion(Irregularity(a.cycleLengthBand, intervals, a.minCycle, a.maxCycle))
        }
        when (a.ovulationPatternNote) {
            "possible-anovulatory-pattern" -> out += t("doctorQuestions.anovulatory.question") to t("doctorQuestions.anovulatory.ev")
            "possible-short-luteal-pattern" -> out += t("doctorQuestions.shortLuteal.question") to t("doctorQuestions.shortLuteal.ev", "avgLuteal" to a.avgLuteal, "count" to a.avgLuteal)
            "possible-very-short-highphase" -> out += t("doctorQuestions.veryShortHighPhase.question") to t("doctorQuestions.veryShortHighPhase.ev")
        }

        val postcoitalShown = if (req.includeSex) a.postcoitalBleedNote?.adjacentStarts.orEmpty().toSet() else emptySet()
        val unexplained = a.bleedEpisodes.count { it.classification == "spotting" && it.reason !in ATTRIBUTED_SPOTTING_REASONS && it.start !in postcoitalShown }
        if (unexplained >= 2 && a.ovulatoryCycles >= 1 && !a.contraception && !a.developmentallyNormal) {
            out += t("doctorQuestions.unexplainedSpotting.question") to t("doctorQuestions.unexplainedSpotting.ev", "count" to unexplained)
        }
        if (a.hotFlashNote != null && !perimenopause) out += t("doctorQuestions.hotFlashes.question") to t("doctorQuestions.hotFlashes.ev")
        if (a.spottingPatternNote == "recurring-premenstrual-spotting") out += t("doctorQuestions.premenstrualSpotting.question") to t("doctorQuestions.premenstrualSpotting.ev")
        a.vaginalSymptomNote?.let { v ->
            val base = when (v.pattern) {
                "post-menstrual" -> "doctorQuestions.vaginal.postMenstrual"
                "premenstrual" -> "doctorQuestions.vaginal.premenstrual"
                "persistent" -> "doctorQuestions.vaginal.persistent"
                "no-cycle-anchor" -> "doctorQuestions.vaginal.noCycleAnchor"
                else -> null
            }
            if (base != null) out += t("$base.question") to t("$base.ev", "n" to v.count, "count" to v.count)
        }

        val drsp = summarizeDrsp(a.drspItems, req.catalog)
        fun bestOf(state: String) = drsp.filter { it.state == state }
            .sortedWith(compareBy<DrspSummary> { DRSP_TIER[it.domain] ?: Int.MAX_VALUE }.thenBy { it.n }).firstOrNull()
        fun domainLabel(s: DrspSummary) = s.domain?.let { req.catalog.drspDomainLabelKeys[it] }?.let(I18n::t) ?: t(s.labelKey)
        val pattern = bestOf("pattern")
        val persistent = bestOf("persistent")
        if (pattern != null) out += t("doctorQuestions.drspPattern.question", "domain" to domainLabel(pattern)) to
            t("doctorQuestions.drspPattern.ev", "passed" to pattern.passed, "evaluated" to pattern.evaluated, "count" to pattern.evaluated)
        else if (persistent != null) out += t("doctorQuestions.drspPersistent.question", "domain" to domainLabel(persistent)) to
            t("doctorQuestions.drspPersistent.ev", "persistent" to persistent.persistent, "evaluated" to persistent.evaluated, "count" to persistent.evaluated)

        if (a.perimenopauseEarlySignal) out += t("doctorQuestions.perimenopauseEarly.question") to t("doctorQuestions.perimenopauseEarly.ev")
        else if (a.perimenopauseLateSignal) out += t("doctorQuestions.perimenopauseLate.question") to t("doctorQuestions.perimenopauseLate.ev")

        a.painPatternNote?.let { p ->
            val cyclic = p.timing == "cyclic-with-menses"
            val f = p.flags
            var ev = if (f.intensity) t(if (cyclic) "doctorQuestions.painCyclic.ev" else "doctorQuestions.painNonCyclic.ev", "cycles" to p.cycles, "count" to p.cycles)
                else t(if (cyclic) "doctorQuestions.painCyclic.evLowIntensity" else "doctorQuestions.painNonCyclic.evLowIntensity", "cycles" to p.cycles, "count" to p.cycles)
            if (f.worsening) ev += t("doctorQuestions.painPattern.worseningSuffix")
            if (f.lingering) ev += t("doctorQuestions.painPattern.lingeringSuffix")
            if (f.reliefFailed) ev += t("doctorQuestions.painPattern.reliefFailedSuffix")
            if (f.dailyLifeImpact) ev += t("doctorQuestions.painPattern.dailyLifeImpactSuffix")
            out += t(if (cyclic) "doctorQuestions.painCyclic.question" else "doctorQuestions.painNonCyclic.question") to ev
        }
        return capped(out)
    }

    // ── Questions shared by the whole-history brief and the year brief (buildDoctorQuestions' priorities) ──

    /** The first three, or the fallback question when nothing fired. */
    fun capped(out: List<Pair<String, String?>>): List<Pair<String, String?>> =
        out.take(3).ifEmpty { listOf(t("doctorQuestions.fallback.question") to null) }

    /**
     * Priority 1: severe pain on two or more days. [order] is the order the PWA walks the days in;
     * Object.entries keeps insertion order and the sort is stable, so the first location to reach the top count wins.
     */
    fun severePainQuestion(days: Map<String, DayEntry>, order: List<String>): Pair<String, String?>? {
        val severe = order.filter { days[it]?.pain?.severity == 3 }
        if (severe.size < 2) return null
        val locLabels = mapOf("upper_abdomen" to t("pain.location.upper_abdomen"), "lower_abdomen" to t("pain.location.lower_abdomen"),
            "pelvic" to t("pain.location.pelvic"), "lower_back" to t("doctorQuestions.painLocation.lowerBack"))
        val counts = LinkedHashMap<String, Int>()
        severe.forEach { d -> days[d]?.pain?.location?.takeIf { it.isNotEmpty() }?.let { counts[it] = (counts[it] ?: 0) + 1 } }
        val dom = counts.entries.maxByOrNull { it.value }?.let { best -> counts.entries.first { it.value == best.value } }
        val overlap = severe.count { days[it]?.flow != null }
        var ev = t("doctorQuestions.severePain.evBase", "days" to severe.size, "count" to severe.size)
        if (dom != null) ev += t("doctorQuestions.severePain.evLocation", "location" to (locLabels[dom.key] ?: dom.key))
        if (overlap > 0) ev += t("doctorQuestions.severePain.evOverlap", "days" to overlap, "count" to overlap)
        return t("doctorQuestions.severePain.question") to ev
    }

    /** Priority 2: a period of eight days or more (FIGO). */
    fun prolongedQuestion(cycles: List<CycleEngine.CycleRow>): Pair<String, String?>? {
        val prolonged = cycles.count { (it.periodLen ?: 0) >= 8 }
        return if (prolonged >= 1) t("doctorQuestions.prolongedBleeding.question") to t("doctorQuestions.prolongedBleeding.ev", "count" to prolonged) else null
    }

    /** Priority 2b: a PBAC score at the menorrhagia threshold; the near-menarche wording when that flag is set. */
    fun menorrhagiaQuestion(episodes: List<CycleEngine.BleedEpisode>, nearMenarche: Boolean): Pair<String, String?>? {
        val menorrhagia = episodes.filter { it.classification == "period" && it.pbacPossibleMenorrhagia }
        if (menorrhagia.isEmpty()) return null
        val worst = menorrhagia.fold(menorrhagia[0]) { m, e -> if ((e.pbacTotal ?: 0) > (m.pbacTotal ?: 0)) e else m }
        val evBase = t("doctorQuestions.pbacMenorrhagia.evBase", "score" to worst.pbacTotal) +
            (if (menorrhagia.size > 1) t("doctorQuestions.pbacMenorrhagia.evCount", "count" to menorrhagia.size) else "") +
            t("doctorQuestions.pbacMenorrhagia.evNoChart")
        return if (nearMenarche) t("doctorQuestions.pbacMenorrhagiaNearMenarche.question") to evBase + t("doctorQuestions.pbacMenorrhagiaNearMenarche.evSuffix")
            else t("doctorQuestions.pbacMenorrhagia.question") to evBase
    }

    data class Irregularity(val band: String?, val intervals: List<Int>, val minCycle: Int, val maxCycle: Int)

    /** Priority 3's question and evidence (the caller decides whether it applies); min/max from the same intervals the count describes. */
    fun irregularityQuestion(r: Irregularity): Pair<String, String?> {
        val q = when (r.band) {
            "short" -> "doctorQuestions.frequentCycles.question"
            "long" -> "doctorQuestions.infrequentCycles.question"
            else -> "doctorQuestions.highIrregularity.question"
        }
        val ev = if (r.intervals.isNotEmpty()) t("doctorQuestions.highIrregularity.ev", "min" to r.intervals.min(), "max" to r.intervals.max(), "count" to r.intervals.size)
            else t("doctorQuestions.highIrregularity.ev", "min" to r.minCycle, "max" to r.maxCycle, "count" to 0)
        return t(q) to ev
    }
}
