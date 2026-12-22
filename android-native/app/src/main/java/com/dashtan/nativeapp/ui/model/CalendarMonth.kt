package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.HijriCalendar
import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.i18n.I18n
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import java.time.LocalDate

/**
 * Which month the calendar shows, and where prev/next go, in all three calendars: a port of
 * src/calendarMonth.js (monthView, stepMonth, adjacentDays) plus the Calendar title (Calendar.jsx)
 * and format.js's Gregorian/Hijri names. The cursor is ALWAYS a Jalali year/month, the PWA's model;
 * after a Gregorian/Hijri prev/next the month is carried natively in [Native]. Held to the PWA by
 * CalendarMonthGoldenTest (test/fixtures/native-parity/calendar-golden.json). The names and the Hijri
 * table are data (`assets/calendar.json`, scripts/native-calendar.mjs). Swift twin: CalendarMonth.swift.
 */
object CalendarMonth {
    @Serializable
    data class Names(val gregorianMonths: List<String>, val hijriMonths: List<String>, val gregorianWeekdays: List<String>, val hijriWeekdays: List<String>)

    @Serializable
    private data class Data(val hijriFirstYear: Int, val hijriMonthStarts: List<String>, val names: Map<String, Names>)

    @Volatile private var names: Map<String, Names> = emptyMap()
    private val json = Json { ignoreUnknownKeys = true }

    /** Installs calendar.json: the Hijri table (HijriCalendar) and the Intl names. */
    fun install(calendarJson: String) {
        val d = json.decodeFromString(Data.serializer(), calendarJson)
        HijriCalendar.install(d.hijriFirstYear, d.hijriMonthStarts)
        names = d.names
    }

    fun namesFor(locale: String = I18n.locale): Names? = names[I18n.baseLanguage(locale)] ?: names[I18n.FALLBACK]

    /** format.js monthNames: Jalali from the bundle; Gregorian and Hijri as the PWA's Intl gives them. */
    fun monthName(kind: String, month: Int): String = when (kind) {
        "gregorian" -> namesFor()?.gregorianMonths?.getOrNull(month - 1) ?: I18n.t("month.gregorian.$month")
        "hijri" -> namesFor()?.hijriMonths?.getOrNull(month - 1) ?: I18n.t("month.gregorian.$month")
        else -> I18n.t("month.jalali.$month")
    }

    /**
     * calendarMonth.js weekStart: the grid's first weekday as a JS getDay() number (0 = Sunday,
     * 6 = Saturday). Gregorian is Sunday-first (a maintainers' decision, 2026-12-22); Jalali and Hijri Saturday-first.
     */
    fun weekStart(kind: String): Int = if (kind == "gregorian") 0 else 6

    /**
     * The seven column labels in grid order (weekStart first), as calendarMonth.js toGridWeekdays.
     * format.js's Gregorian/Hijri lists are Sunday-first, so only Hijri (Saturday-first grid) is rotated.
     */
    fun weekdayLabels(kind: String): List<String> {
        if (kind == "jalali") return (0..6).map { I18n.t("weekday.jalali.$it") }
        val sundayFirst = (if (kind == "hijri") namesFor()?.hijriWeekdays else namesFor()?.gregorianWeekdays)
            ?: (0..6).map { I18n.t("weekday.gregorian.$it") }
        return if (kind == "hijri") listOf(sundayFirst[6]) + sundayFirst.take(6) else sundayFirst
    }

    data class Native(val cal: String, val y: Int, val m: Int)
    data class Cursor(val vy: Int, val vm: Int, val native: Native? = null)

    data class View(val kind: String, val year: Int, val month: Int, val total: Int, val firstDow: Int, val firstIso: String) {
        fun cellIso(day: Int): String = DateCore.addISO(firstIso, day - 1)
    }

    // Locale.ROOT, never the phone's: on a Persian-language phone the default formats «۲۰۲۶-۱۱-۲۲», which no
    // ISO parser accepts. That force-closed the app the moment the month grid first drew (her first logged
    // day, «امروز پریودمه»; fixed 2026-12-13). test/.../IsoFormatLocaleTest.kt is the guard.
    private fun iso(y: Int, m: Int, d: Int) = String.format(java.util.Locale.ROOT, "%04d-%02d-%02d", y, m, d)

    /** calendarMonth.js monthView. [today] is an input, never read from a clock here. */
    fun monthView(calSystem: String, cursor: Cursor, today: String): View {
        val (ty, tm, td) = today.split("-").map { it.toInt() }
        val tj = JalaliCalendar.g2j(ty, tm, td)
        val sample = if (cursor.vy == tj.year && cursor.vm == tj.month) JalaliCalendar.GregorianDate(ty, tm, td)
            else JalaliCalendar.j2g(cursor.vy, cursor.vm, 15)
        fun nativeOf(cal: String) = cursor.native?.takeIf { it.cal == cal }?.let { it.y to it.m }

        var kind = "jalali"; var year = cursor.vy; var month = cursor.vm
        var first = JalaliCalendar.j2g(cursor.vy, cursor.vm, 1); var total = JalaliCalendar.daysIn(cursor.vy, cursor.vm)
        if (calSystem == "hijri" && HijriCalendar.isAvailable()) {
            val cur = nativeOf("hijri") ?: HijriCalendar.g2h(sample.year, sample.month, sample.day)?.let { it.year to it.month }
            val start = cur?.let { HijriCalendar.h2g(it.first, it.second, 1) }
            val len = cur?.let { HijriCalendar.daysIn(it.first, it.second) }
            // A conversion the table cannot do drops to the Jalali grid rather than a broken month.
            if (cur != null && start != null && len != null) { kind = "hijri"; year = cur.first; month = cur.second; first = start; total = len }
        } else if (calSystem == "gregorian") {
            val (gy, gm) = nativeOf("gregorian") ?: (sample.year to sample.month)
            kind = "gregorian"; year = gy; month = gm; first = JalaliCalendar.GregorianDate(gy, gm, 1)
            total = LocalDate.of(gy, gm, 1).lengthOfMonth()
        }
        val firstIso = iso(first.year, first.month, first.day)
        // dayOfWeek.value % 7 is JS getDay() (Sunday 0); counted from the grid's first weekday.
        val firstDow = (LocalDate.of(first.year, first.month, first.day).dayOfWeek.value % 7 - weekStart(kind) + 7) % 7
        return View(kind, year, month, total, firstDow, firstIso)
    }

    /** calendarMonth.js stepMonth: the cursor one month away, in the calendar on screen. */
    fun stepMonth(view: View, cursor: Cursor, dir: Int): Cursor {
        var y = view.year; var m = view.month + dir
        if (m < 1) { m = 12; y-- } else if (m > 12) { m = 1; y++ }
        if (view.kind == "hijri") {
            HijriCalendar.h2g(y, m, 15)?.let { mid ->
                val j = JalaliCalendar.g2j(mid.year, mid.month, mid.day)
                return Cursor(j.year, j.month, Native("hijri", y, m))
            }
        } else if (view.kind == "gregorian") {
            val j = JalaliCalendar.g2j(y, m, 15)
            return Cursor(j.year, j.month, Native("gregorian", y, m))
        }
        val (vy, vm) = cursor.vy to cursor.vm
        return if (dir < 0) (if (vm == 1) Cursor(vy - 1, 12) else Cursor(vy, vm - 1))
        else (if (vm == 12) Cursor(vy + 1, 1) else Cursor(vy, vm + 1))
    }

    data class Adjacent(val lead: List<Int>, val trail: List<Int>)

    /** calendarMonth.js adjacentDays: the neighbouring months' numbers filling the first and last rows. */
    fun adjacentDays(view: View, cursor: Cursor, calSystem: String, today: String): Adjacent {
        val p = stepMonth(view, cursor, -1)
        val prev = monthView(calSystem, p, today)
        val lead = List(view.firstDow) { prev.total - view.firstDow + 1 + it }
        val trail = List((7 - (view.firstDow + view.total) % 7) % 7) { it + 1 }
        return Adjacent(lead, trail)
    }

    data class Title(val label: String, val year: String?)

    /** Calendar.jsx titleLabel/titleYear. The Gregorian label carries its year in Latin digits, as the PWA's does. */
    fun title(view: View): Title = when (view.kind) {
        "hijri" -> Title(monthName("hijri", view.month), LocaleDigits.toLocaleDigits(view.year, I18n.locale))
        "gregorian" -> Title("${monthName("gregorian", view.month)} ${view.year}", null)
        else -> Title(monthName("jalali", view.month), LocaleDigits.toLocaleDigits(view.year, I18n.locale))
    }

    /** The calendars Settings may offer: Hijri only with the table (hijri.js isAvailable()). */
    fun offeredCalSystems(): List<String> = listOf("jalali", "gregorian") + (if (HijriCalendar.isAvailable()) listOf("hijri") else emptyList())
}
