package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.engine.CycleEngine.DayEntry

/**
 * When the app pulses, and how strongly: the PWA's `haptic(ms)` calls (lib.js), as rules (G3 of
 * the Android parity audit, 2026-12-04; iOS `Model/HapticRule.swift` is the same table). The pulse itself is
 * `ui/Haptics.kt`; this file holds only the decisions, so they are tested on the JVM. Durations are the PWA's
 * milliseconds; the helper maps them to a system haptic.
 */
object HapticRule {
    /** App.jsx: 18 when the period flow is logged or changed; 8 on a delete, a symptom, energy, a notification read. */
    const val FLOW = 18
    const val TICK = 8
    /** components.jsx PbacCounterRow's − and +. */
    const val STEPPER = 6
    /** lib.js's default: a copy to the clipboard. */
    const val COPY = 10

    /** The pulse for one day write, as App.jsx gives it; null for what the PWA does not pulse (BBT, notes, LH…). */
    fun forDayWrite(old: DayEntry?, new: DayEntry?): Int? {
        if (new == null) return if (old == null) null else TICK
        val before = old ?: DayEntry()
        return when {
            before.flow != new.flow -> FLOW
            before.pbac != new.pbac -> STEPPER
            before.energy != new.energy -> TICK
            before.symptoms != new.symptoms || before.sympLevels != new.sympLevels ||
                before.pmsSymptoms != new.pmsSymptoms || before.postSymptoms != new.postSymptoms -> TICK
            else -> null
        }
    }

    /** The games (src/games/): a move, a tap, a reset, a box closed or a pair matched, a draw, a win; a breath phase or a step. */
    object Game {
        const val MOVE = 8
        const val TAP = 10
        const val RESET = 6
        const val BOX = 20
        const val MATCH = 20
        const val DRAW = 12
        const val WIN = 24
        const val PHASE = 8
    }

    /** The system haptic for a PWA duration: a clock tick up to 8 ms, a key tap to 12, a confirm from 18. */
    enum class Feel { TICK, TAP, CONFIRM }

    fun feel(ms: Int): Feel = when {
        ms <= 8 -> Feel.TICK
        ms <= 12 -> Feel.TAP
        else -> Feel.CONFIRM
    }
}
