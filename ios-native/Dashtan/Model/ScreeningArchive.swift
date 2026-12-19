import Foundation

/**
 * App.jsx `saveScreeningResult` / `deleteScreeningResult` (2026-12-16), natively. Twin of ScreeningArchive.kt.
 *
 * A result is saved ONLY from the result screen's save tap; nothing here runs on its own. Both actions
 * REFUSE under decoy, first thing: a save there would write into her real archive from a view that cannot
 * show it, and a delete would destroy a result she cannot see. The screen also offers neither button under
 * decoy; this is the second lock on the same door (the PWA reads `decoyRef.current`; the caller here passes
 * the decoy flag as it is at the moment of the tap).
 */
public enum ScreeningArchive {
    public struct SaveRequest: Sendable {
        public let toolId: String
        public let summary: ScreeningResults.Summary
        public let today: String
        public let id: String
        public let isDecoy: Bool
        public init(toolId: String, summary: ScreeningResults.Summary, today: String, id: String, isDecoy: Bool) {
            self.toolId = toolId; self.summary = summary; self.today = today; self.id = id; self.isDecoy = isDecoy
        }
    }

    /// The new vault and the saved record's id (for undo), or nil when refused or invalid.
    public static func save(_ state: CoercionSafeStore.VaultState, _ req: SaveRequest) -> (state: CoercionSafeStore.VaultState, id: String)? {
        if req.isDecoy { return nil }
        // Neither a score nor a band: nothing she could compare, never saved (PWA, 2026-12-16).
        if req.summary.totalScore == nil && req.summary.band == nil { return nil }
        guard let rec = ScreeningResults.make(id: req.id, toolId: req.toolId, date: req.today, summary: req.summary) else { return nil }
        var next = state
        next.screeningResults = ScreeningResults.sanitize(state.screeningResults + [rec])
        return (next, rec.id)
    }

    /// What a delete removed and where it sat, so an undo can put back exactly that record in exactly that place.
    public struct Removed: Sendable, Equatable {
        public let record: ScreeningResults.Record
        public let index: Int
    }

    /// The vault without record `id` and what was removed, or nil when refused (decoy) or there is no such record.
    public static func delete(_ state: CoercionSafeStore.VaultState, id: String, isDecoy: Bool) -> (state: CoercionSafeStore.VaultState, removed: Removed)? {
        if isDecoy { return nil }
        guard let index = state.screeningResults.firstIndex(where: { $0.id == id }) else { return nil }
        var next = state
        next.screeningResults = state.screeningResults.filter { $0.id != id }
        return (next, Removed(record: state.screeningResults[index], index: index))
    }

    /// App.jsx `restoreScreeningResult`: the undo of a delete.
    public struct RestoreRequest: Sendable {
        public let last: Removed?
        public let id: String
        public let isDecoy: Bool
        public init(last: Removed?, id: String, isDecoy: Bool) { self.last = last; self.id = id; self.isDecoy = isDecoy }
    }

    /// Puts the last deleted record back at its old index (or the end, if the list is now shorter). Nil (nothing
    /// written) under decoy, when `id` is not the last delete, or when it is already back. The caller forgets
    /// `last` after one try, so an undo works once.
    public static func restore(_ state: CoercionSafeStore.VaultState, _ req: RestoreRequest) -> CoercionSafeStore.VaultState? {
        if req.isDecoy { return nil }
        guard let last = req.last, last.record.id == req.id else { return nil }
        guard !state.screeningResults.contains(where: { $0.id == req.id }) else { return nil }
        var next = state
        next.screeningResults.insert(last.record, at: min(last.index, next.screeningResults.count))
        return next
    }

    /// Screening.jsx `savedSummaryText`: one saved result as a line. Four COMPLETE keys each, never a glued sentence.
    public struct LineParts: Sendable {
        public let date: String
        public let score: Int?
        public let max: Int
        public let bandTitle: String?
    }

    public static func lastLine(_ p: LineParts) -> String {
        if let s = p.score, let b = p.bandTitle { return tr("screening.saved.last.scoreBand", ["date": p.date, "score": s, "max": p.max, "band": b]) }
        if let s = p.score { return tr("screening.saved.last.score", ["date": p.date, "score": s, "max": p.max]) }
        if let b = p.bandTitle { return tr("screening.saved.last.band", ["date": p.date, "band": b]) }
        return tr("screening.saved.last.dateOnly", ["date": p.date])
    }

    public static func itemLine(_ p: LineParts) -> String {
        if let s = p.score, let b = p.bandTitle { return tr("screening.saved.item.scoreBand", ["score": s, "max": p.max, "band": b]) }
        if let s = p.score { return tr("screening.saved.item.score", ["score": s, "max": p.max]) }
        return p.bandTitle ?? ""
    }
}
