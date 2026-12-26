package com.dashtan.nativeapp.engine

import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.core.DateCore.diff
import com.dashtan.nativeapp.core.DateCore.earlierISO
import com.dashtan.nativeapp.core.DateCore.laterISO
import com.dashtan.nativeapp.core.DateCore.todayISO
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt

/**
 * Pure, locale-free Kotlin port of `src/engine.js`.
 *
 * Preserves every clinical invariant from `AGENTS.md` and `docs/ENGINE_SCIENCE_EXPLAINER.md`:
 * - Returns enum keys, never display strings (`test/engine-locale-free.test.js`).
 * - `contraception` is HORMONAL-ONLY (`shortActing`, `larc`, `injectable`); `contraceptionActive`
 *   is true for any active method including `copperIud` so copper IUD users keep full thermal-shift,
 *   LH, and fertile-window functionality.
 * - `hasMissableDose` is a strict WHITELIST (`shortActing`, `injectable`).
 * - `developmentallyNormal` is calendar-only (`cycleStage == "new"` and `< 1095` days from anchor).
 * - `predictionsSuspended` is `postpartumActive || pregnantActive`.
 * - `clinicalCoOccurrence` counts all 5 independent pathology axes (`pain`, `bleedVolume`,
 *   `bleedPattern`, `vulvovaginal`, `ovulation`) and deliberately excludes the three
 *   perimenopause/life-stage signals (`perimenopauseEarlySignal`, `perimenopauseLateSignal`, `hotFlashNote`).
 */
object CycleEngine {

    // --- Data Models ---

    @kotlinx.serialization.Serializable
    data class PbacCounts(
        val light: Int = 0,
        val moderate: Int = 0,
        val soaked: Int = 0
    )

    @kotlinx.serialization.Serializable
    data class PbacClots(
        val small: Int = 0,
        val large: Int = 0
    )

    @kotlinx.serialization.Serializable
    data class PbacEntry(
        val pads: PbacCounts = PbacCounts(),
        val tampons: PbacCounts = PbacCounts(),
        val clots: PbacClots = PbacClots(),
        val flooding: Int = 0
    )

    @kotlinx.serialization.Serializable
    data class PainEntry(
        val severity: Int? = null, // 1..3
        val location: String? = null, // upper_abdomen, lower_abdomen, pelvic, lower_back
        val side: String? = null, // left, right, center, unsure
        val duration: String? = null, // brief, hours, all_day
        val impact: String? = null, // none, limited, stopped
        val relief: String? = null, // not_taken, helped, not_helped
        val note: String? = null,
        val radiatesToLeg: Boolean? = null // true only; mirrors engine.js sanitizeEntry (2026-11-18)
    )

    @kotlinx.serialization.Serializable
    data class DischargeEntry(
        val consistency: String? = null,
        val odor: String? = null
    )

    @kotlinx.serialization.Serializable
    data class SexEntry(
        val happened: Boolean? = null,
        val protection: String? = null
    )

    @kotlinx.serialization.Serializable
    data class DayEntry(
        val flow: String? = null, // spotting, light, medium, heavy
        val notPeriod: Boolean = false,
        /** «This was my period» on the bleed card, the reverse of [notPeriod] (PWA 2026-12-23). */
        val isPeriod: Boolean = false,
        /** She confirmed the cycle starting on this day had no unlogged period (PWA 2026-10-28). */
        val noMissedPeriod: Boolean = false,
        val bbt: Double? = null,
        val lh: String? = null, // negative, positive, peak
        val mucus: String? = null, // dry, moist, sticky, creamy, eggwhite
        val energy: Int? = null, // 1..5
        val symptoms: List<String> = emptyList(),
        val pmsSymptoms: List<String> = emptyList(),
        val postSymptoms: List<String> = emptyList(),
        val sympLevels: Map<String, Int> = emptyMap(),
        val disturbances: List<String> = emptyList(),
        val hormonalContraception: Boolean = false,
        val pbac: PbacEntry? = null,
        val pain: PainEntry? = null,
        val discharge: DischargeEntry? = null,
        val sex: SexEntry? = null,
        val drsp: Map<Int, Int> = emptyMap(),
        val notes: String? = null,
        val modifiedAt: Long? = null
    )

    @kotlinx.serialization.Serializable
    data class ThermalShiftResult(
        val shiftConfirmedOn: String,
        val ovulationDate: String,
        val strength: String, // "clear" | "weak"
        val coverline: Double,
        val firstHigh: String,
        val rule: String, // "standard" | "lowThirdValue" | "transientDrop"
        val baselineDates: List<String>
    )

    @kotlinx.serialization.Serializable
    data class WaliddScore(
        val score: Int,
        val w: Int,
        val l: Int,
        val i: Int,
        val d: Int,
        val missing: List<String>
    )

    @kotlinx.serialization.Serializable
    data class BleedEpisode(
        val start: String,
        val end: String,
        val len: Int,
        var classification: String, // "period" | "spotting"
        var reason: String,
        val manual: Boolean,
        var pbacTotal: Int? = null,
        var pbacPossibleMenorrhagia: Boolean = false,
        var walidd: WaliddScore? = null
    )

    /** A cycle near 2x/3x her median, set aside until she answers (engine.js unconfirmedSkippedCycles). */
    @kotlinx.serialization.Serializable
    data class SkippedCycle(val start: String, val end: String, val length: Int, val multiple: Int)

    @kotlinx.serialization.Serializable
    data class CycleRow(
        val start: String,
        val periodLen: Int?,
        val cycleLen: Int?,
        /** Only on `cycles` rows (JS sets it there and nowhere else); null on `cycleHistory` rows. */
        val bleedOngoing: Boolean? = null,
        val ovulationEvidence: List<String>? = null
    )

    @kotlinx.serialization.Serializable
    data class CycleTrend(
        val dir: String, // "shortening" | "lengthening" | "stable"
        val delta: Int,
        val olderAvg: Int,
        val newerAvg: Int
    )

    @kotlinx.serialization.Serializable
    data class SymptomPattern(
        val id: String,
        val pattern: String, // "premenstrual" | "midcycle" | "recurring" | "insufficient"
        val cycles: Int,
        val premMean: Double?,
        val baseMean: Double?,
        val premObserved: Int,
        val baseObserved: Int
    )

    @kotlinx.serialization.Serializable
    data class ContraceptionEpoch(
        val method: String,
        val since: String,
        val stoppedAt: String
    )

    @kotlinx.serialization.Serializable
    data class ContraceptionState(
        val method: String? = null, // shortActing, larc, injectable, copperIud
        val since: String? = null,
        val stoppedAt: String? = null,
        val history: List<ContraceptionEpoch> = emptyList()
    )

    @kotlinx.serialization.Serializable
    data class EmergencyContraceptionEvent(
        val takenOn: String? = null,
        val type: String? = null // lng, upa
    )

    @kotlinx.serialization.Serializable
    data class MissedDoseEvent(
        val loggedOn: String? = null
    )

    @kotlinx.serialization.Serializable
    data class ContraceptionEvents(
        val emergencyContraception: EmergencyContraceptionEvent? = null,
        val missedDose: MissedDoseEvent? = null
    )

    @kotlinx.serialization.Serializable
    data class PostpartumEpoch(
        val since: String
    )

    @kotlinx.serialization.Serializable
    data class PostpartumState(
        val since: String? = null,
        val breastfeeding: Boolean = false,
        val history: List<PostpartumEpoch> = emptyList()
    )

    @kotlinx.serialization.Serializable
    data class PregnancyEpisode(
        val since: String,
        val endedOn: String
    )

    @kotlinx.serialization.Serializable
    data class CalendarFertileOffsets(
        val from: Int,
        val to: Int
    )

    @kotlinx.serialization.Serializable
    data class OvulationEvaluation(
        val evaluated: Int,
        val confirmed: Int
    )

    @kotlinx.serialization.Serializable
    data class ReportLuteal(
        val avg: Int?,
        val samples: Int
    )

    @kotlinx.serialization.Serializable
    data class ClinicalCoOccurrence(
        val axes: List<String>,
        val count: Int
    )

    @kotlinx.serialization.Serializable
    data class AnalyzeResult(
        val hasData: Boolean,
        val cycleLength: Int,
        val periodLength: Int,
        val cycleLengthMeasured: Boolean,
        val periodLengthMeasured: Boolean,
        val pregnancyDangerSign: DrspAndMrsEngine.PregnancyDangerSign? = null,
        val injectableLate: DrspAndMrsEngine.InjectableLateInfo? = null,
        val recentPregnancyEnd: DrspAndMrsEngine.RecentPregnancyEndInfo? = null,
        val noPeriodNote: DrspAndMrsEngine.NoPeriodNote? = null,
        val noPeriodAskNote: DrspAndMrsEngine.DaysSinceNote? = null,
        val emergencyPillLateNote: DrspAndMrsEngine.DaysLateNote? = null,
        val missedDoseNoBleedNote: DrspAndMrsEngine.DaysSinceNote? = null,
        val bleedAfterLongGap: DrspAndMrsEngine.BleedAfterLongGap? = null,
        val postcoitalBleedNote: DrspAndMrsEngine.PostcoitalBleedNote? = null,
        val betweenPeriodsBleedNote: DrspAndMrsEngine.BetweenPeriodsBleedNote? = null,
        val offPeriodPainNote: DrspAndMrsEngine.OffPeriodPainNote? = null,
        val heavyFlowNote: DrspAndMrsEngine.HeavyFlowNote? = null,
        val pregnancyEndBleedStarts: List<String> = emptyList(),
        val starts: List<String>,
        val lens: List<Int> = emptyList(),
        val lastStart: String? = null,
        val nextStart: String? = null,
        val cycleDay: Int? = null,
        val daysToNext: Int? = null,
        val ovulation: String? = null,
        val fertileStart: String? = null,
        val fertileEnd: String? = null,
        val calendarFertileOffsets: CalendarFertileOffsets? = null,
        val isOvulationConfirmed: Boolean = false,
        val ovulationStatus: String? = null,
        val falseWaves: Int = 0,
        val shiftStrength: String? = null,
        val mucusCorroboratesShift: Boolean?,
        val mucusPeakDate: String?,
        val lhSurgeDate: String?,
        val fertileWindowMode: String,
        val bbtLoggedThisCycle: Int = 0,
        val lowAdherence: Boolean = false,
        val missingDataWarning: Boolean = false,
        val ovulationPatternNote: String? = null,
        val possiblePregnancy: Boolean = false,
        val daysSinceShift: Int? = null,
        val cycleTrend: CycleTrend? = null,
        val ovulatoryCycles: Int = 0,
        val priorCycles: Int = 0,
        val predictionPending: Boolean = true,
        val predictionEarliest: String? = null,
        val predictionLatest: String? = null,
        val pendingTightenedBy: String? = null,
        val personalLuteal: Int = 12,
        val personalLutealRaw: Double? = null,
        val lutealSamples: Int = 0,
        val avgLuteal: Int = 12,
        val ovulationEvaluation: OvulationEvaluation = OvulationEvaluation(0, 0),
        val reportLuteal: ReportLuteal = ReportLuteal(null, 0),
        val trackingGoal: String = "track",
        val periodsCount: Int = 0,
        val loggedCount: Int = 0,
        val spottingRuns: List<String> = emptyList(),
        val pmsStart: String? = null,
        val pmsDays: Int = 5,
        val phase: String? = null,
        val regularity: String = "unknown",
        val regularityStd: Double? = null,
        val confidence: Int = 45,
        val minCycle: Int = 28,
        val maxCycle: Int = 28,
        val unconfirmedSkippedCycles: List<SkippedCycle> = emptyList(),
        val cycleIntervals: List<Int> = emptyList(),
        val cycleHistory: List<CycleRow> = emptyList(),
        val cycles: List<CycleRow> = emptyList(),
        val symptomPatterns: List<SymptomPattern> = emptyList(),
        val hotFlashNote: String? = null,
        val spottingPatternNote: String? = null,
        val vaginalSymptomNote: DrspAndMrsEngine.VaginalSymptomNote? = null,
        val painPatternNote: DrspAndMrsEngine.PainPatternNote? = null,
        val drspSpans: List<DrspAndMrsEngine.DrspSpanMeta> = emptyList(),
        val drspItems: List<DrspAndMrsEngine.DrspItemSummary> = emptyList(),
        val isHighlyIrregular: Boolean = false,
        val irregularityReasons: List<String> = emptyList(),
        val cycleLengthBand: String? = null,
        val cycleStage: String? = null,
        val developmentallyNormal: Boolean = false,
        val bleedEpisodes: List<BleedEpisode> = emptyList(),
        val postpartumActive: Boolean = false,
        val postpartumSince: String? = null,
        val breastfeeding: Boolean = false,
        val lamLikelyEffective: Boolean? = null,
        val pregnantActive: Boolean = false,
        val pregnantSince: String? = null,
        val predictionsSuspended: Boolean = false,
        val unusuallyLongCycle: Boolean = false,
        val perimenopausePregnancyNote: DrspAndMrsEngine.PerimenopausePregnancyNote? = null,
        val contraception: Boolean = false,
        val contraceptionMethod: String? = null,
        val contraceptionActive: Boolean = false,
        val contraceptionSince: String? = null,
        val contraceptionStoppedAt: String? = null,
        val justStoppedContraception: Boolean = false,
        val emergencyContraceptionActive: Boolean = false,
        val emergencyContraceptionTakenOn: String? = null,
        val emergencyContraceptionType: String? = null,
        val missedDoseActive: Boolean = false,
        val missedDoseManuallyActive: Boolean = false,
        val missedDoseLoggedOn: String? = null,
        val perimenopauseEarlySignal: Boolean = false,
        val perimenopauseLateSignal: Boolean = false,
        val perimenopauseSignalDetected: Boolean = false,
        val pbacMenorrhagiaSignal: Boolean = false,
        val latestPbacTotal: Int? = null,
        val pbacHeavyBleedContext: String? = null,
        val pbacMenorrhagiaNearMenarche: Boolean? = false,
        val pregnancySignalWithIud: Boolean = false,
        val clinicalCoOccurrence: ClinicalCoOccurrence? = null
    )

    // --- Constants ---

    const val SCHEMA_VERSION = 4
    val POP_LUTEAL_DEFAULT = jsRound(11.8) // 12 (Mitake 2023, Sensiplan firstHigh-anchored)
    const val POP_LUTEAL_CALENDAR = 14
    const val MIN_LUTEAL_OBS_FOR_PERSONALIZATION = 3
    const val LUTEAL_SHRINKAGE_K = (3.0 * 3.0) / (2.8 * 2.8)
    const val CONFORMAL_TARGET_COVERAGE = 0.8
    const val CONFORMAL_MIN_RESIDUALS = 8

    const val INJECTABLE_LAPSE_DAYS = 112
    const val INJECTABLE_LATE_THRESHOLD_DAYS = 105
    /** A floor, not the end: it lasts until her next period starts (engine.js 2026-12-23, E8). */
    const val EC_EFFECT_WINDOW_DAYS = 7
    // Bleed classification and irregularity limits (engine.js 2026-12-23, provenance §AK).
    private const val MIN_ON_SCHEDULE_PERIOD_DAYS = 2
    private const val ON_SCHEDULE_TOLERANCE_DAYS = 7
    private const val FIGO_SHORTEST_CYCLE_DAYS = 24
    private const val COLD_START_SPOTTING_MAX_DAYS = 2
    private const val MAX_AVERAGED_CYCLE_DAYS = 120
    private const val VERY_LONG_CYCLE_DAYS = 90
    private const val FIRST_YEAR_DAYS = 365
    private const val VARIABILITY_WINDOW_CYCLES = 12
    private const val PERIMENOPAUSE_RECURRENCE_CYCLES = 10
    const val MISSED_DOSE_WINDOW_DAYS = 7
    const val DEVELOPMENTAL_DAY_SPAN = 1095
    const val MENARCHE_HMB_WINDOW_DAYS = 730

    const val ASSUMED_MENARCHE_AGE = 12.5
    const val FIGO_VARBAND_YOUNG_ADULT = 9
    const val FIGO_VARBAND_ESTABLISHED = 7
    const val FIGO_VARBAND_LATE = 9

    const val PBAC_MENORRHAGIA_THRESHOLD = 100

    val HORMONAL_CONTRACEPTION_METHODS = setOf("shortActing", "larc", "injectable")
    val DOSED_CONTRACEPTION_METHODS = setOf("shortActing", "injectable")
    val ESTIMATE_WINDOW_GOALS = setOf("track", "conceive")

    val VAGINAL_SYMPTOM_IDS = listOf("vaginal_burning", "vaginal_itching", "vaginal_dryness")
    val SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER = setOf("ovulation_pain") + VAGINAL_SYMPTOM_IDS

    private val SYMPTOM_CANON = mapOf(
        "pp_cramps" to "cramps",
        "pp_stomach" to "stomach",
        "pp_pelvic_heavy" to "pelvic_heavy",
        "pp_bloating" to "bloating",
        "pp_digestive" to "digestive",
        "pp_fatigue" to "fatigue",
        "pp_headache" to "headache",
        "pp_backache" to "backache",
        "pp_breast_tender" to "breast_tender",
        "pp_dizziness" to "dizziness",
        "pp_brainfog" to "brainfog",
        "pp_mood" to "mood_swings"
    )

    private val FLOW_RANK = mapOf("spotting" to 0, "light" to 1, "medium" to 2, "heavy" to 3)
    // engine.js MUCUS_GRADE: moist (Sensiplan f, felt not seen; 2026-12-05) is the lowest grade.
    private val MUCUS_GRADE = mapOf("moist" to 1, "sticky" to 2, "creamy" to 3, "eggwhite" to 4)

    // --- Pure Helper Functions ---

    /** Matches JavaScript `Math.round(x)` (`floor(x + 0.5)`). */
    fun jsRound(x: Double): Int = floor(x + 0.5).toInt()

    fun median(arr: List<Int>): Double? {
        if (arr.isEmpty()) return null
        val s = arr.sorted()
        val m = s.size / 2
        return if (s.size % 2 == 1) s[m].toDouble() else (s[m - 1] + s[m]) / 2.0
    }

    fun canonSym(id: String): String = SYMPTOM_CANON[id] ?: id

    fun suppressesOvulation(method: String?): Boolean =
        method != null && HORMONAL_CONTRACEPTION_METHODS.contains(method)

    fun hasMissableDose(method: String?): Boolean =
        method != null && DOSED_CONTRACEPTION_METHODS.contains(method)

    fun pbacDayScore(pbac: PbacEntry?): Int {
        if (pbac == null) return 0
        return pbac.pads.light * 1 + pbac.pads.moderate * 5 + pbac.pads.soaked * 20 +
            pbac.tampons.light * 1 + pbac.tampons.moderate * 5 + pbac.tampons.soaked * 10 +
            pbac.clots.small * 1 + pbac.clots.large * 5 +
            pbac.flooding * 5
    }

    fun lutealSD(lutealObs: List<Int>, cycleLength: Int): Double {
        val priorSD = when {
            cycleLength <= 24 -> 1.8
            cycleLength >= 35 -> 2.4
            else -> 1.6
        }
        if (lutealObs.isEmpty()) return priorSD
        val mean = lutealObs.average()
        val sampleSD = sqrt(lutealObs.sumOf { (it - mean).pow(2) } / lutealObs.size)
        val w = lutealObs.size.toDouble() / (lutealObs.size + 3.0)
        return w * sampleSD + (1.0 - w) * priorSD
    }

    fun conformalQuantile(residuals: List<Double>, coverage: Double = CONFORMAL_TARGET_COVERAGE): Double? {
        if (residuals.isEmpty()) return null
        val sorted = residuals.sorted()
        val n = sorted.size
        val rank = min(n, max(1, ceil((n + 1) * coverage).toInt()))
        return sorted[rank - 1]
    }

    fun shrunkPersonalLuteal(obs: List<Int>): Int {
        if (obs.size < MIN_LUTEAL_OBS_FOR_PERSONALIZATION) return POP_LUTEAL_DEFAULT
        val med = median(obs) ?: return POP_LUTEAL_DEFAULT
        val w = obs.size.toDouble() / (obs.size + LUTEAL_SHRINKAGE_K)
        return jsRound(w * med + (1.0 - w) * POP_LUTEAL_DEFAULT)
    }

    fun classificationLuteal(obs: List<Int>): Int =
        max(6, min(17, shrunkPersonalLuteal(obs)))

    fun fertileWindowModeFor(
        trackingGoal: String,
        intents: List<String>? = null,
        missedDoseActive: Boolean = false,
        emergencyContraceptionActive: Boolean = false
    ): String {
        val avoids = !ESTIMATE_WINDOW_GOALS.contains(trackingGoal) ||
            (intents != null && intents.contains("avoid")) ||
            missedDoseActive ||
            emergencyContraceptionActive
        return if (avoids) "conservative" else "estimate"
    }

    fun lastPeakMucusOnOrBefore(days: Map<String, DayEntry>, cycleStart: String, endISO: String): String? {
        var peak: String? = null
        var sd = cycleStart
        while (diff(sd, endISO) >= 0) {
            if (days[sd]?.mucus == "eggwhite") peak = sd
            sd = addISO(sd, 1)
        }
        return peak
    }

    fun detectThermalShift(days: Map<String, DayEntry>, start: String, end: String): ThermalShiftResult? {
        @kotlinx.serialization.Serializable
        data class Reading(val date: String, val temp: Double)
        val reads = mutableListOf<Reading>()
        var d = start
        while (d < end) {
            val dd = days[d]
            val disturbed = dd != null && (dd.disturbances.isNotEmpty() || dd.hormonalContraception)
            if (dd?.bbt != null && !disturbed) {
                reads.add(Reading(d, dd.bbt))
            }
            d = addISO(d, 1)
        }
        if (reads.size < 6) return null

        for (i in 3 until reads.size) {
            val baseline = reads.subList(max(0, i - 6), i).filter { diff(it.date, reads[i].date) <= 12 }
            if (baseline.size < 3) continue
            val cover = baseline.maxOf { it.temp }
            val baseWeak = baseline.size < 6
            val a = reads[i]
            val b = reads.getOrNull(i + 1)
            val c = reads.getOrNull(i + 2)
            val e = reads.getOrNull(i + 3)

            // Standard rule + Exception 1
            if (b != null && c != null && a.temp > cover && b.temp > cover && c.temp > cover && diff(a.date, c.date) <= 5) {
                if (c.temp >= cover + 0.2) {
                    return ThermalShiftResult(
                        shiftConfirmedOn = c.date,
                        ovulationDate = addISO(a.date, -1),
                        strength = if (baseWeak) "weak" else "clear",
                        coverline = cover,
                        firstHigh = a.date,
                        rule = "standard",
                        baselineDates = baseline.map { it.date }
                    )
                }
                if (!baseWeak && e != null && e.temp > cover && diff(a.date, e.date) <= 6) {
                    return ThermalShiftResult(
                        shiftConfirmedOn = e.date,
                        ovulationDate = addISO(a.date, -1),
                        strength = "weak",
                        coverline = cover,
                        firstHigh = a.date,
                        rule = "lowThirdValue",
                        baselineDates = baseline.map { it.date }
                    )
                }
            }

            // Exception 2: transient drop. Only the 2nd or 3rd reading may dip, and the 4th must itself be
            // at least 0.2 above the coverline (engine.js, 2026-12-22).
            if (!baseWeak && b != null && c != null && e != null && a.temp > cover && diff(a.date, e.date) <= 6) {
                val dips = listOf(b, c).count { it.temp <= cover }
                if (dips == 1 && e.temp >= cover + 0.2) {
                    return ThermalShiftResult(
                        shiftConfirmedOn = e.date,
                        ovulationDate = addISO(a.date, -1),
                        strength = "weak",
                        coverline = cover,
                        firstHigh = a.date,
                        rule = "transientDrop",
                        baselineDates = baseline.map { it.date }
                    )
                }
            }
        }
        return null
    }

    fun figoVarBand(menarcheApprox: String?, referenceDateISO: String, developmentallyNormal: Boolean): Int {
        if (menarcheApprox == null) {
            return if (developmentallyNormal) FIGO_VARBAND_YOUNG_ADULT else FIGO_VARBAND_ESTABLISHED
        }
        val yearsSinceMenarche = diff("$menarcheApprox-01", referenceDateISO) / 365.25
        val estimatedAge = ASSUMED_MENARCHE_AGE + yearsSinceMenarche
        return when {
            estimatedAge <= 25.0 -> FIGO_VARBAND_YOUNG_ADULT
            estimatedAge <= 41.0 -> FIGO_VARBAND_ESTABLISHED
            else -> FIGO_VARBAND_LATE
        }
    }

    /** Per interval, the multiple k (2 or 3) of her median it sits near, or 0 (engine.js, 2026-10-28). */
    fun detectSkippedIntervals(
        intervals: List<Int>,
        minIntervals: Int = 4,
        toleranceRatio: Double = 0.15
    ): List<Int> {
        if (intervals.size < minIntervals) return intervals.map { 0 }
        val med = median(intervals) ?: return intervals.map { 0 }
        if (med == 0.0) return intervals.map { 0 }
        return intervals.map { v ->
            listOf(2, 3).firstOrNull { k ->
                val target = k * med
                abs(v - target) <= toleranceRatio * target
            } ?: 0
        }
    }

    fun waliddFor(days: Map<String, DayEntry>, episode: BleedEpisode): WaliddScore? {
        val siteMap = mapOf(
            "lower_abdomen" to "lowerAbdomen",
            "pelvic" to "lowerAbdomen",
            "lower_back" to "lumbar"
        )
        var painDays = 0
        var maxSeverity = 0
        var stoppedDays = 0
        var anyLimited = false
        var impactAnswered = false
        var locationAnswered = false
        val sites = mutableSetOf<String>()

        var iso = addISO(episode.start, -1)
        while (iso <= episode.end) {
            val pain = days[iso]?.pain
            if (pain != null) {
                if (pain.impact != null) {
                    impactAnswered = true
                    if (pain.impact == "stopped") stoppedDays++
                    if (pain.impact == "limited") anyLimited = true
                }
                if (pain.severity != null) {
                    painDays++
                    maxSeverity = max(maxSeverity, pain.severity)
                    if (pain.location != null) {
                        locationAnswered = true
                        siteMap[pain.location]?.let { sites.add(it) }
                    }
                }
            }
            iso = addISO(iso, 1)
        }
        if (painDays == 0) return null
        val w = when {
            stoppedDays >= 2 -> 3
            stoppedDays == 1 -> 2
            anyLimited -> 1
            else -> 0
        }
        val l = sites.size
        val i = maxSeverity
        val d = when {
            painDays >= 5 -> 3
            painDays >= 3 -> 2
            else -> 1
        }
        val missing = mutableListOf<String>()
        if (!impactAnswered) missing.add("w")
        if (!locationAnswered) missing.add("l")
        return WaliddScore(score = w + l + i + d, w = w, l = l, i = i, d = d, missing = missing)
    }

    fun ovulationEvidenceFor(days: Map<String, DayEntry>, start: String, nextStart: String): List<String> {
        val evidence = mutableListOf<String>()
        if (detectThermalShift(days, start, nextStart) != null) evidence.add("bbt")
        var lh = false
        var mucus = false
        var iso = start
        while (iso < nextStart) {
            val dd = days[iso]
            if (dd != null) {
                if (dd.lh == "peak" || dd.lh == "positive") lh = true
                if (dd.mucus == "eggwhite") mucus = true
            }
            iso = addISO(iso, 1)
        }
        if (lh) evidence.add("lh")
        if (mucus) evidence.add("mucus")
        return evidence
    }

    private fun contraceptionActiveInfo(
        method: String?,
        since: String?,
        stoppedAtRaw: String?,
        t: String
    ): Pair<String?, Boolean> {
        var stoppedAt = stoppedAtRaw
        if (method == "injectable" && since != null && stoppedAt == null) {
            val lapseDate = addISO(since, INJECTABLE_LAPSE_DAYS)
            if (diff(lapseDate, t) >= 0) stoppedAt = lapseDate
        }
        val active = method != null && stoppedAt == null
        return Pair(stoppedAt, active)
    }

    private fun emergencyContraceptionActiveFor(ec: EmergencyContraceptionEvent?, t: String, starts: List<String> = emptyList()): Boolean {
        val takenOn = ec?.takenOn ?: return false
        val d = diff(takenOn, t)
        if (d < 0) return false
        return d <= EC_EFFECT_WINDOW_DAYS || starts.none { it > takenOn }
    }

    private fun missedDoseActiveFor(
        method: String?,
        contraceptionActive: Boolean,
        missedDose: MissedDoseEvent?,
        t: String,
        contraceptionSince: String? = null
    ): Pair<Boolean, Boolean> {
        if (!contraceptionActive || !hasMissableDose(method)) return Pair(false, false)
        val loggedOn = missedDose?.loggedOn
        val manuallyActive = loggedOn != null && diff(loggedOn, t) in 0..MISSED_DOSE_WINDOW_DAYS
        if (manuallyActive) return Pair(true, true)
        if (method == "injectable" && contraceptionSince != null) {
            val daysSince = diff(contraceptionSince, t)
            if (daysSince > INJECTABLE_LATE_THRESHOLD_DAYS && daysSince < INJECTABLE_LAPSE_DAYS) {
                return Pair(true, false)
            }
        }
        return Pair(false, false)
    }

    // --- Main Clinical Engine: analyze() ---

    @kotlinx.serialization.Serializable
    data class PremenstrualWindowRequest(
        val days: Map<String, DayEntry>,
        val episode: BleedEpisode,
        val previousEpisode: BleedEpisode? = null,
        val personalLutealClassification: Int = POP_LUTEAL_DEFAULT,
        val havePersonalLuteal: Boolean = false
    )

    fun computePremenstrualWindow(request: PremenstrualWindowRequest): Pair<String, String> =
        computePremenstrualWindow(
            days = request.days,
            episode = request.episode,
            previousEpisode = request.previousEpisode,
            personalLutealClassification = request.personalLutealClassification,
            havePersonalLuteal = request.havePersonalLuteal
        )

    fun computePremenstrualWindow(
        days: Map<String, DayEntry>,
        episode: BleedEpisode,
        previousEpisode: BleedEpisode?,
        personalLutealClassification: Int,
        havePersonalLuteal: Boolean
    ): Pair<String, String> {
        val cycleShift = if (previousEpisode != null) {
            detectThermalShift(days, previousEpisode.start, episode.start)
        } else null
        var premA = when {
            cycleShift != null && diff(cycleShift.firstHigh, episode.start) >= 1 -> cycleShift.firstHigh
            havePersonalLuteal -> addISO(episode.start, -(personalLutealClassification - 1))
            else -> addISO(episode.start, -7)
        }
        if (previousEpisode != null) {
            val lo = addISO(previousEpisode.end, 1)
            if (diff(premA, lo) > 0) premA = lo
        }
        return Pair(premA, addISO(episode.start, 1))
    }

    @kotlinx.serialization.Serializable
    data class AnalyzeRequest(
        val days: Map<String, DayEntry>,
        val trackingGoal: String = "track",
        val cycleStage: String? = null,
        val perimenopauseFlag: Boolean = false,
        val postpartum: PostpartumState? = null,
        val pregnantSince: String? = null,
        val contraceptionState: ContraceptionState? = null,
        val contraceptionEvents: ContraceptionEvents? = null,
        val menarcheApprox: String? = null,
        val pregnancyHistory: List<PregnancyEpisode>? = null,
        val intents: List<String>? = null
    )

    fun analyze(request: AnalyzeRequest): AnalyzeResult = analyze(
        days = request.days,
        trackingGoal = request.trackingGoal,
        cycleStage = request.cycleStage,
        perimenopauseFlag = request.perimenopauseFlag,
        postpartum = request.postpartum,
        pregnantSince = request.pregnantSince,
        contraceptionState = request.contraceptionState,
        contraceptionEvents = request.contraceptionEvents,
        menarcheApprox = request.menarcheApprox,
        pregnancyHistory = request.pregnancyHistory,
        intents = request.intents
    )

    fun analyze(
        days: Map<String, DayEntry>,
        trackingGoal: String = "track",
        cycleStage: String? = null,
        perimenopauseFlag: Boolean = false,
        postpartum: PostpartumState? = null,
        pregnantSince: String? = null,
        contraceptionState: ContraceptionState? = null,
        contraceptionEvents: ContraceptionEvents? = null,
        menarcheApprox: String? = null,
        pregnancyHistory: List<PregnancyEpisode>? = null,
        intents: List<String>? = null
    ): AnalyzeResult {
        val pregnancyEpisodes = (pregnancyHistory ?: emptyList())
            .filter { com.dashtan.nativeapp.core.DateCore.isValidIsoDate(it.since) && com.dashtan.nativeapp.core.DateCore.isValidIsoDate(it.endedOn) && it.endedOn >= it.since }
            .takeLast(24)
        val postpartumSince = postpartum?.since
        val exclusivelyBreastfeeding = postpartum?.breastfeeding ?: false
        val postpartumHistory = postpartum?.history ?: emptyList()

        // A method stopped on or before the day it started was never used (a mis-tap): ignore it,
        // current episode and history alike. Port of engine.js isUnusedContraceptionEpisode (2026-11-29).
        val csSince = contraceptionState?.since
        val csStoppedAt = contraceptionState?.stoppedAt
        val currentUnused = csSince != null && csStoppedAt != null && csStoppedAt <= csSince
        val contraceptionMethod = if (currentUnused) null else contraceptionState?.method
        val contraceptionSince = if (currentUnused) null else contraceptionState?.since
        val contraceptionStoppedAtRaw = if (currentUnused) null else contraceptionState?.stoppedAt
        val contraceptionHistory = (contraceptionState?.history ?: emptyList()).filter { it.stoppedAt > it.since }

        val emergencyContraception = contraceptionEvents?.emergencyContraception
        val missedDose = contraceptionEvents?.missedDose

        val all = days.keys.filter { days[it]?.flow != null }.sorted()
        val t0 = todayISO()
        val recentPregnancyEnd = DrspAndMrsEngine.recentPregnancyEndFor(
            episodes = pregnancyEpisodes,
            pregnantSince = pregnantSince,
            postpartumSince = postpartumSince,
            today = t0
        )

        if (all.isEmpty()) {
            val (stoppedAt0, contraceptionActive0) = contraceptionActiveInfo(
                contraceptionMethod, contraceptionSince, contraceptionStoppedAtRaw, t0
            )
            val ecActive0 = emergencyContraceptionActiveFor(emergencyContraception, t0)
            val (missedActive0, missedManual0) = missedDoseActiveFor(
                contraceptionMethod, contraceptionActive0, missedDose, t0, contraceptionSince
            )
            val developmentallyNormal0 = cycleStage == "new" &&
                (menarcheApprox == null || diff("$menarcheApprox-01", t0) < DEVELOPMENTAL_DAY_SPAN)

            return AnalyzeResult(
                hasData = false,
                cycleLength = 28,
                periodLength = 5,
                cycleLengthMeasured = false,
                periodLengthMeasured = false,
                pregnancyDangerSign = DrspAndMrsEngine.pregnancyDangerSignFor(days, pregnantSince != null, t0),
                injectableLate = DrspAndMrsEngine.injectableLateFor(contraceptionMethod, contraceptionSince, contraceptionStoppedAtRaw, t0),
                recentPregnancyEnd = recentPregnancyEnd,
                noPeriodNote = null,
                bleedAfterLongGap = null,
                postcoitalBleedNote = null,
                offPeriodPainNote = null,
                heavyFlowNote = null,
                pregnancyEndBleedStarts = emptyList(),
                starts = emptyList(),
                loggedCount = 0,
                pmsStart = null,
                pmsDays = 5,
                regularity = "unknown",
                regularityStd = null,
                isHighlyIrregular = false,
                irregularityReasons = emptyList(),
                cycleStage = cycleStage,
                developmentallyNormal = developmentallyNormal0,
                bleedEpisodes = emptyList(),
                postpartumActive = false,
                // Echoed like pregnantSince (engine.js, 2026-11-29): the 365-day drift check reads it.
                postpartumSince = postpartumSince,
                breastfeeding = exclusivelyBreastfeeding,
                lamLikelyEffective = null,
                pregnantActive = pregnantSince != null,
                pregnantSince = pregnantSince,
                predictionsSuspended = pregnantSince != null,
                unusuallyLongCycle = false,
                contraception = contraceptionActive0 && suppressesOvulation(contraceptionMethod),
                contraceptionMethod = contraceptionMethod,
                contraceptionActive = contraceptionActive0,
                contraceptionSince = contraceptionSince,
                contraceptionStoppedAt = stoppedAt0,
                justStoppedContraception = false,
                emergencyContraceptionActive = ecActive0,
                emergencyContraceptionTakenOn = emergencyContraception?.takenOn,
                emergencyContraceptionType = emergencyContraception?.type,
                missedDoseActive = missedActive0,
                missedDoseManuallyActive = missedManual0,
                missedDoseLoggedOn = missedDose?.loggedOn,
                pbacMenorrhagiaSignal = false,
                latestPbacTotal = null,
                pbacHeavyBleedContext = null,
                pbacMenorrhagiaNearMenarche = false,
                mucusCorroboratesShift = null,
                mucusPeakDate = null,
                lhSurgeDate = null,
                fertileWindowMode = fertileWindowModeFor(trackingGoal, intents, missedActive0, ecActive0),
                trackingGoal = trackingGoal
            )
        }

        // 1. Cluster contiguous flow days into rawRuns, then merge across 1-day gap if flow tier matches
        val rawRuns = mutableListOf<MutableList<String>>()
        var cur = mutableListOf(all[0])
        for (i in 1 until all.size) {
            if (diff(all[i - 1], all[i]) <= 1) {
                cur.add(all[i])
            } else {
                rawRuns.add(cur)
                cur = mutableListOf(all[i])
            }
        }
        rawRuns.add(cur)

        fun clusterMaxRank(cl: List<String>): Int =
            cl.maxOf { FLOW_RANK[days[it]?.flow] ?: 0 }

        val runs = mutableListOf<MutableList<String>>()
        for (cl in rawRuns) {
            val prev = runs.lastOrNull()
            val gap = if (prev != null) diff(prev.last(), cl.first()) else null
            if (prev != null && gap != null && gap <= 2 && (clusterMaxRank(prev) <= 1) == (clusterMaxRank(cl) <= 1)) {
                prev.addAll(cl)
            } else {
                runs.add(cl.toMutableList())
            }
        }

        fun runHasRealFlow(run: List<String>): Boolean =
            run.any { days[it]?.flow in setOf("light", "medium", "heavy") }

        val premenstrualSpottingMinDays = 2
        var rIdx = 0
        while (rIdx < runs.size) {
            val run = runs[rIdx]
            var lead = 0
            while (lead < run.size && days[run[lead]]?.flow == "spotting") lead++
            if (lead >= premenstrualSpottingMinDays && lead < run.size && runHasRealFlow(run.subList(lead, run.size))) {
                val head = run.subList(0, lead).toMutableList()
                val tail = run.subList(lead, run.size).toMutableList()
                runs[rIdx] = head
                runs.add(rIdx + 1, tail)
                rIdx++
            }
            rIdx++
        }

        fun runFertileSignal(run: List<String>): Boolean = run.any { d ->
            fun hit(iso: String): Boolean {
                val dd = days[iso] ?: return false
                return dd.mucus == "eggwhite" || dd.lh == "peak" || dd.lh == "positive"
            }
            hit(d) || hit(addISO(d, -1)) || hit(addISO(d, 1))
        }

        val precursorLookahead = 3
        fun followedByRealFlowSoon(idx: Int, runEnd: String): Boolean {
            val nextRun = runs.getOrNull(idx + 1) ?: return false
            return diff(runEnd, nextRun.first()) <= precursorLookahead && runHasRealFlow(nextRun)
        }

        fun nextRunIsHeavier(idx: Int): Boolean = runs.getOrNull(idx + 1)?.let { clusterMaxRank(it) >= 2 } ?: false

        fun classifyRuns(personalLutealGuess: Int): MutableList<BleedEpisode> {
            @kotlinx.serialization.Serializable
            data class Anchor(val nearExpectedMenses: Boolean, val nearOvulation: Boolean)

            fun anchorFor(idx: Int, start: String, lastAcceptedStart: String?): Anchor? {
                if (lastAcceptedStart == null) return null
                val nextRunStart = runs.getOrNull(idx + 1)?.first()
                val boundEnd = nextRunStart ?: addISO(todayISO(), 1)
                val shift = detectThermalShift(days, lastAcceptedStart, boundEnd) ?: return null
                val expectedMenses = addISO(shift.firstHigh, personalLutealGuess)
                return Anchor(
                    nearExpectedMenses = abs(diff(expectedMenses, start)) <= 3,
                    nearOvulation = abs(diff(shift.ovulationDate, start)) <= 2
                )
            }

            val eps = mutableListOf<BleedEpisode>()
            var lastAcceptedStart: String? = null
            val acceptedLens = mutableListOf<Int>()
            val acceptedGaps = mutableListOf<Int>()

            for (idx in runs.indices) {
                val run = runs[idx]
                val start = run.first()
                val end = run.last()
                val len = diff(start, end) + 1
                val manualExclude = run.any { days[it]?.notPeriod == true }
                val hasReal = runHasRealFlow(run)
                val maxRank = clusterMaxRank(run)
                var classification: String
                var reason: String

                if (run.any { days[it]?.isPeriod == true }) {
                    // Her own answer beats every rule below (E3).
                    classification = "period"
                    reason = "confirmed"
                } else if (!hasReal) {
                    classification = "spotting"
                    var refined: String? = null
                    val anchor = anchorFor(idx, start, lastAcceptedStart)
                    if (anchor != null && anchor.nearExpectedMenses) {
                        if (followedByRealFlowSoon(idx, end)) refined = "premenstrual-precursor"
                    } else if (anchor != null && anchor.nearOvulation) {
                        refined = "ovulation-anchored"
                    } else if (runFertileSignal(run)) {
                        refined = "fertile-signal"
                    } else if (followedByRealFlowSoon(idx, end)) {
                        refined = "premenstrual-precursor"
                    }
                    reason = refined ?: "spotting-only"
                } else if (manualExclude) {
                    classification = "spotting"
                    reason = "manual"
                } else {
                    val lightOnly = maxRank <= 1
                    var decided = false
                    classification = "period"
                    reason = "flow"
                    if (lightOnly && lastAcceptedStart != null) {
                        val anchor = anchorFor(idx, start, lastAcceptedStart)
                        if (anchor != null) {
                            if (anchor.nearExpectedMenses) {
                                if (followedByRealFlowSoon(idx, end)) {
                                    classification = "spotting"
                                    reason = "premenstrual-precursor"
                                    decided = true
                                } else {
                                    classification = "period"
                                    reason = "luteal-anchored"
                                    decided = true
                                }
                            } else if (anchor.nearOvulation) {
                                classification = "spotting"
                                reason = "ovulation-anchored"
                                decided = true
                            }
                        }
                    }
                    if (!decided) {
                        val corroborated = lightOnly && runFertileSignal(run)
                        val baseline = median(acceptedLens)
                        // In-progress run: its length is not known yet (port of the PWA fix, 2026-11-03).
                        val ongoing = end >= addISO(todayISO(), -1)
                        val tooSoon = acceptedGaps.isNotEmpty() && lastAcceptedStart != null &&
                            diff(lastAcceptedStart!!, start) < acceptedGaps.min()
                        val lengthUnknown = ongoing && baseline != null && !tooSoon
                        // A shorter, lighter period that arrives when her period is due IS her period (E3).
                        val gapSinceLast = lastAcceptedStart?.let { diff(it, start) }
                        val earliestDue = if (acceptedGaps.isNotEmpty()) median(acceptedGaps)!! - ON_SCHEDULE_TOLERANCE_DAYS else FIGO_SHORTEST_CYCLE_DAYS.toDouble()
                        val onSchedule = gapSinceLast != null && len >= MIN_ON_SCHEDULE_PERIOD_DAYS && gapSinceLast >= earliestDue
                        // Two light days before a new user's first real flow are not her first period (E11).
                        val coldStartSpotting = len <= 1 ||
                            (len <= COLD_START_SPOTTING_MAX_DAYS && nextRunIsHeavier(idx) && !followedByRealFlowSoon(idx, end))
                        val brief = if (lengthUnknown) false else if (baseline != null) len < baseline && !onSchedule else coldStartSpotting
                        if (lightOnly && (brief || corroborated)) {
                            classification = "spotting"
                            reason = when {
                                corroborated -> "fertile-signal"
                                baseline != null -> "personal-baseline"
                                else -> "personal-baseline-coldstart"
                            }
                        } else if (lightOnly && followedByRealFlowSoon(idx, end)) {
                            classification = "spotting"
                            reason = "premenstrual-precursor"
                        } else {
                            classification = "period"
                            reason = "flow"
                        }
                    }
                }
                if (classification == "period") {
                    lastAcceptedStart?.let { acceptedGaps.add(diff(it, start)) }
                    lastAcceptedStart = start
                    acceptedLens.add(len)
                }
                eps.add(BleedEpisode(start, end, len, classification, reason, manualExclude))
            }
            return eps
        }

        fun realRunsFrom(eps: List<BleedEpisode>): List<List<String>> {
            var rr = runs.filterIndexed { i, _ -> eps[i].classification == "period" }
            if (rr.isEmpty()) {
                rr = runs
                eps.forEach { e ->
                    if (e.reason != "postpartum-lochia") {
                        e.classification = "period"
                        e.reason = "only-data"
                    }
                }
            }
            return rr
        }

        // shiftCycleCount: intervals with ANY detected shift, before the [7,20] filter. It is
        // ovulatoryCycles (PWA engine.js, 2026-12-16): three confirmed but very short high phases
        // used to read "confirmed 0 times".
        var shiftCycleCount = 0
        fun lutealObsFrom(startsList: List<String>): List<Int> {
            val obs = mutableListOf<Int>()
            shiftCycleCount = 0
            for (i in 1 until startsList.size) {
                val sh = detectThermalShift(days, startsList[i - 1], startsList[i])
                if (sh != null) {
                    shiftCycleCount++
                    val l = diff(sh.firstHigh, startsList[i])
                    if (l in 7..20) obs.add(l)
                }
            }
            return obs
        }

        var bleedEpisodes = classifyRuns(POP_LUTEAL_DEFAULT)
        var realRuns = realRunsFrom(bleedEpisodes)
        var starts = realRuns.map { it.first() }
        var lutealObs = lutealObsFrom(starts)
        var personalLutealRaw = median(lutealObs)
        var personalLuteal = max(9, min(17, shrunkPersonalLuteal(lutealObs)))
        var personalLutealClassification = classificationLuteal(lutealObs)

        if (lutealObs.size >= MIN_LUTEAL_OBS_FOR_PERSONALIZATION) {
            bleedEpisodes = classifyRuns(personalLutealClassification)
            realRuns = realRunsFrom(bleedEpisodes)
            starts = realRuns.map { it.first() }
            lutealObs = lutealObsFrom(starts)
            personalLutealRaw = median(lutealObs)
            personalLuteal = max(9, min(17, shrunkPersonalLuteal(lutealObs)))
            personalLutealClassification = classificationLuteal(lutealObs)
        }

        if (postpartumSince != null) {
            val lochiaWindowEnd = addISO(postpartumSince, 42)
            for (ep in bleedEpisodes) {
                if (ep.start < postpartumSince) continue
                if (ep.start > lochiaWindowEnd) break
                if (ep.classification == "period") {
                    ep.classification = "spotting"
                    ep.reason = "postpartum-lochia"
                }
            }
            realRuns = realRunsFrom(bleedEpisodes)
            starts = realRuns.map { it.first() }
        }

        for (ep in bleedEpisodes) {
            var total = 0
            var anyLogged = false
            var iso = ep.start
            while (iso <= ep.end) {
                val pbac = days[iso]?.pbac
                if (pbac != null) {
                    anyLogged = true
                    total += pbacDayScore(pbac)
                }
                iso = addISO(iso, 1)
            }
            ep.pbacTotal = if (anyLogged) total else null
            ep.pbacPossibleMenorrhagia = anyLogged && total >= PBAC_MENORRHAGIA_THRESHOLD
            ep.walidd = if (ep.classification == "period") waliddFor(days, ep) else null
        }

        val periodEpsWithPbac = bleedEpisodes.filter { it.classification == "period" && it.pbacTotal != null }
        val latestPbacEpisode = periodEpsWithPbac.lastOrNull()
        val pbacMenorrhagiaSignal = latestPbacEpisode?.pbacPossibleMenorrhagia == true
        val latestPbacTotal = latestPbacEpisode?.pbacTotal
        val pbacMenorrhagiaNearMenarche: Boolean? = when {
            !pbacMenorrhagiaSignal -> false
            menarcheApprox == null -> null
            else -> {
                val daysSinceMenarche = diff("$menarcheApprox-01", latestPbacEpisode!!.start)
                daysSinceMenarche > -60 && daysSinceMenarche < MENARCHE_HMB_WINDOW_DAYS
            }
        }

        val spottingRuns = bleedEpisodes.filter { it.classification == "spotting" }.map { it.start }
        val lens = realRuns.map { diff(it.first(), it.last()) + 1 }

        val t = todayISO()
        val (contraceptionStoppedAt, contraceptionActive) = contraceptionActiveInfo(
            contraceptionMethod, contraceptionSince, contraceptionStoppedAtRaw, t
        )
        val pbacHeavyBleedContext = if (contraceptionActive && contraceptionMethod == "copperIud") "copperIud" else null

        val contraceptionRecalMap = mapOf(
            "shortActing" to Pair(2, 60),
            "larc" to Pair(2, 90),
            "injectable" to Pair(3, 300)
        )
        val contraceptionRecalStarts = if (contraceptionStoppedAt != null) {
            starts.filter { it >= contraceptionStoppedAt }
        } else emptyList()

        @kotlinx.serialization.Serializable
        data class ContraceptionExcl(val stoppedAt: String, val since: String?, val recalExcludeStarts: Set<String>?)

        fun buildExcl(m: String?, s: String?, st: String?): ContraceptionExcl? {
            if (st == null || !suppressesOvulation(m)) return null
            val recal = if (m == "injectable") contraceptionRecalMap["injectable"] else null
            val recalSet = recal?.let { (cycles, maxDays) ->
                starts.filter { it >= st }.take(cycles).filter { diff(st, it) < maxDays }.toSet()
            }
            return ContraceptionExcl(st, s, recalSet)
        }

        val contraceptionHistoryExclusions = (
            contraceptionHistory.mapNotNull { buildExcl(it.method, it.since, it.stoppedAt) } +
                listOfNotNull(buildExcl(contraceptionMethod, contraceptionSince, contraceptionStoppedAt))
            )

        val postpartumExclusionDates = (postpartumHistory.map { it.since } + listOfNotNull(postpartumSince)).toSet()

        fun isHormonalEraStart(ex: ContraceptionExcl, start: String): Boolean =
            ex.since != null && start >= ex.since && start <= addISO(ex.stoppedAt, 7)

        fun isPregnancyEndBleedStart(ep: PregnancyEpisode, start: String): Boolean =
            start >= ep.since && diff(ep.endedOn, start) <= 21

        fun isTransitionInterval(i: Int): Boolean {
            val prevS = starts[i - 1]
            val curS = starts[i]
            if (postpartumExclusionDates.any { since -> prevS < since && curS >= since }) return true
            if (pregnancyEpisodes.any { ep -> (prevS < ep.since && curS >= ep.since) || isPregnancyEndBleedStart(ep, prevS) }) return true
            if (contraceptionHistoryExclusions.any { ex ->
                    (prevS < ex.stoppedAt && curS >= ex.stoppedAt) ||
                        (ex.recalExcludeStarts?.contains(curS) == true) ||
                        isHormonalEraStart(ex, curS)
                }
            ) return true
            return false
        }

        val pregnancyEndBleedStarts = starts.filter { s -> pregnancyEpisodes.any { isPregnancyEndBleedStart(it, s) } }
        val nonPeriodStarts = (pregnancyEndBleedStarts + starts.filter { s ->
            contraceptionHistoryExclusions.any { isHormonalEraStart(it, s) }
        }).toSet()

        val rawIntervals = mutableListOf<Int>()
        val beyondAverage = mutableListOf<Pair<Int, Boolean>>() // too long for any average (E5): the irregularity check only
        val rawIntervalStarts = mutableListOf<String>() // the start of the cycle each interval measures
        for (i in 1 until starts.size) {
            if (isTransitionInterval(i)) continue
            val dd = diff(starts[i - 1], starts[i])
            if (dd in 15..MAX_AVERAGED_CYCLE_DAYS) { rawIntervals.add(dd); rawIntervalStarts.add(starts[i - 1]) }
            else if (dd > MAX_AVERAGED_CYCLE_DAYS && i >= starts.size - VARIABILITY_WINDOW_CYCLES) {
                val logged = days[starts[i - 1]]?.noMissedPeriod == true || DrspAndMrsEngine.activeEveryBlock(days, starts[i - 1], starts[i], dd)
                beyondAverage.add(dd to logged)
            }
        }
        // One such gap with nothing logged in it proves nothing; two do, and so does one she logged through or confirmed.
        val realLongCycles = beyondAverage.filter { it.second || beyondAverage.size >= 2 }.map { it.first }
        // Asked, not decided (engine.js 2026-10-28): her `noMissedPeriod` on the cycle's start returns
        // a skip-looking interval to every statistic; unanswered ones are unconfirmedSkippedCycles.
        val skippedFlags = detectSkippedIntervals(rawIntervals)
            .mapIndexed { idx, k -> if (days[rawIntervalStarts[idx]]?.noMissedPeriod == true) 0 else k }
        val unconfirmedSkippedCycles = rawIntervals.indices.filter { skippedFlags[it] > 0 }.map {
            SkippedCycle(start = rawIntervalStarts[it], end = addISO(rawIntervalStarts[it], rawIntervals[it]),
                length = rawIntervals[it], multiple = skippedFlags[it])
        }
        val statsIntervals = rawIntervals.filterIndexed { idx, _ -> skippedFlags[idx] == 0 }

        fun iqr(arr: List<Int>): List<Int> {
            if (arr.size < 4) return arr
            val s = arr.sorted()
            val q1 = s[s.size / 4]
            val q3 = s[(3 * s.size) / 4]
            val iqrVal = q3 - q1
            return arr.filter { it >= q1 - 1.5 * iqrVal && it <= q3 + 1.5 * iqrVal }
        }

        val filtered = iqr(statsIntervals)
        val recent = filtered.takeLast(6)

        val developmentalAnchor = menarcheApprox?.let { "$it-01" } ?: starts.firstOrNull()
        val developmentallyNormal = cycleStage == "new" &&
            (developmentalAnchor == null || diff(developmentalAnchor, all.last()) < DEVELOPMENTAL_DAY_SPAN)

        fun loggedHormonalContraceptionDay(iso: String): Boolean {
            val dd = days[iso]
            if (dd?.hormonalContraception == true) return true
            return suppressesOvulation(contraceptionMethod) &&
                contraceptionSince != null &&
                iso >= contraceptionSince &&
                (contraceptionStoppedAt == null || iso < contraceptionStoppedAt)
        }

        val contraceptionRecal = contraceptionMethod?.let { contraceptionRecalMap[it] }
        val justStoppedContraception = contraceptionStoppedAt != null &&
            contraceptionRecal != null &&
            contraceptionRecalStarts.size < contraceptionRecal.first &&
            diff(contraceptionStoppedAt, t) < contraceptionRecal.second

        val ecTakenOn = emergencyContraception?.takenOn
        val emergencyContraceptionActive = emergencyContraceptionActiveFor(emergencyContraception, t, starts)

        val missedDoseLoggedOn = missedDose?.loggedOn
        val (missedDoseActive, missedDoseManuallyActive) = missedDoseActiveFor(
            contraceptionMethod, contraceptionActive, missedDose, t, contraceptionSince
        )

        val irregularitySuppressed = contraceptionActive || justStoppedContraception || emergencyContraceptionActive
        var cycleLength = 28
        val irregularityReasons = mutableListOf<String>()
        var cycleLengthBand: String? = null

        if (recent.isNotEmpty()) {
            var ws = 0.0
            var vs = 0.0
            recent.forEachIndexed { idx, v ->
                val w = 1.5.pow(idx.toDouble())
                ws += w
                vs += v * w
            }
            cycleLength = jsRound(vs / ws)
            val irregularLo = if (developmentallyNormal) 21 else 24
            val irregularHi = if (developmentallyNormal) 45 else 38
            if (!irregularitySuppressed && (cycleLength > irregularHi || cycleLength < irregularLo)) {
                irregularityReasons.add("length")
            }
            cycleLengthBand = when {
                irregularitySuppressed -> null
                cycleLength < irregularLo -> "short"
                cycleLength > irregularHi -> "long"
                else -> null
            }
            cycleLength = max(15, min(90, cycleLength))
        }

        var regularityStd: Double? = null
        if (recent.size >= 3) {
            val mean = recent.average()
            regularityStd = sqrt(recent.sumOf { (it - mean).pow(2) } / recent.size)
        }

        val varRecent = filtered.takeLast(12)
        if (varRecent.size >= 3) {
            val cycleRange = varRecent.max() - varRecent.min()
            val varBand = figoVarBand(menarcheApprox, t0, developmentallyNormal)
            if (!irregularitySuppressed && cycleRange > varBand) {
                irregularityReasons.add("variability")
            }
        }
        // The same limit on the UNFILTERED cycles (E1): iqr() drops a minority of long ones before the check above sees them.
        val unfilteredRecent = statsIntervals.takeLast(VARIABILITY_WINDOW_CYCLES)
        var exceedsVariabilityLimit = false
        var repeatedOutliers = false
        if (unfilteredRecent.size >= 3) {
            val limit = figoVarBand(menarcheApprox, t0, developmentallyNormal)
            val typical = median(unfilteredRecent)!!
            exceedsVariabilityLimit = unfilteredRecent.max() - unfilteredRecent.min() > limit
            repeatedOutliers = exceedsVariabilityLimit && unfilteredRecent.count { abs(it - typical) > limit } >= 2
            if (repeatedOutliers && !irregularitySuppressed && "variability" !in irregularityReasons) irregularityReasons.add("variability")
        }
        // One cycle over 90 days counts as irregular from a year after the first period (PCOS guideline 2023; E5).
        val pastFirstYear = if (menarcheApprox != null) diff("$menarcheApprox-01", t0) >= FIRST_YEAR_DAYS else !developmentallyNormal
        val allCycles = unfilteredRecent + realLongCycles
        if (!irregularitySuppressed && pastFirstYear && irregularityReasons.isEmpty() && allCycles.any { it > VERY_LONG_CYCLE_DAYS }) {
            val mostlyLong = median(allCycles)!! > 38
            irregularityReasons.add(if (mostlyLong) "length" else "variability")
            if (mostlyLong) cycleLengthBand = "long"
        }
        if (irregularityReasons.contains("variability")) cycleLengthBand = null
        if (rawIntervals.size < 3 && cycleStage == "irregular" && irregularityReasons.isEmpty()) {
            irregularityReasons.add("onboarding-prior")
        }
        val isHighlyIrregular = irregularityReasons.isNotEmpty()
        val minCycle = if (rawIntervals.isNotEmpty()) rawIntervals.min() else cycleLength
        val maxCycle = when {
            statsIntervals.isNotEmpty() -> statsIntervals.max()
            rawIntervals.isNotEmpty() -> rawIntervals.max()
            else -> cycleLength
        }

        var periodLens: List<Int?> = lens.mapIndexed { i, l -> if (nonPeriodStarts.contains(starts[i])) null else l }
        if (realRuns.isNotEmpty()) {
            val lastRunEnd = realRuns.last().last()
            if (diff(lastRunEnd, t) < 2) {
                periodLens = periodLens.dropLast(1)
            }
        }
        val validLens = periodLens.filterNotNull().filter { it in 1..12 }.takeLast(6)
        var periodLength = 5
        if (validLens.isNotEmpty()) {
            var ws = 0.0
            var vs = 0.0
            validLens.forEachIndexed { i, v ->
                val w = 1.3.pow(i.toDouble())
                ws += w
                vs += v * w
            }
            periodLength = max(2, min(10, jsRound(vs / ws)))
        }

        val lastStart = starts.last()
        val cycleDay = max(1, diff(lastStart, t) + 1)

        val postpartumStarts = if (postpartumSince != null) starts.filter { it >= postpartumSince } else emptyList()
        val postpartumDayCeilingApplies = !exclusivelyBreastfeeding
        val postpartumActive = postpartumSince != null &&
            postpartumStarts.size < 3 &&
            (!postpartumDayCeilingApplies || diff(postpartumSince, t) < 365)
        val lamLikelyEffective = if (postpartumSince != null) {
            exclusivelyBreastfeeding && diff(postpartumSince, t) < 180 && postpartumStarts.isEmpty()
        } else null

        val pregnantActive = pregnantSince != null && postpartumSince == null && diff(pregnantSince, t) < 315
        val predictionsSuspended = postpartumActive || pregnantActive

        var windowOpenDate: String? = null
        var lastSurgeDate: String? = null
        var peakMucusDate: String? = null
        var mucusPeakDate: String? = null
        var mucusPeakGrade = 0

        for (i in 0 until cycleDay) {
            val sd = addISO(lastStart, i)
            val dd = days[sd] ?: continue
            if (dd.mucus != null && dd.mucus != "dry" && windowOpenDate == null) windowOpenDate = sd
            if (dd.mucus == "eggwhite") peakMucusDate = sd
            val grade = MUCUS_GRADE[dd.mucus] ?: 0
            if (grade > 0 && grade >= mucusPeakGrade) {
                mucusPeakGrade = grade
                mucusPeakDate = sd
            }
            if (dd.lh == "peak" || dd.lh == "positive") {
                lastSurgeDate = sd
                if (windowOpenDate == null) windowOpenDate = sd
            }
        }

        var contraception = contraceptionActive && suppressesOvulation(contraceptionMethod)
        if (!contraception) {
            for (i in 0 until cycleDay) {
                if (loggedHormonalContraceptionDay(addISO(lastStart, i))) {
                    contraception = true
                    break
                }
            }
        }

        val shift = if (contraception && !missedDoseActive) null else detectThermalShift(days, lastStart, addISO(t, 1))
        val ovulationConfirmed = shift != null
        val confirmedOvulation = shift?.ovulationDate
        val shiftStrength = shift?.strength

        var mucusCorroboratesShift: Boolean? = null
        val corroborationPeak = if (shift != null) {
            lastPeakMucusOnOrBefore(days, lastStart, shift.shiftConfirmedOn) ?: peakMucusDate
        } else null
        if (corroborationPeak != null && shift != null) {
            mucusCorroboratesShift = abs(diff(corroborationPeak, shift.ovulationDate)) <= 3
        }

        var falseWaves = 0
        var lastCountedWaveDate: String? = null
        if (!contraception) {
            for (i in 0 until cycleDay) {
                val sd = addISO(lastStart, i)
                val dd = days[sd] ?: continue
                if (dd.lh == "peak" || dd.lh == "positive") {
                    if (lastCountedWaveDate != null && diff(lastCountedWaveDate, sd) < 5) continue
                    val sh = detectThermalShift(days, sd, addISO(sd, 7))
                    if (sh == null) {
                        falseWaves++
                        lastCountedWaveDate = sd
                    }
                }
            }
        }

        val ovulationStatus = when {
            contraception -> "contraception"
            ovulationConfirmed -> "confirmed"
            windowOpenDate != null -> "pending"
            else -> "early"
        }

        var bbtLoggedThisCycle = 0
        for (i in 0 until cycleDay) {
            val sd = addISO(lastStart, i)
            val dd = days[sd]
            if (dd?.bbt != null && !(dd.disturbances.isNotEmpty() || loggedHormonalContraceptionDay(sd))) {
                bbtLoggedThisCycle++
            }
        }
        val postMenstrualSpan = max(1, cycleDay - periodLength)
        val lowAdherence = !ovulationConfirmed && !contraception && !predictionsSuspended &&
            cycleDay > periodLength + 3 &&
            bbtLoggedThisCycle < max(3, floor(postMenstrualSpan * 0.7).toInt())

        fun bbtCoverageGood(cs: String, ce: String): Boolean {
            val cycLen = diff(cs, ce)
            val span = max(1, cycLen - periodLength)
            var bbtDays = 0
            for (d in 0 until cycLen) {
                val sd = addISO(cs, d)
                val dd = days[sd]
                if (dd?.bbt != null && !(dd.disturbances.isNotEmpty() || loggedHormonalContraceptionDay(sd))) {
                    bbtDays++
                }
            }
            return bbtDays >= 0.8 * span
        }

        var ovulationPatternNote: String? = null
        if (!contraception && !justStoppedContraception && !emergencyContraceptionActive && !developmentallyNormal) {
            @kotlinx.serialization.Serializable
            data class CompletedEval(val goodAdherence: Boolean, val shiftConfirmed: Boolean, val shortHighPhase: Boolean)
            val completed = mutableListOf<CompletedEval>()
            for (i in max(1, starts.size - 4) until starts.size) {
                val cs = starts[i - 1]
                val ce = starts[i]
                val sh = detectThermalShift(days, cs, ce)
                val shortHigh = if (sh != null) {
                    val l = diff(sh.firstHigh, ce)
                    l in 1..6
                } else false
                completed.add(CompletedEval(bbtCoverageGood(cs, ce), sh != null, shortHigh))
            }
            val anov = completed.count { it.goodAdherence && !it.shiftConfirmed }
            val shortHigh = completed.count { it.goodAdherence && it.shiftConfirmed && it.shortHighPhase }
            ovulationPatternNote = when {
                completed.size >= 3 && anov >= 3 -> "possible-anovulatory-pattern"
                completed.size >= 3 && shortHigh >= 3 -> "possible-very-short-highphase"
                lutealObs.size >= MIN_LUTEAL_OBS_FOR_PERSONALIZATION && personalLutealClassification <= 8 ->
                    "possible-short-luteal-pattern"
                else -> null
            }
        }

        var possiblePregnancy = false
        var daysSinceShift: Int? = null
        if (shift != null && !predictionsSuspended) {
            daysSinceShift = diff(shift.firstHigh, t)
            var lastBbt: Double? = null
            for (i in 0 until cycleDay) {
                val sd = addISO(lastStart, i)
                val dd = days[sd]
                if (dd?.bbt != null && !(dd.disturbances.isNotEmpty() || loggedHormonalContraceptionDay(sd))) {
                    lastBbt = dd.bbt
                }
            }
            val stillElevated = lastBbt != null && lastBbt > shift.coverline
            possiblePregnancy = daysSinceShift >= 18 && stillElevated
        }

        val longCycleAnchor = if (filtered.isNotEmpty()) filtered.max() else maxCycle
        val unusuallyLongCycle = starts.size >= 3 && !contraception && !predictionsSuspended &&
            recentPregnancyEnd == null && !ovulationConfirmed && cycleDay > longCycleAnchor + 5
        val perimenopausePregnancyNote = DrspAndMrsEngine.perimenopausePregnancyNoteFor(
            days = days, starts = starts, today = t, pregnancyEpisodes = pregnancyEpisodes, gapBuffer = 5,
            excluded = !perimenopauseFlag || contraception || predictionsSuspended || recentPregnancyEnd != null || ovulationConfirmed || exclusivelyBreastfeeding
        )

        val offPeriodPainNote = if (predictionsSuspended) null else DrspAndMrsEngine.offPeriodPainNoteFor(days, bleedEpisodes, t)
        val heavyFlowNote = if (predictionsSuspended) null else DrspAndMrsEngine.heavyFlowNoteFor(days, bleedEpisodes)
        val (postcoitalBleedNote, betweenPeriodsBleedNote) = DrspAndMrsEngine.bleedAroundSexNotesFor(days, bleedEpisodes, t)
        val noPeriodNote = DrspAndMrsEngine.noPeriodNoteFor(
            days = days,
            lastStart = lastStart,
            today = t,
            irregular = isHighlyIrregular,
            developmentallyNormal = developmentallyNormal,
            excluded = predictionsSuspended || contraception || exclusivelyBreastfeeding || perimenopauseFlag,
            pregnancyEpisodes = pregnancyEpisodes
        )
        val noPeriodAskNote = DrspAndMrsEngine.noPeriodAskNoteFor(DrspAndMrsEngine.NoPeriodAskRequest(
            lastStart = lastStart, today = t, irregular = isHighlyIrregular && !developmentallyNormal,
            excluded = noPeriodNote != null || predictionsSuspended || contraception || exclusivelyBreastfeeding || perimenopauseFlag,
            pregnancyEpisodes = pregnancyEpisodes
        ))
        val emergencyPillLateNote = if (predictionsSuspended || contraception || exclusivelyBreastfeeding || !emergencyContraceptionActive) null
            else DrspAndMrsEngine.emergencyPillLateNoteFor(ecTakenOn, addISO(lastStart, cycleLength), t)
        val missedDoseNoBleedNote = if (predictionsSuspended || !contraceptionActive || contraceptionMethod != "shortActing") null
            else DrspAndMrsEngine.missedDoseNoBleedNoteFor(days, missedDoseLoggedOn, t)
        val bleedAfterLongGap = DrspAndMrsEngine.bleedAfterLongGapFor(DrspAndMrsEngine.LongGapRequest(
            days = days,
            bleedEpisodes = bleedEpisodes,
            today = t,
            excluded = predictionsSuspended || contraception || exclusivelyBreastfeeding,
            births = listOfNotNull(postpartumSince) + postpartumHistory.map { it.since },
            pregnancyEpisodes = pregnancyEpisodes,
            contraceptionEpisodes = listOf(ContraceptionState(contraceptionMethod, contraceptionSince, contraceptionStoppedAt)) +
                contraceptionHistory.map { ContraceptionState(it.method, it.since, it.stoppedAt) }
        ))

        val nextStart: String
        val predictionPending: Boolean
        var predictionEarliest: String
        var predictionLatest: String?
        var pendingTightenedBy: String? = null

        if (ovulationConfirmed) {
            nextStart = addISO(shift.firstHigh, personalLuteal)
            predictionPending = false
            predictionEarliest = addISO(nextStart, -1)
            predictionLatest = addISO(nextStart, 1)
        } else {
            predictionPending = true
            val floorE = max(periodLength + 7, personalLuteal)
            predictionEarliest = addISO(lastStart, floorE)
            if (diff(t, predictionEarliest) < 0) predictionEarliest = t

            var ceilDays = max(maxCycle, floorE + 7)
            if (rawIntervals.isNotEmpty() && recent.size >= 4 && !isHighlyIrregular) {
                val rMean = recent.average()
                val rStd = sqrt(recent.sumOf { (it - rMean).pow(2) } / recent.size)
                if (rStd <= 2.0) {
                    val residuals = filtered.map { abs(it - rMean) }
                    val q = if (residuals.size >= CONFORMAL_MIN_RESIDUALS) {
                        conformalQuantile(residuals, CONFORMAL_TARGET_COVERAGE)
                    } else null
                    val tightDays = if (q != null) {
                        max(jsRound(rMean + q), floorE + 7)
                    } else {
                        max(jsRound(rMean * 1.15), floorE + 7)
                    }
                    val filteredMax = filtered.max()
                    if (tightDays < ceilDays && tightDays >= filteredMax) ceilDays = tightDays
                }
            }
            predictionLatest = if (rawIntervals.isNotEmpty()) addISO(lastStart, ceilDays) else null

            var priorFalseWaves = 0
            if (!contraception && lastSurgeDate != null) {
                for (i in 0 until cycleDay) {
                    val sd = addISO(lastStart, i)
                    if (diff(sd, lastSurgeDate) < 5) continue
                    val dd = days[sd] ?: continue
                    if ((dd.lh == "peak" || dd.lh == "positive") && diff(sd, t) >= 7) {
                        val sh = detectThermalShift(days, sd, addISO(sd, 7))
                        if (sh == null) priorFalseWaves++
                    }
                }
            }

            if (!contraception && !isHighlyIrregular && lastSurgeDate != null &&
                priorFalseWaves == 0 && diff(lastSurgeDate, t) in 0..3
            ) {
                val lutealResiduals = lutealObs.map { abs(it - personalLuteal).toDouble() }
                val conformalBuffer = if (lutealResiduals.size >= CONFORMAL_MIN_RESIDUALS) {
                    conformalQuantile(lutealResiduals, CONFORMAL_TARGET_COVERAGE)
                } else null
                val buffer = if (conformalBuffer != null) {
                    ceil(conformalBuffer).toInt()
                } else {
                    ceil(lutealSD(lutealObs, cycleLength) * 1.5).toInt()
                }
                val estOvulation = addISO(lastSurgeDate, 1)
                val tightEarliest = addISO(estOvulation, personalLuteal - buffer)
                predictionEarliest = laterISO(predictionEarliest, tightEarliest)!!
                if (predictionLatest != null) {
                    predictionEarliest = earlierISO(predictionEarliest, addISO(predictionLatest, -2))!!
                }
                pendingTightenedBy = if (peakMucusDate != null && abs(diff(peakMucusDate, lastSurgeDate)) <= 2) {
                    "lh-surge+mucus"
                } else {
                    "lh-surge"
                }
            }

            nextStart = laterISO(laterISO(addISO(lastStart, cycleLength), predictionEarliest), t)!!
            if (predictionLatest != null && predictionLatest < predictionEarliest) {
                predictionLatest = predictionEarliest
            }
        }

        val daysToNext = diff(t, nextStart)
        val avgLuteal = personalLutealClassification
        val fertileWindowLookbackDays = 6
        val ov = confirmedOvulation ?: addISO(nextStart, -POP_LUTEAL_CALENDAR)
        val pmsDays = 5
        val pmsStart = addISO(nextStart, -pmsDays)

        // engine.js: no floor but the cycle's first day since 2026-12-05 (worklist item 2a). The old day-8 floor
        // put a short cycle's window after the estimated ovulation. In conservative mode (item 2b) the classic
        // calendar rule over the last six filtered intervals: shortest − 19 … longest − 11 (cycle days), the end
        // capped at the day before the predicted period. `estimate` keeps the average.
        val fertileWindowMode = fertileWindowModeFor(trackingGoal, intents, missedDoseActive, emergencyContraceptionActive)
        val calendarFertileOffsets = if (fertileWindowMode == "conservative" && recent.isNotEmpty()) CalendarFertileOffsets(
            from = max(0, recent.min() - 20),
            to = max(0, minOf(recent.max() - 12, cycleLength - 1))
        ) else CalendarFertileOffsets(
            from = max(0, cycleLength - POP_LUTEAL_CALENDAR - fertileWindowLookbackDays),
            to = max(0, cycleLength - POP_LUTEAL_CALENDAR + 1)
        )
        val fertileStart: String
        val fertileEnd: String
        when {
            ovulationConfirmed && confirmedOvulation != null -> {
                fertileStart = addISO(confirmedOvulation, -fertileWindowLookbackDays)
                fertileEnd = addISO(confirmedOvulation, 1)
            }
            windowOpenDate != null -> {
                // A sign may only open the window EARLIER than the calendar rule, never later
                // (engine.js, 2026-12-05): Sensiplan's start is whichever comes FIRST.
                fertileStart = earlierISO(windowOpenDate, addISO(lastStart, calendarFertileOffsets.from))!!
                fertileEnd = addISO(t, 1)
            }
            else -> {
                fertileStart = addISO(lastStart, calendarFertileOffsets.from)
                fertileEnd = addISO(lastStart, calendarFertileOffsets.to)
            }
        }

        val bleedingTodayIsPeriod = bleedEpisodes.any { it.classification == "period" && t >= it.start && t <= it.end }
        val phase = when {
            cycleDay <= periodLength || bleedingTodayIsPeriod -> "menstrual"
            daysToNext <= pmsDays -> "pms"
            !ovulationConfirmed -> "follicular"
            t in fertileStart..fertileEnd -> "ovulation"
            else -> "luteal"
        }

        val regularity = when {
            // Never "regular" beyond the medical limit (E1), nor with a cycle over 120 days in the record (E5).
            repeatedOutliers || realLongCycles.isNotEmpty() -> "irregular"
            exceedsVariabilityLimit && regularityStd != null && regularityStd <= 2.0 -> "fairlyRegular"
            regularityStd == null -> "unknown"
            regularityStd <= 2.0 -> "regular"
            regularityStd <= 4.0 -> "fairlyRegular"
            else -> "irregular"
        }

        val unconditionalCap = (contraception && !missedDoseActive) || pregnantActive
        val conditionalCapGroup = postpartumActive || justStoppedContraception || emergencyContraceptionActive || missedDoseActive
        var confidence: Int = when {
            unconditionalCap || (conditionalCapGroup && !ovulationConfirmed) -> 50
            ovulationConfirmed -> {
                var c = if (shiftStrength == "clear") (if (lutealObs.isNotEmpty()) 92 else 86) else 74
                if (mucusCorroboratesShift == true) {
                    c = if (shiftStrength == "clear") min(92, c + 3) else min(86, c + 10)
                } else if (mucusCorroboratesShift == false) {
                    c = max(60, c - 8)
                }
                c
            }
            isHighlyIrregular || unusuallyLongCycle -> if (ovulationStatus == "pending") 50 else 40
            else -> {
                var c = when {
                    recent.size >= 6 -> 80
                    recent.size >= 4 -> 70
                    recent.size >= 2 -> 60
                    else -> 45
                }
                if (recent.size >= 3 && (regularityStd ?: 0.0) > 2.0) {
                    c = max(45, c - 10)
                }
                c
            }
        }
        if (pendingTightenedBy != null) {
            confidence = min(60, confidence + 8)
        }

        val cycleHistory = starts.mapIndexed { i, s ->
            CycleRow(
                start = s,
                periodLen = if (nonPeriodStarts.contains(s)) null else (lens.getOrNull(i) ?: 1),
                cycleLen = if (i > 0 && !isTransitionInterval(i)) diff(starts[i - 1], s) else null
            )
        }.drop(1).takeLast(12)

        val cycles = starts.mapIndexed { i, s ->
            val pLen = lens.getOrNull(i) ?: 1
            CycleRow(
                start = s,
                periodLen = if (nonPeriodStarts.contains(s)) null else pLen,
                cycleLen = if (i < starts.size - 1 && !isTransitionInterval(i + 1)) diff(s, starts[i + 1]) else null,
                bleedOngoing = i == starts.size - 1 && diff(addISO(s, pLen - 1), t) <= 1,
                ovulationEvidence = if (i < starts.size - 1 && !isTransitionInterval(i + 1)) {
                    ovulationEvidenceFor(days, s, starts[i + 1])
                } else null
            )
        }

        // engine.js 2026-10-31: an unanswered skip-looking cycle stays out of the trend too.
        val unconfirmedEnds = unconfirmedSkippedCycles.map { it.end }.toSet()
        val trendInts = cycleHistory.filter { it.start !in unconfirmedEnds }.mapNotNull { it.cycleLen }
        val cycleTrend = if (trendInts.size >= 4) {
            val half = trendInts.size / 2
            val older = trendInts.subList(0, half)
            val newer = trendInts.subList(half, trendInts.size)
            val om = older.average()
            val nm = newer.average()
            val delta = jsRound(nm - om)
            val dir = when {
                delta <= -5 -> "shortening"
                delta >= 5 -> "lengthening"
                else -> "stable"
            }
            CycleTrend(dir = dir, delta = delta, olderAvg = jsRound(om), newerAvg = jsRound(nm))
        } else null

        // Symptom pattern classification ('premenstrual' | 'midcycle' | 'recurring' | 'insufficient').
        // 'midcycle' (2026-11-23): engine.js's mid-cycle window — see its comment block for why and
        // for the measured thresholds. Same numbers, same order of checks.
        val periodEps = bleedEpisodes.filter { it.classification == "period" }
        val havePersonalLuteal = lutealObs.size >= MIN_LUTEAL_OBS_FOR_PERSONALIZATION

        fun premWindowFor(e: BleedEpisode, prev: BleedEpisode?): Pair<String, String> =
            computePremenstrualWindow(days, e, prev, personalLutealClassification, havePersonalLuteal)

        @kotlinx.serialization.Serializable
        data class CycStat(val premHits: Int, val premObserved: Int, val baseHits: Int, val baseObserved: Int,
                           val midHits: Int = 0, val midObserved: Int = 0)
        val symptomPatternMidDominance = 2.0
        val symptomPatternMidMinHits = 3
        val symptomPatternMidHalfWidth = 3
        val symptomsExcludedFromMidcycle = setOf("hot_flash")
        val symCycleStats = mutableMapOf<String, MutableList<CycStat>>()
        var completedCycles = 0
        val loggedISOs = days.keys.sorted()
        val firstLoggedISO = loggedISOs.firstOrNull()

        for (i in 0 until periodEps.size - 1) {
            val e = periodEps[i]
            val nx = periodEps[i + 1]
            val prev = periodEps.getOrNull(i - 1)
            val (premA, premB) = premWindowFor(e, prev)
            val premObservable = firstLoggedISO != null && diff(firstLoggedISO, premA) >= 0
            val lutealGuard = if (havePersonalLuteal) personalLutealClassification else 7
            val baseA = addISO(e.end, 4)
            val baseB = addISO(nx.start, -(lutealGuard + 1))
            if (diff(baseA, baseB) < 0) continue
            completedCycles++

            val premHit = mutableMapOf<String, Int>()
            val baseHit = mutableMapOf<String, Int>()
            val midHit = mutableMapOf<String, Int>()
            var premObserved = 0
            var baseObserved = 0
            var midObserved = 0
            val midCentre = (if (havePersonalLuteal) personalLutealClassification else POP_LUTEAL_DEFAULT) + 1
            var midA = addISO(nx.start, -(midCentre + symptomPatternMidHalfWidth))
            var midB = addISO(nx.start, -(midCentre - symptomPatternMidHalfWidth))
            if (midA < baseA) midA = baseA
            if (midB > baseB) midB = baseB // a short cycle can leave midA > midB: no mid window that cycle

            fun scanSymptomWindow(winStart: String, winEnd: String, isPrem: Boolean) {
                com.dashtan.nativeapp.core.DateCore.forEachIsoInRange(winStart, winEnd) { iso ->
                    val entry = days[iso] ?: return@forEachIsoInRange
                    val inMid = !isPrem && midA <= midB && iso >= midA && iso <= midB
                    if (hasLoggedDay(entry) || entry.discharge != null || entry.hormonalContraception) {
                        if (isPrem) premObserved++ else baseObserved++
                        if (inMid) midObserved++
                    }
                    val raw = entry.symptoms + entry.pmsSymptoms + entry.postSymptoms
                    if (raw.isEmpty()) return@forEachIsoInRange
                    val seen = mutableSetOf<String>()
                    for (r in raw) {
                        val id = canonSym(r)
                        if (!seen.add(id)) continue
                        if (isPrem) premHit[id] = (premHit[id] ?: 0) + 1
                        else baseHit[id] = (baseHit[id] ?: 0) + 1
                        if (inMid) midHit[id] = (midHit[id] ?: 0) + 1
                    }
                }
            }
            scanSymptomWindow(premA, premB, isPrem = true)
            scanSymptomWindow(baseA, baseB, isPrem = false)
            val unionIds = premHit.keys + baseHit.keys
            for (id in unionIds) {
                symCycleStats.getOrPut(id) { mutableListOf() }.add(
                    CycStat(
                        premHits = if (premObservable) (premHit[id] ?: 0) else 0,
                        premObserved = if (premObservable) premObserved else 0,
                        baseHits = baseHit[id] ?: 0,
                        baseObserved = baseObserved,
                        midHits = midHit[id] ?: 0,
                        midObserved = midObserved
                    )
                )
            }
        }

        fun isMidcycle(id: String, present: List<CycStat>, premMean: Double): Boolean {
            if (id in symptomsExcludedFromMidcycle) return false
            val midObs = present.sumOf { it.midObserved }
            val restObs = present.sumOf { it.baseObserved } - midObs
            if (midObs < 2 || restObs < 2) return false
            val midHits = present.sumOf { it.midHits }
            if (midHits < symptomPatternMidMinHits) return false
            if (present.count { it.midHits > 0 } < 2) return false
            val midMean = midHits.toDouble() / midObs
            val restMean = (present.sumOf { it.baseHits } - midHits).toDouble() / restObs
            return midMean >= symptomPatternMidDominance * maxOf(restMean, premMean)
        }
        val symptomPatterns = mutableListOf<SymptomPattern>()
        for ((id, cyc) in symCycleStats) {
            if (SYMPTOMS_EXCLUDED_FROM_PATTERN_CLASSIFIER.contains(id)) continue
            val present = cyc.filter { it.premHits > 0 || it.baseHits > 0 }
            if (present.size < 2) continue
            val premObs = present.sumOf { it.premObserved }
            val baseObs = present.sumOf { it.baseObserved }
            val premCycles = present.count { it.premHits > 0 }
            if (premObs < 2 || baseObs < 2) {
                symptomPatterns.add(SymptomPattern(id, "insufficient", present.size, null, null, premObs, baseObs))
                continue
            }
            val premMean = present.sumOf { it.premHits }.toDouble() / premObs
            val baseMean = present.sumOf { it.baseHits }.toDouble() / baseObs
            val dominant = premMean > 0.0 && premMean >= 1.3 * baseMean
            // engine.js SYMPTOM_PATTERN_PREMENSTRUAL_CLAIM (2026-11-23): the claim needs 2x; 1.3x-2x is 'insufficient'
            val premenstrualClaim = premMean > 0.0 && premMean >= 2.0 * baseMean
            val pat = when {
                premenstrualClaim && premCycles >= 2 -> "premenstrual"
                isMidcycle(id, present, premMean) -> "midcycle"
                !dominant && baseMean >= 0.12 -> "recurring"
                else -> "insufficient"
            }
            symptomPatterns.add(SymptomPattern(id, pat, present.size, premMean, baseMean, premObs, baseObs))
        }
        symptomPatterns.sortWith(
            compareBy<SymptomPattern> {
                when (it.pattern) {
                    "premenstrual" -> 0
                    "midcycle" -> 1
                    "recurring" -> 2
                    else -> 3
                }
            }.thenByDescending { it.cycles }
                .thenByDescending { it.premMean ?: 0.0 }
                .thenBy { it.id } // same final tie-break as engine.js (2026-10-22)
        )

        val drspEval = DrspAndMrsEngine.evaluateDrsp(
            days = days,
            periodEps = periodEps,
            personalLutealClassification = personalLutealClassification,
            havePersonalLuteal = havePersonalLuteal
        )

        var hotFlashNote: String? = null
        val hf = symCycleStats["hot_flash"] ?: emptyList()
        val hfCycles = hf.count { it.premHits > 0 || it.baseHits > 0 }
        val enoughAnchor = lutealObs.isNotEmpty() || completedCycles >= 3
        val hfRecurring = symptomPatterns.any { it.id == "hot_flash" && it.pattern == "recurring" }
        val nonCyclicHotFlashPattern = hfCycles >= 2 && hfRecurring && enoughAnchor
        if (nonCyclicHotFlashPattern) {
            hotFlashNote = if (perimenopauseFlag) "perimenopause" else "general"
        }

        val perimenopauseSignalSuppressed = contraceptionActive || justStoppedContraception ||
            emergencyContraceptionActive || missedDoseActive || predictionsSuspended || developmentallyNormal
        val recentRaw = rawIntervals.takeLast(PERIMENOPAUSE_RECURRENCE_CYCLES) // STRAW+10's own window (E15)
        var qualifyingDeltaPairs = 0
        for (i in 1 until recentRaw.size) {
            if (abs(recentRaw[i] - recentRaw[i - 1]) >= 7) qualifyingDeltaPairs++
        }
        val perimenopauseEarlySignal = !perimenopauseSignalSuppressed &&
            qualifyingDeltaPairs >= 2 && nonCyclicHotFlashPattern
        val recentLong = rawIntervals.takeLast(2).map { it >= 60 }
        val twoConsecutiveCompleted = recentLong.size >= 2 && recentLong[0] && recentLong[1]
        val openCycleQualifies = cycleDay >= 60 && rawIntervals.isNotEmpty() && rawIntervals.last() >= 60
        val perimenopauseLateSignal = !perimenopauseSignalSuppressed && (twoConsecutiveCompleted || openCycleQualifies)
        val perimenopauseSignalDetected = perimenopauseEarlySignal || perimenopauseLateSignal

        var evalCount = 0
        var confCount = 0
        val reportLutealObs = mutableListOf<Int>()
        for (i in 1 until starts.size) {
            if (isTransitionInterval(i)) continue
            if (!bbtCoverageGood(starts[i - 1], starts[i])) continue
            evalCount++
            val sh = detectThermalShift(days, starts[i - 1], starts[i]) ?: continue
            confCount++
            val l = diff(sh.firstHigh, starts[i])
            if (l in 7..20) reportLutealObs.add(l)
        }
        val ovulationEvaluation = OvulationEvaluation(evalCount, confCount)
        val reportLuteal = ReportLuteal(
            avg = if (reportLutealObs.isNotEmpty()) classificationLuteal(reportLutealObs) else null,
            samples = reportLutealObs.size
        )

        var spottingPatternNote: String? = null
        if (!contraception && !justStoppedContraception && !emergencyContraceptionActive && !developmentallyNormal) {
            var qualifyingCycles = 0
            var precursorRun = 0
            for (ep in bleedEpisodes) {
                if (ep.reason == "premenstrual-precursor") {
                    precursorRun += ep.len
                    continue
                }
                if (ep.classification == "period" && precursorRun >= premenstrualSpottingMinDays) {
                    qualifyingCycles++
                }
                precursorRun = 0
            }
            if (qualifyingCycles >= 2) spottingPatternNote = "recurring-premenstrual-spotting"
        }

        val vaginalSymptomNote = DrspAndMrsEngine.vaginalSymptomNoteFor(
            days = days,
            periodEps = periodEps,
            personalLutealClassification = personalLutealClassification,
            havePersonalLuteal = havePersonalLuteal,
            predictionsSuspended = predictionsSuspended
        )

        val painPatternNote = DrspAndMrsEngine.painPatternNoteFor(
            days = days,
            periodEps = periodEps,
            predictionsSuspended = predictionsSuspended
        )

        val pregnancySignalWithIud = (possiblePregnancy || unusuallyLongCycle) &&
            contraceptionActive &&
            (contraceptionMethod == "larc" || contraceptionMethod == "copperIud")

        // All 5 CO_OCCURRENCE_AXES from src/engine.js lines 1304-1310 (deliberately excluding
        // perimenopauseEarlySignal, perimenopauseLateSignal, hotFlashNote)
        val coAxes = mutableListOf<String>()
        if (painPatternNote?.coOccurrenceEligible == true) coAxes.add("pain")
        if (pbacMenorrhagiaSignal) coAxes.add("bleedVolume")
        if (spottingPatternNote != null) coAxes.add("bleedPattern")
        if (vaginalSymptomNote != null) coAxes.add("vulvovaginal")
        if (ovulationPatternNote != null) coAxes.add("ovulation")
        val clinicalCoOccurrence = if (coAxes.size >= 2) ClinicalCoOccurrence(coAxes, coAxes.size) else null

        return AnalyzeResult(
            hasData = true,
            cycleLength = cycleLength,
            periodLength = periodLength,
            cycleLengthMeasured = recent.isNotEmpty(),
            periodLengthMeasured = validLens.isNotEmpty(),
            pregnancyDangerSign = DrspAndMrsEngine.pregnancyDangerSignFor(days, pregnantActive, t),
            injectableLate = DrspAndMrsEngine.injectableLateFor(contraceptionMethod, contraceptionSince, contraceptionStoppedAtRaw, t),
            recentPregnancyEnd = recentPregnancyEnd,
            noPeriodNote = noPeriodNote,
            noPeriodAskNote = noPeriodAskNote,
            emergencyPillLateNote = emergencyPillLateNote,
            missedDoseNoBleedNote = missedDoseNoBleedNote,
            bleedAfterLongGap = bleedAfterLongGap,
            postcoitalBleedNote = postcoitalBleedNote,
            betweenPeriodsBleedNote = betweenPeriodsBleedNote,
            offPeriodPainNote = offPeriodPainNote,
            heavyFlowNote = heavyFlowNote,
            pregnancyEndBleedStarts = pregnancyEndBleedStarts,
            starts = starts,
            lens = lens,
            lastStart = lastStart,
            nextStart = nextStart,
            cycleDay = cycleDay,
            daysToNext = daysToNext,
            ovulation = ov,
            fertileStart = fertileStart,
            fertileEnd = fertileEnd,
            calendarFertileOffsets = calendarFertileOffsets,
            isOvulationConfirmed = ovulationConfirmed,
            ovulationStatus = ovulationStatus,
            falseWaves = falseWaves,
            shiftStrength = shiftStrength,
            mucusCorroboratesShift = mucusCorroboratesShift,
            mucusPeakDate = mucusPeakDate,
            lhSurgeDate = lastSurgeDate,
            fertileWindowMode = fertileWindowMode,
            bbtLoggedThisCycle = bbtLoggedThisCycle,
            lowAdherence = lowAdherence,
            missingDataWarning = lowAdherence,
            ovulationPatternNote = ovulationPatternNote,
            possiblePregnancy = possiblePregnancy,
            daysSinceShift = daysSinceShift,
            cycleTrend = cycleTrend,
            ovulatoryCycles = shiftCycleCount,
            priorCycles = max(0, starts.size - 1),
            predictionPending = predictionPending,
            predictionEarliest = predictionEarliest,
            predictionLatest = predictionLatest,
            pendingTightenedBy = pendingTightenedBy,
            personalLuteal = personalLuteal,
            personalLutealRaw = personalLutealRaw,
            lutealSamples = lutealObs.size,
            avgLuteal = avgLuteal,
            ovulationEvaluation = ovulationEvaluation,
            reportLuteal = reportLuteal,
            trackingGoal = trackingGoal,
            periodsCount = realRuns.size,
            loggedCount = all.size,
            spottingRuns = spottingRuns,
            pmsStart = pmsStart,
            pmsDays = pmsDays,
            phase = phase,
            regularity = regularity,
            regularityStd = regularityStd,
            confidence = confidence,
            minCycle = minCycle,
            maxCycle = maxCycle,
            unconfirmedSkippedCycles = unconfirmedSkippedCycles,
            cycleIntervals = filtered,
            cycleHistory = cycleHistory,
            cycles = cycles,
            symptomPatterns = symptomPatterns,
            hotFlashNote = hotFlashNote,
            spottingPatternNote = spottingPatternNote,
            vaginalSymptomNote = vaginalSymptomNote,
            painPatternNote = painPatternNote,
            drspSpans = drspEval.drspSpans,
            drspItems = drspEval.drspItems,
            isHighlyIrregular = isHighlyIrregular,
            irregularityReasons = irregularityReasons,
            cycleLengthBand = cycleLengthBand,
            cycleStage = cycleStage,
            developmentallyNormal = developmentallyNormal,
            bleedEpisodes = bleedEpisodes,
            postpartumActive = postpartumActive,
            postpartumSince = postpartumSince,
            breastfeeding = exclusivelyBreastfeeding,
            lamLikelyEffective = lamLikelyEffective,
            pregnantActive = pregnantActive,
            pregnantSince = pregnantSince,
            predictionsSuspended = predictionsSuspended,
            unusuallyLongCycle = unusuallyLongCycle,
            perimenopausePregnancyNote = perimenopausePregnancyNote,
            contraception = contraception,
            contraceptionMethod = contraceptionMethod,
            contraceptionActive = contraceptionActive,
            contraceptionSince = contraceptionSince,
            contraceptionStoppedAt = contraceptionStoppedAt,
            justStoppedContraception = justStoppedContraception,
            emergencyContraceptionActive = emergencyContraceptionActive,
            emergencyContraceptionTakenOn = ecTakenOn,
            emergencyContraceptionType = emergencyContraception?.type,
            missedDoseActive = missedDoseActive,
            missedDoseManuallyActive = missedDoseManuallyActive,
            missedDoseLoggedOn = missedDoseLoggedOn,
            perimenopauseEarlySignal = perimenopauseEarlySignal,
            perimenopauseLateSignal = perimenopauseLateSignal,
            perimenopauseSignalDetected = perimenopauseSignalDetected,
            pbacMenorrhagiaSignal = pbacMenorrhagiaSignal,
            latestPbacTotal = latestPbacTotal,
            pbacHeavyBleedContext = pbacHeavyBleedContext,
            pbacMenorrhagiaNearMenarche = pbacMenorrhagiaNearMenarche,
            pregnancySignalWithIud = pregnancySignalWithIud,
            clinicalCoOccurrence = clinicalCoOccurrence
        )
    }

    fun claimablePhase(a: AnalyzeResult): String? =
        ForecastAndProfile.claimablePhase(a)

    fun hasLoggedDay(entry: DayEntry?): Boolean {
        if (entry == null) return false
        return entry.flow != null ||
            entry.bbt != null ||
            entry.mucus != null ||
            entry.lh != null ||
            entry.energy != null ||
            entry.symptoms.isNotEmpty() ||
            entry.pmsSymptoms.isNotEmpty() ||
            entry.postSymptoms.isNotEmpty() ||
            entry.disturbances.isNotEmpty() ||
            entry.sympLevels.isNotEmpty() ||
            entry.pain != null ||
            entry.drsp.isNotEmpty() ||
            entry.pbac != null ||
            entry.sex?.happened != null ||
            entry.notPeriod || entry.isPeriod ||
            !entry.notes.isNullOrBlank()
    }

    @kotlinx.serialization.Serializable
    data class MergeDaysRequest(
        val remoteDays: Map<String, DayEntry>,
        val localDays: Map<String, DayEntry>,
        val remoteDel: Map<String, Long>,
        val localDel: Map<String, Long>,
        val preferLocalOnConflict: Boolean = false
    )

    fun mergeDays(request: MergeDaysRequest): Pair<Map<String, DayEntry>, Map<String, Long>> =
        mergeDays(
            remoteDays = request.remoteDays,
            localDays = request.localDays,
            remoteDel = request.remoteDel,
            localDel = request.localDel,
            preferLocalOnConflict = request.preferLocalOnConflict
        )

    fun mergeDays(
        remoteDays: Map<String, DayEntry>,
        localDays: Map<String, DayEntry>,
        remoteDel: Map<String, Long>,
        localDel: Map<String, Long>,
        preferLocalOnConflict: Boolean = false
    ): Pair<Map<String, DayEntry>, Map<String, Long>> {
        val mergedDel = mutableMapOf<String, Long>()
        for ((k, ts) in remoteDel) mergedDel[k] = ts
        for ((k, ts) in localDel) mergedDel[k] = max(mergedDel[k] ?: 0L, ts)

        val mergedDays = mutableMapOf<String, DayEntry>()
        val allKeys = (remoteDays.keys + localDays.keys).sorted()
        for (iso in allKeys) {
            val delTs = mergedDel[iso]
            val r = remoteDays[iso]
            val l = localDays[iso]
            val candidate = when {
                r != null && l != null -> {
                    if (preferLocalOnConflict) l
                    else if ((l.modifiedAt ?: 0L) >= (r.modifiedAt ?: 0L)) l else r
                }
                l != null -> l
                else -> r
            } ?: continue

            val entryTs = candidate.modifiedAt ?: 0L
            if (delTs != null && delTs >= entryTs) {
                continue
            }
            mergedDays[iso] = candidate
            mergedDel.remove(iso)
        }
        return Pair(mergedDays, mergedDel)
    }

    // --- Historical Prediction Backtest (`src/engine.js` lines 4892-4984) ---

    const val CALIBRATION_FIXED_WINDOW_DAYS = 3

    @kotlinx.serialization.Serializable
    data class BacktestEvaluation(
        val target: String,
        val lead: Int,
        val snap: String,
        val pending: Boolean,
        val earliest: String?,
        val latest: String?,
        val point: String?,
        val absErr: Int?,
        val hit: Boolean?,
        val floorViolation: Boolean,
        val late: Boolean,
        val confidence: Int
    )

    @kotlinx.serialization.Serializable
    data class BacktestLeadStats(
        val nCycles: Int,
        val nWindows: Int,
        val windowHitRate: Double?,
        val floorViolationRate: Double?,
        val lateRate: Double?,
        val nScored: Int,
        val medianAbsErr: Double?,
        val meanAbsErr: Double?,
        val medianSignedErr: Double?,
        val pctPending: Double?
    )

    @kotlinx.serialization.Serializable
    data class BacktestCalibrationBand(
        val range: Pair<Int, Int>,
        val n: Int,
        val claimedConfidence: Double?,
        val realizedHitRate: Double?,
        val medianAbsErr: Double?,
        val medianWindowWidth: Double?,
        val nFixedWidth: Int,
        val fixedWidthHitRate: Double?
    )

    @kotlinx.serialization.Serializable
    data class BacktestHeadline(
        val windowHitRate: Double?,
        val medianAbsErr: Double?,
        val meanAbsErr: Double?,
        val nCycles: Int
    )

    @kotlinx.serialization.Serializable
    data class BacktestResult(
        val insufficient: Boolean,
        val haveCycles: Int = 0,
        val neededCycles: Int = 0,
        val cyclesScored: Int = 0,
        val leads: List<Int> = emptyList(),
        val headlineLead: Int? = null,
        val headline: BacktestHeadline? = null,
        val perLead: Map<Int, BacktestLeadStats> = emptyMap(),
        val calibration: List<BacktestCalibrationBand> = emptyList(),
        val evaluations: List<BacktestEvaluation> = emptyList()
    )

    @kotlinx.serialization.Serializable
    data class BacktestOptions(
        val trackingGoal: String = "track",
        val cycleStage: String? = null,
        val leads: List<Int> = listOf(7, 3, 1),
        val minPriorCycles: Int = 2
    )

    fun backtest(days: Map<String, DayEntry>, options: BacktestOptions): BacktestResult =
        backtest(
            days = days,
            trackingGoal = options.trackingGoal,
            cycleStage = options.cycleStage,
            leads = options.leads,
            minPriorCycles = options.minPriorCycles
        )

    fun backtest(
        days: Map<String, DayEntry>,
        trackingGoal: String = "track",
        cycleStage: String? = null,
        leads: List<Int> = listOf(7, 3, 1),
        minPriorCycles: Int = 2
    ): BacktestResult {
        val sortedLeads = leads.sortedDescending()
        val raw = com.dashtan.nativeapp.core.DateCore._getRawToday()
        try {
            val full = analyze(days = days, trackingGoal = trackingGoal, cycleStage = cycleStage)
            val starts = full.starts
            if (starts.size < minPriorCycles + 1) {
                return BacktestResult(
                    insufficient = true,
                    haveCycles = max(0, starts.size - 1),
                    neededCycles = minPriorCycles + 1
                )
            }
            val perLead = mutableMapOf<Int, BacktestLeadStats>()
            val evaluations = mutableListOf<BacktestEvaluation>()

            for (lead in sortedLeads) {
                val absList = mutableListOf<Int>()
                val signedList = mutableListOf<Int>()
                val hits = mutableListOf<Int>()
                var total = 0
                var pend = 0
                var floorViol = 0
                var late = 0

                for (i in minPriorCycles until starts.size) {
                    val actual = starts[i]
                    val snap = addISO(actual, -lead)
                    if (diff(starts[i - 1], snap) < 2) continue
                    val known = days.filterKeys { it <= snap }
                    com.dashtan.nativeapp.core.DateCore.setToday(snap)
                    val p = analyze(days = known, trackingGoal = trackingGoal, cycleStage = cycleStage)
                    if (!p.hasData) continue
                    total++
                    if (p.predictionPending) pend++
                    val earliest = p.predictionEarliest
                    val latest = p.predictionLatest
                    var hit: Boolean? = null
                    var below = false
                    var above = false
                    if (earliest != null) {
                        below = actual < earliest
                        above = if (latest != null) actual > latest else false
                        hit = if (latest != null) (actual in earliest..latest) else (actual >= earliest)
                        hits.add(if (hit) 1 else 0)
                        if (below) floorViol++
                        if (above) late++
                    }
                    val point = p.nextStart ?: if (earliest != null && latest != null) {
                        addISO(earliest, jsRound(diff(earliest, latest) / 2.0))
                    } else null
                    if (point != null) {
                        val e = diff(point, actual)
                        signedList.add(e)
                        absList.add(abs(e))
                    }
                    evaluations.add(
                        BacktestEvaluation(
                            target = actual,
                            lead = lead,
                            snap = snap,
                            pending = p.predictionPending,
                            earliest = earliest,
                            latest = latest,
                            point = point,
                            absErr = if (point != null) abs(diff(point, actual)) else null,
                            hit = hit,
                            floorViolation = below,
                            late = above,
                            confidence = p.confidence
                        )
                    )
                }

                perLead[lead] = BacktestLeadStats(
                    nCycles = total,
                    nWindows = hits.size,
                    windowHitRate = if (hits.isNotEmpty()) hits.sum().toDouble() / hits.size else null,
                    floorViolationRate = if (hits.isNotEmpty()) floorViol.toDouble() / hits.size else null,
                    lateRate = if (hits.isNotEmpty()) late.toDouble() / hits.size else null,
                    nScored = absList.size,
                    medianAbsErr = median(absList),
                    meanAbsErr = if (absList.isNotEmpty()) absList.sum().toDouble() / absList.size else null,
                    medianSignedErr = median(signedList),
                    pctPending = if (total > 0) pend.toDouble() / total else null
                )
            }

            val bands = listOf(0 to 40, 40 to 60, 60 to 75, 75 to 101)
            val calibration = bands.mapNotNull { (lo, hi) ->
                val rows = evaluations.filter { it.hit != null && it.confidence in lo until hi }
                val n = rows.size
                if (n == 0) return@mapNotNull null
                val errs = rows.mapNotNull { it.absErr }
                val widths = rows.filter { it.earliest != null && it.latest != null }
                    .map { diff(it.earliest!!, it.latest!!) + 1 }
                val fixedRows = rows.filter { it.absErr != null }
                BacktestCalibrationBand(
                    range = lo to min(hi, 100),
                    n = n,
                    claimedConfidence = rows.sumOf { it.confidence }.toDouble() / n,
                    realizedHitRate = rows.count { it.hit == true }.toDouble() / n,
                    medianAbsErr = median(errs),
                    medianWindowWidth = median(widths),
                    nFixedWidth = fixedRows.size,
                    fixedWidthHitRate = if (fixedRows.isNotEmpty()) {
                        fixedRows.count { it.absErr!! <= CALIBRATION_FIXED_WINDOW_DAYS }.toDouble() / fixedRows.size
                    } else null
                )
            }

            val headlineLead = sortedLeads.first()
            val head = perLead[headlineLead]
            return BacktestResult(
                insufficient = false,
                cyclesScored = starts.size - minPriorCycles,
                leads = sortedLeads,
                headlineLead = headlineLead,
                headline = BacktestHeadline(
                    windowHitRate = head?.windowHitRate,
                    medianAbsErr = head?.medianAbsErr,
                    meanAbsErr = head?.meanAbsErr,
                    nCycles = head?.nCycles ?: 0
                ),
                perLead = perLead,
                calibration = calibration,
                evaluations = evaluations
            )
        } finally {
            com.dashtan.nativeapp.core.DateCore.setToday(raw)
        }
    }
}
