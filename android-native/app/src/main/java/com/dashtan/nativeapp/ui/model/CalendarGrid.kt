package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.ForecastAndProfile

/**
 * What the Calendar grid paints, as data: a port of the cell and range-pill rules in
 * src/tabs/Calendar.jsx (stateOf, buildRunSpans, the fertile overlay and the cell classes).
 * Pure, so the rules are unit-tested without drawing anything; CalendarScreen only paints it.
 *
 * Precedence among a day's own state is period > spotting > predicted > pms (Calendar.jsx `stateOf`;
 * spotting is its own state since 2026-12-05, worklist item 7). The
 * fertile window is an independent overlay: a day can be both predicted-period and fertile, and
 * there its pill is drawn INSET inside the other one so the two outlines never land on each other.
 * A pill never crosses a week row. A run that carries on in the next or previous week is CUT there
 * (`cutStart`/`cutEnd`, Calendar.jsx `.cut-start`/`.cut-end`, 2026-12-25): that end is square and open,
 * so 11 | 12–18 reads as one range over two rows. A lone day is not a pill (the cell draws its own
 * circle) unless it is one end of such a longer run: then it is a one-day pill, so its cut end shows.
 */
object CalendarGrid {
    enum class RunKind { PERIOD, SPOTTING, PREDICTED, PMS, FERTILE, FERTILE_OPEN }

    data class Pill(
        val kind: RunKind,
        val colStart: Int,
        val colEnd: Int,
        val inset: Boolean,
        /** The run began in the previous week: the inline-start end is square and open. */
        val cutStart: Boolean = false,
        /** The run carries on in the next week: the inline-end end is square and open. */
        val cutEnd: Boolean = false,
    )

    data class Cell(
        /** null for the neighbouring months' dimmed, inert numbers. */
        val iso: String?,
        val dayNumber: Int,
        val isToday: Boolean = false,
        val period: Boolean = false,
        /** A logged spotting day: its own soft fill, not a period day (2026-12-05). */
        val spotting: Boolean = false,
        val predicted: Boolean = false,
        val pms: Boolean = false,
        val fertile: Boolean = false,
        val fertileOpen: Boolean = false,
        /** Part of a multi-day run: the row's pill paints the outline, not the cell. */
        val inRun: Boolean = false,
        val hasNote: Boolean = false,
        val hasHeart: Boolean = false,
        /** A day that has not happened: visible, but she cannot log on it. */
        val future: Boolean = false,
    ) {
        val isAdjacent: Boolean get() = iso == null

        /** The legend entries that describe this day, for a screen reader (Calendar.jsx dayStateKeys). */
        fun stateKeys(): List<String> = listOfNotNull(
            "insights.legend.today".takeIf { isToday },
            "calendar.legend.period".takeIf { period },
            "calendar.legend.spotting".takeIf { spotting },
            "calendar.legend.predicted".takeIf { predicted },
            "calendar.legend.pms".takeIf { pms },
            if (fertileOpen) "calendar.legend.fertileOpen" else "calendar.legend.fertile".takeIf { fertile },
        )
    }

    data class Row(val cells: List<Cell>, val pills: List<Pill>)

    data class Request(
        val month: ForecastAndProfile.CalendarMonthView,
        val forecast: ForecastAndProfile.ForecastWindowSets,
        val days: Map<String, DayEntry>,
        val today: String,
    )

    private data class Meta(val iso: String, val dayNumber: Int, val state: RunKind?, val fertileKey: Pair<RunKind, Boolean>?)

    fun build(req: Request): List<Row> {
        val m = req.month
        val f = req.forecast
        fun stateOf(iso: String): RunKind? = when {
            req.days[iso]?.flow == "spotting" -> RunKind.SPOTTING
            req.days[iso]?.flow != null -> RunKind.PERIOD
            iso in f.predictedPeriod -> RunKind.PREDICTED
            iso in f.pms -> RunKind.PMS
            else -> null
        }
        val metas = (1..m.total).map { d ->
            val iso = m.cellIso(d)
            val st = stateOf(iso)
            val fk = if (iso !in f.fertile || st == RunKind.PERIOD) null
            else (if (iso in f.fertileUnconfirmed) RunKind.FERTILE_OPEN else RunKind.FERTILE) to (st == RunKind.PMS || st == RunKind.PREDICTED || st == RunKind.SPOTTING)
            Meta(iso, d, st, fk)
        }

        val slots: List<Meta?> = List(m.firstDow) { null } + metas + List(m.trailDays.size) { null }
        val rows = mutableListOf<Row>()
        for (r in 0 until slots.size / 7) {
            val week = slots.subList(r * 7, r * 7 + 7)
            val statePills = runs(slots, r) { it?.state?.let { s -> s to false } }
            val fertilePills = runs(slots, r) { it?.fertileKey }
            val inRun = (statePills + fertilePills).flatMap { it.colStart..it.colEnd }.toSet()
            val cells = week.mapIndexed { col, meta ->
                if (meta == null) {
                    val slot = r * 7 + col
                    val n = if (slot < m.firstDow) m.leadDays[slot] else m.trailDays[slot - m.firstDow - m.total]
                    Cell(iso = null, dayNumber = n)
                } else cellOf(meta, f, req, col in inRun)
            }
            rows += Row(cells, statePills + fertilePills)
        }
        return rows
    }

    private fun cellOf(meta: Meta, f: ForecastAndProfile.ForecastWindowSets, req: Request, inRun: Boolean): Cell {
        val entry = req.days[meta.iso]
        val spotting = entry?.flow == "spotting"
        val period = entry?.flow != null && !spotting
        val predicted = !period && !spotting && meta.iso in f.predictedPeriod
        return Cell(
            iso = meta.iso,
            dayNumber = meta.dayNumber,
            isToday = meta.iso == req.today,
            period = period,
            spotting = spotting,
            predicted = predicted,
            pms = !period && !spotting && !predicted && meta.iso in f.pms,
            fertile = !period && meta.iso in f.fertile,
            fertileOpen = !period && meta.iso in f.fertileUnconfirmed,
            inRun = inRun,
            // The dot means "this day has a written note" and nothing else (Calendar.jsx, 2026-07-13).
            hasNote = !entry?.notes.isNullOrEmpty(),
            hasHeart = entry?.sex?.happened == true,
            future = meta.iso > req.today,
        )
    }

    /**
     * The pills of week row [row] (Calendar.jsx `buildRunSpans`): one per run of equal keys within the
     * row, cut where the same key carries on in the day before or after the row. Neighbour-month
     * slots are null, so a run is never cut at the month's edge, as on the web (it scans the month's
     * own days only).
     */
    private fun runs(slots: List<Meta?>, row: Int, keyOf: (Meta?) -> Pair<RunKind, Boolean>?): List<Pill> {
        val pills = mutableListOf<Pill>()
        val base = row * 7
        var i = 0
        while (i < 7) {
            val key = keyOf(slots[base + i])
            if (key == null) { i++; continue }
            var j = i
            while (j + 1 < 7 && keyOf(slots[base + j + 1]) == key) j++
            val cutStart = i == 0 && base > 0 && keyOf(slots[base - 1]) == key
            val cutEnd = j == 6 && base + 7 < slots.size && keyOf(slots[base + 7]) == key
            if (j > i || cutStart || cutEnd) pills += Pill(key.first, i, j, key.second, cutStart, cutEnd)
            i = j + 1
        }
        return pills
    }
}
