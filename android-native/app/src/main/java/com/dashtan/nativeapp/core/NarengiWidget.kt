package com.dashtan.nativeapp.core

import java.time.LocalDateTime

/**
 * The mascot home-screen widget (2026-12-02, Android only: the PWA has no widget). Pure; the provider
 * is `MascotWidgetProvider` in NativeAndroidCapabilities.kt.
 *
 * 🔴 It reads the CLOCK AND THE DATE, nothing else — no day, no entry. (The widget store's old
 * `loggedToday` was true only when a FLOW was logged today; it is gone.) On the home screen the mascot is seen
 * by whoever sees the phone, so any pose that followed her data would turn into a record of it: `rest`
 * on bleeding days, `comfort` on hard days, `logged`/happy on days a flow was logged. Hence only
 * [Narengi.clockState]'s states. A log tap gets a short reaction that fades on its own
 * ([LOG_REACTION_MS]): she sees it, the next person does not.
 *
 * The tap sequence follows the Calendar mascot's (`Narengi.tapStep`): taps 1–2 a blink (a widget cannot
 * play the jump/wiggle motion), tap 3 she sits, tap 4 the deadpan where the look has one; she stands
 * up again after the same holds as in the app. A widget cannot animate on its own, so each change is a
 * redraw, and [Frame.redrawInMs] says when the next one is due.
 */
object NarengiWidget {
    /** Every state this widget can ever draw. A test pins it; adding one is a decision, not a refactor. */
    val STATES = setOf("night", "morning", "nudge", "evening")

    /** How long a tap's blink stays up. The app's blink is 140ms; a launcher redraw needs longer to be seen. */
    const val REACTION_MS = 600L
    /** How long the reaction to her own log tap stays up; the log button's «در صف» lasts exactly as long. */
    const val LOG_REACTION_MS = 3000L
    /** The reaction look to a log tap (a `logged` look); never at night, where the app only peeks. */
    const val LOG_LOOK = "happy"

    /** The hours at which [Narengi.clockState] or the date (so the day's variant) can change. */
    val BOUNDARY_HOURS = listOf(0, 6, 11, 18, 22)

    data class TapRun(val look: String, val count: Int, val lastAtMs: Long)
    data class Frame(val look: String, val redrawInMs: Long?)

    /** Today's look from the clock and the date alone (an occasion's look on its date). */
    fun dayLook(hour: Int, today: String): String {
        val st = Narengi.clockState(hour)
        return Narengi.occasionLook(st, today) ?: Narengi.look(st, Narengi.variant(st, today, decoy = true))
    }

    /** What to draw at `nowMs`, and when it changes next (null: not until the clock does). */
    fun frame(hour: Int, today: String, run: TapRun?, logAtMs: Long?, nowMs: Long): Frame {
        val st = Narengi.clockState(hour)
        val day = dayLook(hour, today)
        if (run != null && run.look == day && nowMs >= run.lastAtMs) {
            val since = nowMs - run.lastAtMs
            when (val step = Narengi.tapStep(st, day, run.count)) {
                is Narengi.TapStep.Stand -> NarengiLooks.blinkLooks[day]?.let { b ->
                    if (since < REACTION_MS) return Frame(b, REACTION_MS - since)
                }
                is Narengi.TapStep.Sit ->
                    if (since < NarengiLooks.SIT_HOLD_MS) return Frame(step.look, NarengiLooks.SIT_HOLD_MS - since)
                is Narengi.TapStep.Deadpan ->
                    if (since < NarengiLooks.DEADPAN_HOLD_MS) return Frame(step.look, NarengiLooks.DEADPAN_HOLD_MS - since)
            }
        }
        if (logAtMs != null && st != "night" && nowMs >= logAtMs && nowMs - logAtMs < LOG_REACTION_MS) {
            return Frame(LOG_LOOK, LOG_REACTION_MS - (nowMs - logAtMs))
        }
        return Frame(day, null)
    }

    /**
     * The run after a tap on the mascot. As in the app: the deadpan ignores you; a tap while seated
     * continues the run; a standing tap continues it only within `TAP_RUN_GAP_MS`, and once she has
     * stood up again after sitting the run starts over.
     */
    fun tap(hour: Int, today: String, run: TapRun?, logAtMs: Long?, nowMs: Long): TapRun {
        val st = Narengi.clockState(hour)
        val day = dayLook(hour, today)
        if (run != null && run.look == day && nowMs >= run.lastAtMs) {
            val shown = frame(hour, today, run, logAtMs, nowMs).look
            when (val step = Narengi.tapStep(st, day, run.count)) {
                is Narengi.TapStep.Deadpan -> if (shown == step.look) return run
                is Narengi.TapStep.Sit -> if (shown == step.look) return TapRun(day, run.count + 1, nowMs)
                is Narengi.TapStep.Stand ->
                    if (nowMs - run.lastAtMs <= NarengiLooks.TAP_RUN_GAP_MS) return TapRun(day, run.count + 1, nowMs)
            }
        }
        return TapRun(day, 1, nowMs)
    }

    /** The next moment the clock look can change: the widget schedules one redraw there, no polling. */
    fun nextBoundary(now: LocalDateTime): LocalDateTime {
        val today = now.toLocalDate()
        for (h in BOUNDARY_HOURS) {
            val at = today.atTime(h, 0)
            if (at.isAfter(now)) return at
        }
        return today.plusDays(1).atStartOfDay()
    }
}
