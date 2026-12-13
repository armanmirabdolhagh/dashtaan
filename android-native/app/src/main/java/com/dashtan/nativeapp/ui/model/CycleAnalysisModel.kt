package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.core.DateCore.diff
import com.dashtan.nativeapp.engine.CycleEngine

/** The Cycle-analysis page's derived series (src/tabs/CycleAnalysis.jsx), held to the PWA by the rich golden. */
object CycleAnalysisModel {
    const val INTENSITY_PERIODS = 6
    const val INTENSITY_MAX_DAYS = 10
    const val TOP_SYMPTOMS_COUNT = 6
    private val FLOW_LEVEL = mapOf("spotting" to 1, "light" to 2, "medium" to 3, "heavy" to 4)

    /** Mean flow tier on each period day across her last real periods; null where nothing was logged. */
    fun periodIntensityByDay(a: CycleEngine.AnalyzeResult, days: Map<String, CycleEngine.DayEntry>): List<Double?> {
        val skip = a.pregnancyEndBleedStarts.toSet()
        val periods = a.starts.mapIndexedNotNull { i, s -> a.lens.getOrNull(i)?.let { s to it } }
            .filter { it.first !in skip }.takeLast(INTENSITY_PERIODS)
        if (periods.isEmpty()) return emptyList()
        val span = minOf(INTENSITY_MAX_DAYS, periods.maxOf { it.second })
        return (0 until span).map { d ->
            val tiers = periods.mapNotNull { (start, len) -> if (d < len) FLOW_LEVEL[days[addISO(start, d)]?.flow] else null }
            if (tiers.isEmpty()) null else tiers.average()
        }
    }

    /** Mean logged energy on each cycle day; each cycle walked only up to the next start. */
    fun energyByCycleDay(a: CycleEngine.AnalyzeResult, days: Map<String, CycleEngine.DayEntry>): List<Double?> {
        val length = a.cycleLength
        val byDay = List(length) { mutableListOf<Int>() }
        a.starts.forEachIndexed { i, start ->
            val next = a.starts.getOrNull(i + 1)
            val own = if (next != null) minOf(length, diff(start, next)) else length
            for (cd in 0 until own) days[addISO(start, cd)]?.energy?.let { byDay[cd].add(it) }
        }
        return byDay.map { if (it.isEmpty()) null else it.average() }
    }

    /** Most-logged stored symptom ids; ties by id (as the PWA since 2026-10-22). */
    fun topSymptoms(days: Map<String, CycleEngine.DayEntry>): List<String> {
        val counts = LinkedHashMap<String, Int>()
        for (d in days.values) for (id in d.symptoms + d.pmsSymptoms + d.postSymptoms) counts[id] = (counts[id] ?: 0) + 1
        return counts.entries.sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key })
            .take(TOP_SYMPTOMS_COUNT).map { it.key }
    }
}
