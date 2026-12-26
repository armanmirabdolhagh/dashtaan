package com.dashtan.nativeapp.engine

import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.core.DateCore.diff
import com.dashtan.nativeapp.core.DateCore.laterISO
import com.dashtan.nativeapp.core.DateCore.todayISO
import com.dashtan.nativeapp.engine.CycleEngine.BleedEpisode
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.DischargeEntry
import com.dashtan.nativeapp.engine.CycleEngine.INJECTABLE_LATE_THRESHOLD_DAYS
import com.dashtan.nativeapp.engine.CycleEngine.PainEntry
import com.dashtan.nativeapp.engine.CycleEngine.PbacClots
import com.dashtan.nativeapp.engine.CycleEngine.PbacCounts
import com.dashtan.nativeapp.engine.CycleEngine.PbacEntry
import com.dashtan.nativeapp.engine.CycleEngine.PregnancyEpisode
import com.dashtan.nativeapp.engine.CycleEngine.VAGINAL_SYMPTOM_IDS
import com.dashtan.nativeapp.engine.CycleEngine.canonSym
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max

/**
 * Extended Clinical Instruments & Specialized Detectors ported from `src/engine.js` and `src/drsp.jsx`.
 *
 * Verified against `src/engine.js` lines 980–1320 and 4280–4700:
 * - DRSP / C-PASS 24-item scoring (`DRSP_SCORED_NS` 20 scored items, `DRSP_CORE_NS` all 8 core items `{1..8}`,
 *   proportional `ceil(5/7 * windowLen)` adherence gate, per-item `insufficient` check, and exact `dims`:
 *   `severity`, `duration`, `change`, `clearance` -> `verdict = "pass" | "fail" | "insufficient"`).
 * - MRS (Menopause Rating Scale, Heinemann et al.) 11-item scoring across `somatic`, `psychological`, `urogenital`.
 * - `vaginalSymptomNoteFor`, `painPatternNoteFor` (density-based `timing`, `laterality`, `flags`, and
 *   `coOccurrenceEligible = intensity || worsening || lingering`), `pregnancyDangerSignFor`,
 *   `injectableLateFor`, `recentPregnancyEndFor`, `noPeriodNoteFor`, `bleedAroundSexNotesFor`,
 *   `offPeriodPainNoteFor`, `heavyFlowNoteFor`, `doctorVisitDue`, and `sanitizeEntry`.
 */
object DrspAndMrsEngine {

    // --- 1. DRSP / C-PASS Item-Level Instrument ---

    val DRSP_SCORED_NS = setOf(1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21)
    // Widened 2026-09-05 from {1,4,5,7} to all 8 core-domain items (`core: true` in src/drsp.jsx)
    val DRSP_CORE_NS = setOf(1, 2, 3, 4, 5, 6, 7, 8)
    const val DRSP_ADHERENCE_RATIO = 5.0 / 7.0

    fun drspMinRatedDays(windowLen: Int): Int =
        ceil(DRSP_ADHERENCE_RATIO * windowLen).toInt()

    @kotlinx.serialization.Serializable
    data class DrspSpanMeta(
        val onset: String,
        val premA: String,
        val premB: String,
        val postA: String,
        val postB: String,
        val adherent: Boolean,
        val premRatedDays: Int,
        val postRatedDays: Int,
        val premRequired: Int,
        val postRequired: Int
    )

    @kotlinx.serialization.Serializable
    data class DrspDimensions(
        val severity: Boolean,  // dimension 1: premMax >= 4
        val duration: Boolean,  // dimension 2: >= 2 days rated >= 4
        val change: Boolean,    // dimension 3: changePct >= 30% of user's scale range
        val clearance: Boolean  // dimension 4: postMax <= 3 (follows UNC C-PASS scoring grid)
    )

    @kotlinx.serialization.Serializable
    data class DrspItemSpanScore(
        val onset: String,
        val verdict: String, // "pass" | "fail" | "insufficient"
        val dims: DrspDimensions? = null,
        val premMean: Double? = null,
        val postMean: Double? = null,
        val premRatedDays: Int,
        val postRatedDays: Int,
        val premRequired: Int,
        val postRequired: Int
    )

    @kotlinx.serialization.Serializable
    data class DrspItemSummary(
        val n: Int,
        val spans: List<DrspItemSpanScore>
    )

    @kotlinx.serialization.Serializable
    data class DrspEvaluationResult(
        val drspSpans: List<DrspSpanMeta>,
        val drspItems: List<DrspItemSummary>,
        val doctorTier: String? // "two-cycle-core" | "single-cycle-core" | null
    )

    fun evaluateDrsp(
        days: Map<String, DayEntry>,
        periodEps: List<BleedEpisode>,
        personalLutealClassification: Int,
        havePersonalLuteal: Boolean
    ): DrspEvaluationResult {
        var userMaxRatingEver = 1
        for (entry in days.values) {
            for (v in entry.drsp.values) {
                if (v > userMaxRatingEver) userMaxRatingEver = v
            }
        }
        val denom = userMaxRatingEver - 1

        val drspSpans = mutableListOf<DrspSpanMeta>()
        val drspItemSpans = DRSP_SCORED_NS.associateWith { mutableListOf<DrspItemSpanScore>() }

        for (i in periodEps.indices) {
            val e = periodEps[i]
            val prev = periodEps.getOrNull(i - 1)
            val (rawPremA, premB) = CycleEngine.computePremenstrualWindow(
                days = days,
                episode = e,
                previousEpisode = prev,
                personalLutealClassification = personalLutealClassification,
                havePersonalLuteal = havePersonalLuteal
            )
            val premA = if (prev != null) laterISO(rawPremA, addISO(prev.start, 10))!! else rawPremA
            val postA = addISO(e.start, 3)
            val postB = addISO(e.start, 9) // Days 4..10 after onset

            val premLen = max(1, diff(premA, premB) + 1)
            val postLen = 7 // Always 7 days
            val premRequired = drspMinRatedDays(premLen)
            val postRequired = drspMinRatedDays(postLen)

            val premByItem = mutableMapOf<Int, MutableList<Int>>()
            val postByItem = mutableMapOf<Int, MutableList<Int>>()
            var premCoreDays = 0
            var postCoreDays = 0

            fun collectDrspWindow(winStart: String, winEnd: String, isPrem: Boolean) {
                com.dashtan.nativeapp.core.DateCore.forEachIsoInRange(winStart, winEnd) { iso ->
                    val entry = days[iso] ?: return@forEachIsoInRange
                    if (entry.drsp.isEmpty()) return@forEachIsoInRange
                    var hasCore = false
                    for ((n, v) in entry.drsp) {
                        if (DRSP_CORE_NS.contains(n)) hasCore = true
                        val target = if (isPrem) premByItem else postByItem
                        target.getOrPut(n) { mutableListOf() }.add(v)
                    }
                    if (hasCore) {
                        if (isPrem) premCoreDays++ else postCoreDays++
                    }
                }
            }
            collectDrspWindow(premA, premB, isPrem = true)
            collectDrspWindow(postA, postB, isPrem = false)

            val adherent = premCoreDays >= premRequired && postCoreDays >= postRequired
            drspSpans.add(
                DrspSpanMeta(
                    onset = e.start,
                    premA = premA,
                    premB = premB,
                    postA = postA,
                    postB = postB,
                    adherent = adherent,
                    premRatedDays = premCoreDays,
                    postRatedDays = postCoreDays,
                    premRequired = premRequired,
                    postRequired = postRequired
                )
            )

            if (!adherent) continue

            for (n in DRSP_SCORED_NS) {
                val premValues = premByItem[n] ?: emptyList()
                val postValues = postByItem[n] ?: emptyList()
                if (premValues.size < premRequired || postValues.size < postRequired) {
                    drspItemSpans[n]?.add(
                        DrspItemSpanScore(
                            onset = e.start,
                            verdict = "insufficient",
                            premRatedDays = premValues.size,
                            postRatedDays = postValues.size,
                            premRequired = premRequired,
                            postRequired = postRequired
                        )
                    )
                    continue
                }
                val premMax = premValues.max()
                val postMax = postValues.max()
                val premMean = premValues.average()
                val postMean = postValues.average()
                val changePct = if (denom > 0) (premMean - postMean) / denom.toDouble() * 100.0 else Double.NEGATIVE_INFINITY

                val dims = DrspDimensions(
                    severity = premMax >= 4,
                    duration = premValues.count { it >= 4 } >= 2,
                    change = changePct >= 30.0 - 1e-9,
                    clearance = postMax <= 3
                )
                val pass = dims.severity && dims.duration && dims.change && dims.clearance
                drspItemSpans[n]?.add(
                    DrspItemSpanScore(
                        onset = e.start,
                        verdict = if (pass) "pass" else "fail",
                        dims = dims,
                        premMean = premMean,
                        postMean = postMean,
                        premRatedDays = premValues.size,
                        postRatedDays = postValues.size,
                        premRequired = premRequired,
                        postRequired = postRequired
                    )
                )
            }
        }

        val itemsList = DRSP_SCORED_NS.sorted().map { n ->
            DrspItemSummary(n = n, spans = drspItemSpans[n] ?: emptyList())
        }

        val coreQualifyingOnsets = itemsList
            .filter { DRSP_CORE_NS.contains(it.n) }
            .flatMap { item -> item.spans.filter { it.verdict == "pass" }.map { it.onset } }
            .toSet()

        val doctorTier = when {
            coreQualifyingOnsets.size >= 2 -> "two-cycle-core"
            coreQualifyingOnsets.size == 1 -> "single-cycle-core"
            else -> null
        }

        return DrspEvaluationResult(
            drspSpans = drspSpans,
            drspItems = itemsList,
            doctorTier = doctorTier
        )
    }

    // --- 2. MRS (Menopause Rating Scale, Heinemann et al.) ---

    @kotlinx.serialization.Serializable
    data class MrsItemMeta(val n: Int, val domain: String, val labelKey: String, val descKey: String)

    val MRS_ITEMS = listOf(
        MrsItemMeta(1, "somatic", "mrsItem.n1.label", "mrsItem.n1.desc"),
        MrsItemMeta(2, "somatic", "mrsItem.n2.label", "mrsItem.n2.desc"),
        MrsItemMeta(3, "somatic", "mrsItem.n3.label", "mrsItem.n3.desc"),
        MrsItemMeta(4, "psychological", "mrsItem.n4.label", "mrsItem.n4.desc"),
        MrsItemMeta(5, "psychological", "mrsItem.n5.label", "mrsItem.n5.desc"),
        MrsItemMeta(6, "psychological", "mrsItem.n6.label", "mrsItem.n6.desc"),
        MrsItemMeta(7, "psychological", "mrsItem.n7.label", "mrsItem.n7.desc"),
        MrsItemMeta(8, "urogenital", "mrsItem.n8.label", "mrsItem.n8.desc"),
        MrsItemMeta(9, "urogenital", "mrsItem.n9.label", "mrsItem.n9.desc"),
        MrsItemMeta(10, "urogenital", "mrsItem.n10.label", "mrsItem.n10.desc"),
        MrsItemMeta(11, "somatic", "mrsItem.n11.label", "mrsItem.n11.desc")
    )

    @kotlinx.serialization.Serializable
    data class MrsScore(
        val total: Int,         // 0..44
        val somatic: Int,       // 0..16
        val psychological: Int, // 0..16
        val urogenital: Int     // 0..12
    )

    fun mrsScoreFor(items: Map<Int, Int>?): MrsScore {
        if (items == null) return MrsScore(0, 0, 0, 0)
        var total = 0
        var somatic = 0
        var psychological = 0
        var urogenital = 0
        for (item in MRS_ITEMS) {
            val v = items[item.n] ?: continue
            if (v in 0..4) {
                total += v
                when (item.domain) {
                    "somatic" -> somatic += v
                    "psychological" -> psychological += v
                    "urogenital" -> urogenital += v
                }
            }
        }
        return MrsScore(total, somatic, psychological, urogenital)
    }

    // --- 3. Specialized Clinical Notes (`vaginalSymptomNote`, `painPatternNote`, etc.) ---

    @kotlinx.serialization.Serializable
    data class VaginalSymptomNote(
        val pattern: String, // "post-menstrual" | "premenstrual" | "persistent" | "no-cycle-anchor"
        val ids: List<String>,
        val unit: String,    // "cycle" | "month"
        val count: Int,
        val dryMucusContext: Boolean,
        val dischargeContext: String? // "odor:<id>" | "consistency:<id>" | null (never names a condition!)
    )

    fun vaginalSymptomNoteFor(
        days: Map<String, DayEntry>,
        periodEps: List<BleedEpisode>,
        personalLutealClassification: Int,
        havePersonalLuteal: Boolean,
        predictionsSuspended: Boolean
    ): VaginalSymptomNote? {
        fun vaginalIdsIn(entry: DayEntry): List<String> {
            val raw = entry.symptoms + entry.pmsSymptoms + entry.postSymptoms
            return raw.map { canonSym(it) }.filter { VAGINAL_SYMPTOM_IDS.contains(it) }.distinct()
        }

        fun dischargeContextFor(ids: List<String>): String? {
            var odor: String? = null
            var consistency: String? = null
            for (entry in days.values) {
                val d = entry.discharge ?: continue
                val matched = vaginalIdsIn(entry).any { ids.contains(it) }
                if (!matched) continue
                if (odor == null && d.odor != null && d.odor != "none") odor = d.odor
                if (consistency == null && d.consistency != null && d.consistency != "normal") consistency = d.consistency
            }
            if (odor != null) return "odor:$odor"
            return if (consistency != null) "consistency:$consistency" else null
        }

        fun hasDryMucusWith(ids: List<String>): Boolean =
            days.values.any { entry ->
                entry.mucus == "dry" && vaginalIdsIn(entry).any { ids.contains(it) }
            }

        @kotlinx.serialization.Serializable
        data class WinDensity(val post: Double, val prem: Double, val mid: Double)
        val winStats = mutableMapOf<String, MutableList<WinDensity>>()

        for (i in 0 until periodEps.size - 1) {
            val e = periodEps[i]
            val nx = periodEps[i + 1]
            val postA = addISO(e.end, 1)
            val postB = addISO(e.start, 12) // cycle day 13 (0-indexed +12)
            if (diff(postA, postB) < 0) continue

            val (premA, premB) = CycleEngine.computePremenstrualWindow(
                days = days,
                episode = nx,
                previousEpisode = e,
                personalLutealClassification = personalLutealClassification,
                havePersonalLuteal = havePersonalLuteal
            )

            if (diff(postB, premA) <= 0) continue
            val midA = addISO(postB, 1)
            val midB = addISO(premA, -1)
            val postLen = diff(postA, postB) + 1
            val premLen = diff(premA, premB) + 1
            val midLen = max(0, diff(midA, midB) + 1)

            val hits = VAGINAL_SYMPTOM_IDS.associateWith { intArrayOf(0, 0, 0) }
            com.dashtan.nativeapp.core.DateCore.forEachIsoInRange(postA, premB) { iso ->
                val entry = days[iso] ?: return@forEachIsoInRange
                val bucket = when {
                    iso in postA..postB -> 0
                    iso in premA..premB -> 1
                    midLen > 0 && iso in midA..midB -> 2
                    else -> -1
                }
                if (bucket >= 0) {
                    for (id in vaginalIdsIn(entry)) {
                        hits[id]?.let { it[bucket]++ }
                    }
                }
            }

            for (id in VAGINAL_SYMPTOM_IDS) {
                val h = hits[id] ?: continue
                if (h[0] == 0 && h[1] == 0 && h[2] == 0) continue
                winStats.getOrPut(id) { mutableListOf() }.add(
                    WinDensity(
                        post = h[0].toDouble() / postLen,
                        prem = h[1].toDouble() / premLen,
                        mid = if (midLen > 0) h[2].toDouble() / midLen else 0.0
                    )
                )
            }
        }

        fun classifyWindows(cycles: List<WinDensity>): String? {
            if (cycles.size < 3) return null
            val post = cycles.map { it.post }.average()
            val prem = cycles.map { it.prem }.average()
            val mid = cycles.map { it.mid }.average()
            if (post > 0 && post >= 1.3 * max(prem, mid)) return "post-menstrual"
            if (prem > 0 && prem >= 1.3 * max(post, mid)) return "premenstrual"
            if (post > 0 && prem > 0 && mid > 0) return "persistent"
            return null
        }

        val priority = listOf("post-menstrual", "premenstrual", "persistent")
        val idsByPattern = mutableMapOf<String, MutableList<String>>()
        for ((id, cyc) in winStats) {
            val pat = classifyWindows(cyc)
            if (pat != null) idsByPattern.getOrPut(pat) { mutableListOf() }.add(id)
        }
        val winningPattern = priority.firstOrNull { idsByPattern.containsKey(it) }
        if (winningPattern != null) {
            val ids = idsByPattern[winningPattern]!!
            return VaginalSymptomNote(
                pattern = winningPattern,
                ids = ids,
                unit = "cycle",
                count = ids.maxOf { winStats[it]?.size ?: 0 },
                dryMucusContext = hasDryMucusWith(ids),
                dischargeContext = dischargeContextFor(ids)
            )
        } else if (predictionsSuspended) {
            val lookbackFrom = addISO(todayISO(), -365)
            val monthsById = mutableMapOf<String, MutableSet<String>>()
            for ((iso, entry) in days) {
                if (iso < lookbackFrom) continue
                for (id in vaginalIdsIn(entry)) {
                    monthsById.getOrPut(id) { mutableSetOf() }.add(iso.take(7))
                }
            }
            val ids = monthsById.keys.filter { (monthsById[it]?.size ?: 0) >= 3 }
            if (ids.isNotEmpty()) {
                return VaginalSymptomNote(
                    pattern = "no-cycle-anchor",
                    ids = ids,
                    unit = "month",
                    count = ids.maxOf { monthsById[it]?.size ?: 0 },
                    dryMucusContext = hasDryMucusWith(ids),
                    dischargeContext = dischargeContextFor(ids)
                )
            }
        }
        return null
    }

    @kotlinx.serialization.Serializable
    data class PainPatternFlags(
        val intensity: Boolean,
        val worsening: Boolean,
        val lingering: Boolean,
        val unilateral: Boolean,
        val reliefFailed: Boolean,
        val dailyLifeImpact: Boolean
    )

    @kotlinx.serialization.Serializable
    data class PainPatternNote(
        val timing: String,      // "cyclic-with-menses" | "non-cyclic"
        val laterality: String?, // "unilateral" | "midline" | null
        val side: String?,       // "left" | "right" | null
        val cycles: Int,
        val flags: PainPatternFlags,
        val coOccurrenceEligible: Boolean // strictly intensity || worsening || lingering
    )

    /**
     * Port of `painPatternNote` from `src/engine.js` lines 1215–1300.
     * Matches density-based `timing` (`cyclic-with-menses` vs `non-cyclic` with 1.3 dominance),
     * `laterality` (`unilateral` vs `midline` with 1.3 dominance), `PAIN_PATTERN_RECURRENCE_MIN = 2`
     * for `lingering`, `reliefFailed`, and `dailyLifeImpact`, and `coOccurrenceEligible = intensity || worsening || lingering`.
     */
    fun painPatternNoteFor(
        days: Map<String, DayEntry>,
        periodEps: List<BleedEpisode>,
        predictionsSuspended: Boolean
    ): PainPatternNote? {
        if (predictionsSuspended) return null
        val painPatternMinCycles = 3
        val painPatternMinSeverity = 2
        val painPatternDominance = 1.3
        val painPatternLingerDays = 3
        val painPatternRecurrenceMin = 2
        val painPatternWorseningMinDelta = 0.5

        @kotlinx.serialization.Serializable
        data class CycPain(
            val mens: Double,
            val other: Double,
            val mensModerate: Int,
            val otherModerate: Int,
            val lingering: Boolean,
            val reliefFailed: Boolean,
            val dailyLifeImpact: Boolean,
            val avgSeverity: Double?
        )

        val cycles = mutableListOf<CycPain>()
        val sideHits = mutableMapOf("left" to 0, "right" to 0, "center" to 0)

        for (i in 0 until periodEps.size - 1) {
            val e = periodEps[i]
            val nx = periodEps[i + 1]
            val mensA = e.start
            val mensB = e.end
            val otherA = addISO(e.end, 1)
            val otherB = addISO(nx.start, -1)
            val mensLen = diff(mensA, mensB) + 1
            val otherLen = diff(otherA, otherB) + 1
            if (mensLen <= 0 || otherLen <= 0) continue

            val lingerA = addISO(mensB, 1)
            val lingerB = addISO(mensB, painPatternLingerDays)

            var mens = 0
            var other = 0
            var mensModerate = 0
            var otherModerate = 0
            var lingering = false
            var reliefFailed = false
            var dailyLifeImpact = false
            val severities = mutableListOf<Int>()

            com.dashtan.nativeapp.core.DateCore.forEachIsoInRange(mensA, otherB) { iso ->
                val p = days[iso]?.pain ?: return@forEachIsoInRange
                if (p.relief == "not_helped") reliefFailed = true
                if (p.impact == "stopped") dailyLifeImpact = true
                val sev = p.severity ?: return@forEachIsoInRange
                if (iso in mensA..mensB) {
                    mens++
                    if (sev >= painPatternMinSeverity) mensModerate++
                } else if (iso in otherA..otherB) {
                    other++
                    if (sev >= painPatternMinSeverity) otherModerate++
                }
                severities.add(sev)
                if (iso in lingerA..lingerB) lingering = true
                val s = p.side
                if (s != null && sideHits.containsKey(s)) {
                    sideHits[s] = (sideHits[s] ?: 0) + 1
                }
            }

            if (mens == 0 && other == 0) continue
            cycles.add(
                CycPain(
                    mens = mens.toDouble() / mensLen,
                    other = other.toDouble() / otherLen,
                    mensModerate = mensModerate,
                    otherModerate = otherModerate,
                    lingering = lingering,
                    reliefFailed = reliefFailed,
                    dailyLifeImpact = dailyLifeImpact,
                    avgSeverity = if (severities.isNotEmpty()) severities.average() else null
                )
            )
        }

        if (cycles.size < painPatternMinCycles) return null
        val mensMean = cycles.map { it.mens }.average()
        val otherMean = cycles.map { it.other }.average()
        val timing = when {
            mensMean > 0 && mensMean >= painPatternDominance * otherMean -> "cyclic-with-menses"
            otherMean > 0 && otherMean >= painPatternDominance * mensMean -> "non-cyclic"
            else -> null
        } ?: return null

        val left = sideHits["left"] ?: 0
        val right = sideHits["right"] ?: 0
        val center = sideHits["center"] ?: 0
        val laterality = when {
            left > 0 && left >= painPatternDominance * max(right, center) -> "unilateral"
            right > 0 && right >= painPatternDominance * max(left, center) -> "unilateral"
            center > 0 && center >= painPatternDominance * max(left, right) -> "midline"
            else -> null
        }
        val side = if (laterality == "unilateral") (if (left > right) "left" else "right") else null

        val moderateCycles = cycles.count { c ->
            if (timing == "cyclic-with-menses") c.mensModerate > 0 else c.otherModerate > 0
        }
        val intensity = moderateCycles >= painPatternMinCycles
        val lingering = cycles.count { it.lingering } >= painPatternRecurrenceMin

        val withSeverity = cycles.mapNotNull { it.avgSeverity }
        var worsening = false
        if (withSeverity.size >= painPatternMinCycles) {
            val mid = withSeverity.size / 2
            val early = withSeverity.subList(0, max(1, mid))
            val late = withSeverity.subList(mid, withSeverity.size)
            val earlyMean = early.average()
            val lateMean = late.average()
            worsening = (lateMean - earlyMean) >= painPatternWorseningMinDelta
        }

        val unilateral = laterality == "unilateral"
        val reliefFailed = cycles.count { it.reliefFailed } >= painPatternRecurrenceMin
        val dailyLifeImpact = cycles.count { it.dailyLifeImpact } >= painPatternRecurrenceMin

        if (!(intensity || worsening || lingering || reliefFailed || dailyLifeImpact)) return null

        return PainPatternNote(
            timing = timing,
            laterality = laterality,
            side = side,
            cycles = cycles.size,
            flags = PainPatternFlags(
                intensity = intensity,
                worsening = worsening,
                lingering = lingering,
                unilateral = unilateral,
                reliefFailed = reliefFailed,
                dailyLifeImpact = dailyLifeImpact
            ),
            coOccurrenceEligible = intensity || worsening || lingering
        )
    }

    @kotlinx.serialization.Serializable
    data class PregnancyDangerSign(val level: String, val lastOn: String)

    fun pregnancyDangerSignFor(days: Map<String, DayEntry>, pregnant: Boolean, t: String): PregnancyDangerSign? {
        if (!pregnant) return null
        var bleeding = false
        var heavy = false
        var pain = false
        var severeOrOneSided = false
        var dizzy = false
        var lastOn: String? = null

        for (k in 2 downTo 0) {
            val iso = addISO(t, -k)
            val d = days[iso] ?: continue
            val p = d.pain
            val hasDizzy = d.symptoms.contains("dizziness")
            if (d.flow == null && p == null && !hasDizzy) continue
            lastOn = iso
            if (d.flow != null) {
                bleeding = true
                if (d.flow == "heavy") heavy = true
            }
            if (p != null) {
                pain = true
                if (p.severity == 3 || p.side == "left" || p.side == "right") severeOrOneSided = true
            }
            if (hasDizzy) dizzy = true
        }
        if (lastOn == null) return null
        if (heavy || severeOrOneSided || (bleeding && pain) || (dizzy && (bleeding || pain))) {
            return PregnancyDangerSign("urgent", lastOn)
        }
        return if (bleeding) PregnancyDangerSign("spotting", lastOn) else null
    }

    @kotlinx.serialization.Serializable
    data class InjectableLateInfo(val daysSince: Int)

    fun injectableLateFor(method: String?, since: String?, stoppedAtRaw: String?, t: String): InjectableLateInfo? {
        if (method != "injectable" || since == null || stoppedAtRaw != null) return null
        val daysSince = diff(since, t)
        return if (daysSince > INJECTABLE_LATE_THRESHOLD_DAYS) InjectableLateInfo(daysSince) else null
    }

    @kotlinx.serialization.Serializable
    data class RecentPregnancyEndInfo(val endedOn: String, val daysSince: Int)

    fun recentPregnancyEndFor(
        episodes: List<PregnancyEpisode>,
        pregnantSince: String?,
        postpartumSince: String?,
        today: String
    ): RecentPregnancyEndInfo? {
        if (episodes.isEmpty() || pregnantSince != null || postpartumSince != null) return null
        val last = episodes.maxByOrNull { it.endedOn } ?: return null
        val daysSince = diff(last.endedOn, today)
        if (daysSince < 0 || daysSince > 42) return null
        return RecentPregnancyEndInfo(endedOn = last.endedOn, daysSince = daysSince)
    }

    @kotlinx.serialization.Serializable
    data class NoPeriodNote(val daysSince: Int, val threshold: Int)

    fun noPeriodNoteFor(
        days: Map<String, DayEntry>,
        lastStart: String?,
        today: String,
        irregular: Boolean,
        developmentallyNormal: Boolean,
        excluded: Boolean,
        pregnancyEpisodes: List<PregnancyEpisode>
    ): NoPeriodNote? {
        if (excluded || lastStart == null) return null
        val endedAfter = pregnancyEpisodes.map { it.endedOn }.filter { it > lastStart }.maxOrNull()
        val anchor = endedAfter ?: lastStart
        val daysSince = diff(anchor, today)
        val threshold = if (irregular && !developmentallyNormal) 180 else 90
        if (daysSince < threshold) return null

        if (!activeEveryBlock(days, anchor, today, daysSince)) return null
        return NoPeriodNote(daysSince, threshold)
    }

    @kotlinx.serialization.Serializable
    data class DaysSinceNote(val daysSince: Int)

    @kotlinx.serialization.Serializable
    data class DaysLateNote(val daysLate: Int)

    data class NoPeriodAskRequest(val lastStart: String?, val today: String, val irregular: Boolean, val excluded: Boolean, val pregnancyEpisodes: List<PregnancyEpisode>)

    /** The same absence for a woman who logged little meanwhile (engine.js 2026-12-23, E4): it asks before it advises. */
    fun noPeriodAskNoteFor(r: NoPeriodAskRequest): DaysSinceNote? {
        if (r.excluded || r.lastStart == null) return null
        val endedAfter = r.pregnancyEpisodes.map { it.endedOn }.filter { it > r.lastStart }.maxOrNull()
        val daysSince = diff(endedAfter ?: r.lastStart, r.today)
        return if (daysSince < (if (r.irregular) 180 else 90)) null else DaysSinceNote(daysSince)
    }

    private const val EC_LATE_PERIOD_DAYS = 7
    private const val PREGNANCY_TEST_RELIABLE_DAYS = 21
    private const val MISSED_DOSE_NO_BLEED_DAYS = 28
    private const val MISSED_DOSE_NOTE_MAX_DAYS = 180

    /** Her period is over a week late after an emergency pill, and a test can be trusted by now (engine.js E8). */
    fun emergencyPillLateNoteFor(takenOn: String?, expectedOn: String, today: String): DaysLateNote? {
        if (takenOn == null) return null
        val daysLate = diff(expectedOn, today)
        if (daysLate <= EC_LATE_PERIOD_DAYS || diff(takenOn, today) < PREGNANCY_TEST_RELIABLE_DAYS) return null
        return DaysLateNote(daysLate)
    }

    /** No bleeding for a whole pack after a missed pill, patch or ring (engine.js E9). */
    fun missedDoseNoBleedNoteFor(days: Map<String, DayEntry>, loggedOn: String?, today: String): DaysSinceNote? {
        if (loggedOn == null) return null
        val daysSince = diff(loggedOn, today)
        if (daysSince !in MISSED_DOSE_NO_BLEED_DAYS..MISSED_DOSE_NOTE_MAX_DAYS) return null
        val bledSince = days.any { (d, e) -> d > loggedOn && d <= today && !e.flow.isNullOrEmpty() }
        return if (bledSince) null else DaysSinceNote(daysSince)
    }

    /** Every 30-day block from [anchor] to [today] holds a logged day (engine.js activeEveryBlock). */
    internal fun activeEveryBlock(days: Map<String, DayEntry>, anchor: String, today: String, daysSince: Int): Boolean {
        val logged = days.entries.filter { (d, e) -> d > anchor && d <= today && (CycleEngine.hasLoggedDay(e) || e.discharge != null || e.hormonalContraception) }.map { it.key }
        val windows = floor(daysSince / 30.0).toInt()
        for (k in 0 until windows) {
            val hi = addISO(today, -k * 30)
            val lo = addISO(today, -(k + 1) * 30)
            if (logged.none { it > lo && it <= hi }) return false
        }
        return true
    }

    /** [loggedThroughout]: she logged through the gap, so it is real; false means the card asks instead. */
    @kotlinx.serialization.Serializable
    data class BleedAfterLongGap(val startedOn: String, val gapDays: Int, val loggedThroughout: Boolean)

    data class LongGapRequest(
        val days: Map<String, DayEntry>,
        val bleedEpisodes: List<BleedEpisode>,
        val today: String,
        val excluded: Boolean,
        val births: List<String>,
        val pregnancyEpisodes: List<PregnancyEpisode>,
        /** Her current method first, then the past ones. */
        val contraceptionEpisodes: List<CycleEngine.ContraceptionState>
    )

    private const val LONG_GAP_BLEED_DAYS = 365
    private const val LONG_GAP_CARD_DAYS = 90
    private const val BIRTH_BEFORE_GAP_DAYS = 42

    /**
     * engine.js bleedAfterLongGapFor (2026-12-22): a bleed a year or more after the last one needs a doctor, not a
     * predicted next period. Silent when pregnancy, a birth or a hormonal method explains the gap; NEVER silenced
     * for perimenopause or hormone therapy.
     */
    fun bleedAfterLongGapFor(request: LongGapRequest): BleedAfterLongGap? {
        if (request.excluded) return null
        for ((previous, bleed) in request.bleedEpisodes.zipWithNext().asReversed()) {
            val sinceStart = diff(bleed.start, request.today)
            if (sinceStart > LONG_GAP_CARD_DAYS) return null
            val gapDays = diff(previous.end, bleed.start)
            if (sinceStart < 0 || gapDays < LONG_GAP_BLEED_DAYS) continue
            if (gapIsExplained(request, previous.end, bleed.start)) return null
            val dayBefore = addISO(bleed.start, -1)
            return BleedAfterLongGap(bleed.start, gapDays,
                activeEveryBlock(request.days, previous.end, dayBefore, diff(previous.end, dayBefore)))
        }
        return null
    }

    private fun gapIsExplained(request: LongGapRequest, from: String, to: String): Boolean {
        val bornAround = request.births.any { it >= addISO(from, -BIRTH_BEFORE_GAP_DAYS) && it <= to }
        val pregnantAround = request.pregnancyEpisodes.any { it.since <= to && it.endedOn >= from }
        val hormonalMethodDuring = request.contraceptionEpisodes.any {
            CycleEngine.suppressesOvulation(it.method) && (it.since ?: from) <= to && (it.stoppedAt ?: to) >= from
        }
        return bornAround || pregnantAround || hormonalMethodDuring
    }

    @kotlinx.serialization.Serializable
    data class PerimenopausePregnancyNote(val daysSince: Int)

    /**
     * engine.js perimenopausePregnancyNoteFor (2026-11-15): perimenopause, one or two periods logged, the
     * period late (60 days, or her one logged gap + 5) and under 12 months: prompt a pregnancy test.
     */
    fun perimenopausePregnancyNoteFor(
        days: Map<String, DayEntry>,
        starts: List<String>,
        today: String,
        excluded: Boolean,
        pregnancyEpisodes: List<PregnancyEpisode>,
        gapBuffer: Int
    ): PerimenopausePregnancyNote? {
        if (excluded || starts.isEmpty() || starts.size >= 3) return null
        val lastStart = starts.last()
        val endedAfter = pregnancyEpisodes.map { it.endedOn }.filter { it > lastStart }.maxOrNull()
        val anchor = endedAfter ?: lastStart
        val daysSince = diff(anchor, today)
        val loggedGap = if (starts.size == 2) diff(starts[0], starts[1]) else null
        val threshold = maxOf(PERI_PREGNANCY_PROMPT_DAYS, if (loggedGap != null) loggedGap + gapBuffer else 0)
        if (daysSince < threshold || daysSince >= PERI_POSTMENOPAUSE_DAYS) return null
        if (!activeEveryBlock(days, anchor, today, daysSince)) return null
        return PerimenopausePregnancyNote(daysSince)
    }
    private const val PERI_PREGNANCY_PROMPT_DAYS = 60
    private const val PERI_POSTMENOPAUSE_DAYS = 730 // FSRH: 2 years after the last period under 50 (engine.js, 2026-12-10)

    @kotlinx.serialization.Serializable
    data class PostcoitalBleedNote(val episodes: Int, val lastOn: String, val adjacentStarts: List<String>)

    @kotlinx.serialization.Serializable
    data class BetweenPeriodsBleedNote(val episodes: Int)

    private const val POSTCOITAL_MIN_EPISODES = 2
    private const val POSTCOITAL_EPISODE_GAP = 14
    private const val POSTCOITAL_LOOKBACK_DAYS = 365
    private const val POSTCOITAL_CHANCE_LIMIT = 0.05

    /**
     * engine.js bleedAroundSexNotesFor (E10): bleeding after sex when it follows sex more often than chance would for
     * HER days, else the neutral note about bleeding between periods.
     */
    fun bleedAroundSexNotesFor(
        days: Map<String, DayEntry>,
        bleedEpisodes: List<BleedEpisode>,
        today: String
    ): Pair<PostcoitalBleedNote?, BetweenPeriodsBleedNote?> {
        fun afterSex(iso: String): Boolean = days[iso]?.sex?.happened == true || days[addISO(iso, -1)]?.sex?.happened == true
        fun apart(starts: List<String>): List<String> = starts.fold(emptyList()) { kept, start ->
            if (kept.isNotEmpty() && diff(kept.last(), start) < POSTCOITAL_EPISODE_GAP) kept else kept + start
        }
        val starts = bleedEpisodes
            .filter { it.classification != "period" && it.reason != "postpartum-lochia" && diff(it.start, today) <= POSTCOITAL_LOOKBACK_DAYS }
            .map { it.start }
        val (adjacentStarts, otherStarts) = starts.partition(::afterSex)
        val hits = apart(adjacentStarts)
        if (hits.size < POSTCOITAL_MIN_EPISODES) return null to null
        val episodes = hits.size + apart(otherStarts).size
        val standsOut = chanceOfAtLeast(hits.size, episodes, shareOfDaysAfterSex(days, bleedEpisodes, today, ::afterSex)) <= POSTCOITAL_CHANCE_LIMIT
        return if (standsOut) PostcoitalBleedNote(hits.size, hits.last(), adjacentStarts) to null
        else null to BetweenPeriodsBleedNote(episodes)
    }

    /** How much of her time outside periods is the day of sex or the day after. */
    private fun shareOfDaysAfterSex(days: Map<String, DayEntry>, bleedEpisodes: List<BleedEpisode>, today: String, afterSex: (String) -> Boolean): Double {
        val from = maxOf(days.keys.minOrNull() ?: today, addISO(today, -POSTCOITAL_LOOKBACK_DAYS))
        val periods = bleedEpisodes.filter { it.classification == "period" }
        val outside = generateSequence(from) { addISO(it, 1) }.takeWhile { it <= today }
            .filter { iso -> periods.none { iso >= it.start && iso <= it.end } }.toList()
        return if (outside.isEmpty()) 0.0 else outside.count(afterSex).toDouble() / outside.size
    }

    /** Binomial upper tail: the chance of [k] or more of [n] episodes landing on such days if they were unrelated. */
    private fun chanceOfAtLeast(k: Int, n: Int, p: Double): Double {
        if (p >= 1.0) return 1.0
        var below = 0.0
        var term = Math.pow(1 - p, n.toDouble())
        for (i in 0 until k) {
            below += term
            term *= ((n - i).toDouble() / (i + 1)) * (p / (1 - p))
        }
        return 1 - below
    }

    @kotlinx.serialization.Serializable
    data class OffPeriodPainNote(val months: Int, val allMonths: Boolean)

    fun offPeriodPainNoteFor(
        days: Map<String, DayEntry>,
        bleedEpisodes: List<BleedEpisode>,
        today: String
    ): OffPeriodPainNote? {
        val near = mutableSetOf<String>()
        for (ep in bleedEpisodes) {
            if (ep.classification != "period") continue
            var d = addISO(ep.start, -3)
            val endBound = addISO(ep.end, 1)
            while (d <= endBound) {
                near.add(d)
                d = addISO(d, 1)
            }
        }
        val months = mutableSetOf<String>()
        for ((iso, e) in days) {
            val sev = e.pain?.severity ?: continue
            if (sev < 1 || near.contains(iso)) continue
            val delta = diff(iso, today)
            if (delta < 0 || delta > 183) continue
            if (e.symptoms.contains("ovulation_pain")) continue
            months.add(iso.take(7))
        }
        return if (months.size >= 4) OffPeriodPainNote(months.size, months.size >= 6) else null
    }

    @kotlinx.serialization.Serializable
    data class HeavyFlowNote(val periods: Int, val evaluated: Int)

    fun heavyFlowNoteFor(days: Map<String, DayEntry>, bleedEpisodes: List<BleedEpisode>): HeavyFlowNote? {
        val periods = bleedEpisodes.filter { it.classification == "period" }.takeLast(3)
        if (periods.size < 2) return null
        var heavyPeriods = 0
        for (ep in periods) {
            var n = 0
            var d = ep.start
            while (d <= ep.end) {
                if (days[d]?.flow == "heavy") n++
                d = addISO(d, 1)
            }
            if (n >= 3) heavyPeriods++
        }
        return if (heavyPeriods >= 2) HeavyFlowNote(heavyPeriods, periods.size) else null
    }

    // --- 4. Doctor Visit Reminders & Entry Sanitizers ---

    const val DOCTOR_VISIT_DUE_DAYS = 390
    const val DOCTOR_VISIT_REMINDER_CYCLE_DAYS = 365
    val DOCTOR_VISIT_REMINDER_OFFSETS = setOf(30, 7, 5, 3, 0)
    private val FLOW_SET = setOf("spotting", "light", "medium", "heavy")
    private val LH_SET = setOf("negative", "positive", "peak")
    private val MUCUS_SET = setOf("dry", "moist", "sticky", "creamy", "eggwhite")
    private val DISCHARGE_CONSISTENCY_SET = setOf("thick_curd_white", "thin_gray", "frothy_yellow_green", "normal")
    private val DISCHARGE_ODOR_SET = setOf("fishy", "yeasty_sweet", "none")
    private val DISTURB_SET = setOf("illness", "alcohol", "poor_sleep", "late_wake", "travel", "stress", "fasting")
    private val PAIN_SIDE_SET = setOf("left", "right", "center", "unsure")
    private val PAIN_LOCATION_SET = setOf("upper_abdomen", "lower_abdomen", "pelvic", "lower_back")
    private val PAIN_DURATION_SET = setOf("brief", "hours", "all_day")
    private val PAIN_RELIEF_SET = setOf("not_taken", "helped", "not_helped")
    private val PAIN_IMPACT_SET = setOf("none", "limited", "stopped")

    fun doctorVisitDue(doctorVisits: List<String>?, today: String): Boolean {
        val last = doctorVisits?.filter { com.dashtan.nativeapp.core.DateCore.isValidIsoDate(it) }?.maxOrNull() ?: return false
        return diff(last, today) >= DOCTOR_VISIT_DUE_DAYS
    }

    fun doctorVisitReminderDaysLeft(doctorVisits: List<String>?, today: String): Int? {
        val last = doctorVisits?.filter { com.dashtan.nativeapp.core.DateCore.isValidIsoDate(it) }?.maxOrNull() ?: return null
        val daysLeft = DOCTOR_VISIT_REMINDER_CYCLE_DAYS - diff(last, today)
        return if (DOCTOR_VISIT_REMINDER_OFFSETS.contains(daysLeft)) daysLeft else null
    }

    fun sanitizeEntry(e: DayEntry?): DayEntry? {
        if (e == null) return null
        val flow = e.flow?.takeIf { FLOW_SET.contains(it) }
        val energy = e.energy?.takeIf { it in 1..5 }
        val bbt = e.bbt?.takeIf { it in 30.0..45.0 }
        val lh = e.lh?.takeIf { LH_SET.contains(it) }
        val mucus = e.mucus?.takeIf { MUCUS_SET.contains(it) }
        val disturbances = e.disturbances.filter { DISTURB_SET.contains(it) }
        val sympLevels = e.sympLevels.filterValues { it in 1..3 }
        val drsp = e.drsp.entries
            .filter { (k, v) -> k in 1..24 && v in 1..6 }
            .take(24)
            .associate { it.key to it.value }

        val discharge = e.discharge?.let { d ->
            val c = d.consistency?.takeIf { DISCHARGE_CONSISTENCY_SET.contains(it) }
            val o = d.odor?.takeIf { DISCHARGE_ODOR_SET.contains(it) }
            if (c != null || o != null) DischargeEntry(c, o) else null
        }

        val pain = e.pain?.let { p ->
            val sev = p.severity?.takeIf { it in 1..3 }
            val loc = p.location?.takeIf { PAIN_LOCATION_SET.contains(it) }
            val side = p.side?.takeIf { PAIN_SIDE_SET.contains(it) }
            val dur = p.duration?.takeIf { PAIN_DURATION_SET.contains(it) }
            val imp = p.impact?.takeIf { PAIN_IMPACT_SET.contains(it) }
            val rel = p.relief?.takeIf { PAIN_RELIEF_SET.contains(it) }
            val note = p.note?.takeIf { it.isNotEmpty() }?.take(80)
            if (sev != null || loc != null || side != null || dur != null || imp != null || rel != null || note != null) {
                PainEntry(
                    severity = sev,
                    location = loc,
                    side = side,
                    duration = dur,
                    impact = imp,
                    relief = rel,
                    note = note
                )
            } else null
        }

        val pbac = e.pbac?.let { pb ->
            val allCounts = listOf(
                pb.pads.light, pb.pads.moderate, pb.pads.soaked,
                pb.tampons.light, pb.tampons.moderate, pb.tampons.soaked,
                pb.clots.small, pb.clots.large,
                pb.flooding
            )
            if (allCounts.all { it in 0..20 } && allCounts.any { it > 0 }) pb else null
        }

        val sex = e.sex?.let { s ->
            val h = s.happened ?: return@let null
            CycleEngine.SexEntry(
                happened = h,
                protection = if (h) s.protection else null
            )
        }

        val sanitized = DayEntry(
            flow = flow,
            notPeriod = e.notPeriod,
            isPeriod = e.isPeriod && !e.notPeriod,
            noMissedPeriod = e.noMissedPeriod,
            bbt = bbt,
            lh = lh,
            mucus = mucus,
            energy = energy,
            symptoms = e.symptoms.take(60),
            pmsSymptoms = e.pmsSymptoms.take(60),
            postSymptoms = e.postSymptoms.take(60),
            sympLevels = sympLevels,
            disturbances = disturbances,
            hormonalContraception = e.hormonalContraception,
            pbac = pbac,
            pain = pain,
            discharge = discharge,
            sex = sex,
            drsp = drsp,
            notes = e.notes?.take(2000),
            modifiedAt = e.modifiedAt
        )
        return if (CycleEngine.hasLoggedDay(sanitized) || sanitized.hormonalContraception || sanitized.discharge != null) {
            sanitized
        } else null
    }
}
