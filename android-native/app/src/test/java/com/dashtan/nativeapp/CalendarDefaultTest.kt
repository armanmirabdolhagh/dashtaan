package com.dashtan.nativeapp

import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.SettingsModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** The calendar a start language brings with it (src/calendarDefault.js, 2026-12-26; web: test/calendar-default.test.js). */
class CalendarDefaultTest {
    private fun src(path: String) = File("src/main/java/com/dashtan/nativeapp/$path").readText()

    @Test fun `each shipped language gets the web's calendar`() {
        val want = mapOf("fa" to "jalali", "ps" to "jalali", "ar" to "hijri", "ur" to "gregorian",
            "en" to "gregorian", "es" to "gregorian", "fr" to "gregorian", "hy" to "gregorian")
        want.forEach { (l, cal) -> assertEquals(l, cal, SettingsModel.defaultCalSystemFor(l, hasHijri = true)) }
        assertEquals(I18n.SHIPPED.sorted(), SettingsModel.LOCALE_CALENDARS.keys.sorted())
        assertEquals("hijri", SettingsModel.defaultCalSystemFor("ar-SY", hasHijri = true))
        assertEquals("jalali", SettingsModel.defaultCalSystemFor("de", hasHijri = true))
    }

    @Test fun `no Hijri table means Gregorian, and onboarding types Hijri in Gregorian`() {
        assertEquals("gregorian", SettingsModel.defaultCalSystemFor("ar", hasHijri = false))
        assertEquals("gregorian", SettingsModel.typingCalFor("ar", hasHijri = true))
        assertEquals("jalali", SettingsModel.typingCalFor("ps", hasHijri = true))
        assertEquals("gregorian", SettingsModel.typingCalFor("en", hasHijri = true))
    }

    @Test fun `the onboarding switch saves the calendar with the language, and Settings' row does not`() {
        val main = src("ui/MainActivity.kt")
        assertTrue(Regex("""locale = l, calSystem = com\.dashtan\.nativeapp\.ui\.model\.SettingsModel\.defaultCalSystemFor\(l\)""").containsMatchIn(main))
        assertTrue(src("ui/OnboardingScreen.kt").contains("SettingsModel.typingCalFor(locale)"))
        assertFalse(src("ui/SettingsScreen.kt").contains("defaultCalSystemFor"))
    }
}
