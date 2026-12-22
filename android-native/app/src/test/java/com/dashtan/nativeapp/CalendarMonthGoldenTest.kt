package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.HijriCalendar
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.DateText
import com.dashtan.nativeapp.ui.model.CalendarMonth
import com.dashtan.nativeapp.ui.model.SettingsModel
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * The month grid in all three calendars, the Calendar title and fmtDate, against what
 * src/calendarMonth.js and src/format.js return (test/fixtures/native-parity/calendar-golden.json,
 * scripts/native-calendar.mjs). Swift twin: CalendarMonthGoldenTests.swift.
 */
class CalendarMonthGoldenTest {
    private val golden by lazy {
        val f = listOf("../../test/fixtures/native-parity/calendar-golden.json", "../test/fixtures/native-parity/calendar-golden.json").map(::File).first { it.exists() }
        Json.parseToJsonElement(f.readText()).jsonObject
    }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun ints(e: JsonElement?) = e!!.jsonArray.map { it.jsonPrimitive.int }

    @Before fun install() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        CalendarMonth.install(File("src/main/assets/calendar.json").readText())
    }
    @After fun reset() { I18n.setLocale("fa") }

    private fun cursorOf(o: JsonObject): CalendarMonth.Cursor {
        val n = o["native"] as? JsonObject
        return CalendarMonth.Cursor(o["vy"]!!.jsonPrimitive.int, o["vm"]!!.jsonPrimitive.int,
            n?.let { CalendarMonth.Native(str(it["cal"])!!, it["y"]!!.jsonPrimitive.int, it["m"]!!.jsonPrimitive.int) })
    }

    @Test fun everyMonthAndStepMatchesCalendarMonthJs() {
        I18n.setLocale("fa")
        val failures = mutableListOf<String>()
        var steps = 0
        for (w in golden["walks"]!!.jsonArray) {
            val walk = w.jsonObject
            val cal = str(walk["calSystem"])!!; val today = str(walk["today"])!!; val dir = walk["dir"]!!.jsonPrimitive.int
            var cur = cursorOf(walk["steps"]!!.jsonArray[0].jsonObject["cursor"]!!.jsonObject)
            for (s in walk["steps"]!!.jsonArray) {
                val st = s.jsonObject
                steps++
                fun check(what: String, want: Any?, got: Any?) { if (want != got && failures.size < 30) failures += "$cal $today dir=$dir step $steps $what: js=$want kt=$got" }
                check("cursor", cursorOf(st["cursor"]!!.jsonObject), cur)
                val v = CalendarMonth.monthView(cal, cur, today)
                val adj = CalendarMonth.adjacentDays(v, cur, cal, today)
                check("kind", str(st["kind"]), v.kind); check("year", st["year"]!!.jsonPrimitive.int, v.year)
                check("month", st["month"]!!.jsonPrimitive.int, v.month); check("total", st["total"]!!.jsonPrimitive.int, v.total)
                check("firstDow", st["firstDow"]!!.jsonPrimitive.int, v.firstDow); check("firstIso", str(st["firstIso"]), v.firstIso)
                check("lead", ints(st["lead"]), adj.lead); check("trail", ints(st["trail"]), adj.trail)
                val t = st["title"]!!.jsonObject
                check("title", str(t["label"]) to str(t["year"]), CalendarMonth.title(v).let { it.label to it.year })
                cur = CalendarMonth.stepMonth(v, cur, dir)
            }
        }
        assertTrue("only $steps steps", steps > 200)
        assertTrue("${failures.size} mismatches\n" + failures.joinToString("\n"), failures.isEmpty())
    }

    @Test fun fmtDateAndTitlesMatchFormatJsInEveryLocale() {
        val failures = mutableListOf<String>()
        for (f in golden["formats"]!!.jsonArray) {
            val o = f.jsonObject
            I18n.setLocale(str(o["locale"])!!)
            val iso = str(o["iso"])!!; val cal = str(o["calSystem"])!!
            val plain = DateText.format(iso, cal); val withYear = DateText.format(iso, cal, withYear = true)
            if (plain != str(o["plain"]) || withYear != str(o["withYear"])) failures += "${o["locale"]} $cal $iso: js=${o["plain"]}/${o["withYear"]} kt=$plain/$withYear"
        }
        for (t in golden["titles"]!!.jsonArray) {
            val o = t.jsonObject
            I18n.setLocale(str(o["locale"])!!)
            for (cal in listOf("gregorian", "hijri")) {
                val v = CalendarMonth.monthView(cal, CalendarMonth.Cursor(1405, 8), "2026-10-23")
                val want = o[cal]!!.jsonObject
                val got = CalendarMonth.title(v)
                if (got.label != str(want["label"]) || got.year != str(want["year"])) failures += "${o["locale"]} $cal title: js=$want kt=$got"
            }
        }
        assertTrue("${failures.size} mismatches\n" + failures.take(30).joinToString("\n"), failures.isEmpty())
    }

    @Test fun withoutTheTableHijriIsNotOfferedAndFallsBackToGregorian() {
        HijriCalendar.uninstall()
        try {
            assertNull(HijriCalendar.g2h(2026, 8, 24))
            assertEquals(listOf("jalali", "gregorian"), SettingsModel.CAL_SYSTEMS)
            assertEquals("gregorian", SettingsModel.shownCalSystem("hijri"))
            I18n.setLocale("fa")
            assertEquals(DateText.format("2026-10-23", "gregorian"), DateText.format("2026-10-23", "hijri"))
            assertEquals("jalali", CalendarMonth.monthView("hijri", CalendarMonth.Cursor(1405, 8), "2026-10-23").kind)
        } finally { install() }
        assertEquals(listOf("jalali", "gregorian", "hijri"), SettingsModel.CAL_SYSTEMS)
    }

    @Test fun weekdayLabelsStartOnTheGridsFirstWeekday() {
        // Gregorian Sunday-first, Hijri Saturday-first (calendarMonth.js weekStart, 2026-12-22).
        I18n.setLocale("en")
        val names = CalendarMonth.namesFor()!!
        assertEquals(names.gregorianWeekdays, CalendarMonth.weekdayLabels("gregorian"))
        assertEquals(names.hijriWeekdays[6], CalendarMonth.weekdayLabels("hijri")[0]) // Saturday
        assertEquals(names.hijriWeekdays[0], CalendarMonth.weekdayLabels("hijri")[1]) // Sunday
    }
}
