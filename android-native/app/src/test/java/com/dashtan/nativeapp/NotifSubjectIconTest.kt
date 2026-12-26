package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.NotifSubjectIcon
import org.junit.Assert.assertEquals
import org.junit.Test

/** NotifCenter.jsx's iconFor: the subject by id first, then the feed's icon, then `insight`. */
class NotifSubjectIconTest {
    @Test fun aCardShowsItsSubjectNotTheFeedsBarChart() {
        assertEquals("drop", NotifSubjectIcon.iconFor("periodAlert", "insight"))
        assertEquals("pms", NotifSubjectIcon.iconFor("pmsAlert", "insight"))
        assertEquals("ovulation", NotifSubjectIcon.iconFor("fertileAlert", "insight"))
        assertEquals("pill", NotifSubjectIcon.iconFor("contraception", "insight"))
        assertEquals("thermo", NotifSubjectIcon.iconFor("bbt_action", "insight"))
        assertEquals("briefcase", NotifSubjectIcon.iconFor("doctorVisit", "bell"))
        assertEquals("cal", NotifSubjectIcon.iconFor("phase", "moon"))
    }

    @Test fun anUnlistedIdKeepsTheFeedsIconAndAnUnknownOneFallsBack() {
        assertEquals("moon", NotifSubjectIcon.iconFor("dailyQuote", "moon"))
        assertEquals("note", NotifSubjectIcon.iconFor("somethingNew", "note"))
        assertEquals("insight", NotifSubjectIcon.iconFor("somethingNew", "nope"))
    }

    /** The web's table, letter for letter (src/NotifCenter.jsx); a new web row fails here until it is ported. */
    @Test fun theTableMatchesTheWeb() {
        val src = java.io.File("../../src/NotifCenter.jsx").takeIf { it.exists() } ?: java.io.File("../src/NotifCenter.jsx")
        val body = Regex("""const SUBJECT_ICONS = \{([\s\S]*?)\};""").find(src.readText())!!.groupValues[1]
        val web = Regex("""(\w+): Ico(\w+)""").findAll(body).associate { it.groupValues[1] to it.groupValues[2].lowercase() }
        assertEquals(web, NotifSubjectIcon.SUBJECT_ICONS)
    }
}
