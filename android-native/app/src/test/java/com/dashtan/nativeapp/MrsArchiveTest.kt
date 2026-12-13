package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.EnabledTabs
import com.dashtan.nativeapp.ui.model.MrsArchive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** MrsSettings.jsx + engine.js sanitizeMrsAssessments as MrsArchive ports them. Swift twin: MrsArchiveTests.swift. */
class MrsArchiveTest {
    private val all3 = (1..11).associateWith { 3 }
    private fun new(day: String, items: Map<Int, Int>, id: String = day) = MrsArchive.NewAssessment(items, day, id, 1L)

    @Test fun aWrittenArchiveReadsBackAndKeepsTheOtherPassthroughKeys() {
        val base = EnabledTabs.write(null, listOf("screening"))
        val list = MrsArchive.added(emptyList(), new("2026-09-01", all3))
        val json = MrsArchive.write(base, list)
        assertEquals(list, MrsArchive.read(json))
        assertEquals(listOf("screening"), EnabledTabs.read(json))
        assertTrue(json.contains("\"items\":{\"1\":3"))   // the PWA's shape: string item numbers
    }

    @Test fun theSanitizerKeepsPartialRecordsAndDropsBadOnes() {
        val raw = """{"mrsAssessments":[
            {"id":"a","date":"2026-01-01","items":{"1":2,"2":9,"3":1.5},"createdAt":5},
            {"id":"b","date":"not-a-date","items":{"1":2}},
            {"id":"c","date":"2026-02-01","items":{"2":"3"}},
            {"date":"2026-03-01","items":{"11":4}}]}"""
        val out = MrsArchive.read(raw)
        assertEquals(2, out.size)
        assertEquals(mapOf(1 to 2), out[0].items)          // out-of-range and fractional values dropped
        assertEquals(4, out[1].score.total)
        assertTrue(out[1].id.isNotEmpty())                  // a missing id gets one
    }

    @Test fun historyIsNewestFirstWithEachChangeFromTheOneBefore() {
        var list = MrsArchive.added(emptyList(), new("2026-03-01", all3))                       // 33
        list = MrsArchive.added(list, new("2026-01-01", all3 + (1 to 0)))                        // 30
        list = MrsArchive.added(list, new("2026-05-01", all3 + (1 to 0)))                        // 30
        val rows = MrsArchive.history(list)
        assertEquals(listOf("2026-05-01", "2026-03-01", "2026-01-01"), rows.map { it.assessment.date })
        assertEquals(listOf(-3, 3, null), rows.map { it.delta })
        assertEquals(2, MrsArchive.removed(list, "2026-03-01").size)
    }

    @Test fun theFormSavesOnlyWhenEveryItemIsAnswered() {
        assertFalse(MrsArchive.isComplete(all3 - 11))
        assertTrue(MrsArchive.isComplete(all3))
        assertTrue(runCatching { MrsArchive.added(emptyList(), new("2026-01-01", all3 - 11)) }.isFailure)
    }

    @Test fun underDecoyNothingIsShownAndTheRowFollowsTheFlagOrHerHistory() {
        val json = MrsArchive.write(null, MrsArchive.added(emptyList(), new("2026-01-01", all3)))
        assertTrue(MrsArchive.visible(json, isDecoy = true).isEmpty())
        assertEquals(1, MrsArchive.visible(json, isDecoy = false).size)
        assertFalse(MrsArchive.rowVisible(false, emptyList()))
        assertTrue(MrsArchive.rowVisible(true, emptyList()))
        assertTrue(MrsArchive.rowVisible(false, MrsArchive.read(json)))   // demote, don't hide
        assertTrue(MrsArchive.formOpensFirst(emptyList()))
        assertNull(MrsArchive.history(emptyList()).firstOrNull())
        assertEquals(16, MrsArchive.newId(1_700_000_000_000L).length)
    }
}
