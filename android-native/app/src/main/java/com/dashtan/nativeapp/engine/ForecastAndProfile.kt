package com.dashtan.nativeapp.engine

import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.core.DateCore.diff
import com.dashtan.nativeapp.core.DateCore.laterISO
import com.dashtan.nativeapp.core.DateCore.pad
import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.engine.CycleEngine.AnalyzeResult
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile
import java.time.LocalDate
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.roundToInt

/**
 * Pure Kotlin port of:
 * - `src/forecast.js`
 * - `src/calendarMonth.js`
 * - `src/cycle-accuracy.js`
 * - `src/cycleHeadline.js`
 * - `src/profileControls.js`
 *
 * Verified line-by-line against the JS source files:
 * - `summarizeCycleAccuracy(intervals)`: Leave-one-out (LOO) absolute error calculation with
 *   `ACCURACY_MIN_CYCLES = 3`, `ACCURACY_STOP_PREDICTING_DAYS = 7`, `ACCURACY_TIGHT_DAYS = 2`.
 * - `nextPeriodHeadline(a, today)`: Switches from a single-day countdown to a range (`withinDays` /
 *   `daysUntilRange`) when `predictionPending && accuracy.enoughData && !accuracy.canPredict`.
 * - `LIFE_STAGE_OPTIONS` (`['menarche', 'pregnant', 'postpartum', 'perimenopause', 'reproductive', 'undisclosed']`)
 *   and `INTENT_OPTIONS` (`['literacy', 'symptoms', 'avoid', 'conceive', 'bleeding', 'patterns', 'clinical', 'undecided']`)
 *   with `EXCLUSIVE_INTENTS = setOf("literacy", "undecided")` and `toggleIntent`.
 * - `DRSP_AUTO_INTENTS = setOf("symptoms", "patterns")` and `DRSP_AUTO_LIFE_STAGES = setOf("reproductive",
 *   "perimenopause", "pregnant", "postpartum")` (excluding `"menarche"` and `"undisclosed"`).
 * - `drspPromptWindowOpen(profile, a)`: Counts completed cycles since `drspPromptSince` (`< 3` cycles,
 *   `DRSP_PROMPT_CYCLES = 3`), not calendar days.
 * - `DAY_TAB_IDS = listOf("clinical", "bleed", "discharge", "energy", "symptoms", "sex")` (6 tabs,
 *   where `drsp` lives inside `energy` and `pain` lives inside `symptoms`), `orderDayTabs`, and
 *   `rankLogControls` (with decoy flow-only filter and `menarche` minimum-viable fast log).
 */
object ForecastAndProfile {

    // --- 1. Forecast & Claim Gates (`src/forecast.js`) ---

    const val FORECAST_CYCLES = 4
    const val MAX_WINDOW_DAYS = 120
    const val MUCUS_PEAK_FERTILE_DAYS_AFTER = 3
    const val LH_SURGE_FERTILE_DAYS_AFTER = 2

    data class FertileWindowRange(
        val start: String,
        val end: String,
        /** The likely days are estimateStart..estimateEnd; the rest of the window is only not known to be infertile. */
        val estimateStart: String,
        val estimateEnd: String,
        val open: Boolean,
        val mode: String,             // "conservative" | "estimate"
        val basis: String,            // "temperature" | "signs" | "calendar"
        val unconfirmed: Boolean,
        val unconfirmedFrom: String?,
        /** A calendar window held open until a temperature shift (forecast.js, 2026-11-15). */
        val heldForShift: Boolean = false
    )

    data class ForecastWindowSets(
        val predictedPeriod: Set<String>,
        val fertile: Set<String>,
        val fertileUnconfirmed: Set<String>,
        val pms: Set<String>
    )

    data class DayForecastState(
        val bleeding: Boolean,
        val predictedPeriod: Boolean,
        val fertile: Boolean,
        val fertileUnconfirmed: Boolean,
        val pms: Boolean
    )

    private fun addRange(set: MutableSet<String>, fromIso: String, toIso: String) {
        var iso = fromIso
        var n = 0
        while (iso <= toIso && n < MAX_WINDOW_DAYS) {
            set.add(iso)
            iso = addISO(iso, 1)
            n++
        }
    }

    fun estimatedFertileEnd(a: AnalyzeResult): String? {
        val calendarEnd = if (a.lastStart != null && a.calendarFertileOffsets != null) {
            addISO(a.lastStart, a.calendarFertileOffsets.to)
        } else null
        val mucusEnd = a.mucusPeakDate?.let { addISO(it, MUCUS_PEAK_FERTILE_DAYS_AFTER) }
        val surgeEnd = a.lhSurgeDate?.let { addISO(it, LH_SURGE_FERTILE_DAYS_AFTER) }
        return listOf(calendarEnd, mucusEnd, surgeEnd).fold(a.fertileStart) { acc, candidate ->
            laterISO(acc, candidate)
        }
    }

    private const val CALENDAR_RULE_MIN_CYCLES = 6
    private const val FIRST_UNPROTECTED_DAY_OFFSET = 5 // cycle day 6
    private const val STEADY_MIN_CYCLES = 3

    private fun todayOf(a: AnalyzeResult): String? = a.nextStart?.let { next -> a.daysToNext?.let { addISO(next, -it) } }

    /** Where a conservative window opens: the engine's own start, or cycle day 6 while her history cannot support a later one. */
    private fun conservativeStart(a: AnalyzeResult): String {
        val start = a.fertileStart!!
        val lastStart = a.lastStart ?: return start
        if (a.cycleIntervals.size >= CALENDAR_RULE_MIN_CYCLES && !a.isHighlyIrregular) return start
        return minOf(addISO(lastStart, FIRST_UNPROTECTED_DAY_OFFSET), start)
    }

    /** The last day a conservative window must cover: the day before the predicted period, or today once that has passed. */
    private fun lastUnconfirmedDay(a: AnalyzeResult): String? =
        laterISO(a.nextStart?.let { addISO(it, -1) }, if (a.predictionPending) todayOf(a) else null)

    fun currentFertileWindow(a: AnalyzeResult?): FertileWindowRange? {
        if (a == null || !a.hasData || a.predictionsSuspended || a.fertileStart == null || a.fertileEnd == null) {
            return null
        }
        val open = a.ovulationStatus == "pending"
        val mode = if (a.fertileWindowMode == "estimate") "estimate" else "conservative"
        val lastBeforePeriod = a.nextStart?.let { addISO(it, -1) }
        if (!open) {
            val basis = if (a.ovulationStatus == "early") "calendar" else "temperature"
            // Avoiding pregnancy, every day not known to be infertile is in the window (forecast.js 2026-12-23, E6).
            val holdOpen = basis == "calendar" && mode == "conservative"
            val start = if (holdOpen) conservativeStart(a) else a.fertileStart
            return FertileWindowRange(
                start = start,
                end = if (holdOpen) laterISO(a.fertileEnd, lastUnconfirmedDay(a)) ?: a.fertileEnd else a.fertileEnd,
                estimateStart = a.fertileStart,
                estimateEnd = a.fertileEnd,
                open = false,
                mode = mode,
                basis = basis,
                unconfirmed = holdOpen,
                unconfirmedFrom = if (holdOpen) start else null,
                heldForShift = holdOpen && a.bbtLoggedThisCycle > 0
            )
        }
        fun capped(iso: String?): String? =
            if (iso != null && lastBeforePeriod != null && iso > lastBeforePeriod) lastBeforePeriod else iso

        val estimateEnd = laterISO(a.fertileStart, capped(estimatedFertileEnd(a))) ?: a.fertileStart
        val end = if (mode == "estimate") {
            estimateEnd
        } else {
            laterISO(laterISO(estimateEnd, a.fertileEnd), lastUnconfirmedDay(a)) ?: estimateEnd
        }
        val unconfirmedFrom = if (end > estimateEnd) addISO(estimateEnd, 1) else null
        return FertileWindowRange(
            start = if (mode == "estimate") a.fertileStart else conservativeStart(a),
            end = end,
            estimateStart = a.fertileStart,
            estimateEnd = estimateEnd,
            open = true,
            mode = mode,
            basis = "signs",
            unconfirmed = unconfirmedFrom != null,
            unconfirmedFrom = unconfirmedFrom
        )
    }

    /** forecast.js fertileCountdownDates (2026-12-23): (start, end) the headline may count down to; no end while unconfirmed. */
    fun fertileCountdownDates(a: AnalyzeResult): Pair<String?, String?> {
        val w = currentFertileWindow(a)
        return if (w == null || !w.unconfirmed) a.fertileStart to a.fertileEnd else w.start to null
    }

    /** forecast.js fertileStartsOnPeriod (2026-12-05): the window opens TODAY while she is bleeding (a short cycle). */
    fun fertileStartsOnPeriod(a: AnalyzeResult?, today: String): Boolean =
        a != null && a.fertileStart != null && a.fertileStart == today && a.phase == "menstrual"

    /** forecast.js fertileWindowCalendarOnlyIrregular (2026-12-05): conservative, calendar basis, irregular. */
    fun fertileWindowCalendarOnlyIrregular(a: AnalyzeResult?): Boolean {
        if (a == null || a.fertileWindowMode != "conservative" || a.regularity != "irregular") return false
        return currentFertileWindow(a)?.basis == "calendar"
    }

    /** forecast.js fertileAlertTextKey: the card text and the push body, one choice; the bleeding-day text wins. */
    fun fertileAlertTextKey(a: AnalyzeResult?, today: String): String = when {
        fertileStartsOnPeriod(a, today) -> "feed.alert.fertileAlert.textOnPeriod"
        fertileWindowCalendarOnlyIrregular(a) ->
            if (currentFertileWindow(a)?.heldForShift == true) "feed.alert.fertileAlert.textIrregularLogging"
            else "feed.alert.fertileAlert.textIrregular"
        else -> "feed.alert.fertileAlert.text"
    }

    fun fertilityClaimApplies(a: AnalyzeResult): Boolean =
        !a.contraception || a.missedDoseActive || a.emergencyContraceptionActive

    fun phaseClaimBlocked(a: AnalyzeResult?): Boolean =
        a == null ||
            a.predictionsSuspended ||
            a.noPeriodNote != null ||
            a.noPeriodAskNote != null ||
            a.unusuallyLongCycle ||
            a.injectableLate != null ||
            a.recentPregnancyEnd != null ||
            longGapHoldsPrediction(a)

    /**
     * forecast.js `longGapHoldsPrediction` (2026-12-22): a bleed after a year or more without one needs a doctor, not a
     * date or a phase. Only when she logged through the gap. The current fertile window is not held.
     */
    fun longGapHoldsPrediction(a: AnalyzeResult?): Boolean = a?.bleedAfterLongGap?.loggedThroughout == true

    fun claimablePhase(a: AnalyzeResult?): String? {
        if (a == null || !a.hasData || phaseClaimBlocked(a)) return null
        if (a.contraception) return if (a.phase == "menstrual") "menstrual" else null
        if (a.phase == "ovulation") return null // never told: it would say ovulation has happened (2026-12-25)
        if (a.phase == "pms" && (a.daysToNext ?: 0) < 0) return null
        if (a.phase == "pms" && (daysPastExpectedDate(a, todayOf(a)) ?: 0) >= 1) return null // pending: floored at today (E4)
        if (a.phase == "follicular" && !follicularClaimHolds(a)) return null
        return a.phase
    }

    /** "Follicular" may be said only before ovulation could have happened, or while enough temperatures show it has not (E7). */
    private fun follicularClaimHolds(a: AnalyzeResult): Boolean {
        val cycleDay = a.cycleDay ?: return true
        val offsets = a.calendarFertileOffsets ?: return true
        return (a.bbtLoggedThisCycle > 0 && !a.lowAdherence) || cycleDay - 1 <= offsets.from
    }

    /** Days until the period date a reminder may name, or null (forecast.js reminderDaysToNext, 2026-12-23, E2). */
    fun reminderDaysToNext(a: AnalyzeResult, today: String): Int? {
        if (!periodDateApplies(a)) return null
        if (!a.predictionPending) return a.daysToNext
        val steady = !a.isHighlyIrregular && a.regularity in setOf("regular", "fairlyRegular") &&
            a.cycleIntervals.size >= STEADY_MIN_CYCLES && !a.emergencyContraceptionActive && !a.contraception
        return if (steady) daysPastExpectedDate(a, today)?.let { -it } else null
    }

    /**
     * Whether the app may say, to her or her doctor, that her cycles were MEASURED as irregular. False
     * when the only reason behind isHighlyIrregular is "onboarding-prior" (her own answer, fewer than
     * three intervals): it still widens her windows, but nothing was measured. PWA forecast.js
     * measuredIrregularity (2026-12-16).
     */
    fun measuredIrregularity(a: AnalyzeResult?): Boolean {
        if (a == null || !a.isHighlyIrregular) return false
        val reasons = a.irregularityReasons
        return !(reasons.isNotEmpty() && reasons.all { it == "onboarding-prior" })
    }

    fun pmsClaimApplies(a: AnalyzeResult?): Boolean =
        !phaseClaimBlocked(a) && a?.contraception == false

    fun periodDateApplies(a: AnalyzeResult?): Boolean {
        if (a == null || longGapHoldsPrediction(a)) return false
        return !(a.contraceptionMethod == "injectable" && (a.contraceptionActive || a.injectableLate != null))
    }

    fun inCurrentFertileWindow(iso: String, a: AnalyzeResult?): Boolean {
        val w = currentFertileWindow(a) ?: return false
        return iso in w.start..w.end
    }

    /** May the app bring up fertility unprompted? The bell's fertile alerts and [phaseCardKey] (forecast.js fertilityPromptApplies). */
    fun fertilityPromptApplies(a: AnalyzeResult): Boolean =
        fertilityClaimApplies(a) && a.injectableLate == null && !(a.developmentallyNormal && a.trackingGoal == "track")

    /**
     * The card under the calendar: "fertile" on the likely fertile days, otherwise the phase she may be told. It is an
     * estimate and never says ovulation has happened; never on a hormonal method (forecast.js phaseCardKey).
     */
    fun phaseCardKey(a: AnalyzeResult, today: String): String? {
        val phase = claimablePhase(a)
        val isLikelyFertile = !phaseClaimBlocked(a) && !a.contraception && fertilityPromptApplies(a) && fertileDayKind(today, a) == "likely"
        return if (isLikelyFertile && phase != "menstrual") "fertile" else phase
    }

    fun fertileDayKind(iso: String, a: AnalyzeResult?): String? =
        fertileDayKind(iso, currentFertileWindow(a))

    fun fertileDayKind(iso: String, w: FertileWindowRange?): String? {
        if (w == null || iso < w.start || iso > w.end) return null
        return if (iso in w.estimateStart..w.estimateEnd) "likely" else "unconfirmed"
    }

    /**
     * forecast.js `daysPastExpectedDate` (2026-12-05): days past lastStart + cycleLength while the prediction
     * is pending, else null. Shared by the headline's soft state (>= -1) and forecastWindows' cycle-0 PMS skip (>= 1).
     */
    fun daysPastExpectedDate(a: AnalyzeResult?, today: String?): Int? {
        if (a == null || !a.predictionPending || a.lastStart == null || today == null) return null
        return diff(addISO(a.lastStart, a.cycleLength), today)
    }

    /**
     * forecast.js `pmsBandApplies`: no PMS band on a WORKING hormonal method (no natural
     * luteal phase; `pmsClaimApplies` already keeps the word off). A missed dose or emergency contraception
     * brings it back. The fertile tint is not touched (2026-09-25, ENGINE_SCIENCE_EXPLAINER §14) except while
     * the injection is late (fertileTintApplies, 2026-12-10).
     */
    fun pmsBandApplies(a: AnalyzeResult): Boolean =
        !(a.contraception && !a.missedDoseActive && !a.emergencyContraceptionActive)

    /**
     * forecast.js `fertileTintApplies` (2026-12-10, pre-review C3): no fertile window on the calendar
     * while the injection is late. Ovulation's return after a depot shot is unpredictable, so any window
     * implies safe days; the late-injection alert is the signal. Other hormonal methods keep the tint.
     */
    fun fertileTintApplies(a: AnalyzeResult?): Boolean = a?.injectableLate == null

    /** forecast.js `calendarFertileWindow`: the current window as the calendar may show it. */
    fun calendarFertileWindow(a: AnalyzeResult?): FertileWindowRange? =
        if (fertileTintApplies(a)) currentFertileWindow(a) else null

    fun forecastWindows(a: AnalyzeResult?): ForecastWindowSets {
        val predictedPeriod = mutableSetOf<String>()
        val fertile = mutableSetOf<String>()
        val fertileUnconfirmed = mutableSetOf<String>()
        val pms = mutableSetOf<String>()
        if (a == null || !a.hasData || a.predictionsSuspended || a.nextStart == null || a.calendarFertileOffsets == null) {
            return ForecastWindowSets(predictedPeriod, fertile, fertileUnconfirmed, pms)
        }
        val tint = fertileTintApplies(a)
        val current = if (tint) currentFertileWindow(a) else null
        if (current != null) {
            addRange(fertile, current.start, current.end)
            if (current.unconfirmed && current.unconfirmedFrom != null) {
                addRange(fertileUnconfirmed, current.unconfirmedFrom, current.end)
            }
        }
        if (longGapHoldsPrediction(a)) return ForecastWindowSets(predictedPeriod, fertile, fertileUnconfirmed, pms)
        val (from, to) = a.calendarFertileOffsets
        // No cycle-0 PMS band past the expected date (forecast.js, 2026-12-05): nextStart is floored at today
        // then, so the band would slide backwards over lived days. Today comes from daysToNext; no clock read.
        val today = a.daysToNext?.let { addISO(a.nextStart, -it) }
        val pastExpected = (daysPastExpectedDate(a, today) ?: 0) >= 1
        val pmsBand = pmsBandApplies(a)
        for (cycle in 0 until FORECAST_CYCLES) {
            val start = addISO(a.nextStart, a.cycleLength * cycle)
            for (i in 0 until a.periodLength) predictedPeriod.add(addISO(start, i))
            if (pmsBand && !(cycle == 0 && pastExpected)) for (i in 0 until a.pmsDays) pms.add(addISO(start, -(i + 1)))
            if (tint && cycle < FORECAST_CYCLES - 1) {
                addRange(fertile, addISO(start, from), addISO(start, to))
            }
        }
        return ForecastWindowSets(predictedPeriod, fertile, fertileUnconfirmed, pms)
    }

    fun dayForecast(a: AnalyzeResult?, iso: String, entry: DayEntry?): DayForecastState {
        val wins = forecastWindows(a)
        return DayForecastState(
            bleeding = entry?.flow != null || wins.predictedPeriod.contains(iso),
            predictedPeriod = wins.predictedPeriod.contains(iso),
            fertile = wins.fertile.contains(iso),
            fertileUnconfirmed = wins.fertileUnconfirmed.contains(iso),
            pms = wins.pms.contains(iso)
        )
    }

    // --- 2. Leave-One-Out Cycle Accuracy & Next-Period Headline (`src/cycle-accuracy.js`, `src/cycleHeadline.js`) ---

    const val ACCURACY_MIN_CYCLES = 3
    const val ACCURACY_STOP_PREDICTING_DAYS = 7.0
    const val ACCURACY_TIGHT_DAYS = 2.0

    data class CycleAccuracySummary(
        val cycles: Int,
        val enoughData: Boolean,
        val medianAbsError: Double?,
        val meanAbsError: Double?,
        val withinTight: Int,
        val tightRate: Double?,
        val canPredict: Boolean
    )

    /**
     * Exact port of `summarizeCycleAccuracy(intervals)` from `src/cycle-accuracy.js`.
     * Uses leave-one-out (LOO) mean error (`|v - (total - v) / (n - 1)|`) so each interval is
     * evaluated against the mean of the other intervals.
     */
    fun summarizeCycleAccuracy(intervals: List<Int>?): CycleAccuracySummary {
        val clean = intervals?.filter { it > 0 } ?: emptyList()
        if (clean.size < max(2, ACCURACY_MIN_CYCLES)) {
            return CycleAccuracySummary(
                cycles = clean.size,
                enoughData = false,
                medianAbsError = null,
                meanAbsError = null,
                withinTight = 0,
                tightRate = null,
                canPredict = false
            )
        }
        val total = clean.sum().toDouble()
        val errors = clean.map { v -> abs(v - (total - v) / (clean.size - 1)) }
        val sorted = errors.sorted()
        val mid = sorted.size / 2
        val medianAbs = if (sorted.size % 2 == 0) (sorted[mid - 1] + sorted[mid]) / 2.0 else sorted[mid]
        val meanAbs = errors.average()
        val withinTight = errors.count { it <= ACCURACY_TIGHT_DAYS }

        return CycleAccuracySummary(
            cycles = clean.size,
            enoughData = true,
            medianAbsError = (medianAbs * 10.0).roundToInt() / 10.0,
            meanAbsError = (meanAbs * 10.0).roundToInt() / 10.0,
            withinTight = withinTight,
            tightRate = withinTight.toDouble() / errors.size,
            canPredict = meanAbs <= ACCURACY_STOP_PREDICTING_DAYS
        )
    }

    data class NextPeriodHeadline(
        val key: String?,
        val count: Int? = null,
        val from: Int? = null,
        val to: Int? = null,
        val overdue: Boolean = false,
        val soft: Boolean = false
    )

    /**
     * Exact port of `nextPeriodHeadline(a, today)` from `src/cycleHeadline.js`.
     */
    /**
     * cycleHeadline.js `mayStartSoonApplies` (2026-12-21, prereview K2 Finding A): never on a working
     * hormonal IUD/implant or pill/patch/ring; never beside noPeriodNote, perimenopausePregnancyNote or
     * possiblePregnancy; otherwise only up to her longest logged cycle (the IQR-filtered cycleIntervals,
     * engine's longCycleAnchor) + 5, or cycleLength + 5 with no completed cycle.
     */
    const val MAY_START_SOON_BUFFER_DAYS = 5   // = engine.js LONG_CYCLE_BUFFER_DAYS
    private val HORMONAL_HEADLINE_METHODS = setOf("larc", "shortActing")

    fun mayStartSoonApplies(a: AnalyzeResult, today: String): Boolean {
        if (a.contraceptionActive && a.contraceptionMethod in HORMONAL_HEADLINE_METHODS) return false
        if (a.noPeriodNote != null || a.perimenopausePregnancyNote != null || a.possiblePregnancy) return false
        val lastStart = a.lastStart ?: return false
        val anchor = a.cycleIntervals.maxOrNull() ?: a.cycleLength
        return diff(lastStart, today) + 1 <= anchor + MAY_START_SOON_BUFFER_DAYS
    }

    fun nextPeriodHeadline(a: AnalyzeResult?, today: String): NextPeriodHeadline {
        if (a == null || !a.hasData || !periodDateApplies(a) || a.lastStart == null || a.daysToNext == null) {
            return NextPeriodHeadline(key = null)
        }
        val soft = (daysPastExpectedDate(a, today) ?: Int.MIN_VALUE) >= -1
        if (soft) {
            // cycleHeadline.js rule 5 (2026-12-21): with no escalation, «ممکنه همین روزها شروع بشه» only
            // where mayStartSoonApplies; otherwise no second line, still soft.
            return NextPeriodHeadline(
                key = when {
                    a.unusuallyLongCycle -> "calendar.headline.cycleLongerThanUsual"
                    mayStartSoonApplies(a, today) -> "calendar.headline.mayStartSoon"
                    else -> null
                },
                overdue = false,
                soft = true
            )
        }
        if (!a.predictionPending && a.daysToNext < 0) {
            return NextPeriodHeadline(
                key = "calendar.headline.daysOverdue",
                count = abs(a.daysToNext),
                overdue = true,
                soft = false
            )
        }
        if (a.daysToNext == 0) {
            // Complete sentence on the due day: soft, so no suffix (was «امروز تا پریود بعدی»).
            return NextPeriodHeadline(key = "calendar.headline.dueToday", overdue = false, soft = true)
        }
        if (a.predictionPending && a.predictionEarliest != null && a.predictionLatest != null) {
            val from = diff(today, a.predictionEarliest)
            val to = diff(today, a.predictionLatest)
            val accuracy = summarizeCycleAccuracy(a.cycleIntervals)
            if (accuracy.enoughData && !accuracy.canPredict && from >= 0 && to > from) {
                return if (from == 0) {
                    NextPeriodHeadline(key = "calendar.headline.withinDays", count = to, overdue = false, soft = true)
                } else {
                    NextPeriodHeadline(key = "calendar.headline.daysUntilRange", from = from, to = to, overdue = false, soft = true)
                }
            }
        }
        return NextPeriodHeadline(
            key = if (a.predictionPending) "calendar.headline.daysUntilApprox" else "calendar.headline.daysUntil",
            count = a.daysToNext,
            overdue = false,
            soft = false
        )
    }

    // --- 3. Calendar Grid Alignment (`src/calendarMonth.js`) ---

    data class CalendarMonthView(
        val year: Int,
        val month: Int,
        val total: Int,
        val firstDow: Int, // Saturday-first column (0 = Saturday .. 6 = Friday) of day 1
        val firstIso: String,
        val leadDays: List<Int>,
        val trailDays: List<Int>
    ) {
        fun cellIso(dayOfMonth: Int): String = addISO(firstIso, dayOfMonth - 1)
    }

    fun jalaliMonthView(jy: Int, jm: Int): CalendarMonthView {
        val firstG = JalaliCalendar.j2g(jy, jm, 1)
        val firstIso = "${firstG.year}-${pad(firstG.month)}-${pad(firstG.day)}"
        val total = JalaliCalendar.daysIn(jy, jm)
        val jsDow = LocalDate.of(firstG.year, firstG.month, firstG.day).dayOfWeek.value % 7
        val firstDow = (jsDow + 1) % 7

        val prevYear = if (jm == 1) jy - 1 else jy
        val prevMonth = if (jm == 1) 12 else jm - 1
        val prevTotal = JalaliCalendar.daysIn(prevYear, prevMonth)

        val leadDays = List(firstDow) { i -> prevTotal - firstDow + 1 + i }
        val trailCount = (7 - (firstDow + total) % 7) % 7
        val trailDays = List(trailCount) { i -> i + 1 }

        return CalendarMonthView(
            year = jy,
            month = jm,
            total = total,
            firstDow = firstDow,
            firstIso = firstIso,
            leadDays = leadDays,
            trailDays = trailDays
        )
    }

    // --- 4. Profile & Onboarding Controls (`src/profileControls.js`) ---

    data class OptionItem(val id: String, val labelKey: String)

    /**
     * Exact canonical list from `src/profileControls.js` lines 118-125:
     * Specific checkable states (`menarche`, `pregnant`, `postpartum`, `perimenopause`),
     * then `reproductive` («هیچ‌کدوم»), then `undisclosed` («ترجیح می‌دم نگم»).
     */
    val LIFE_STAGE_OPTIONS = listOf(
        OptionItem("menarche", "lifeStageOption.menarche.label"),
        OptionItem("pregnant", "lifeStageOption.pregnant.label"),
        OptionItem("postpartum", "lifeStageOption.postpartum.label"),
        OptionItem("perimenopause", "lifeStageOption.perimenopause.label"),
        OptionItem("reproductive", "lifeStageOption.reproductive.label"),
        OptionItem("undisclosed", "lifeStageOption.undisclosed.label")
    )

    /**
     * Exact canonical list from `src/profileControls.js` lines 127-136.
     */
    val INTENT_OPTIONS = listOf(
        OptionItem("literacy", "intentOption.literacy.label"),
        OptionItem("symptoms", "intentOption.symptoms.label"),
        OptionItem("avoid", "intentOption.avoid.label"),
        OptionItem("conceive", "intentOption.conceive.label"),
        OptionItem("bleeding", "intentOption.bleeding.label"),
        OptionItem("patterns", "intentOption.patterns.label"),
        OptionItem("clinical", "intentOption.clinical.label"),
        OptionItem("undecided", "intentOption.undecided.label")
    )

    val INERT_INTENTS = setOf("literacy", "undecided")
    val EXCLUSIVE_INTENTS = setOf("literacy", "undecided")

    /** Opposite goals (onboardingFlow.js OPPOSED_INTENTS, 2026-11-29): ticking one unticks the other. */
    val OPPOSED_INTENTS = mapOf("avoid" to "conceive", "conceive" to "avoid")

    fun toggleIntent(intents: List<String>?, id: String): List<String> {
        val cur = intents ?: emptyList()
        if (cur.contains(id)) return cur.filter { it != id }
        if (EXCLUSIVE_INTENTS.contains(id)) return listOf(id)
        return cur.filter { !EXCLUSIVE_INTENTS.contains(it) && it != OPPOSED_INTENTS[id] } + id
    }

    val DRSP_AUTO_INTENTS = setOf("symptoms", "patterns")
    val DRSP_AUTO_LIFE_STAGES = setOf("reproductive", "perimenopause", "pregnant", "postpartum")
    const val DRSP_PROMPT_CYCLES = 3

    /**
     * Port of `intentWantsDrsp(intents, lifeStage)` from `src/profileControls.js` lines 151-155.
     * Note: supports both `(intents, lifeStage)` and `(lifeStage, intents)` overloads so callers stay clean.
     */
    fun intentWantsDrsp(intents: List<String>?, lifeStage: String?): Boolean {
        if (lifeStage == null || !DRSP_AUTO_LIFE_STAGES.contains(lifeStage)) return false
        val list = intents ?: emptyList()
        return DRSP_AUTO_INTENTS.any { list.contains(it) }
    }

    fun intentWantsDrsp(lifeStage: String?, intents: List<String>?): Boolean =
        intentWantsDrsp(intents, lifeStage)

    /**
     * Exact port of `drspPromptWindowOpen(profile, a)` from `src/profileControls.js` lines 173-179:
     * Counts completed cycles since `drspPromptSince` (`startsSince < 3`), and treats `null` as unlimited.
     */
    fun drspPromptWindowOpen(drspPromptSince: String?, a: AnalyzeResult?): Boolean {
        if (drspPromptSince == null) return true
        val startsSince = a?.cycleHistory?.count { it.start >= drspPromptSince } ?: 0
        return startsSince < DRSP_PROMPT_CYCLES
    }

    data class ProfileWrites(
        val profile: UserProfile,
        val trackingGoal: String,
        val cycleStage: String?,
        val perimenopauseFlag: Boolean,
        val drspEnabled: Boolean?,      // Only ever `true` or `null` (absent), NEVER `false`!
        val drspPromptSince: String?
    )

    fun buildProfileWrites(
        lifeStage: String,
        intents: List<String>,
        trackingGoal: String = "track",
        menarcheApprox: String? = null,
        existingDrspPromptSince: String? = null,
        today: String
    ): ProfileWrites {
        val cleanStage = if (LIFE_STAGE_OPTIONS.any { it.id == lifeStage }) lifeStage else "undisclosed"
        val cleanIntents = intents.filter { id -> INTENT_OPTIONS.any { it.id == id } }
        val wantsDrsp = intentWantsDrsp(cleanIntents, cleanStage)

        val cycleStage = if (cleanStage == "menarche") "new" else null
        val perimenopauseFlag = cleanStage == "perimenopause"

        return ProfileWrites(
            profile = UserProfile(
                lifeStage = cleanStage,
                intents = cleanIntents,
                trackingGoal = trackingGoal,
                menarcheApprox = menarcheApprox,
                completedAt = today
            ),
            trackingGoal = trackingGoal,
            cycleStage = cycleStage,
            perimenopauseFlag = perimenopauseFlag,
            drspEnabled = if (wantsDrsp) true else null,
            drspPromptSince = if (wantsDrsp) (existingDrspPromptSince ?: today) else null
        )
    }

    fun shouldShowAvoidIntentNote(intents: List<String>?, trackingGoal: String?): Boolean =
        intents?.contains("avoid") == true && trackingGoal != "prevent"

    // --- 5. DayEditor Tab Ordering & Fast-Log Control Ranking (`src/profileControls.js`) ---

    val DAY_TAB_IDS = listOf("clinical", "bleed", "discharge", "energy", "symptoms", "sex")
    const val PRIMARY_DAY_TABS = 4
    const val FORECAST_PINNED_SLOTS = 2
    const val BLEED_MAX_INDEX = 1
    val PMS_DAY_TABS = listOf("symptoms", "bleed")
    val PMS_DAY_TABS_WITH_TEMPERATURE = listOf("clinical", "symptoms", "bleed")
    const val PMS_LANDING_TAB = "symptoms"

    data class DayTabOrderResult(
        val order: List<String>,
        val defaultTab: String, // NEVER "sex" (AGENTS.md red tripwire)
        val primaryCount: Int
    ) {
        val orderedTabs: List<String> get() = order
    }

    private fun pinToFrontSlots(order: List<String>, required: List<String>, slots: Int): List<String> {
        val present = required.filter { order.contains(it) }
        if (present.all { order.indexOf(it) < slots }) return order
        return present + order.filter { !present.contains(it) }
    }

    private fun floorTabIndex(order: List<String>, id: String, maxIndex: Int): List<String> {
        val idx = order.indexOf(id)
        if (idx < 0 || idx <= maxIndex) return order
        val rest = order.filter { it != id }
        val clamped = maxIndex.coerceAtMost(rest.size)
        return rest.subList(0, clamped) + id + rest.subList(clamped, rest.size)
    }

    /**
     * Exact port of `orderDayTabs(profile, options)` from `src/profileControls.js` lines 225-261.
     */
    fun orderDayTabs(
        profile: UserProfile?,
        hasContraception: Boolean = false,
        forecast: DayForecastState = DayForecastState(false, false, false, false, false)
    ): DayTabOrderResult {
        val intents = profile?.intents ?: emptyList()
        val lifeStage = profile?.lifeStage
        val wantsOvulationPrecision = intents.contains("conceive") || intents.contains("avoid")

        val score = mutableMapOf(
            "clinical" to max(if (wantsOvulationPrecision) 30 else 0, if (intents.contains("clinical")) 26 else 0),
            "bleed" to max(if (intents.contains("bleeding")) 25 else 0, if (intents.contains("clinical")) 18 else 0),
            "discharge" to if (wantsOvulationPrecision) 20 else 0,
            "energy" to 0,
            "symptoms" to if (intents.contains("symptoms") || intents.contains("patterns")) 22 else 0,
            "sex" to if (intents.contains("avoid") || intents.contains("conceive")) 15 else -5
        )
        if (lifeStage == "pregnant" || lifeStage == "postpartum") {
            score["clinical"] = -10
            score["discharge"] = -10
            score["sex"] = -10
            score["bleed"] = 30
            score["symptoms"] = 20
            score["energy"] = 15
        }
        val hasSignal = DAY_TAB_IDS.any { (score[it] ?: 0) > 0 }
        if (lifeStage != "pregnant" && lifeStage != "postpartum") {
            score["sex"] = max(score["sex"] ?: -5, if (hasContraception) 24 else -5)
        }

        val ranked = DAY_TAB_IDS
            .mapIndexed { i, id -> Triple(id, i, score[id] ?: 0) }
            .sortedWith(compareByDescending<Triple<String, Int, Int>> { it.third }.thenBy { it.second })
        val rankedOrder = ranked.map { it.first }

        val pinned = mutableListOf<String>()
        if (forecast.bleeding) pinned.add("bleed")
        if (forecast.fertile) pinned.add("discharge")

        val isPmsDay = forecast.pms && !forecast.bleeding
        val pmsFront = if ((score["clinical"] ?: 0) > 0) PMS_DAY_TABS_WITH_TEMPERATURE else PMS_DAY_TABS
        val bleedMaxIndex = if (forecast.fertile && !forecast.bleeding) FORECAST_PINNED_SLOTS else BLEED_MAX_INDEX

        val order = if (isPmsDay) {
            pmsFront + rankedOrder.filter { !pmsFront.contains(it) }
        } else {
            floorTabIndex(pinToFrontSlots(rankedOrder, pinned, FORECAST_PINNED_SLOTS), "bleed", bleedMaxIndex)
        }

        // AGENTS.md security rule: `defaultTab` is NEVER 'sex', however high it scores.
        val landing = ranked.firstOrNull { it.first != "sex" && it.third > 0 }
        val profileDefaultTab = if (hasSignal) (landing?.first ?: "bleed") else "bleed"
        val defaultTab = if (isPmsDay) PMS_LANDING_TAB else profileDefaultTab
        return DayTabOrderResult(
            order = order,
            defaultTab = defaultTab,
            primaryCount = if (hasSignal) PRIMARY_DAY_TABS else DAY_TAB_IDS.size
        )
    }

    /**
     * Exact port of `rankLogControls` from `src/profileControls.js` lines 267-315.
     */
    fun rankLogControls(
        profile: UserProfile?,
        a: AnalyzeResult,
        entry: DayEntry?,
        drspEnabled: Boolean = false,
        drspPromptSince: String? = null,
        isDecoy: Boolean = false,
        today: String
    ): List<String> {
        val lifeStage = profile?.lifeStage
        val intents = profile?.intents ?: emptyList()
        // The ENGINE decides, not the stored stage (profileControls.js, 2026-11-29): a stale
        // pregnant/postpartum stage kept the quick log empty after she was cycling again.
        if (a.predictionsSuspended) return emptyList()

        val periodDueNow = a.phase == "pms" && a.noPeriodNote == null
        if (isDecoy) {
            return if (a.phase == "menstrual" || entry?.flow != null || periodDueNow) listOf("flow") else emptyList()
        }

        if (lifeStage == "menarche") {
            val bleeding = a.phase == "menstrual" || entry?.flow != null
            if (bleeding) return listOf("flow", "pain", "energy")
            if (periodDueNow) return listOf("pain", "energy", "flow")
            if (entry?.pain != null || entry?.energy != null) return listOf("pain", "energy")
            if (a.phase == "pms") return listOf("pain", "energy")
            return emptyList()
        }

        val out = mutableListOf<String>()
        if (CycleEngine.hasMissableDose(a.contraceptionMethod) && a.contraceptionActive) {
            out.add("missedDose")
        }
        if (a.phase == "menstrual" || entry?.flow != null) {
            out.add("flow")
            if (intents.contains("bleeding")) out.add("pbac")
            if (intents.contains("symptoms") || a.painPatternNote != null || entry?.pain != null) out.add("pain")
        }
        val wantsOvulationPrecision = a.trackingGoal == "conceive" || a.trackingGoal == "prevent"
        // Not on a hormonal method (profileControls.js, 2026-11-29): the engine does not read BBT or
        // mucus for ovulation while one is set. `contraception` is hormonal-only; LH goes too, sex stays.
        val detectsOvulation = wantsOvulationPrecision && !a.contraception
        if (detectsOvulation) {
            out.add("bbt")
            out.add("mucus")
        }
        val nearFertile = a.phase == "ovulation" ||
            (a.phase == "follicular" && a.fertileStart != null && diff(today, a.fertileStart) <= 3)
        if (detectsOvulation && nearFertile) out.add("lh")
        if (wantsOvulationPrecision && nearFertile) out.add("sex")
        if ((a.phase == "luteal" || a.phase == "pms") && intents.contains("symptoms")) {
            out.add("symptoms")
        }
        if (drspEnabled && drspPromptWindowOpen(drspPromptSince, a)) {
            out.add("drsp")
        }
        if (!out.contains("flow") && periodDueNow) {
            out.add("flow")
        }
        return out.distinct()
    }

    /** profileControls.js FAST_LOG_*: how many controls the fast log may show. */
    const val FAST_LOG_MIN = 2
    const val FAST_LOG_MAX = 3
    const val FAST_LOG_CEIL = 4

    /** profileControls.js `fastLogCap`: fixed for `menarche`, else by how many real intents she ticked. */
    fun fastLogCap(profile: UserProfile?): Int {
        if (profile?.lifeStage == "menarche") return FAST_LOG_MAX
        val signalling = (profile?.intents ?: emptyList()).count { it != "undecided" }
        return when {
            signalling <= 1 -> FAST_LOG_MIN
            signalling >= 4 -> FAST_LOG_CEIL
            else -> FAST_LOG_MAX
        }
    }

    /** What FastLog.jsx `fastLogControls` reads. */
    data class FastLogRequest(
        val profile: UserProfile?,
        val a: AnalyzeResult,
        val entry: DayEntry?,
        val drspEnabled: Boolean,
        val isDecoy: Boolean,
        val today: String,
    )

    /** FastLog.jsx `fastLogControls`: the ranked controls cut to the cap. Empty means the panel is absent. */
    fun fastLogControls(r: FastLogRequest): List<String> = rankLogControls(
        profile = r.profile, a = r.a, entry = r.entry, drspEnabled = r.drspEnabled,
        drspPromptSince = r.profile?.drspPromptSince, isDecoy = r.isDecoy, today = r.today,
    ).take(fastLogCap(r.profile))

    /** profileControls.js CONTROL_DAY_TAB: which day-sheet row holds each fast-log control's full version. */
    private val CONTROL_DAY_TAB = mapOf(
        "missedDose" to "sex", "flow" to "bleed", "pbac" to "bleed", "bbt" to "clinical", "mucus" to "discharge",
        "lh" to "clinical", "sex" to "sex", "symptoms" to "symptoms", "drsp" to "energy", "pain" to "symptoms", "energy" to "energy",
    )
    fun dayTabForControl(id: String): String? = CONTROL_DAY_TAB[id]

    /** profileControls.js `topSymptomIds`: her cycle-linked symptoms first, else the first of [fallback]. */
    fun topSymptomIds(a: AnalyzeResult, fallback: List<String>, limit: Int = 3): List<String> {
        val ranked = a.symptomPatterns.filter { it.pattern == "premenstrual" || it.pattern == "midcycle" || it.pattern == "recurring" }
        return if (ranked.isNotEmpty()) ranked.take(limit).map { it.id } else fallback.take(limit)
    }

    /** profileControls.js `symptothermalGoalLabel`, as the key it translates: which goal put BBT/mucus in the card. */
    fun symptothermalGoalKey(controls: List<String>, trackingGoal: String?): String? {
        if ("bbt" !in controls && "mucus" !in controls) return null
        return SYMPTOTHERMAL_GOAL_KEYS[trackingGoal]
    }
    private val SYMPTOTHERMAL_GOAL_KEYS = mapOf("prevent" to "trackingGoal.label.prevent", "conceive" to "trackingGoal.label.conceive")
}
