package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.AnalysisModel
import com.dashtan.nativeapp.ui.model.Catalog
import kotlinx.serialization.json.Json
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * The skip filter ASKS instead of deciding (PWA 2026-10-28, test/analyze.test.js V258-V261 and
 * test/cycle-analysis.test.js). A cycle near 2x/3x her median is set aside only until she answers;
 * `noMissedPeriod` on the cycle's start is her "no, it really was this long". Swift twin:
 * SkippedCycleQuestionTests.swift.
 */
class SkippedCycleQuestionTest {
    private val prevToday = DateCore._getRawToday()
    @After fun restoreToday() = DateCore.setToday(prevToday)
    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    private fun daysFor(offsets: List<Int>): MutableMap<String, DayEntry> {
        var s = "2025-01-01"
        val starts = mutableListOf(s)
        for (o in offsets) { s = addISO(s, o); starts += s }
        val d = mutableMapOf<String, DayEntry>()
        for (st in starts) for (i in 0 until 5) d[addISO(st, i)] = DayEntry(flow = if (i < 3) "medium" else "light")
        return d
    }

    @Test
    fun `V258 an unanswered skip-looking cycle is reported as a question with its multiple`() {
        DateCore.setToday("2025-07-20")
        val a = CycleEngine.analyze(daysFor(listOf(30, 30, 30, 30, 62)), "track", null)
        assertEquals(listOf(CycleEngine.SkippedCycle("2025-05-01", "2025-07-02", 62, 2)), a.unconfirmedSkippedCycles)
        assertEquals(30, a.maxCycle)
    }

    @Test
    fun `V259 her no-missed-period answer returns the cycle to the statistics`() {
        DateCore.setToday("2025-07-20")
        val d = daysFor(listOf(30, 30, 30, 30, 62))
        d["2025-05-01"] = d["2025-05-01"]!!.copy(noMissedPeriod = true)
        val a = CycleEngine.analyze(d, "track", null)
        assertTrue(a.unconfirmedSkippedCycles.isEmpty())
        assertEquals(62, a.maxCycle)
    }

    @Test
    fun `V260 a confirmed PCOS-shaped cluster is flagged irregular, unconfirmed it hid`() {
        DateCore.setToday("2025-07-15")
        val d = daysFor(listOf(30, 60, 30, 60, 30))
        val unanswered = CycleEngine.analyze(d, "track", null)
        assertFalse(unanswered.isHighlyIrregular)
        assertEquals(2, unanswered.unconfirmedSkippedCycles.size)
        for (c in unanswered.unconfirmedSkippedCycles) d[c.start] = d[c.start]!!.copy(noMissedPeriod = true)
        val answered = CycleEngine.analyze(d, "track", null)
        assertTrue(answered.isHighlyIrregular)
        assertTrue("variability" in answered.irregularityReasons)
    }

    @Test
    fun `V262 an unanswered skip-looking cycle stays out of the trend, her no returns it`() {
        DateCore.setToday("2025-07-20")
        val d = daysFor(listOf(30, 30, 30, 30, 62))
        assertEquals("stable", CycleEngine.analyze(d, "track", null).cycleTrend!!.dir)
        d["2025-05-01"] = d["2025-05-01"]!!.copy(noMissedPeriod = true)
        assertEquals("lengthening", CycleEngine.analyze(d, "track", null).cycleTrend!!.dir)
    }

    @Test
    fun `the 3-cycle summary leaves out the unanswered cycle until she answers`() {
        DateCore.setToday("2025-07-20")
        val catalog = Catalog.parse(File("src/main/assets/catalogs.json").readText())
        val d = daysFor(listOf(30, 30, 30, 30, 62))
        fun avgTile(): String {
            val a = CycleEngine.analyze(d, "track", null)
            val items = AnalysisModel.build(AnalysisModel.Request(a, d, "jalali", false, catalog, null)).flatMap { it.items }
            return items.filterIsInstance<AnalysisModel.Item.Tiles>().first().tiles.first().value
        }
        assertEquals("۳۰", avgTile())
        d["2025-05-01"] = d["2025-05-01"]!!.copy(noMissedPeriod = true)
        assertEquals("۴۱", avgTile())
    }

    @Test
    fun `V261 the backup codec keeps noMissedPeriod only when exactly true`() {
        val days = PwaBackupCodec.sanitizeDays(Json.parseToJsonElement(
            """{"2025-01-01":{"flow":"medium","noMissedPeriod":true},"2025-02-01":{"flow":"medium","noMissedPeriod":"yes"}}"""))
        assertTrue(days["2025-01-01"]!!.noMissedPeriod)
        assertFalse(days["2025-02-01"]!!.noMissedPeriod)
    }

    @Test
    fun `the analysis page asks about the unanswered cycle, newest first, and marks a confirmed bar`() {
        DateCore.setToday("2025-07-20")
        val catalog = Catalog.parse(File("src/main/assets/catalogs.json").readText())
        val d = daysFor(listOf(30, 30, 30, 30, 62))
        val a = CycleEngine.analyze(d, "track", null)
        val blocks = AnalysisModel.build(AnalysisModel.Request(a, d, "jalali", false, catalog, null))
        val q = blocks.flatMap { it.items }.filterIsInstance<AnalysisModel.Item.SkippedQuestion>()
        assertEquals(listOf("2025-05-01"), q.map { it.start })
        assertEquals("نه، واقعاً همین‌قدر طول کشید", q.single().no)

        d["2025-05-01"] = d["2025-05-01"]!!.copy(noMissedPeriod = true)
        val after = CycleEngine.analyze(d, "track", null)
        val blocks2 = AnalysisModel.build(AnalysisModel.Request(after, d, "jalali", false, catalog, null))
        assertTrue(blocks2.flatMap { it.items }.none { it is AnalysisModel.Item.SkippedQuestion })
        val bars = blocks2.flatMap { it.items }.filterIsInstance<AnalysisModel.Item.Bars>().single().bars
        assertEquals(listOf("2025-05-01"), bars.filter { it.confirmed }.map { it.start })
    }
}
