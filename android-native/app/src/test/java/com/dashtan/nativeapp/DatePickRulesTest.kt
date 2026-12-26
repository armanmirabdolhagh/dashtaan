package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.ui.model.DatePickRules
import com.dashtan.nativeapp.ui.model.DatePickRules.Ymd
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * The first tap on an empty onboarding date (components.jsx JalaliPicker pickFirstDay / pickFirstMonth,
 * test/tester-report-fixes.test.js). External UI report, 2026-12-25.
 */
class DatePickRulesTest {
    // 4 Dey 1405 (Jalali month 10).
    private val ctx = DatePickRules.Context(Ymd(1405, 10, 4), maxToday = true) { y, m -> JalaliCalendar.daysIn(y, m) }

    @Test fun aDayAfterTodaysNumberMeansLastMonth() {
        assertEquals(Ymd(1405, 9, 20), DatePickRules.firstDay(20, ctx))
    }

    @Test fun day31MeansTheLatestMonthThatHasIt() {
        // Azar, Aban and Mehr have 30 days in the Jalali calendar; Shahrivar has 31.
        assertEquals(Ymd(1405, 6, 31), DatePickRules.firstDay(31, ctx))
    }

    @Test fun todaysNumberOrLessIsThisMonth() {
        assertEquals(Ymd(1405, 10, 4), DatePickRules.firstDay(4, ctx))
        assertEquals(Ymd(1405, 10, 1), DatePickRules.firstDay(1, ctx))
    }

    @Test fun aMonthNotYetComeMeansLastYear() {
        assertEquals(Ymd(1404, 11, 4), DatePickRules.firstMonth(11, ctx))
        assertEquals(Ymd(1405, 10, 4), DatePickRules.firstMonth(10, ctx))
        assertEquals(Ymd(1405, 3, 4), DatePickRules.firstMonth(3, ctx))
    }

    @Test fun neverAFutureDate() {
        for (d in 1..31) {
            val r = DatePickRules.firstDay(d, ctx)
            val past = r.y < 1405 || (r.y == 1405 && (r.m < 10 || (r.m == 10 && r.d <= 4)))
            assertEquals("day $d → $r", true, past)
            assertEquals(d, r.d)
        }
    }

    @Test fun gregorianDay31() {
        // 2026-12-04 in Gregorian: November has 30 days, so 31 is 31 October.
        val g = DatePickRules.Context(Ymd(2026, 12, 4), maxToday = true) { y, m -> java.time.YearMonth.of(y, m).lengthOfMonth() }
        assertEquals(Ymd(2026, 10, 31), DatePickRules.firstDay(31, g))
    }
}
