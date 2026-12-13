import Foundation

/// Correcting when the CURRENT contraception episode began: a port of the PWA's src/contraceptionDates.js
/// (2026-11-24), held to it by ContraceptionDatesTests against test/fixtures/native-parity/contraception-since-cases.json.
/// A method button means "as of today", so a woman who records her method late needs to say when she really
/// started; `since` decides which bleeds the engine reads as withdrawal bleeds, so it is not cosmetic.
/// Twin of `ContraceptionDates.kt`.
public enum ContraceptionDates {
    public struct Bounds: Equatable, Sendable { public let min: String?; public let max: String }

    /// Today at the latest (a future start is a plan, not a record); after the previous episode began at the earliest.
    public static func bounds(_ history: [ContraceptionEpoch], today: String) -> Bounds {
        Bounds(min: history.last.map { DateCore.addISO($0.since, 1) }, max: today)
    }

    /// The state with the current episode starting on `iso`, or nil when refused: no running method, a
    /// malformed date, or a date outside `bounds`. A previous episode recorded as ending after `iso` now ends
    /// on it: one method at a time, and the switch is what ended the old one.
    public static func withSince(_ state: ContraceptionState?, _ iso: String, today: String) -> ContraceptionState? {
        guard let state, state.method != nil, state.stoppedAt == nil else { return nil }
        guard iso.wholeMatch(of: #/\d{4}-\d{2}-\d{2}/#) != nil else { return nil }
        let b = bounds(state.history, today: today)
        if iso > b.max { return nil }
        if let min = b.min, iso < min { return nil }
        var next = state
        next.since = iso
        if var prev = state.history.last, prev.stoppedAt > iso {
            prev.stoppedAt = iso
            next.history = Array(state.history.dropLast()) + [prev]
        }
        return next
    }
}
