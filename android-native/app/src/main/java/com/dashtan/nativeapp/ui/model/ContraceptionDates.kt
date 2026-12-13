package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine.ContraceptionEpoch
import com.dashtan.nativeapp.engine.CycleEngine.ContraceptionState

/**
 * Correcting when the CURRENT contraception episode began: a port of the PWA's src/contraceptionDates.js
 * (2026-11-24), held to it by ContraceptionDatesTest against test/fixtures/native-parity/contraception-since-cases.json.
 * A method button means "as of today", so a woman who records her method late needs to say when she really
 * started; `since` decides which bleeds the engine reads as withdrawal bleeds, so it is not cosmetic.
 * Android keeps the history inside [ContraceptionState]; the PWA keeps it beside it. Same rule.
 */
object ContraceptionDates {
    data class Bounds(val min: String?, val max: String)

    private val ISO_DATE = Regex("""^\d{4}-\d{2}-\d{2}$""")

    /** Today at the latest (a future start is a plan, not a record); after the previous episode began at the earliest. */
    fun bounds(history: List<ContraceptionEpoch>, today: String) =
        Bounds(history.lastOrNull()?.since?.let { DateCore.addISO(it, 1) }, today)

    /**
     * The state with the current episode starting on [iso], or null when refused: no running method, a
     * malformed date, or a date outside [bounds]. A previous episode recorded as ending after [iso] now ends
     * on it: one method at a time, and the switch is what ended the old one.
     */
    fun withSince(state: ContraceptionState?, iso: String, today: String): ContraceptionState? {
        if (state?.method == null || state.stoppedAt != null) return null
        if (!ISO_DATE.matches(iso)) return null
        val b = bounds(state.history, today)
        if (iso > b.max || (b.min != null && iso < b.min)) return null
        val prev = state.history.lastOrNull()
        val history = if (prev != null && prev.stoppedAt > iso) state.history.dropLast(1) + prev.copy(stoppedAt = iso) else state.history
        return state.copy(since = iso, history = history)
    }
}
