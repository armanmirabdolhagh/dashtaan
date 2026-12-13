package com.dashtan.nativeapp.engine

import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.core.DateCore.diff
import com.dashtan.nativeapp.core.DateCore.todayISO
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Pure Kotlin port of:
 * 1. `src/breastCheck/breastCheck.js` (cycle-anchored vs monthly self-check scheduling, alert state machine, and record sanitization)
 * 2. `src/daily-actions.js`, `src/digital-twin.js`, and `src/twin-storage.js` (fail-closed action safety classes, habit decay/nudge, circular hour affinity, and decoy stripping)
 * 3. `src/importers.js` (`parseMyCalendar`) and `src/healthConnect.js` (`mapHealthConnectRecordsToDays`)
 * 4. `src/engine.js` state/profile sanitizers & `src/noteDismissals.js`
 */
object BreastCheckTwinAndImporters {

    // Uses canonical DateCore.isValidIsoDate and DateCore.isValidIsoMonth (DRY)
    const val MAX_ARCHIVE_RECORDS = 1000

    // =========================================================================
    // 1. Breast Self-Check (`src/breastCheck/breastCheck.js`)
    // =========================================================================

    const val DAYS_AFTER_PERIOD_END = 3
    const val MIN_DAYS_AFTER_PERIOD_START = 7
    const val WINDOW_LENGTH_DAYS = 7
    const val CYCLE_ANCHOR_MAX_DAYS = 45
    const val MONTHLY_INTERVAL_DAYS = 30
    const val MIN_DAYS_BETWEEN_CHECKS = 20
    const val BREAST_CHECK_NOTE_MAX = 280

    val BREAST_CHECK_LIFE_STAGES = listOf("reproductive", "perimenopause", "pregnant", "postpartum", "undisclosed")
    val BREAST_CHECK_RESULTS = listOf("usual", "changed")
    val BREAST_CHECK_SIDES = listOf("right", "left", "both")
    val BREAST_CHECK_SIGNS = listOf("lump", "armpit", "shape", "skin", "redness", "nipple", "discharge", "pain", "other")

    data class BreastCheckRecord(
        val id: String = "bc_${System.currentTimeMillis()}",
        val date: String,
        val result: String, // "usual" | "changed"
        val signs: List<String> = emptyList(),
        val side: String? = null, // "right" | "left" | "both" | null
        val note: String = "",
        val followedUp: Boolean = false,
        val createdAt: Long = System.currentTimeMillis()
    )

    data class BreastCheckScheduleResult(
        val mode: String, // "cycle" | "monthly"
        val state: String, // "bleeding" | "done" | "upcoming" | "due" | "missed" | "anytime"
        val lastCheck: String?,
        val windowStart: String?,
        val windowEnd: String?,
        val nextDate: String?,
        val key: String
    )

    data class BreastCheckAlertState(val key: String)
    data class BreastCheckAlertStepResult(
        val fire: Boolean,
        val write: Boolean,
        val state: BreastCheckAlertState?
    )

    private fun latestCheckDate(checks: List<BreastCheckRecord>?, today: String): String? {
        var latest: String? = null
        for (c in checks.orEmpty()) {
            if (c.date <= today && (latest == null || c.date > latest)) {
                latest = c.date
            }
        }
        return latest
    }

    private fun latestPeriodEpisode(
        bleedEpisodes: List<CycleEngine.BleedEpisode>?,
        today: String
    ): CycleEngine.BleedEpisode? {
        var latest: CycleEngine.BleedEpisode? = null
        for (ep in bleedEpisodes.orEmpty()) {
            if (ep.classification == "period" && ep.start <= today && (latest == null || ep.start > latest.start)) {
                latest = ep
            }
        }
        return latest
    }

    private fun cycleSchedule(
        period: CycleEngine.BleedEpisode,
        lastCheck: String?,
        today: String
    ): BreastCheckScheduleResult {
        val key = "cycle:${period.start}"
        if (today <= period.end) {
            return BreastCheckScheduleResult(
                mode = "cycle",
                state = "bleeding",
                lastCheck = lastCheck,
                windowStart = null,
                windowEnd = null,
                nextDate = null,
                key = key
            )
        }
        val endPlus3 = addISO(period.end, DAYS_AFTER_PERIOD_END)
        val startPlus7 = addISO(period.start, MIN_DAYS_AFTER_PERIOD_START)
        val windowStart = if (endPlus3 > startPlus7) endPlus3 else startPlus7
        val windowEnd = addISO(windowStart, WINDOW_LENGTH_DAYS - 1)
        val checkedThisCycle = lastCheck != null &&
            (lastCheck >= period.start || diff(lastCheck, today) < MIN_DAYS_BETWEEN_CHECKS)
        val state = when {
            checkedThisCycle -> "done"
            today < windowStart -> "upcoming"
            today <= windowEnd -> "due"
            else -> "missed"
        }
        return BreastCheckScheduleResult(
            mode = "cycle",
            state = state,
            lastCheck = lastCheck,
            windowStart = windowStart,
            windowEnd = windowEnd,
            nextDate = null,
            key = key
        )
    }

    private fun monthlySchedule(
        lastCheck: String?,
        since: String?,
        today: String
    ): BreastCheckScheduleResult {
        val anchor = lastCheck ?: since
        if (anchor == null) {
            return BreastCheckScheduleResult(
                mode = "monthly",
                state = "anytime",
                lastCheck = lastCheck,
                windowStart = null,
                windowEnd = null,
                nextDate = null,
                key = "monthly:none"
            )
        }
        val age = diff(anchor, today)
        if (age < 0) {
            return BreastCheckScheduleResult(
                mode = "monthly",
                state = "upcoming",
                lastCheck = lastCheck,
                windowStart = anchor,
                windowEnd = addISO(anchor, WINDOW_LENGTH_DAYS - 1),
                nextDate = anchor,
                key = "monthly:$anchor"
            )
        }
        if (lastCheck != null && age < MONTHLY_INTERVAL_DAYS) {
            val next = addISO(lastCheck, MONTHLY_INTERVAL_DAYS)
            return BreastCheckScheduleResult(
                mode = "monthly",
                state = "done",
                lastCheck = lastCheck,
                windowStart = next,
                windowEnd = addISO(next, WINDOW_LENGTH_DAYS - 1),
                nextDate = next,
                key = "monthly:$next"
            )
        }
        val windowStart = addISO(anchor, (age / MONTHLY_INTERVAL_DAYS) * MONTHLY_INTERVAL_DAYS)
        val windowEnd = addISO(windowStart, WINDOW_LENGTH_DAYS - 1)
        val due = today <= windowEnd
        return BreastCheckScheduleResult(
            mode = "monthly",
            state = if (due) "due" else "missed",
            lastCheck = lastCheck,
            windowStart = windowStart,
            windowEnd = windowEnd,
            nextDate = if (due) windowStart else addISO(windowStart, MONTHLY_INTERVAL_DAYS),
            key = "monthly:$windowStart"
        )
    }

    data class BreastCheckScheduleRequest(
        val bleedEpisodes: List<CycleEngine.BleedEpisode>? = null,
        val predictionsSuspended: Boolean = false,
        val checks: List<BreastCheckRecord>? = null,
        val since: String? = null,
        val today: String
    )

    fun breastCheckSchedule(request: BreastCheckScheduleRequest): BreastCheckScheduleResult =
        breastCheckSchedule(
            bleedEpisodes = request.bleedEpisodes,
            predictionsSuspended = request.predictionsSuspended,
            checks = request.checks,
            since = request.since,
            today = request.today
        )

    fun breastCheckSchedule(
        bleedEpisodes: List<CycleEngine.BleedEpisode>? = null,
        predictionsSuspended: Boolean = false,
        checks: List<BreastCheckRecord>? = null,
        since: String? = null,
        today: String
    ): BreastCheckScheduleResult {
        require(com.dashtan.nativeapp.core.DateCore.isValidIsoDate(today)) { "breastCheckSchedule: today must be an ISO date string" }
        val lastCheck = latestCheckDate(checks, today)
        val period = latestPeriodEpisode(bleedEpisodes, today)
        val cycleAnchored = !predictionsSuspended &&
            period != null &&
            diff(period.start, today) <= CYCLE_ANCHOR_MAX_DAYS
        return if (cycleAnchored) {
            cycleSchedule(period, lastCheck, today)
        } else {
            monthlySchedule(lastCheck, since, today)
        }
    }

    fun breastCheckAlertStep(
        state: BreastCheckAlertState?,
        schedule: BreastCheckScheduleResult?
    ): BreastCheckAlertStepResult {
        if (schedule == null || schedule.state != "due") {
            return BreastCheckAlertStepResult(fire = false, write = false, state = state)
        }
        if (state != null && state.key == schedule.key) {
            return BreastCheckAlertStepResult(fire = false, write = false, state = state)
        }
        return BreastCheckAlertStepResult(
            fire = true,
            write = true,
            state = BreastCheckAlertState(schedule.key)
        )
    }

    fun breastCheckReminderOffered(
        profile: com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile?,
        analyzeResult: CycleEngine.AnalyzeResult?
    ): Boolean {
        if (profile == null || analyzeResult == null) return false
        if (analyzeResult.developmentallyNormal) return false
        return BREAST_CHECK_LIFE_STAGES.contains(profile.lifeStage)
    }

    fun breastCheckAdolescent(
        profile: com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile?,
        analyzeResult: CycleEngine.AnalyzeResult?
    ): Boolean =
        (analyzeResult?.developmentallyNormal == true) || (profile?.lifeStage == "menarche")

    fun sanitizeBreastChecks(raw: List<BreastCheckRecord>?): List<BreastCheckRecord> {
        if (raw == null) return emptyList()
        val out = mutableListOf<BreastCheckRecord>()
        for (r in raw) {
            if (!com.dashtan.nativeapp.core.DateCore.isValidIsoDate(r.date)) continue
            if (!BREAST_CHECK_RESULTS.contains(r.result)) continue
            val changed = r.result == "changed"
            val signs = if (changed) {
                BREAST_CHECK_SIGNS.filter { r.signs.contains(it) }
            } else {
                emptyList()
            }
            out.add(
                BreastCheckRecord(
                    id = r.id.ifBlank { "bc_${System.currentTimeMillis()}" },
                    date = r.date,
                    result = r.result,
                    signs = signs,
                    side = if (changed && r.side != null && BREAST_CHECK_SIDES.contains(r.side)) r.side else null,
                    note = if (changed) r.note.trim().take(BREAST_CHECK_NOTE_MAX) else "",
                    followedUp = changed && r.followedUp,
                    createdAt = r.createdAt
                )
            )
        }
        return out.takeLast(MAX_ARCHIVE_RECORDS)
    }

    fun markBreastCheckFollowedUp(records: List<BreastCheckRecord>, id: String): List<BreastCheckRecord> =
        sanitizeBreastChecks(
            records.map { r ->
                if (r.id == id && r.result == "changed") r.copy(followedUp = true) else r
            }
        )

    // =========================================================================
    // 2. Daily Actions & Digital Twin (`src/daily-actions.js` & `src/digital-twin.js`)
    // =========================================================================

    val SAFETY_CLASSES = setOf("everyday", "ingest", "exertion")
    const val FAIL_CLOSED_SAFETY = "ingest"
    val PELVIC_TENSION_SYMPTOMS = listOf("dyspareunia", "vaginal_burning")

    val SAFETY_WITHHELD_FROM: Map<String, Set<String>> = mapOf(
        "everyday" to emptySet(),
        "ingest" to setOf("pregnant", "postpartum", "breastfeeding", "adolescent"),
        "exertion" to setOf("pregnant", "postpartum", "inPain", "weak")
    )

    const val MIN_HOUR_SAMPLES = 3
    const val HOUR_AFFINITY_MAX = 1.2
    const val RECENT_SYMPTOM_DAYS = 60
    const val PAIN_RECENT_DAYS = 2
    // Mirrors digital-twin.js WEAKNESS_SYMPTOMS (2026-11-18).
    val WEAKNESS_SYMPTOMS = setOf("leg_weakness", "dizziness", "pp_dizziness")

    data class DailyActionSpec(
        val id: String,
        val safety: String? = "everyday",
        val category: String = "general",
        val phases: List<String> = emptyList(),
        val energyMin: Int = 1,
        val priority: Int = 5,
        val targetSymptoms: List<String> = emptyList(),
        val avoidWhenSymptoms: List<String> = emptyList(),
        val graceCompatible: Boolean = true,
        val pool: String = "core",
        val overlap: String? = null
    )

    data class TwinActionLog(
        val id: String,
        val completed: Boolean,
        val hour: Int? = null
    )

    data class TwinDayHistory(
        val date: String,
        val actions: List<TwinActionLog>
    )

    data class TwinState(
        val priorities: Map<String, Int?> = emptyMap(),
        val actionHistory: List<TwinDayHistory> = emptyList(),
        val graceModeActive: Boolean = false,
        val advancedPoolEnabled: Boolean = false
    )

    data class HabitNudgeCandidate(val id: String, val weight: Double)

    /**
     * Port of `isActionWithheld(action, audiences)` from `src/daily-actions.js`.
     * Fail-closed: any action with a missing or unrecognized `safety` class is treated as `"ingest"`
     * and withheld from `pregnant`, `postpartum`, `breastfeeding`, and `adolescent` audiences.
     */
    fun isActionWithheld(action: DailyActionSpec?, audiences: List<String>): Boolean {
        if (audiences.isEmpty()) return false
        val rawSafety = action?.safety
        val cls = if (rawSafety != null && SAFETY_CLASSES.contains(rawSafety)) rawSafety else FAIL_CLOSED_SAFETY
        val withheld = SAFETY_WITHHELD_FROM[cls] ?: SAFETY_WITHHELD_FROM.getValue(FAIL_CLOSED_SAFETY)
        return audiences.any { withheld.contains(it) }
    }

    /**
     * Port of `applyTwinDecoy(isDecoy, twinState)` from `src/digital-twin.js`.
     * Fail-closed: only returns `twinState` when `isDecoy == false`.
     */
    fun <T> applyTwinDecoy(isDecoy: Boolean?, twinState: T): T? =
        if (isDecoy == false) twinState else null

    /**
     * Deduplicates scored/ordered daily actions so at most one action per `overlap` group (and `id`)
     * is returned (`src/daily-actions.js` step 4, commit `7bde10a`).
     */
    fun deduplicateActionsByOverlap(
        actions: List<DailyActionSpec>,
        maxCount: Int = 3
    ): List<DailyActionSpec> {
        val picked = mutableListOf<DailyActionSpec>()
        val usedGroups = mutableSetOf<String>()
        val usedIds = mutableSetOf<String>()
        for (action in actions) {
            if (picked.size >= maxCount) break
            if (usedIds.contains(action.id)) continue
            val overlap = action.overlap
            if (!overlap.isNullOrEmpty()) {
                if (usedGroups.contains(overlap)) continue
                usedGroups.add(overlap)
            }
            usedIds.add(action.id)
            picked.add(action)
        }
        return picked
    }

    /**
     * Port of `selectDailyActions` from `src/daily-actions.js` (`7bde10a`):
     * Filters by pool, life-stage safety (`isActionWithheld`), `avoidWhenSymptoms`, `graceCompatible`,
     * `energyMin`, `phases`, and `actionHistory`, scores with additive bonuses + habit/hour multipliers,
     * and returns up to `maxCount` actions with at most one per `overlap` group.
     */
    fun selectDailyActions(
        catalog: List<DailyActionSpec>,
        phase: String?,
        energy: Int,
        priorities: List<String> = emptyList(),
        today: String,
        actionHistory: List<String> = emptyList(),
        graceModeActive: Boolean = false,
        currentSymptoms: List<String> = emptyList(),
        recentSymptoms: List<String> = emptyList(),
        advancedPoolEnabled: Boolean = false,
        habitWeights: Map<String, Double> = emptyMap(),
        hourWeights: Map<String, Double> = emptyMap(),
        restrictedAudiences: List<String> = emptyList(),
        maxCount: Int = 3
    ): List<DailyActionSpec> {
        val dateOnly = today.substringBefore("T")
        val baseSeed = dailyActionHash(dateOnly)

        val valid = catalog.filter { action ->
            if (action.pool == "advanced" && !advancedPoolEnabled) return@filter false
            if (isActionWithheld(action, restrictedAudiences)) return@filter false
            if (action.avoidWhenSymptoms.any { recentSymptoms.contains(it) }) return@filter false
            if (graceModeActive && !action.graceCompatible) return@filter false
            if (energy < action.energyMin) return@filter false
            if (action.phases.isNotEmpty() && (phase == null || !action.phases.contains(phase))) return@filter false
            if (actionHistory.contains(action.id)) return@filter false
            true
        }

        data class ScoredAction(val action: DailyActionSpec, val score: Double, val tieBreak: Long)

        val scored = valid.map { action ->
            var score = action.priority.toDouble()
            if (priorities.contains(action.category)) score += 3.0
            if (action.targetSymptoms.any { currentSymptoms.contains(it) }) score += 6.0
            if (action.id == "power_nap" && energy <= 2) score += 2.0
            val actionSeed = dailyActionHash(action.id)
            val randomFactor = ((baseSeed + actionSeed) % 3).toDouble()
            score += randomFactor
            score *= (habitWeights[action.id] ?: 1.0)
            score *= (hourWeights[action.id] ?: 1.0)
            val tieBreak = (baseSeed + actionSeed) % 1000
            ScoredAction(action, score, tieBreak)
        }

        val sorted = scored.sortedWith(
            compareByDescending<ScoredAction> { it.score }.thenByDescending { it.tieBreak }
        ).map { it.action }

        return deduplicateActionsByOverlap(sorted, maxCount)
    }

    /**
     * daily-actions.js dayHash / stringHash: `Math.abs` of the SIGNED 32-bit rolling hash. The unsigned
     * DateCore.computeSeededHash32 differs whenever the top bit is set, which reordered the suggestions.
     */
    internal fun dailyActionHash(s: String): Long {
        var h = 0
        for (ch in s) h = (h shl 5) - h + ch.code
        return kotlin.math.abs(h.toLong())
    }

    fun computeHabitWeights(actionHistory: List<TwinDayHistory>?): Map<String, Double> {
        if (actionHistory.isNullOrEmpty()) return emptyMap()
        val sorted = actionHistory.sortedBy { it.date }
        val weights = mutableMapOf<String, Double>()
        val consecutiveMisses = mutableMapOf<String, Int>()
        for (entry in sorted) {
            for (act in entry.actions) {
                val id = act.id
                if (!weights.containsKey(id)) {
                    weights[id] = 1.0
                    consecutiveMisses[id] = 0
                }
                if (act.completed) {
                    weights[id] = min(1.0, (weights[id] ?: 1.0) + 0.3)
                    consecutiveMisses[id] = 0
                } else {
                    val misses = (consecutiveMisses[id] ?: 0) + 1
                    consecutiveMisses[id] = misses
                    if (misses >= 3) {
                        weights[id] = max(0.15, (weights[id] ?: 1.0) * 0.85)
                    }
                }
            }
        }
        return weights
    }

    fun pickHabitNudgeCandidate(actionHistory: List<TwinDayHistory>?): HabitNudgeCandidate? {
        if (actionHistory.isNullOrEmpty()) return null
        val weights = computeHabitWeights(actionHistory)
        val everCompleted = mutableSetOf<String>()
        for (entry in actionHistory) {
            for (act in entry.actions) {
                if (act.completed) everCompleted.add(act.id)
            }
        }
        var best: HabitNudgeCandidate? = null
        for ((id, weight) in weights) {
            if (weight >= 1.0) continue
            if (!everCompleted.contains(id)) continue
            if (best == null || weight < best.weight) {
                best = HabitNudgeCandidate(id, weight)
            }
        }
        return best
    }

    fun computeHourAffinity(actionHistory: List<TwinDayHistory>?, hour: Int?): Map<String, Double> {
        if (actionHistory.isNullOrEmpty()) return emptyMap()
        if (hour == null || hour !in 0..23) return emptyMap()
        val hoursById = mutableMapOf<String, MutableList<Int>>()
        for (entry in actionHistory) {
            for (act in entry.actions) {
                val h = act.hour
                if (act.completed && h != null && h in 0..23) {
                    hoursById.getOrPut(act.id) { mutableListOf() }.add(h)
                }
            }
        }
        val weights = mutableMapOf<String, Double>()
        for ((id, hours) in hoursById) {
            if (hours.size < MIN_HOUR_SAMPLES) continue
            val near = hours.count { h ->
                val d = abs(h - hour)
                min(d, 24 - d) <= 2
            }
            if (near == 0) continue
            val share = near.toDouble() / hours.size.toDouble()
            weights[id] = 1.0 + (HOUR_AFFINITY_MAX - 1.0) * share
        }
        return weights
    }

    fun painLoggedRecently(days: Map<String, CycleEngine.DayEntry>, today: String): Boolean {
        for (k in 0..PAIN_RECENT_DAYS) {
            if (days[addISO(today, -k)]?.pain != null) return true
        }
        return false
    }

    fun weaknessLoggedRecently(days: Map<String, CycleEngine.DayEntry>, today: String): Boolean {
        for (k in 0..PAIN_RECENT_DAYS) {
            val e = days[addISO(today, -k)] ?: continue
            if ((e.symptoms + e.pmsSymptoms + e.postSymptoms).any { it in WEAKNESS_SYMPTOMS }) return true
        }
        return false
    }

    fun recentSymptomIds(days: Map<String, CycleEngine.DayEntry>, today: String): List<String> {
        val ids = LinkedHashSet<String>()
        for (i in 0 until RECENT_SYMPTOM_DAYS) {
            val e = days[addISO(today, -i)] ?: continue
            ids.addAll(e.symptoms)
            ids.addAll(e.pmsSymptoms)
            ids.addAll(e.postSymptoms)
        }
        return ids.toList()
    }

    // =========================================================================
    // 3. Third-Party Importers (`src/importers.js`) & Health Connect (`src/healthConnect.js`)
    // =========================================================================

    private val MONTHS = mapOf(
        "jan" to 1, "feb" to 2, "mar" to 3, "apr" to 4, "may" to 5, "jun" to 6,
        "jul" to 7, "aug" to 8, "sep" to 9, "oct" to 10, "nov" to 11, "dec" to 12
    )

    private val MYCAL_SYMPTOM_MAP = mapOf(
        "acne" to "acne",
        "pelvic pain" to "pelvic_heavy",
        "abdominal cramps" to "cramps",
        "cramps" to "cramps",
        "muscle pain" to "cramps",
        "headache" to "headache",
        "backache" to "backache",
        "backaches" to "backache",
        "back pain" to "backache",
        "low back pain" to "backache",
        "bloating" to "bloating",
        "nausea" to "nausea",
        "fatigue" to "fatigue",
        "tender breasts" to "breast_tender",
        "breast tenderness" to "breast_tender",
        "breast sensitivity" to "breast_tender",
        "sore breasts" to "breast_tender",
        "insomnia" to "insomnia",
        "food cravings" to "food_craving",
        "cravings" to "food_craving",
        "dizziness" to "dizziness",
        "ovulation pain" to "ovulation_pain",
        "hot flashes" to "hot_flash"
    )

    private val MYCAL_MOOD_MAP = mapOf(
        "angry" to "irritability",
        "irritable" to "irritability",
        "irritated" to "irritability",
        "anxious" to "anxiety",
        "stressed" to "anxiety",
        "tense" to "anxiety",
        "sad" to "depression",
        "depressed" to "depression",
        "blue" to "depression",
        "miserable" to "depression",
        "disappointed" to "depression"
    )

    private val FLOW_TIER_ORDER = listOf("spotting", "light", "medium", "heavy")

    fun flowTierFromSeverity(sev: Int): String =
        FLOW_TIER_ORDER[sev.coerceIn(1, 3)]

    fun maxFlowTier(a: String?, b: String?): String? {
        if (a == null) return b
        if (b == null) return a
        return if (FLOW_TIER_ORDER.indexOf(a) >= FLOW_TIER_ORDER.indexOf(b)) a else b
    }

    data class UnmappedToken(val token: String, val count: Int)
    data class ImportReport(
        val periodsCount: Int,
        val daysWithSymptoms: Int,
        val weightSkipped: Int,
        val malformedLines: Int,
        val orphanEnds: Int,
        val unmapped: List<UnmappedToken>
    )
    data class MyCalendarImportResult(
        val days: Map<String, CycleEngine.DayEntry>,
        val report: ImportReport
    )

    private val MYCAL_DATE_SHAPE = Regex("^[A-Za-z]{3}[a-z]*\\s+\\d{1,2},\\s*\\d{4}$")

    private fun parseMyCalDate(str: String): String? {
        val m = Regex("^([A-Za-z]{3})[a-z]*\\s+(\\d{1,2}),\\s*(\\d{4})$").matchEntire(str.trim()) ?: return null
        val mo = MONTHS[m.groupValues[1].take(3).lowercase()] ?: return null
        val day = m.groupValues[2].toIntOrNull() ?: return null
        val year = m.groupValues[3].toIntOrNull() ?: return null
        // The month's own length, not 31 (importers.js, 2026-11-14): «Feb 31» is not a day.
        if (day !in 1..java.time.YearMonth.of(year, mo).lengthOfMonth()) return null
        return "$year-${com.dashtan.nativeapp.core.DateCore.pad(mo)}-${com.dashtan.nativeapp.core.DateCore.pad(day)}"
    }

    private fun parseSeverityGroups(raw: String): List<Pair<Int, List<String>>> =
        raw.split(";").map { it.trim() }.filter { it.isNotEmpty() }.map { seg ->
            val m = Regex("^(\\++)(.*)$").matchEntire(seg)
            val severity = if (m != null) min(m.groupValues[1].length, 3) else 1
            val body = if (m != null) m.groupValues[2] else seg
            val items = body.split(",").map { it.trim() }.filter { it.isNotEmpty() }
            severity to items
        }

    /**
     * [t] labels what could not be mapped, as importers.js does with its t(): a note naming My Calendar
     * as the source, and an out-of-range temperature token. Passed in so this file stays free of I18n;
     * the default is the app's translator.
     */
    fun parseMyCalendar(
        text: String?,
        t: (String, Map<String, Any?>) -> String = { key, values -> com.dashtan.nativeapp.i18n.I18n.t(key, values) },
    ): MyCalendarImportResult {
        val lines = (text ?: "").split(Regex("\\r?\\n"))
        data class RawEvent(val iso: String, var event: String)
        val events = mutableListOf<RawEvent>()
        var malformedLines = 0
        var current: RawEvent? = null

        for (line in lines) {
            if (line.isBlank()) continue
            val parts = line.split("\t")
            var dateStr: String? = null
            var eventStr: String? = null
            var isNewRecord = false
            if (parts.size >= 3 && Regex("^\\d+$").matches(parts[0].trim())) {
                dateStr = parts[1]
                eventStr = parts.subList(2, parts.size).joinToString("\t")
                isNewRecord = true
            } else if (parts.size == 2) {
                dateStr = parts[0]
                eventStr = parts[1]
                isNewRecord = true
            }
            val iso = if (isNewRecord && dateStr != null) parseMyCalDate(dateStr) else null
            if (isNewRecord && iso == null && dateStr != null && MYCAL_DATE_SHAPE.matches(dateStr.trim())) {
                // A record whose date is shaped right but does not exist: skip it, glued to nothing.
                malformedLines++
                current = null
                continue
            }
            if (isNewRecord && iso != null && !eventStr.isNullOrBlank()) {
                val ev = RawEvent(iso, eventStr.trim())
                current = ev
                events.add(ev)
            } else if (current != null) {
                current.event += "\n" + line.trim()
            } else {
                malformedLines++
            }
        }

        events.sortBy { it.iso }

        data class MutableDay(
            var flow: String? = null,
            var bbt: Double? = null,
            var sex: CycleEngine.SexEntry? = null,
            val symptoms: MutableList<String> = mutableListOf(),
            val sympLevels: MutableMap<String, Int> = mutableMapOf(),
            var notes: String? = null
        )

        val daysMap = mutableMapOf<String, MutableDay>()
        fun ensure(iso: String): MutableDay = daysMap.getOrPut(iso) { MutableDay() }

        val unmapped = mutableMapOf<String, Int>()
        fun bumpUnmapped(tok: String) {
            unmapped[tok] = (unmapped[tok] ?: 0) + 1
        }

        var periodsCount = 0
        var weightSkipped = 0
        var orphanEnds = 0
        val sympDaysSeen = mutableSetOf<String>()
        val flowFromSymptom = mutableMapOf<String, String>()
        var openStart: String? = null

        for (evItem in events) {
            val iso = evItem.iso
            val str = evItem.event.trim()
            when {
                str == "Period Starts" -> {
                    openStart = iso
                }
                str == "Period Ends" -> {
                    val start = openStart
                    if (start == null) {
                        orphanEnds++
                    } else {
                        var d: String = start
                        periodsCount++
                        while (true) {
                            ensure(d).flow = "medium"
                            if (d >= iso) break
                            d = addISO(d, 1)
                        }
                        openStart = null
                    }
                }
                str.startsWith("Intercourse", ignoreCase = true) -> {
                    val prot = when {
                        str.contains("without condom", ignoreCase = true) -> "unprotected"
                        str.contains("with condom", ignoreCase = true) -> "protected"
                        else -> null
                    }
                    ensure(iso).sex = CycleEngine.SexEntry(happened = true, protection = prot)
                }
                Regex("^Weight:\\s*([\\d.]+)\\s*(kg|lb)?", RegexOption.IGNORE_CASE).containsMatchIn(str) -> {
                    weightSkipped++
                }
                Regex("^Temperature:\\s*([\\d.]+)\\s*(℉|°F|F|℃|°C|C)?").find(str) != null -> {
                    val m = Regex("^Temperature:\\s*([\\d.]+)\\s*(℉|°F|F|℃|°C|C)?").find(str)!!
                    val rawVal = m.groupValues[1].toDoubleOrNull()
                    val unitRaw = m.groupValues[2]
                    val isF = unitRaw == "℉" || Regex("^°?F$").matches(unitRaw)
                    if (rawVal != null) {
                        val c = if (isF) (rawVal - 32.0) * 5.0 / 9.0 else rawVal
                        val rounded = (c * 100.0).roundToInt() / 100.0
                        if (rounded in 30.0..45.0) {
                            ensure(iso).bbt = rounded
                        } else {
                            bumpUnmapped(t("importers.temperature.outOfRangeToken", mapOf("value" to m.groupValues[1], "unit" to if (isF) "℉" else "℃")))
                        }
                    }
                }
                str.startsWith("Note:") -> {
                    val textBody = str.removePrefix("Note:").trim()
                    if (textBody.isNotEmpty()) {
                        val entry = ensure(iso)
                        entry.notes = if (entry.notes != null) "${entry.notes}\n$textBody" else textBody
                    }
                }
                str.startsWith("Symptoms:") || str.startsWith("Moods:") -> {
                    val isSymp = str.startsWith("Symptoms:")
                    val raw = if (isSymp) str.removePrefix("Symptoms:") else str.removePrefix("Moods:")
                    val map = if (isSymp) MYCAL_SYMPTOM_MAP else MYCAL_MOOD_MAP
                    val groups = parseSeverityGroups(raw)
                    val entry = ensure(iso)
                    var hadAny = false
                    for ((severity, items) in groups) {
                        for (item in items) {
                            val key = item.lowercase()
                            if (isSymp && (key == "flow" || key == "spotting")) {
                                val tier = if (key == "spotting") "spotting" else flowTierFromSeverity(severity)
                                flowFromSymptom[iso] = maxFlowTier(flowFromSymptom[iso], tier)!!
                                continue
                            }
                            val id = map[key]
                            if (id != null) {
                                if (!entry.symptoms.contains(id)) entry.symptoms.add(id)
                                entry.sympLevels[id] = max(entry.sympLevels[id] ?: 0, severity)
                                hadAny = true
                            } else {
                                bumpUnmapped(item)
                                entry.notes = if (entry.notes != null) "${entry.notes}${t("importers.myCalendar.noteSeparator", emptyMap())}$item" else t("importers.myCalendar.notImportedNote", mapOf("item" to item))
                            }
                        }
                    }
                    if (hadAny) sympDaysSeen.add(iso)
                }
                str.startsWith("Medicine:") -> {
                    val meds = str.removePrefix("Medicine:").split(",").map { it.trim() }.filter { it.isNotEmpty() }
                    if (meds.isNotEmpty()) {
                        val entry = ensure(iso)
                        val note = t("importers.myCalendar.medicineNote", mapOf("meds" to meds.joinToString(t("importers.myCalendar.listSeparator", emptyMap()))))
                        entry.notes = if (entry.notes != null) "${entry.notes}${t("importers.myCalendar.noteSeparator", emptyMap())}$note" else note
                    }
                }
                else -> bumpUnmapped(str)
            }
        }

        // The last Start with no End: an export taken mid-period. Its start day is kept (importers.js).
        openStart?.let { ensure(it).flow = "medium"; periodsCount++ }

        for ((iso, tier) in flowFromSymptom) {
            ensure(iso).flow = tier
        }

        val outDays = daysMap.mapValues { (_, m) ->
            CycleEngine.DayEntry(
                flow = m.flow,
                bbt = m.bbt,
                sex = m.sex,
                symptoms = m.symptoms.toList(),
                sympLevels = m.sympLevels.toMap(),
                notes = m.notes
            )
        }

        return MyCalendarImportResult(
            days = outDays,
            report = ImportReport(
                periodsCount = periodsCount,
                daysWithSymptoms = sympDaysSeen.size,
                weightSkipped = weightSkipped,
                malformedLines = malformedLines,
                orphanEnds = orphanEnds,
                unmapped = unmapped.entries.map { UnmappedToken(it.key, it.value) }.sortedByDescending { it.count }
            )
        )
    }

    data class HealthConnectBbtRecord(
        val isoDate: String,
        val timeIso: String?,
        val celsius: Double,
        val dataOrigin: String? = null
    )

    data class HealthConnectImportReport(
        val importedCount: Int,
        val skippedOutOfRangeCount: Int,
        val sourceApps: List<String>
    )

    data class HealthConnectImportResult(
        val days: Map<String, CycleEngine.DayEntry>,
        val report: HealthConnectImportReport
    )

    /**
     * Port of `mapHealthConnectRecordsToDays` from `src/healthConnect.js`.
     * Keeps the EARLIEST reading of the day (`candidateTime < existing.time`) as true basal body
     * temperature, rounds to 2 decimals, and filters to `30.0..45.0` °C.
     */
    fun mapHealthConnectRecordsToDays(records: List<HealthConnectBbtRecord>?): HealthConnectImportResult {
        data class KeptReading(val value: Double, val time: String?)
        val byDay = mutableMapOf<String, KeptReading>()
        var skippedOutOfRangeCount = 0
        val sourceApps = LinkedHashSet<String>()

        for (rec in records.orEmpty()) {
            if (!com.dashtan.nativeapp.core.DateCore.isValidIsoDate(rec.isoDate)) continue
            if (rec.dataOrigin != null) sourceApps.add(rec.dataOrigin)
            val rounded = (rec.celsius * 100.0).roundToInt() / 100.0
            if (rounded < 30.0 || rounded > 45.0) {
                skippedOutOfRangeCount++
                continue
            }
            val existing = byDay[rec.isoDate]
            byDay[rec.isoDate] = if (existing == null) {
                KeptReading(rounded, rec.timeIso)
            } else if (rec.timeIso != null && existing.time != null && rec.timeIso < existing.time) {
                KeptReading(rounded, rec.timeIso)
            } else {
                existing
            }
        }

        val days = byDay.mapValues { (_, r) -> CycleEngine.DayEntry(bbt = r.value) }
        return HealthConnectImportResult(
            days = days,
            report = HealthConnectImportReport(
                importedCount = days.size,
                skippedOutOfRangeCount = skippedOutOfRangeCount,
                sourceApps = sourceApps.toList()
            )
        )
    }

    // =========================================================================
    // 4. Engine State/Profile Sanitizers & Note Dismissals (`src/engine.js` & `src/noteDismissals.js`)
    // =========================================================================

    private val CONTRACEPTION_METHODS = setOf("shortActing", "larc", "injectable", "copperIud")
    private const val MENARCHE_MAX_YEARS_AGO = 50
    val OPTIONAL_TAB_IDS = listOf("games", "screening")   // "wiki" removed 2026-11-03
    const val MAX_OPTIONAL_TABS = 2
    val DEFAULT_ENABLED_TABS = listOf("games")

    /**
     * Port of `sanitizeContraceptionState` from `src/engine.js` line 4421.
     * Returns `null` for the entire state object if `method` is unknown or `since` is not an ISO date.
     */
    fun sanitizeContraceptionState(
        method: String?,
        since: String?,
        stoppedAt: String? = null
    ): CycleEngine.ContraceptionState? {
        if (method == null || !CONTRACEPTION_METHODS.contains(method)) return null
        if (since == null || !com.dashtan.nativeapp.core.DateCore.isValidIsoDate(since)) return null
        if (stoppedAt != null && !com.dashtan.nativeapp.core.DateCore.isValidIsoDate(stoppedAt)) return null
        return CycleEngine.ContraceptionState(method = method, since = since, stoppedAt = stoppedAt)
    }

    /**
     * Port of `sanitizeMenarcheApprox` from `src/engine.js` line 4475.
     * Rejects future `YYYY-MM` values and dates more than `50 * 366` days ago.
     */
    fun sanitizeMenarcheApprox(raw: String?, today: String = todayISO()): String? {
        if (raw == null || !com.dashtan.nativeapp.core.DateCore.isValidIsoMonth(raw)) return null
        if (raw > today.take(7)) return null
        if (diff("$raw-01", today) > MENARCHE_MAX_YEARS_AGO * 366) return null
        return raw
    }

    fun sanitizeEnabledTabs(raw: List<String>?): List<String> {
        if (raw == null) return DEFAULT_ENABLED_TABS
        val seen = raw.filter { OPTIONAL_TAB_IDS.contains(it) }.toSet()
        return OPTIONAL_TAB_IDS.filter { seen.contains(it) }.take(MAX_OPTIONAL_TABS)
    }

    // --- Note Dismissals (`src/noteDismissals.js`) ---

    private const val NO_CYCLE = "none"
    private const val MAX_NOTE_ID_LENGTH = 80

    private fun cycleKeyFor(lastStart: String?): String =
        if (!lastStart.isNullOrEmpty()) lastStart else NO_CYCLE

    fun isNoteDismissed(dismissedFor: Map<String, String>?, noteId: String, lastStart: String?): Boolean =
        dismissedFor != null && dismissedFor[noteId] == cycleKeyFor(lastStart)

    fun withNoteDismissed(
        dismissedFor: Map<String, String>?,
        noteId: String,
        lastStart: String?
    ): Map<String, String> {
        val key = cycleKeyFor(lastStart)
        val out = LinkedHashMap<String, String>()
        for ((k, v) in dismissedFor.orEmpty()) {
            if (v == key) out[k] = v
        }
        out[noteId] = key
        return out
    }

    fun sanitizeNoteDismissals(raw: Map<String, String>?): Map<String, String> {
        if (raw == null) return emptyMap()
        val out = LinkedHashMap<String, String>()
        for ((id, key) in raw) {
            if (id.length > MAX_NOTE_ID_LENGTH) continue
            if (key == NO_CYCLE || com.dashtan.nativeapp.core.DateCore.isValidIsoDate(key)) {
                out[id] = key
            }
        }
        return out
    }

    // =========================================================================
    // 5. Dots-and-Boxes AI & Pink Noise Audio (`src/games/dotsLogic.js` & `src/games/softNoise.js`)
    // =========================================================================

    const val DOTS_COLS = 8
    const val DOTS_ROWS = 10
    const val DOTS_GAP = 46
    const val DOTS_PAD = 10

    val DOTS_ALL_EDGES: List<String> = buildList {
        for (r in 0 until DOTS_ROWS) {
            for (c in 0 until DOTS_COLS - 1) add("h-$r-$c")
        }
        for (r in 0 until DOTS_ROWS - 1) {
            for (c in 0 until DOTS_COLS) add("v-$r-$c")
        }
    }

    data class DotsGameState(
        val drawn: Map<String, String> = emptyMap(),
        val owners: Map<String, String> = emptyMap(),
        val turn: String = "you" // "you" | "dashtan"
    )

    fun boxSides(r: Int, c: Int): List<String> =
        listOf("h-$r-$c", "h-${r + 1}-$c", "v-$r-$c", "v-$r-${c + 1}")

    private fun boxesOfEdge(edge: String): List<Pair<Int, Int>> {
        val parts = edge.split("-")
        require(parts.size == 3) { "Invalid edge key: $edge" }
        val kind = parts[0]
        val r = parts[1].toInt()
        val c = parts[2].toInt()
        val candidates = if (kind == "h") {
            listOf((r - 1) to c, r to c)
        } else {
            listOf(r to (c - 1), r to c)
        }
        return candidates.filter { (br, bc) ->
            br in 0 until (DOTS_ROWS - 1) && bc in 0 until (DOTS_COLS - 1)
        }
    }

    private fun sidesDrawnCount(drawn: Set<String>, r: Int, c: Int): Int =
        boxSides(r, c).count { drawn.contains(it) }

    fun closesBoxes(drawn: Set<String>, edge: String): List<Pair<Int, Int>> =
        boxesOfEdge(edge).filter { (r, c) -> sidesDrawnCount(drawn, r, c) == 3 }

    private fun givesAwayCount(drawn: Set<String>, edge: String): Int =
        boxesOfEdge(edge).count { (r, c) -> sidesDrawnCount(drawn, r, c) == 2 }

    /**
     * dotsLogic.js chooseAiEdge: close a box if it can; else a line that gives nothing away; else the line
     * that gives away fewest. Among equals the pick is RANDOM, as in the PWA: taking the first one drew
     * the board row by row from the top, which is how it played until 2026-10-24.
     */
    fun chooseDotsAiEdge(drawn: Set<String>, random: kotlin.random.Random = kotlin.random.Random.Default): String? {
        val free = DOTS_ALL_EDGES.filterNot { drawn.contains(it) }
        if (free.isEmpty()) return null
        val closing = free.filter { closesBoxes(drawn, it).isNotEmpty() }
        if (closing.isNotEmpty()) return closing.random(random)
        val safe = free.filter { givesAwayCount(drawn, it) == 0 }
        if (safe.isNotEmpty()) return safe.random(random)
        val fewest = free.minOf { givesAwayCount(drawn, it) }
        return free.filter { givesAwayCount(drawn, it) == fewest }.random(random)
    }

    fun applyDotsMove(state: DotsGameState, edge: String, player: String): DotsGameState {
        if (state.drawn.containsKey(edge) || state.turn != player) return state
        val closed = closesBoxes(state.drawn.keys, edge)
        val nextDrawn = state.drawn + (edge to player)
        val nextOwners = state.owners.toMutableMap()
        for ((r, c) in closed) {
            nextOwners["$r-$c"] = player
        }
        val nextTurn = if (closed.isNotEmpty()) {
            player
        } else {
            if (player == "you") "dashtan" else "you"
        }
        return DotsGameState(drawn = nextDrawn, owners = nextOwners, turn = nextTurn)
    }

    val SOFT_NOISE_TARGET_RMS: Double = Math.pow(10.0, -21.0 / 20.0)
    private const val SOFT_NOISE_WARMUP_SAMPLES = 8192

    fun generateSoftNoiseChannel(
        loopLength: Int,
        crossfadeLength: Int,
        randomProvider: () -> Double = { Math.random() }
    ): FloatArray {
        require(loopLength > 0 && crossfadeLength in 1..loopLength) {
            "softNoiseChannel: need 0 < crossfadeLength ($crossfadeLength) <= loopLength ($loopLength)"
        }
        val total = loopLength + crossfadeLength
        val raw = FloatArray(total)
        var b0 = 0.0
        var b1 = 0.0
        var b2 = 0.0
        var b3 = 0.0
        var b4 = 0.0
        var b5 = 0.0
        var b6 = 0.0
        for (i in -SOFT_NOISE_WARMUP_SAMPLES until total) {
            val white = randomProvider() * 2.0 - 1.0
            b0 = 0.99886 * b0 + white * 0.0555179
            b1 = 0.99332 * b1 + white * 0.0750759
            b2 = 0.96900 * b2 + white * 0.1538520
            b3 = 0.86650 * b3 + white * 0.3104856
            b4 = 0.55000 * b4 + white * 0.5329522
            b5 = -0.7616 * b5 - white * 0.0168980
            val pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362
            b6 = white * 0.115926
            if (i >= 0) raw[i] = pink.toFloat()
        }
        val out = raw.copyOfRange(0, loopLength)
        for (i in 0 until crossfadeLength) {
            val phase = (i.toDouble() / crossfadeLength.toDouble()) * (Math.PI / 2.0)
            out[i] = (raw[i] * kotlin.math.sin(phase) + raw[loopLength + i] * kotlin.math.cos(phase)).toFloat()
        }
        var sumSquares = 0.0
        for (i in 0 until loopLength) {
            sumSquares += out[i].toDouble() * out[i].toDouble()
        }
        val rms = kotlin.math.sqrt(sumSquares / loopLength.toDouble())
        val gain = if (rms > 0.0) (SOFT_NOISE_TARGET_RMS / rms).toFloat() else 1.0f
        for (i in 0 until loopLength) {
            out[i] *= gain
        }
        return out
    }

    // =========================================================================
    // 6. Default Doctors, Wiki/Screening Meta, & Attachment Guards
    //    (`src/defaultDoctors.js`, `src/wiki/wikiMeta.js`, `src/screening/screeningMeta.js`, `src/attachments.js`)
    // =========================================================================

    const val SUGGESTED_DOCTOR_ID_PREFIX = "safe-doc-"
    const val WORDS_PER_MINUTE = 180
    const val MAX_ATTACHMENT_BYTES = 8_000_000L

    val SCREENING_CODE_OVERRIDES: Map<String, String> = mapOf(
        "endo" to "4Ds",
        "findrisc" to "FINDRISC"
    )

    fun isSuggestedDoctorId(doctorId: String?): Boolean =
        doctorId != null && doctorId.startsWith(SUGGESTED_DOCTOR_ID_PREFIX)

    fun shouldShowSuggestedDoctors(locale: String?): Boolean =
        com.dashtan.nativeapp.core.LocaleDigits.baseLanguage(locale) == "fa"

    fun estimateWikiReadMinutes(text: String): Int {
        val words = text.trim().split(Regex("\\s+")).count { it.isNotEmpty() }
        return max(1, (words.toDouble() / WORDS_PER_MINUTE.toDouble()).roundToInt())
    }

    fun deriveScreeningClinicalCode(id: String, title: String?): String? {
        SCREENING_CODE_OVERRIDES[id]?.let { return it }
        if (title == null) return null
        val m = Regex("\\(([^()]+)\\)\\s*$").find(title) ?: return null
        val inside = m.groupValues[1].trim()
        return if (Regex("[A-Za-z]").containsMatchIn(inside)) inside else null
    }

    fun estimateScreeningMinutes(questionCount: Int): Double =
        max(1.0, ((questionCount.toDouble() / 6.0) * 2.0).roundToInt() / 2.0)

    data class AttachmentMeta(
        val id: String,
        val name: String,
        val mime: String,
        val sizeBytes: Long,
        val dataUrl: String?
    )

    fun validateAttachmentSize(sizeBytes: Long): Boolean {
        require(sizeBytes >= 0L) { "Attachment size must not be negative" }
        return sizeBytes <= MAX_ATTACHMENT_BYTES
    }

    /**
     * Port of `loadAttachmentsForExport` from `src/attachments.js`:
     * Excludes any attachment whose underlying file/dataUrl vanished so a broken stub is never exported.
     */
    fun filterExportableAttachments(attachments: Map<String, AttachmentMeta>?): Map<String, AttachmentMeta> =
        attachments.orEmpty().filterValues { !it.dataUrl.isNullOrBlank() && validateAttachmentSize(it.sizeBytes) }
}
