import Testing
import Foundation
@testable import Dashtan

/// The cell and range-pill rules of src/tabs/Calendar.jsx, as ported to CalendarGrid.
/// Swift twin of android-native's `CalendarGridTest.kt`.
extension DashtanTests {
@Suite("Calendar grid")
struct CalendarGridTests {
    // 1 Aban 1405 is Friday 2026-10-23, so its first row holds only Saturday-first column 6.
    static let aban = ForecastAndProfile.jalaliMonthView(1405, 8)
    static func iso(_ d: Int) -> String { aban.cellIso(d) }
    static func range(_ a: Int, _ b: Int) -> Set<String> { Set((a...b).map(iso)) }
    static let none = ForecastAndProfile.ForecastWindowSets()

    static func build(_ forecast: ForecastAndProfile.ForecastWindowSets = none, days: [String: DayEntry] = [:], today: String = iso(15)) -> [CalendarGrid.Row] {
        CalendarGrid.build(.init(month: aban, forecast: forecast, days: days, today: today))
    }
    static func cell(_ rows: [CalendarGrid.Row], _ d: Int) -> CalendarGrid.Cell { rows.flatMap(\.cells).first { $0.iso == iso(d) }! }
    static func sets(predicted: Set<String> = [], fertile: Set<String> = [], unconfirmed: Set<String> = [], pms: Set<String> = []) -> ForecastAndProfile.ForecastWindowSets {
        .init(predictedPeriod: predicted, fertile: fertile, fertileUnconfirmed: unconfirmed, pms: pms)
    }

    @Test("whole weeks, neighbour days inert")
    func wholeWeeks() {
        let rows = Self.build()
        #expect(rows.allSatisfy { $0.cells.count == 7 })
        let all = rows.flatMap(\.cells)
        #expect(all.count == Self.aban.firstDow + Self.aban.total + Self.aban.trailDays.count)
        #expect(all.prefix(Self.aban.firstDow).map(\.dayNumber) == Self.aban.leadDays)
        #expect(all.prefix(Self.aban.firstDow).allSatisfy { $0.isAdjacent })
        #expect(all.filter { !$0.isAdjacent }.map(\.dayNumber) == Array(1...Self.aban.total))
    }

    @Test("logged flow beats prediction, PMS and the fertile overlay")
    func flowFirst() {
        let d = Self.iso(10)
        var e = DayEntry(); e.flow = "light"
        let c = Self.cell(Self.build(Self.sets(predicted: [d], fertile: [d], pms: [d]), days: [d: e]), 10)
        #expect(c.period && !c.predicted && !c.pms && !c.fertile)
    }

    // Worklist 2026-12-05 item 7: spotting is its own state (Calendar.jsx stateOf), not a period day, and a
    // fertile window over it is still drawn, inset inside the spotting pill, instead of vanishing.
    @Test("spotting is its own state and keeps the fertile window")
    func spottingOwnState() {
        var e = DayEntry(); e.flow = "spotting"
        let rows = Self.build(Self.sets(fertile: Self.range(11, 12), pms: [Self.iso(11)]), days: [Self.iso(11): e, Self.iso(12): e])
        let c = Self.cell(rows, 11)
        #expect(c.spotting && !c.period && !c.pms && c.fertile)
        let pills = rows.flatMap(\.pills)
        #expect(pills.contains { $0.kind == .spotting })
        #expect(!pills.contains { $0.kind == .period })
        let fertile = pills.filter { $0.kind == .fertile }
        #expect(fertile.count == 1 && fertile.first?.inset == true)
        #expect(Self.cell(rows, 12).inRun)
    }

    @Test("prediction beats PMS")
    func predictionFirst() {
        let c = Self.cell(Self.build(Self.sets(predicted: [Self.iso(10)], pms: [Self.iso(10)])), 10)
        #expect(c.predicted && !c.pms)
    }

    // Second external UI report, 2026-12-25 (Calendar.jsx buildRunSpans cutStart/cutEnd): a run that
    // carries on in the next week is cut there, square and open on both rows, and a single day at the
    // week edge is drawn as part of the range. Twin of CalendarGridTest.kt.
    struct Span: Equatable { let days: [Int]; let cutStart: Bool; let cutEnd: Bool }
    static func spans(_ rows: [CalendarGrid.Row], _ kind: CalendarGrid.RunKind? = nil) -> [Span] {
        rows.flatMap { r in r.pills.filter { kind == nil || $0.kind == kind }.map { p in
            Span(days: (p.colStart...p.colEnd).map { r.cells[$0].dayNumber }, cutStart: p.cutStart, cutEnd: p.cutEnd)
        } }
    }

    @Test("a run across the week edge is cut open on both rows")
    func runsAcrossWeeks() {
        // Rows: [.. 1] [2..8] [9..15] — days 8..14 split into day 8 alone and days 9..14.
        let rows = Self.build(Self.sets(predicted: Self.range(8, 14)))
        #expect(Self.spans(rows) == [Span(days: [8], cutStart: false, cutEnd: true), Span(days: Array(9...14), cutStart: true, cutEnd: false)])
        #expect(Self.cell(rows, 8).inRun && Self.cell(rows, 8).predicted)
        #expect((9...14).allSatisfy { Self.cell(rows, $0).inRun })
    }

    @Test("a lone day is still no pill, and the month's edge is no cut")
    func loneDayAndMonthEdge() {
        // Day 29 ends a row and day 30, the month's last, starts the next one, whose following slot is
        // a neighbour-month day: cut between 29 and 30, not after 30.
        let rows = Self.build(Self.sets(pms: Set([Self.iso(5)]).union(Self.range(29, 30))))
        #expect(!Self.cell(rows, 5).inRun)
        #expect(Self.spans(rows) == [Span(days: [29], cutStart: false, cutEnd: true), Span(days: [30], cutStart: true, cutEnd: false)])
        let first = Self.build(Self.sets(pms: Self.range(1, 3))).first!.pills
        #expect(first.count == 1 && first[0].colStart == 6 && first[0].cutEnd && !first[0].cutStart)
    }

    @Test("a fertile run across the week edge is cut too")
    func fertileAcrossWeeks() {
        let s = Self.spans(Self.build(Self.sets(fertile: Self.range(6, 11))), .fertile)
        #expect(s.map { [$0.cutStart, $0.cutEnd] } == [[false, true], [true, false]])
    }

    @Test("fertile inside PMS or prediction is inset")
    func inset() {
        let pills = Self.build(Self.sets(fertile: Self.range(16, 19), pms: Self.range(16, 19))).flatMap(\.pills)
        let fertile = pills.filter { $0.kind == .fertile }
        #expect(!fertile.isEmpty && fertile.allSatisfy { $0.inset })
        #expect(pills.contains { $0.kind == .pms && !$0.inset })
    }

    @Test("the unconfirmed tail is its own dashed run")
    func unconfirmedTail() {
        let rows = Self.build(Self.sets(fertile: Self.range(2, 6), unconfirmed: Self.range(5, 6)))
        let kinds = Set(rows.flatMap(\.pills).map { "\($0.kind)" })
        #expect(kinds.contains("fertile") && kinds.contains("fertileOpen"))
        #expect(Self.cell(rows, 6).fertileOpen)
    }

    @Test("today, future, note dot and heart")
    func marks() {
        var note = DayEntry(); note.notes = "x"
        var heart = DayEntry(); heart.sex = SexEntry(happened: true)
        var empty = DayEntry(); empty.notes = ""
        let rows = Self.build(days: [Self.iso(3): note, Self.iso(4): heart, Self.iso(5): empty])
        #expect(Self.cell(rows, 15).isToday && !Self.cell(rows, 15).future)
        #expect(Self.cell(rows, 16).future)
        #expect(Self.cell(rows, 3).hasNote && !Self.cell(rows, 5).hasNote)
        #expect(Self.cell(rows, 4).hasHeart)
    }
}
}
