package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.DayLog
import com.dashtan.nativeapp.ui.model.DayLog.SymptomSheet
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * A symptom chip lit ONLY by the day's DRSP rating could not be switched off (PWA 072111db, 2026-12-16;
 * twin of test/drsp-derived-chip.test.js and DrspDerivedChipTests.swift). poolSymptoms names the chips
 * the rating lights and the ones she tapped; symptomSheet sends a DRSP-only chip to a sheet that names
 * the form instead of the dead delete. Negative control run 2026-12-16: dropping `fromDrsp.add(sid)`
 * fails poolNamesTheSources, drspOnlyChipGetsTheFormSheet and tappedAndRatedKeepsTheLevelSheetWithANote.
 */
class DrspDerivedChipTest {
    private val catalog = Catalog.parse(File("src/main/assets/catalogs.json").readText())

    @Test fun poolNamesTheSources() {
        // The reporter's 23 Azar shape: DRSP only, no symptoms at all.
        val r = DayLog.poolSymptoms(DayEntry(flow = "spotting", drsp = mapOf(4 to 3, 10 to 2, 1 to 4)), catalog)
        assertTrue(r.fromDrsp.containsAll(listOf("anxiety", "brainfog")))
        assertTrue("nothing was tapped", r.tapped.isEmpty())
        assertTrue(r.selected.containsAll(listOf("anxiety", "brainfog")))
        val both = DayLog.poolSymptoms(DayEntry(symptoms = listOf("anxiety"), drsp = mapOf(4 to 3)), catalog)
        assertEquals(listOf("anxiety"), both.tapped)
        assertTrue("anxiety" in both.fromDrsp)
        val none = DayLog.poolSymptoms(null, catalog)
        assertTrue(none.selected.isEmpty() && none.fromDrsp.isEmpty() && none.tapped.isEmpty())
        // A rating of 1 («اصلاً») lights nothing.
        assertTrue(DayLog.poolSymptoms(DayEntry(drsp = mapOf(4 to 1)), catalog).fromDrsp.isEmpty())
    }

    @Test fun drspOnlyChipGetsTheFormSheet() {
        val pool = DayLog.poolSymptoms(DayEntry(flow = "spotting", drsp = mapOf(4 to 3)), catalog)
        assertTrue(DayLog.drspOnly(pool, "anxiety"))
        assertEquals(SymptomSheet.DRSP_LINK, DayLog.symptomSheet(pool, "anxiety", drspEnabled = true))
        // Form switched off: the sheet explains how to reach it and offers no button.
        assertEquals(SymptomSheet.DRSP_OFF, DayLog.symptomSheet(pool, "anxiety", drspEnabled = false))
    }

    @Test fun tappedAndRatedKeepsTheLevelSheetWithANote() {
        val pool = DayLog.poolSymptoms(DayEntry(symptoms = listOf("anxiety"), sympLevels = mapOf("anxiety" to 2), drsp = mapOf(4 to 3)), catalog)
        assertFalse("she logged it herself: not DRSP-only", DayLog.drspOnly(pool, "anxiety"))
        assertEquals(SymptomSheet.LEVELS_DRSP_NOTE, DayLog.symptomSheet(pool, "anxiety", drspEnabled = true))
    }

    @Test fun ordinaryChipShowsNeitherMarkNorNote() {
        val pool = DayLog.poolSymptoms(DayEntry(symptoms = listOf("anxiety"), sympLevels = mapOf("anxiety" to 2)), catalog)
        assertFalse(DayLog.drspOnly(pool, "anxiety"))
        assertEquals(SymptomSheet.LEVELS, DayLog.symptomSheet(pool, "anxiety", drspEnabled = true))
    }

    @Test fun deletingTheTapLeavesTheRatingUntouched() {
        // §7.3 one-way: the only write a chip sheet makes is setSymptomLevel, which never edits drsp.
        val e = DayEntry(symptoms = listOf("anxiety"), sympLevels = mapOf("anxiety" to 2), drsp = mapOf(4 to 3))
        val after = DayLog.setSymptomLevel(e, "anxiety", 0, catalog)
        assertEquals(e.drsp, after.drsp)
        assertTrue("the rating keeps it lit, as the note says", "anxiety" in DayLog.poolSymptoms(after, catalog).selected)
    }

    @Test fun theFormOpensOnTheItemsScreen() {
        assertEquals(1, DayLog.drspFocusScreen(catalog, catalog.symptoms.drspIdToN.getValue("anxiety")))
        assertEquals(2, DayLog.drspFocusScreen(catalog, catalog.symptoms.drspIdToN.getValue("brainfog")))
        assertEquals(4, DayLog.drspFocusScreen(catalog, catalog.symptoms.drspIdToN.getValue("bloating")))
        assertEquals(1, DayLog.drspFocusScreen(catalog, null))
    }
}
