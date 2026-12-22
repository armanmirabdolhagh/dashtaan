package com.dashtan.nativeapp

import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.CalendarMonth
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Before
import org.junit.Test
import java.io.File
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale

/**
 * The Gregorian grid is Sunday-first, Jalali and Hijri Saturday-first (calendarMonth.js weekStart,
 * 2026-12-22): the column of day 1 AND the header labels. The golden test pins firstDow
 * against the PWA but not the labels, so a header left Saturday-first over Sunday-first columns
 * would pass it.
 * Negative control (run 2026-12-22): weekStart returning 6 for every kind fails both tests below.
 */
class CalendarWeekStartTest {
    @Before fun install() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        CalendarMonth.install(File("src/main/assets/calendar.json").readText())
    }
    @After fun reset() { I18n.setLocale("fa") }

    // Today = 2026-12-21: December 2026 starts on a Tuesday, 1 Dey 1405 is Monday 2026-12-22.
    private val today = "2026-12-21"
    private val cursor = CalendarMonth.Cursor(1405, 9)

    /** JS getDay() of the weekday in column 0 of [v]. */
    private fun column0(v: CalendarMonth.View) = (LocalDate.parse(v.firstIso).dayOfWeek.value % 7 - v.firstDow + 7) % 7

    @Test fun gridColumnsStartSundayForGregorianSaturdayOtherwise() {
        val g = CalendarMonth.monthView("gregorian", cursor, today)
        assertEquals("gregorian", g.kind)
        assertEquals(2, g.firstDow) // Tuesday 1 December 2026: S M [T]
        assertEquals(0, column0(g))
        assertEquals(6, column0(CalendarMonth.monthView("jalali", cursor, today)))
        assertEquals(6, column0(CalendarMonth.monthView("hijri", cursor, today)))
    }

    @Test fun englishGregorianHeaderReadsSundayToSaturdayOverMatchingColumns() {
        I18n.setLocale("en")
        val g = CalendarMonth.monthView("gregorian", cursor, today)
        val labels = CalendarMonth.weekdayLabels("gregorian")
        assertEquals(listOf("S", "M", "T", "W", "T", "F", "S"), labels)
        // Every column's label is the narrow name of the dates in it.
        for (d in 1..7) {
            val date = LocalDate.parse(g.cellIso(d))
            assertEquals(date.dayOfWeek.getDisplayName(TextStyle.NARROW, Locale.ENGLISH), labels[(g.firstDow + d - 1) % 7])
        }
    }
}
