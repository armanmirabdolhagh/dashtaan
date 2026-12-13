package com.dashtan.nativeapp.core

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry

/**
 * Narengi, the Calendar's mascot: a port of `src/narengi.js` (state, variant, occasion, tap sequence,
 * log reaction). Pure. Which drawing is which comes from the generated [NarengiLooks]; the timing of
 * the sequence and the motion live in `ui/NarengiMascot.kt`. Parity: `NarengiGoldenTest`, against
 * `test/fixtures/native-parity/narengi-golden.json` (`scripts/native-parity-narengi-golden.mjs`).
 *
 * Inputs are only the clock and the days she logged (`displayDays`, so under decoy it reflects what the
 * decoy view shows). It never reads a predicted phase, and there is deliberately no negative state:
 * a gap is met with a welcome and a hard day with comfort, never a frown. Read the header of
 * `src/narengi.js` before adding a state.
 */
object Narengi {
    val STATES = listOf("nudge", "morning", "evening", "logged", "bright", "comfort", "firstDay", "rest", "night", "welcomeBack")

    /** Looks per state (looks.js DAILY_LOOKS). */
    val VARIANTS: Map<String, Int> = NarengiLooks.dailyLooks.mapValues { it.value.size }

    private const val NIGHT_FROM_HOUR = 22
    private const val NIGHT_UNTIL_HOUR = 6
    private const val MORNING_UNTIL_HOUR = 11
    private const val EVENING_FROM_HOUR = 18
    private val PERIOD_FLOWS = setOf("light", "medium", "heavy") // spotting is NOT a period day
    private const val WELCOME_BACK_GAP_DAYS = 4
    private const val LOOKBACK_DAYS = 400

    // A hard day, from her own entry only. Energy is the 1–5 scale; 1–2 are low, 4–5 good.
    private const val LOW_ENERGY_MAX = 2
    private const val HIGH_ENERGY_MIN = 4
    private val COMFORT_DISTURBANCES = setOf("illness", "poor_sleep", "stress")

    // An ALLOWLIST of canonical ids (pp_* aliases go through canonSym): a symptom added later reads as
    // an ordinary logged day until someone decides otherwise. Same list and reasons as narengi.js.
    private val COMFORT_SYMPTOMS = setOf(
        "cramps", "headache", "backache", "fatigue", "nausea", "stomach", "pelvic_heavy", "digestive",
        "bloating", "breast_tender", "dizziness", "brainfog", "leg_weakness", "ovulation_pain",
        "hot_flash", "dyschezia", "dysuria", "dyspareunia", "insomnia", "anxiety", "depression",
        "irritability", "mood_swings",
    )

    // No deadpan on these: a flat stare on a hard day, a period day or while she sleeps reads as dismissive.
    private val NO_DEADPAN_STATES = setOf("comfort", "rest", "night")
    private const val SIT_TAP = 3
    // A holiday does not overrule how her day is going.
    private val OCCASION_KEEPS_OWN_LOOK = setOf("comfort", "rest")

    private fun requireIso(iso: String, fn: String) = require(DateCore.isValidIsoDate(iso)) { "$fn: bad date $iso" }
    private fun requireState(state: String, fn: String) = require(state in VARIANTS) { "$fn: unknown state $state" }

    fun loggedOn(days: Map<String, DayEntry>, iso: String): Boolean = CycleEngine.hasLoggedDay(days[iso])

    /** Days between the most recent logged day BEFORE today and today; null when none in the lookback. */
    fun daysSinceLastLog(days: Map<String, DayEntry>, today: String): Int? {
        requireIso(today, "daysSinceLastLog")
        for (back in 1..LOOKBACK_DAYS) {
            val iso = DateCore.addISO(today, -back)
            if (CycleEngine.hasLoggedDay(days[iso])) return back
        }
        return null
    }

    // Her first logged day ever: no lookback limit, so a long break ends in welcomeBack, never a second hello.
    private fun isFirstLoggedDay(days: Map<String, DayEntry>, today: String): Boolean =
        days.none { (iso, entry) -> DateCore.isValidIsoDate(iso) && iso < today && CycleEngine.hasLoggedDay(entry) }

    private fun loggedSymptomIds(entry: DayEntry): List<String> =
        (entry.symptoms + entry.pmsSymptoms + entry.postSymptoms + entry.sympLevels.keys).map(CycleEngine::canonSym)

    fun isHardDay(entry: DayEntry?): Boolean {
        if (entry == null) return false
        if (entry.pain != null && entry.pain != CycleEngine.PainEntry()) return true // JS: a non-empty pain object
        if (entry.energy != null && entry.energy <= LOW_ENERGY_MAX) return true
        if (entry.disturbances.any { it in COMFORT_DISTURBANCES }) return true
        return loggedSymptomIds(entry).any { it in COMFORT_SYMPTOMS }
    }

    private fun waitingState(hour: Int) = when {
        hour < MORNING_UNTIL_HOUR -> "morning"
        hour >= EVENING_FROM_HOUR -> "evening"
        else -> "nudge"
    }

    /**
     * The clock alone: night, or the waiting state (morning, nudge, evening). The ONLY input of the
     * home-screen mascot widget (core/NarengiWidget.kt), which must never follow her data.
     */
    fun clockState(hour: Int): String {
        require(hour in 0..23) { "narengiClockState: bad hour $hour" }
        if (hour >= NIGHT_FROM_HOUR || hour < NIGHT_UNTIL_HOUR) return "night"
        return waitingState(hour)
    }

    /** Priority: night > rest > comfort > firstDay > bright > logged > welcomeBack > morning/evening/nudge. */
    fun state(days: Map<String, DayEntry>, today: String, hour: Int): String {
        require(hour in 0..23) { "narengiState: bad hour $hour" }
        requireIso(today, "narengiState")
        if (hour >= NIGHT_FROM_HOUR || hour < NIGHT_UNTIL_HOUR) return "night"
        val entry = days[today]
        if (entry?.flow?.let { it in PERIOD_FLOWS } == true) return "rest"
        if (CycleEngine.hasLoggedDay(entry)) {
            if (isHardDay(entry)) return "comfort"
            if (isFirstLoggedDay(days, today)) return "firstDay"
            return if ((entry?.energy ?: 0) >= HIGH_ENERGY_MIN) "bright" else "logged"
        }
        val gap = daysSinceLastLog(days, today)
        if (gap != null && gap >= WELCOME_BACK_GAP_DAYS) return "welcomeBack"
        return waitingState(hour)
    }

    /** Deterministic per date and state, never from her data. `decoy` skips the decoy-hidden looks. */
    fun variant(state: String, dateIso: String, decoy: Boolean): Int {
        requireState(state, "narengiVariant")
        requireIso(dateIso, "narengiVariant")
        val count = VARIANTS.getValue(state)
        val allowed = if (decoy) count - (NarengiLooks.decoyHidden[state] ?: 0) else count
        return (DateCore.computeSeededHash32("$dateIso:$state") % allowed.toLong()).toInt()
    }

    /** The drawing (a NarengiLooks id) for a state and its variant index. */
    fun look(state: String, variant: Int): String {
        requireState(state, "narengiLook")
        return NarengiLooks.dailyLooks.getValue(state).getOrNull(variant)
            ?: throw IllegalArgumentException("narengiLook: $state has no variant $variant")
    }

    /** The occasion (a NarengiLooks.occasions key) whose Jalali date this is, or null. */
    fun occasion(dateIso: String): String? {
        requireIso(dateIso, "narengiOccasion")
        val j = JalaliCalendar.g2jFromISO(dateIso)
        return NarengiLooks.occasions.entries.firstOrNull { it.value.jalaliMonth == j.month && it.value.jalaliDay == j.day }?.key
    }

    /** The look an occasion puts on her today in `state`, or null for her ordinary look. Date-only: safe under decoy. */
    fun occasionLook(state: String, dateIso: String): String? {
        requireState(state, "narengiOccasionLook")
        val o = occasion(dateIso)?.let(NarengiLooks.occasions::getValue) ?: return null
        if (state in OCCASION_KEEPS_OWN_LOOK) return null
        return if (state == "evening" || state == "night") o.evening else o.day
    }

    /** The one-off reaction when today goes from not logged to logged while she is on screen. */
    fun logReaction(wasLogged: Boolean, isLogged: Boolean, state: String): String? = when {
        wasLogged || !isLogged -> null
        state == "night" -> "peek"
        state == "comfort" || state == "rest" -> "nod"
        else -> "cheer"
    }

    /** What a tap does: she reacts standing, sits down (tap 3), or goes deadpan, still seated (tap 4). */
    sealed interface TapStep {
        data class Stand(val reaction: String) : TapStep
        data class Sit(val look: String) : TapStep
        data class Deadpan(val look: String) : TapStep
    }

    fun tapStep(state: String, look: String, tapInRun: Int): TapStep {
        requireState(state, "narengiTapStep")
        require(tapInRun >= 1) { "narengiTapStep: bad tap $tapInRun" }
        require(look in NarengiLooks.tapLooks) { "narengiTapStep: no tap looks for $look" }
        val next = NarengiLooks.tapLooks[look]
            ?: return TapStep.Stand(if (state == "night") NarengiLooks.NIGHT_TAP_REACTION else NarengiLooks.SEATED_TAP_REACTION)
        if (tapInRun < SIT_TAP) {
            return TapStep.Stand(if (state == "night") NarengiLooks.NIGHT_TAP_REACTION else NarengiLooks.REACTIONS[tapInRun - 1])
        }
        if (tapInRun > SIT_TAP && next.deadpan != null && state !in NO_DEADPAN_STATES) return TapStep.Deadpan(next.deadpan)
        return TapStep.Sit(next.sit)
    }

    /** What the Calendar header shows today: the state, the variant and the look (an occasion's, if any). */
    data class Display(val state: String, val variant: Int, val look: String)

    fun display(displayDays: Map<String, DayEntry>, today: String, hour: Int, decoy: Boolean): Display {
        val st = state(displayDays, today, hour.coerceIn(0, 23))
        val v = variant(st, today, decoy)
        return Display(st, v, occasionLook(st, today) ?: look(st, v))
    }
}
