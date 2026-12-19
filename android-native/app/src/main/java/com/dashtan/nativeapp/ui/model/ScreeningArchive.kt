package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.engine.ScreeningResults
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState

/**
 * App.jsx `saveScreeningResult` / `deleteScreeningResult` (2026-12-16), natively.
 *
 * A result is saved ONLY from the result screen's save tap; nothing here runs on its own. Both actions
 * REFUSE under decoy, first thing: a save there would write into her real archive from a view that
 * cannot show it, and a delete would destroy a result she cannot see. The screen also offers neither
 * button under decoy; this is the second lock on the same door (the PWA reads `decoyRef.current`; the
 * caller here passes the decoy flag as it is at the moment of the tap).
 */
object ScreeningArchive {

    data class SaveRequest(val toolId: String, val summary: ScreeningResults.Summary, val today: String, val id: String, val isDecoy: Boolean)

    /** The new vault and the saved record's id (for undo), or null when refused or invalid. */
    data class Saved(val state: VaultState, val id: String)

    fun save(state: VaultState, req: SaveRequest): Saved? {
        if (req.isDecoy) return null
        // Neither a score nor a band: nothing she could compare, never saved (PWA, 2026-12-16).
        if (req.summary.totalScore == null && req.summary.band == null) return null
        val rec = ScreeningResults.make(req.id, req.toolId, req.today, req.summary) ?: return null
        return Saved(state.copy(screeningResults = ScreeningResults.sanitize(state.screeningResults + rec)), rec.id)
    }

    /** What a delete removed and where it sat, so an undo can put back exactly that record in exactly that place. */
    data class Removed(val record: ScreeningResults.Record, val index: Int)

    data class Deleted(val state: VaultState, val removed: Removed)

    /** The vault without record [id], or null when refused (decoy) or there is no such record. */
    fun delete(state: VaultState, id: String, isDecoy: Boolean): Deleted? {
        if (isDecoy) return null
        val index = state.screeningResults.indexOfFirst { it.id == id }
        if (index < 0) return null
        return Deleted(state.copy(screeningResults = state.screeningResults.filter { it.id != id }), Removed(state.screeningResults[index], index))
    }

    /** App.jsx `restoreScreeningResult`: the undo of a delete. */
    data class RestoreRequest(val last: Removed?, val id: String, val isDecoy: Boolean)

    /**
     * Puts the last deleted record back at its old index (or the end, if the list is now shorter). Null —
     * nothing written — under decoy, when [RestoreRequest.id] is not the last delete, or when it is already back.
     * The caller forgets [RestoreRequest.last] after one try, so an undo works once.
     */
    fun restore(state: VaultState, req: RestoreRequest): VaultState? {
        if (req.isDecoy) return null
        val last = req.last ?: return null
        if (last.record.id != req.id) return null
        if (state.screeningResults.any { it.id == req.id }) return null
        val next = state.screeningResults.toMutableList()
        next.add(minOf(last.index, next.size), last.record)
        return state.copy(screeningResults = next)
    }

    /** Screening.jsx `savedSummaryText`: one saved result as a line. Four COMPLETE keys each, never a glued sentence. */
    data class LineParts(val date: String, val score: Int?, val max: Int, val bandTitle: String?)

    fun lastLine(p: LineParts): String = when {
        p.score != null && p.bandTitle != null -> com.dashtan.nativeapp.i18n.I18n.t("screening.saved.last.scoreBand", mapOf("date" to p.date, "score" to p.score, "max" to p.max, "band" to p.bandTitle))
        p.score != null -> com.dashtan.nativeapp.i18n.I18n.t("screening.saved.last.score", mapOf("date" to p.date, "score" to p.score, "max" to p.max))
        p.bandTitle != null -> com.dashtan.nativeapp.i18n.I18n.t("screening.saved.last.band", mapOf("date" to p.date, "band" to p.bandTitle))
        else -> com.dashtan.nativeapp.i18n.I18n.t("screening.saved.last.dateOnly", mapOf("date" to p.date))
    }

    fun itemLine(p: LineParts): String = when {
        p.score != null && p.bandTitle != null -> com.dashtan.nativeapp.i18n.I18n.t("screening.saved.item.scoreBand", mapOf("score" to p.score, "max" to p.max, "band" to p.bandTitle))
        p.score != null -> com.dashtan.nativeapp.i18n.I18n.t("screening.saved.item.score", mapOf("score" to p.score, "max" to p.max))
        else -> p.bandTitle ?: ""
    }
}
