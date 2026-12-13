package com.dashtan.nativeapp.engine

import com.dashtan.nativeapp.core.DateCore
import kotlin.math.max

/**
 * engine.js `latenessContext` and `opkStartDay` (2026-11-01): two plain calculations that turn a general
 * wiki answer into "for you". Outside `analyze()` there as here, so no analyze golden moves. Numbers and
 * keys only; the words are WikiMoments' (PersonalAnswers.jsx). Golden: personal-golden.json
 * (scripts/native-parity-personal-golden.mjs). Swift twin: PersonalAnswers.swift.
 */
object PersonalAnswers {
    /** Complete cycles before "your cycles usually move by about X days" is worth saying. */
    const val LATE_CONTEXT_MIN_CYCLES = 3
    /** Only the most recent cycles describe her variation now. */
    const val PERSONAL_RECENT_CYCLES = 6
    /** LH surge ~14 days before the period, testing from 3 days before that: 17 days before the period. */
    const val OPK_DAYS_BEFORE_PERIOD = 17
    const val OPK_MIN_CYCLES = 2

    /** verdict: "withinUsual" | "beyondUsual" | "tooFewCycles". */
    data class Lateness(val daysPast: Int, val longestPast: Int?, val verdict: String)
    /** basis: "shortest" | "usual". */
    data class OpkStart(val startCycleDay: Int, val startDate: String, val basis: String)

    private fun median(xs: List<Double>): Double {
        val s = xs.sorted()
        val m = s.size / 2
        return if (s.size % 2 == 1) s[m] else (s[m - 1] + s[m]) / 2.0
    }

    // The IQR-filtered intervals the forecast uses, not raw cycleHistory, which keeps bleed-to-bleed
    // splits (engine.js recentCycleLengths, 2026-12-05).
    private fun recentCycleLengths(a: CycleEngine.AnalyzeResult): List<Int> =
        a.cycleIntervals.filter { it > 0 }.takeLast(PERSONAL_RECENT_CYCLES)

    /** "Am I late?" against her own variation; null when the usual date has not passed or there is nothing to say. */
    fun latenessContext(a: CycleEngine.AnalyzeResult?, today: String): Lateness? {
        if (a == null || !a.hasData || a.predictionsSuspended) return null
        val lastStart = a.lastStart ?: return null
        val daysPast = DateCore.diff(DateCore.addISO(lastStart, a.cycleLength), today)
        if (daysPast < 1) return null
        val lens = recentCycleLengths(a)
        if (lens.size < LATE_CONTEXT_MIN_CYCLES) return Lateness(daysPast, null, "tooFewCycles")
        // No usualShift (engine.js, removed 2026-12-05): the verdict answers "is this usual for me".
        val longestPast = max(0, lens.max() - a.cycleLength)
        return Lateness(daysPast, longestPast, if (daysPast <= longestPast) "withinUsual" else "beyondUsual")
    }

    /**
     * The cycle day to start ovulation tests. Null under hormonal contraception (`a.contraception` is
     * hormonal-only: a copper IUD leaves the surge intact), while predictions are suspended, or with fewer
     * than [OPK_MIN_CYCLES] complete cycles. Irregular cycles use the SHORTEST so an early surge is not missed.
     */
    fun opkStartDay(a: CycleEngine.AnalyzeResult?): OpkStart? {
        if (a == null || !a.hasData || a.predictionsSuspended || a.contraception) return null
        val lastStart = a.lastStart ?: return null
        val lens = recentCycleLengths(a)
        if (lens.size < OPK_MIN_CYCLES) return null
        val irregular = a.regularity == "irregular" || a.regularity == "fairlyRegular"
        val base = if (irregular) lens.min() else CycleEngine.jsRound(median(lens.map { it.toDouble() }))
        val startCycleDay = max(1, base - OPK_DAYS_BEFORE_PERIOD)
        return OpkStart(startCycleDay, DateCore.addISO(lastStart, startCycleDay - 1), if (irregular) "shortest" else "usual")
    }
}
