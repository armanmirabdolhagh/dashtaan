import Testing
import Foundation
@testable import Dashtan

/// The first tap on an empty onboarding date (components.jsx JalaliPicker pickFirstDay / pickFirstMonth,
/// test/tester-report-fixes.test.js). External UI report, 2026-12-25. Twin of DatePickRulesTest.kt.
extension DashtanTests {
@Suite("Date pick rules")
struct DatePickRulesTests {
    typealias Ymd = DatePickRules.Ymd
    // 4 Dey 1405 (Jalali month 10).
    static let ctx = DatePickRules.Context(today: Ymd(y: 1405, m: 10, d: 4), maxToday: true) { JalaliCalendar.daysIn(jy: $0, jm: $1) }

    @Test("a day after today's number means last month")
    func lastMonth() { #expect(DatePickRules.firstDay(20, Self.ctx) == Ymd(y: 1405, m: 9, d: 20)) }

    @Test("day 31 means the latest month that has it: 31 Shahrivar on 4 Dey")
    func day31() { #expect(DatePickRules.firstDay(31, Self.ctx) == Ymd(y: 1405, m: 6, d: 31)) }

    @Test("today's number or less is this month")
    func thisMonth() {
        #expect(DatePickRules.firstDay(4, Self.ctx) == Ymd(y: 1405, m: 10, d: 4))
        #expect(DatePickRules.firstDay(1, Self.ctx) == Ymd(y: 1405, m: 10, d: 1))
    }

    @Test("a month not yet come means last year")
    func months() {
        #expect(DatePickRules.firstMonth(11, Self.ctx) == Ymd(y: 1404, m: 11, d: 4))
        #expect(DatePickRules.firstMonth(10, Self.ctx) == Ymd(y: 1405, m: 10, d: 4))
        #expect(DatePickRules.firstMonth(3, Self.ctx) == Ymd(y: 1405, m: 3, d: 4))
    }

    @Test("never a future date")
    func neverFuture() {
        for d in 1...31 {
            let r = DatePickRules.firstDay(d, Self.ctx)
            #expect(r.d == d)
            #expect(r.y < 1405 || (r.y == 1405 && (r.m < 10 || (r.m == 10 && r.d <= 4))), "day \(d) → \(r)")
        }
    }

    @Test("Gregorian: 31 on 4 December is 31 October")
    func gregorian() {
        let g = DatePickRules.Context(today: Ymd(y: 2026, m: 12, d: 4), maxToday: true) { y, m in
            var comps = DateComponents(); comps.year = y; comps.month = m
            let cal = Calendar(identifier: .gregorian)
            return cal.range(of: .day, in: .month, for: cal.date(from: comps)!)!.count
        }
        #expect(DatePickRules.firstDay(31, g) == Ymd(y: 2026, m: 10, d: 31))
    }
}
}
