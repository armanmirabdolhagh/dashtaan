import Testing
import Foundation
@testable import Dashtan

/// The Gregorian grid is Sunday-first, Jalali and Hijri Saturday-first (calendarMonth.js weekStart,
/// 2026-12-22): the column of day 1 AND the header labels. Twin of CalendarWeekStartTest.kt.
/// Negative control (run 2026-12-22): weekStart returning 6 for every kind fails `columns` and the golden walk;
/// `labels` is driven by weekdayLabels alone and guards the header half.
extension DashtanTests {
@Suite("Calendar week start", .serialized)
struct CalendarWeekStartTests {
    // Today = 2026-12-21: December 2026 starts on a Tuesday.
    static let today = "2026-12-21"
    static let cursor = CalendarMonth.Cursor(vy: 1405, vm: 9)

    /// JS getDay() of the weekday in column 0.
    static func column0(_ v: CalendarMonth.View) -> Int {
        let jsDow = ((DateCore.diff("1970-01-01", v.firstIso) % 7) + 7 + 4) % 7
        return (jsDow - v.firstDow + 7) % 7
    }

    @Test("grid columns start Sunday for Gregorian, Saturday otherwise")
    func columns() {
        let g = CalendarMonth.monthView("gregorian", Self.cursor, today: Self.today)
        #expect(g.kind == "gregorian")
        #expect(g.firstDow == 2)
        #expect(Self.column0(g) == 0)
        #expect(Self.column0(CalendarMonth.monthView("jalali", Self.cursor, today: Self.today)) == 6)
        #expect(Self.column0(CalendarMonth.monthView("hijri", Self.cursor, today: Self.today)) == 6)
    }

    @Test("English Gregorian header reads S M T W T F S")
    func labels() throws {
        try CalendarMonthGoldenTests.withBundles {
            I18n.setLocale("en")
            #expect(CalendarMonth.weekdayLabels("gregorian") == ["S", "M", "T", "W", "T", "F", "S"])
            let names = try #require(CalendarMonth.namesFor())
            #expect(CalendarMonth.weekdayLabels("hijri").first == names.hijriWeekdays[6])
        }
    }
}
}
