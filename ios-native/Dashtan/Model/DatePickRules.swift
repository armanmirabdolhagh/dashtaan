import Foundation

/// The first tap on an EMPTY onboarding date (components.jsx JalaliPicker `pickFirstDay` /
/// `pickFirstMonth`, 2026-12-25). While the date is empty every day and month can be chosen; the tap
/// means the most recent such date, never a future one. On 4 Dey, day 20 is 20 Azar and day 31 is
/// 31 Shahrivar. Before, only the days up to today's number were offered until she had picked a month.
/// Twin of android-native's `ui/model/DatePickRules.kt`. Calendar-neutral: `daysIn` gives the month's
/// length in the calendar she is typing in.
enum DatePickRules {
    struct Ymd: Equatable, Sendable { var y: Int; var m: Int; var d: Int }

    struct Context: Sendable {
        let today: Ymd
        let maxToday: Bool
        let daysIn: @Sendable (Int, Int) -> Int
    }

    private static func after(_ ctx: Context, _ y: Int, _ m: Int, _ d: Int) -> Bool {
        let t = ctx.today
        return ctx.maxToday && (y > t.y || (y == t.y && (m > t.m || (m == t.m && d > t.d))))
    }

    /// Walks back from today's month to the latest month where `day` exists and is not in the future.
    static func firstDay(_ day: Int, _ ctx: Context) -> Ymd {
        precondition((1...31).contains(day), "day \(day)")
        var y = ctx.today.y, m = ctx.today.m
        while day > ctx.daysIn(y, m) || after(ctx, y, m, day) {
            m -= 1
            if m < 1 { m = 12; y -= 1 }
        }
        return Ymd(y: y, m: m, d: day)
    }

    /// This year's `month`, or last year's when it has not come yet; today's day, clamped to the month.
    static func firstMonth(_ month: Int, _ ctx: Context) -> Ymd {
        precondition((1...12).contains(month), "month \(month)")
        let t = ctx.today
        let y = after(ctx, t.y, month, 1) ? t.y - 1 : t.y
        let d = min(t.d, ctx.daysIn(y, month))
        return after(ctx, y, month, d) ? t : Ymd(y: y, m: month, d: d)
    }
}
