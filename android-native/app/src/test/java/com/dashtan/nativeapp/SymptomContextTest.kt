package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.DayLog
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * GranularSymptomGrid's context card (components.jsx `contextSid`): which symptom the
 * «… طبیعیه؟» card speaks about. Negative control run: dropping `lastTapped in selected` makes
 * the deleted-chip vector fail.
 */
class SymptomContextTest {
    private val catalog = Catalog.parse(File("src/main/assets/catalogs.json").readText())

    @Test fun catalogCarriesThePwaContextKeys() {
        val ctx = catalog.symptomContext.getValue("cramps")
        assertEquals("symptom.context.cramps.normal", ctx.normalKey)
        assertEquals("symptom.context.cramps.seeDoctor", ctx.seeDoctorKey)
    }

    @Test fun lastTappedWinsWhileLogged() {
        assertEquals("cramps", DayLog.contextSymptomId("cramps", listOf("cramps", "headache"), catalog))
    }

    @Test fun aDeletedChipDoesNotKeepItsCard() {
        // She tapped headache, then removed it: the card must not talk about a symptom she never logged.
        assertEquals("cramps", DayLog.contextSymptomId("headache", listOf("cramps"), catalog))
    }

    @Test fun fallsBackToTheMostRecentlyLoggedWithContext() {
        assertTrue("fixture: fatigue has context", "fatigue" in catalog.symptomContext)
        assertEquals("fatigue", DayLog.contextSymptomId(null, listOf("cramps", "fatigue"), catalog))
    }

    @Test fun nothingWhenNothingLogged() {
        assertNull(DayLog.contextSymptomId("cramps", emptyList(), catalog))
    }
}
