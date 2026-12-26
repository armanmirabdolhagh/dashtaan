import Foundation

/// What the Calendar grid paints, as data: a port of the cell and range-pill rules in
/// src/tabs/Calendar.jsx (stateOf, buildRunSpans, the fertile overlay and the cell classes).
/// Swift twin of android-native's `ui/model/CalendarGrid.kt`; both are pure so the rules are
/// unit-tested without drawing anything.
///
/// Precedence among a day's own state is period > spotting > predicted > pms (spotting is its own
/// state since 2026-12-05, worklist item 7). The fertile window is an
/// independent overlay: where it crosses a PMS, spotting or predicted run its pill is drawn INSET inside that
/// run's pill. A pill never crosses a week row: a run that carries on in the next or previous week is
/// CUT there (`cutStart`/`cutEnd`, Calendar.jsx `.cut-start`/`.cut-end`, 2026-12-25), square and open,
/// so 11 | 12–18 reads as one range over two rows. A lone day is not a pill unless it is one end of
/// such a longer run: then it is a one-day pill, so its cut end shows.
public enum CalendarGrid {
    public enum RunKind: Equatable, Sendable { case period, spotting, predicted, pms, fertile, fertileOpen }

    public struct Pill: Equatable, Sendable {
        public let kind: RunKind
        public let colStart: Int
        public let colEnd: Int
        public let inset: Bool
        /// The run began in the previous week: the inline-start end is square and open.
        public var cutStart = false
        /// The run carries on in the next week: the inline-end end is square and open.
        public var cutEnd = false
    }

    public struct Cell: Equatable, Sendable {
        /// nil for the neighbouring months' dimmed, inert numbers.
        public var iso: String?
        public var dayNumber: Int
        public var isToday = false
        public var period = false
        /// A logged spotting day: its own soft fill, not a period day (2026-12-05).
        public var spotting = false
        public var predicted = false
        public var pms = false
        public var fertile = false
        public var fertileOpen = false
        /// Part of a multi-day run: the row's pill paints the outline, not the cell.
        public var inRun = false
        public var hasNote = false
        public var hasHeart = false
        /// A day that has not happened: visible, but she cannot log on it.
        public var future = false
        public var isAdjacent: Bool { iso == nil }

        /// The legend entries that describe this day, for VoiceOver (Calendar.jsx dayStateKeys).
        public var stateKeys: [String] {
            let states: [(Bool, String)] = [
                (isToday, "insights.legend.today"),
                (period, "calendar.legend.period"),
                (spotting, "calendar.legend.spotting"),
                (predicted, "calendar.legend.predicted"),
                (pms, "calendar.legend.pms"),
                (fertileOpen, "calendar.legend.fertileOpen"),
                (fertile && !fertileOpen, "calendar.legend.fertile"),
            ]
            return states.filter(\.0).map(\.1)
        }
    }

    public struct Row: Equatable, Sendable {
        public let cells: [Cell]
        public let pills: [Pill]
    }

    public struct Request: Sendable {
        public let month: ForecastAndProfile.CalendarMonthView
        public let forecast: ForecastAndProfile.ForecastWindowSets
        public let days: [String: DayEntry]
        public let today: String
        public init(month: ForecastAndProfile.CalendarMonthView, forecast: ForecastAndProfile.ForecastWindowSets, days: [String: DayEntry], today: String) {
            self.month = month; self.forecast = forecast; self.days = days; self.today = today
        }
    }

    private struct RunKey: Equatable { let kind: RunKind; let inset: Bool }
    private struct Meta { let iso: String; let dayNumber: Int; let state: RunKind?; let fertileKey: RunKey? }

    public static func build(_ req: Request) -> [Row] {
        let m = req.month, f = req.forecast
        func stateOf(_ iso: String) -> RunKind? {
            if req.days[iso]?.flow == "spotting" { return .spotting }
            if req.days[iso]?.flow != nil { return .period }
            if f.predictedPeriod.contains(iso) { return .predicted }
            if f.pms.contains(iso) { return .pms }
            return nil
        }
        let metas: [Meta] = (1...max(1, m.total)).map { d in
            let iso = m.cellIso(d)
            let st = stateOf(iso)
            var fk: RunKey? = nil
            if f.fertile.contains(iso) && st != .period {
                fk = RunKey(kind: f.fertileUnconfirmed.contains(iso) ? .fertileOpen : .fertile, inset: st == .pms || st == .predicted || st == .spotting)
            }
            return Meta(iso: iso, dayNumber: d, state: st, fertileKey: fk)
        }
        let slots: [Meta?] = Array(repeating: nil, count: m.firstDow) + metas.map { Optional($0) } + Array(repeating: nil, count: m.trailDays.count)
        var rows: [Row] = []
        for r in 0..<(slots.count / 7) {
            let week = Array(slots[(r * 7)..<(r * 7 + 7)])
            let statePills = runs(slots, row: r) { $0?.state.map { RunKey(kind: $0, inset: false) } }
            let fertilePills = runs(slots, row: r) { $0?.fertileKey }
            let inRun = Set((statePills + fertilePills).flatMap { Array($0.colStart...$0.colEnd) })
            let cells: [Cell] = week.enumerated().map { col, meta in
                guard let meta else {
                    let slot = r * 7 + col
                    let n = slot < m.firstDow ? m.leadDays[slot] : m.trailDays[slot - m.firstDow - m.total]
                    return Cell(iso: nil, dayNumber: n)
                }
                return cellOf(meta, f, req, inRun.contains(col))
            }
            rows.append(Row(cells: cells, pills: statePills + fertilePills))
        }
        return rows
    }

    private static func cellOf(_ meta: Meta, _ f: ForecastAndProfile.ForecastWindowSets, _ req: Request, _ inRun: Bool) -> Cell {
        let entry = req.days[meta.iso]
        let spotting = entry?.flow == "spotting"
        let period = entry?.flow != nil && !spotting
        let predicted = !period && !spotting && f.predictedPeriod.contains(meta.iso)
        var c = Cell(iso: meta.iso, dayNumber: meta.dayNumber)
        c.isToday = meta.iso == req.today
        c.period = period
        c.spotting = spotting
        c.predicted = predicted
        c.pms = !period && !spotting && !predicted && f.pms.contains(meta.iso)
        c.fertile = !period && f.fertile.contains(meta.iso)
        c.fertileOpen = !period && f.fertileUnconfirmed.contains(meta.iso)
        c.inRun = inRun
        // The dot means "this day has a written note" and nothing else (Calendar.jsx, 2026-07-13).
        c.hasNote = !(entry?.notes ?? "").isEmpty
        c.hasHeart = entry?.sex?.happened == true
        c.future = meta.iso > req.today
        return c
    }

    /// The pills of week row `row` (Calendar.jsx `buildRunSpans`): one per run of equal keys within the
    /// row, cut where the same key carries on in the day before or after the row. Neighbour-month slots
    /// are nil, so a run is never cut at the month's edge, as on the web (it scans the month's own days).
    private static func runs(_ slots: [Meta?], row: Int, _ keyOf: (Meta?) -> RunKey?) -> [Pill] {
        var pills: [Pill] = []
        let base = row * 7
        var i = 0
        while i < 7 {
            guard let key = keyOf(slots[base + i]) else { i += 1; continue }
            var j = i
            while j + 1 < 7, keyOf(slots[base + j + 1]) == key { j += 1 }
            let cutStart = i == 0 && base > 0 && keyOf(slots[base - 1]) == key
            let cutEnd = j == 6 && base + 7 < slots.count && keyOf(slots[base + 7]) == key
            if j > i || cutStart || cutEnd {
                pills.append(Pill(kind: key.kind, colStart: i, colEnd: j, inset: key.inset, cutStart: cutStart, cutEnd: cutEnd))
            }
            i = j + 1
        }
        return pills
    }
}
