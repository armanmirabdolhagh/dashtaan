package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.ui.model.CalendarMonth
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File
import java.util.Locale

/**
 * ISO dates are built in Locale.ROOT, never the phone's locale (2026-12-13).
 *
 * On a Persian-language phone `"%04d-%02d-%02d".format(...)` writes Persian digits («۲۰۲۶-۱۱-۲۲»), which
 * DateCore rejects: the app force-closed on «امروز پریودمه», the first moment the month grid drew. Every
 * emulator and JVM run passed, because they all ran in English. The source scan is the half that catches
 * the NEXT such call; the behavioural half proves this JVM really does write Persian digits for fa-IR, so
 * the scan is guarding a real failure and not a theoretical one.
 */
class IsoFormatLocaleTest {
    private val saved = Locale.getDefault()
    @Before fun persianPhone() {
        CalendarMonth.install(File("src/main/assets/calendar.json").readText())
        Locale.setDefault(Locale.forLanguageTag("fa-IR"))
    }
    @After fun restore() = Locale.setDefault(saved)

    @Test fun theDefaultLocaleReallyWritesPersianDigits() {
        // Negative control: without this, a JVM whose fa-IR uses Latin digits would make the next test vacuous.
        assertEquals("۲۰۲۶", "%04d".format(2026))
    }

    @Test fun monthGridIsoDatesStayAsciiOnAPersianPhone() {
        for (cal in listOf("jalali", "gregorian", "hijri")) {
            val view = CalendarMonth.monthView(cal, CalendarMonth.Cursor(2026, 12, null), "2026-12-13")
            assertTrue("$cal firstIso=${view.firstIso}", DateCore.isValidIsoDate(view.firstIso))
            for (d in 1..view.total) assertTrue("$cal day $d", DateCore.isValidIsoDate(view.cellIso(d)))
        }
    }

    @Test fun noLocaleDependentFormatInTheApp() {
        // `"…%d…".format(x)` and `String.format("…", x)` both read the phone's locale. Pass Locale.ROOT, or
        // use DateCore.pad / LocaleDigits, which are locale-explicit on purpose.
        val bad = Regex("""("[^"\n]*%[^"\n]*"\.format\((?!\s*(java\.util\.)?Locale\.)|String\.format\(\s*")""")
        val hits = File("src/main/java").walkTopDown().filter { it.extension == "kt" }.flatMap { f ->
            f.readLines().mapIndexedNotNull { i, line -> if (bad.containsMatchIn(line)) "${f.name}:${i + 1}: ${line.trim()}" else null }
        }.toList()
        assertTrue("locale-dependent format calls:\n" + hits.joinToString("\n"), hits.isEmpty())
    }
}
