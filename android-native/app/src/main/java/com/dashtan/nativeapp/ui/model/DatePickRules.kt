package com.dashtan.nativeapp.ui.model

/**
 * The first tap on an EMPTY onboarding date (components.jsx JalaliPicker `pickFirstDay` /
 * `pickFirstMonth`, 2026-12-25). While the date is empty every day and month can be chosen; the tap
 * means the most recent such date, never a future one. On 4 Dey, day 20 is 20 Azar and day 31 is
 * 31 Shahrivar. Before, only the days up to today's number were offered until she had picked a
 * month, so on the 4th only 1–4.
 *
 * Calendar-neutral: [daysIn] gives the month's length in the calendar she is typing in.
 */
object DatePickRules {
    data class Ymd(val y: Int, val m: Int, val d: Int)

    data class Context(val today: Ymd, val maxToday: Boolean, val daysIn: (Int, Int) -> Int)

    private fun after(ctx: Context, y: Int, m: Int, d: Int): Boolean {
        val t = ctx.today
        return ctx.maxToday && (y > t.y || (y == t.y && (m > t.m || (m == t.m && d > t.d))))
    }

    /** Walks back from today's month to the latest month where [day] exists and is not in the future. */
    fun firstDay(day: Int, ctx: Context): Ymd {
        require(day in 1..31) { "day $day" }
        var y = ctx.today.y
        var m = ctx.today.m
        while (day > ctx.daysIn(y, m) || after(ctx, y, m, day)) {
            m -= 1
            if (m < 1) { m = 12; y -= 1 }
        }
        return Ymd(y, m, day)
    }

    /** This year's [month], or last year's when it has not come yet; today's day, clamped to the month. */
    fun firstMonth(month: Int, ctx: Context): Ymd {
        require(month in 1..12) { "month $month" }
        val t = ctx.today
        val y = if (after(ctx, t.y, month, 1)) t.y - 1 else t.y
        val d = minOf(t.d, ctx.daysIn(y, month))
        return if (after(ctx, y, month, d)) t else Ymd(y, month, d)
    }
}
