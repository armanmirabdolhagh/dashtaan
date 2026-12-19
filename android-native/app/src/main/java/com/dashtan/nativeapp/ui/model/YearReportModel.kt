package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.HijriCalendar
import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.DateText

/**
 * «گزارش‌های سالانه» on the Insights tab (Insights.jsx's year cards + deferredPanels.jsx
 * generateYearMedicalBrief): which years she has, each year's one-line summary, and the brief its
 * «مشاهده گزارش» opens — the doctor questions scoped to that year's cycles. Golden-tested against
 * yearbrief-golden.json in all three calendars. Swift twin: YearReportModel.swift.
 */
object YearReportModel {
    data class YearBrief(val year: Int, val summary: String, val brief: VisitBriefModel.Brief)
    data class Request(val a: CycleEngine.AnalyzeResult, val days: Map<String, DayEntry>, val year: Int, val calSystem: String)

    /** FIGO's adult band, and ACOG/AAP's wider one while her cycles are developmentally normal. */
    private val ADULT_BAND = 24..38
    private val ADOLESCENT_BAND = 21..45

    private fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())
    private fun digits(v: Int) = LocaleDigits.toLocaleDigits(v.toString(), I18n.locale)

    /** Insights.jsx yearOf: the year her calendar names for a date (Hijri falls back to Jalali without its table). */
    fun yearOf(iso: String, calSystem: String): Int {
        val p = iso.split("-").mapNotNull { it.toIntOrNull() }
        if (p.size != 3) return 0
        if (calSystem == "gregorian") return p[0]
        if (calSystem == "hijri") HijriCalendar.g2h(p[0], p[1], p[2])?.let { return it.year }
        return JalaliCalendar.g2j(p[0], p[1], p[2]).year
    }

    /** The years with a period start, newest first. */
    fun years(a: CycleEngine.AnalyzeResult, calSystem: String): List<Int> = a.starts.map { yearOf(it, calSystem) }.distinct().sortedDescending()

    /** The raw days a year's trashcan removes (the same yearOf as the card's label, so the two cannot disagree). */
    fun datesInYear(days: Map<String, DayEntry>, year: Int, calSystem: String): List<String> =
        DateCore.datesInYear(days, year) { yearOf(it, calSystem) }

    /**
     * App.jsx deleteDays: removes those days and writes a tombstone for every date asked (so a merge-import
     * cannot bring the year back), in one write. Nothing removed means nothing written: the caller reports 0.
     * The decoy refusal is the caller's (it lives in the action, not here).
     */
    fun withDaysDeleted(state: VaultState, isos: List<String>, now: Long): Pair<VaultState, Int> {
        val days = state.days.toMutableMap()
        val deleted = state.deleted.toMutableMap()
        var removed = 0
        for (iso in isos) {
            if (days.remove(iso) != null) removed++
            deleted[iso] = now
        }
        return if (removed == 0) state to 0 else state.copy(days = days, deleted = deleted) to removed
    }

    private fun mean(xs: List<Int>): Int? = if (xs.isEmpty()) null else CycleEngine.jsRound(xs.sum().toDouble() / xs.size)

    /** generateYearMedicalBrief: null when no cycle starts in that year. */
    fun brief(req: Request): YearBrief? {
        val a = req.a
        val history = a.cycles.filter { yearOf(it.start, req.calSystem) == req.year }
        if (history.isEmpty()) return null
        val periods = history.filter { it.periodLen != null }
        val firstStart = (periods.firstOrNull() ?: history.first()).start
        val lastStart = (periods.lastOrNull() ?: history.last()).start
        val intervals = history.mapNotNull { it.cycleLen }.filter { it != 0 }
        val lens = periods.filter { it.bleedOngoing != true }.mapNotNull { it.periodLen }
        val avgLen = mean(lens)
        val avgCl = mean(intervals)
        val firstDate = DateText.format(firstStart, req.calSystem, withYear = true)
        val lastDate = DateText.format(lastStart, req.calSystem, withYear = true)
        val facts = listOf(
            t("medicalBrief.year.factLoggedCycles", "year" to req.year) to digits(periods.size),
            t("medicalBrief.year.factAvgPeriodLength") to (avgLen?.let { t("medicalBrief.year.valueDaysOrDash", "avg" to it, "count" to it) } ?: "—"),
            t("medicalBrief.year.factAvgCycleLength") to (avgCl?.let { t("medicalBrief.year.valueDaysOrDash", "avg" to it, "count" to it) } ?: "—"),
            t("medicalBrief.year.factFirstPeriod") to firstDate,
            t("medicalBrief.year.factLastPeriod") to lastDate,
        )
        val summary = t("medicalBrief.year.summary", "year" to req.year, "count" to periods.size, "avgLen" to (avgLen?.let(::digits) ?: "—"),
            "avgCl" to (avgCl?.let(::digits) ?: "—"), "firstDate" to firstDate, "lastDate" to lastDate)
        return YearBrief(req.year, summary, VisitBriefModel.Brief(facts, questions(req, history, intervals)))
    }

    /**
     * buildDoctorQuestions as the year brief calls it: the year's period days and pain days, its cycles and
     * bleeds, its own irregularity verdict; every engine-wide note passed as absent.
     */
    private fun questions(req: Request, history: List<CycleEngine.CycleRow>, intervals: List<Int>): List<Pair<String, String?>> {
        val a = req.a
        val days = req.days
        // The PWA's walk order: each period's days in turn, then any other pain day of that year.
        val order = LinkedHashSet<String>()
        history.forEach { c -> c.periodLen?.let { len -> for (d in 0 until len) DateCore.addISO(c.start, d).takeIf { it in days }?.let(order::add) } }
        days.keys.sorted().filter { days[it]?.pain != null && yearOf(it, req.calSystem) == req.year }.forEach { order.add(it) }
        val yearDays = order.associateWith { days.getValue(it) }

        val band = if (a.developmentallyNormal) ADOLESCENT_BAND else ADULT_BAND
        val minCycle = intervals.minOrNull() ?: a.cycleLength
        val maxCycle = intervals.maxOrNull() ?: a.cycleLength
        val irregular = intervals.size >= 2 && (minCycle < band.first || maxCycle > band.last)
        val episodes = a.bleedEpisodes.filter { yearOf(it.start, req.calSystem) == req.year }

        val out = mutableListOf<Pair<String, String?>>()
        VisitBriefModel.severePainQuestion(yearDays, order.toList())?.let { out += it }
        VisitBriefModel.prolongedQuestion(history)?.let { out += it }
        VisitBriefModel.menorrhagiaQuestion(episodes, nearMenarche = false)?.let { out += it }
        if (irregular && !a.developmentallyNormal) {
            out += VisitBriefModel.irregularityQuestion(VisitBriefModel.Irregularity(null, intervals, minCycle, maxCycle))
        }
        return VisitBriefModel.capped(out)
    }
}
