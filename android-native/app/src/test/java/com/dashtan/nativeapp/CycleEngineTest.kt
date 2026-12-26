package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.DateCore.addISO
import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.ContraceptionState
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.CycleEngine.PainEntry
import com.dashtan.nativeapp.engine.CycleEngine.PbacClots
import com.dashtan.nativeapp.engine.CycleEngine.PbacCounts
import com.dashtan.nativeapp.engine.CycleEngine.PbacEntry
import com.dashtan.nativeapp.engine.CycleEngine.SexEntry
import com.dashtan.nativeapp.engine.HeadlessJsEngineBridge
import com.dashtan.nativeapp.security.CoercionSafeStore
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.roundToInt

/**
 * JUnit 4 test harness running Dashtan's clinical test vectors from:
 * - `test/detect-thermal-shift.test.js` (V1-V6 + thin-baseline & exception vectors)
 * - `test/analyze.test.js` (V7-V30+, V51, contraception/copperIud split, PBAC)
 * - `test/decoy-strip.test.js` (Coercion threat model & `DECOY_PROFILE` safety)
 */
class CycleEngineTest {

    private fun round2(v: Double): Double = (v * 100.0).roundToInt() / 100.0

    /** analyze.test.js `midFixture` (V263-V267): per-cycle symptom/quiet counts in the mid and rest-of-baseline windows. */
    private fun midPattern(midHits: List<Int>, midQuiet: List<Int>, restHits: List<Int>, restQuiet: List<Int>, id: String = "headache"): CycleEngine.SymptomPattern? {
        val starts = listOf("2025-01-01", "2025-01-29", "2025-02-26", "2025-03-26")
        val d = pwStarts(starts)
        val mid = listOf(-14, -13, -12, -11, -15, -16, -10)
        val rest = listOf(-20, -19, -9, -18, -8, -17)
        starts.drop(1).forEachIndexed { c, nx ->
            listOf(-3, -2).forEach { d[addISO(nx, it)] = DayEntry(energy = 3) }
            mid.take(midHits[c]).forEach { d[addISO(nx, it)] = DayEntry(symptoms = listOf(id)) }
            mid.drop(midHits[c]).take(midQuiet[c]).forEach { d[addISO(nx, it)] = DayEntry(energy = 3) }
            rest.take(restHits[c]).forEach { d[addISO(nx, it)] = DayEntry(symptoms = listOf(id)) }
            rest.drop(restHits[c]).take(restQuiet[c]).forEach { d[addISO(nx, it)] = DayEntry(energy = 3) }
        }
        DateCore.setToday("2025-04-05")
        return CycleEngine.analyze(d, "track", null).symptomPatterns.find { it.id == id }
    }

    @Test
    fun `analyze V269 - the premenstrual claim needs 2x, and 1_3x to 2x is insufficient, never recurring`() {
        val starts = listOf("2025-01-01", "2025-01-29", "2025-02-26", "2025-03-26", "2025-04-23", "2025-05-21")
        fun bloating(premDays: Int, baseDays: Int, baseObserve: Int): CycleEngine.SymptomPattern {
            val d = pwStarts(starts)
            starts.forEachIndexed { i, s ->
                if (i > 0) for (k in 1..premDays) d[addISO(s, -k - 1)] = DayEntry(symptoms = listOf("bloating"))
                for (k in 0 until baseDays) d[addISO(s, 10 + k)] = DayEntry(symptoms = listOf("bloating"))
                for (k in baseDays until baseObserve) d[addISO(s, 10 + k)] = DayEntry(energy = 3)
            }
            DateCore.setToday("2025-06-10")
            return CycleEngine.analyze(d, "track", null).symptomPatterns.first { it.id == "bloating" }
        }
        assertEquals("premenstrual", bloating(4, 2, 6).pattern) // exactly 2x
        val below = bloating(4, 3, 7) // 1.56x
        assertTrue(below.premMean!! / below.baseMean!! in 1.3..2.0)
        assertEquals("insufficient", below.pattern)
    }

    @Test
    fun `analyze V263 to V268 - the midcycle symptom-pattern verdict`() {
        // V263: mid-cycle every cycle -> 'midcycle' (was 'recurring', i.e. "not cycle-linked")
        val v263 = midPattern(listOf(2, 2, 2), listOf(1, 1, 1), listOf(0, 0, 0), listOf(3, 3, 3))
        assertEquals("midcycle", v263!!.pattern)
        assertEquals(3, v263.cycles)
        // V264: spread evenly -> still 'recurring'
        assertEquals("recurring", midPattern(listOf(2, 2, 2), listOf(2, 2, 2), listOf(2, 2, 2), listOf(2, 2, 2))!!.pattern)
        // V265: 2 mid-cycle symptom days are not enough, 3 are
        assertTrue(midPattern(listOf(1, 1, 0), listOf(2, 2, 3), listOf(0, 0, 0), listOf(3, 3, 3))!!.pattern != "midcycle")
        assertEquals("midcycle", midPattern(listOf(1, 1, 1), listOf(2, 2, 2), listOf(0, 0, 0), listOf(3, 3, 3))!!.pattern)
        // V266: exactly 2x the rest of the baseline is 'midcycle'; 1.5x is 'recurring'
        assertEquals("midcycle", midPattern(listOf(2, 2, 2), listOf(2, 2, 2), listOf(1, 1, 1), listOf(3, 3, 3))!!.pattern)
        assertEquals("recurring", midPattern(listOf(2, 2, 2), listOf(2, 2, 2), listOf(2, 1, 1), listOf(2, 3, 3))!!.pattern)
        // V267: one cycle only -> not listed at all
        assertNull(midPattern(listOf(3, 0, 0), listOf(0, 3, 3), listOf(0, 0, 0), listOf(3, 3, 3)))
        // V268: hot_flash never 'midcycle' (hotFlashNote needs its positive 'recurring' verdict)
        assertTrue(midPattern(listOf(3, 3, 3), listOf(0, 0, 0), listOf(0, 0, 0), listOf(3, 3, 3), id = "hot_flash")!!.pattern != "midcycle")
    }

    private fun pwStarts(starts: List<String>): MutableMap<String, DayEntry> {
        val d = mutableMapOf<String, DayEntry>()
        for (s in starts) {
            for (i in 0 until 5) {
                d[addISO(s, i)] = DayEntry(flow = if (i < 3) "medium" else "light")
            }
        }
        return d
    }

    private fun logSym(d: MutableMap<String, DayEntry>, iso: String, id: String) {
        val existing = d[iso] ?: DayEntry()
        d[iso] = existing.copy(symptoms = existing.symptoms + id)
    }

    private fun anovBuild(bbtFn: (Int) -> Double?): MutableMap<String, DayEntry> {
        val d = mutableMapOf<String, DayEntry>()
        val starts = listOf("2026-02-01", "2026-03-01", "2026-03-29", "2026-04-26", "2026-05-24")
        for (s in starts) {
            for (i in 0 until 28) {
                val iso = addISO(s, i)
                val flow = if (i < 5) (if (i < 3) "medium" else "light") else null
                val temp = bbtFn(i)
                if (flow != null || temp != null) {
                    d[iso] = DayEntry(flow = flow, bbt = temp)
                }
            }
        }
        return d
    }

    // =========================================================================
    // 1. DateCore & JalaliCalendar Tests
    // =========================================================================

    @Test
    fun `DateCore UTC arithmetic is DST-immune and Jalali round-trips accurately`() {
        assertEquals("2026-03-22", addISO("2026-03-20", 2))
        assertEquals(2, DateCore.diff("2026-03-20", "2026-03-22"))
        assertEquals(-5, DateCore.diff("2026-05-10", "2026-05-05"))

        // Nowruz 1405 (2026-03-21 -> 1405-01-01)
        val j = JalaliCalendar.g2j(2026, 3, 21)
        assertEquals(JalaliCalendar.JalaliDate(1405, 1, 1), j)
        assertEquals("2026-03-21", JalaliCalendar.j2gISO(1405, 1, 1))

        // Verify round-trip across 400 days
        var cur = "2025-01-01"
        repeat(400) {
            val jd = JalaliCalendar.g2jFromISO(cur)
            assertEquals(cur, JalaliCalendar.j2gISO(jd.year, jd.month, jd.day))
            cur = addISO(cur, 1)
        }
    }

    // =========================================================================
    // 2. detectThermalShift Vectors (V1 - V6 + Negative Controls)
    // =========================================================================

    @Test
    fun `detectThermalShift V1 - clear shift (3rd reading at least coverline + 0_2)`() {
        val base = "2026-05-01"
        val temps = listOf(36.3, 36.35, 36.32, 36.28, 36.31, 36.33, 36.8, 36.85, 36.9, 36.95)
        val days = temps.mapIndexed { i, t -> addISO(base, i) to DayEntry(bbt = t) }.toMap()

        val result = CycleEngine.detectThermalShift(days, base, addISO(base, 15))
        assertEquals(
            CycleEngine.ThermalShiftResult(
                shiftConfirmedOn = "2026-05-09",
                ovulationDate = "2026-05-06",
                strength = "clear",
                coverline = 36.35,
                firstHigh = "2026-05-07",
                rule = "standard",
                baselineDates = listOf("2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06")
            ),
            result
        )
    }

    @Test
    fun `detectThermalShift V2 - fewer than 6 clean readings returns null`() {
        val base = "2026-05-01"
        val days = listOf(36.3, 36.35, 36.9).mapIndexed { i, t -> addISO(base, i) to DayEntry(bbt = t) }.toMap()
        assertNull(CycleEngine.detectThermalShift(days, base, addISO(base, 10)))
    }

    @Test
    fun `detectThermalShift V3 - thin baseline no longer confirms through exception, real rise does`() {
        val base = "2026-05-01"
        val temps = listOf(36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.55, 36.56, 36.50, 36.60)
        val days = temps.mapIndexed { i, t -> addISO(base, i) to DayEntry(bbt = t) }.toMap()

        val result = CycleEngine.detectThermalShift(days, base, addISO(base, 15))
        assertEquals(
            CycleEngine.ThermalShiftResult(
                shiftConfirmedOn = "2026-05-10",
                ovulationDate = "2026-05-06",
                strength = "weak",
                coverline = 36.33,
                firstHigh = "2026-05-07",
                rule = "lowThirdValue",
                baselineDates = listOf("2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06")
            ),
            result
        )
    }

    @Test
    fun `detectThermalShift negative control - thin baseline cannot confirm through exception 1 on a flat cycle`() {
        val base = "2026-05-01"
        val temps = listOf(36.30, 36.28, 36.31, 36.33, 36.34, 36.33, 36.35, 36.30, 36.32, 36.31, 36.34, 36.30)
        val days = temps.mapIndexed { i, t -> addISO(base, i) to DayEntry(bbt = t) }.toMap()
        assertNull(CycleEngine.detectThermalShift(days, base, addISO(base, 15)))
    }

    @Test
    fun `detectThermalShift exception 1 - low 3rd value confirmed by 4th reading`() {
        val base = "2026-05-01"
        val temps = listOf(36.28, 36.30, 36.29, 36.27, 36.30, 36.28, 36.55, 36.55, 36.45, 36.55)
        val days = temps.mapIndexed { i, t -> addISO(base, i) to DayEntry(bbt = t) }.toMap()

        val result = CycleEngine.detectThermalShift(days, base, addISO(base, 15))
        assertEquals(
            CycleEngine.ThermalShiftResult(
                shiftConfirmedOn = "2026-05-10",
                ovulationDate = "2026-05-06",
                strength = "weak",
                coverline = 36.30,
                firstHigh = "2026-05-07",
                rule = "lowThirdValue",
                baselineDates = listOf("2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06")
            ),
            result
        )
    }

    @Test
    fun `detectThermalShift V4 - exception 2 transient single-day dip`() {
        val base = "2026-05-01"
        val temps = listOf(36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.50, 36.28, 36.55, 36.70)
        val days = temps.mapIndexed { i, t -> addISO(base, i) to DayEntry(bbt = t) }.toMap()

        val result = CycleEngine.detectThermalShift(days, base, addISO(base, 15))
        assertEquals(
            CycleEngine.ThermalShiftResult(
                shiftConfirmedOn = "2026-05-10",
                ovulationDate = "2026-05-06",
                strength = "weak",
                coverline = 36.33,
                firstHigh = "2026-05-07",
                rule = "transientDrop",
                baselineDates = listOf("2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06")
            ),
            result
        )
    }

    /** Same cases as detect-thermal-shift.test.js (2026-12-22): six readings of 36.3, then these four. */
    @Test
    fun `detectThermalShift exception 2 - only the 2nd or 3rd reading may dip and the 4th must be 0_2 above`() {
        val base = "2026-05-01"
        val ruleByHighs = mapOf(
            listOf(36.4, 36.6, 36.4, 36.2) to null,
            listOf(36.4, 36.2, 36.6, 36.4) to null,
            listOf(36.4, 36.2, 36.2, 36.6) to null,
            listOf(36.4, 36.2, 36.4, 36.5) to "transientDrop",
            listOf(36.4, 36.4, 36.2, 36.5) to "transientDrop",
            listOf(36.4, 36.4, 36.4, 36.4) to "lowThirdValue",
        )
        for ((highs, rule) in ruleByHighs) {
            val days = (List(6) { 36.3 } + highs).mapIndexed { i, t -> addISO(base, i) to DayEntry(bbt = t) }.toMap()
            assertEquals("$highs", rule, CycleEngine.detectThermalShift(days, base, addISO(base, 15))?.rule)
        }
    }

    @Test
    fun `detectThermalShift V5 - disturbed reading and hormonalContraception excluded as missing`() {
        val base = "2026-05-01"
        val temps = listOf(36.30, 36.32, 36.31, 36.29, 36.33, 36.30, 36.80, 36.85, 36.90, 36.95)
        val daysClean = temps.mapIndexed { i, t -> addISO(base, i) to DayEntry(bbt = t) }.toMap()
        val withoutDisturbance = CycleEngine.detectThermalShift(daysClean, base, addISO(base, 15))
        assertNotNull(withoutDisturbance)
        assertEquals("2026-05-09", withoutDisturbance!!.shiftConfirmedOn)

        val daysDisturbed = daysClean.toMutableMap()
        val firstHighIso = addISO(base, 6)
        daysDisturbed[firstHighIso] = daysDisturbed[firstHighIso]!!.copy(disturbances = listOf("illness"))
        val withDisturbance = CycleEngine.detectThermalShift(daysDisturbed, base, addISO(base, 15))
        assertNotNull(withDisturbance)
        assertEquals("2026-05-10", withDisturbance!!.shiftConfirmedOn)
        assertEquals("2026-05-07", withDisturbance.ovulationDate)
        assertEquals("2026-05-08", withDisturbance.firstHigh)

        val daysHc = daysClean.toMutableMap()
        daysHc[firstHighIso] = daysHc[firstHighIso]!!.copy(hormonalContraception = true)
        val withHc = CycleEngine.detectThermalShift(daysHc, base, addISO(base, 15))
        assertNotNull(withHc)
        assertEquals("2026-05-10", withHc!!.shiftConfirmedOn)
    }

    @Test
    fun `detectThermalShift V6 - gap guard boundary allows gap 10 and rejects gap 11 to 14`() {
        fun buildGapCase(gapDays: Int): Map<String, DayEntry> {
            val base = "2026-05-01"
            val d = mutableMapOf<String, DayEntry>()
            listOf(36.30, 36.32, 36.31, 36.29, 36.33, 36.30).forEachIndexed { i, t ->
                d[addISO(base, i)] = DayEntry(bbt = t)
            }
            val highStart = 5 + gapDays
            listOf(36.80, 36.85, 36.90, 36.95).forEachIndexed { i, t ->
                d[addISO(base, highStart + i)] = DayEntry(bbt = t)
            }
            return d
        }

        assertNotNull(CycleEngine.detectThermalShift(buildGapCase(10), "2026-05-01", addISO("2026-05-01", 30)))
        for (gap in listOf(11, 12, 13, 14)) {
            assertNull(CycleEngine.detectThermalShift(buildGapCase(gap), "2026-05-01", addISO("2026-05-01", 30)))
        }
    }

    // =========================================================================
    // 3. analyze() Clinical Test Vectors (V7 - V30+, V51, Contraception, PBAC)
    // =========================================================================

    @Test
    fun `analyze V7 - no data returns complete stub`() {
        DateCore.setToday("2026-06-17")
        val r = CycleEngine.analyze(emptyMap(), "track", null)
        assertFalse(r.hasData)
        assertEquals(28, r.cycleLength)
        assertEquals(5, r.periodLength)
        assertFalse(r.cycleLengthMeasured)
        assertFalse(r.periodLengthMeasured)
        assertEquals("unknown", r.regularity)
        assertNull(r.regularityStd)
        assertFalse(r.isHighlyIrregular)
        assertTrue(r.irregularityReasons.isEmpty())
        assertEquals("estimate", r.fertileWindowMode)
        assertNull(r.mucusCorroboratesShift)
        assertFalse(r.pbacMenorrhagiaSignal)
    }

    @Test
    fun `analyze V8 - single period, no BBT, no prior history yields predictionPending`() {
        DateCore.setToday("2026-06-17")
        val days = mutableMapOf<String, DayEntry>()
        for (i in 0 until 5) {
            days[addISO("2026-06-01", i)] = DayEntry(flow = if (i < 2) "medium" else "light")
        }

        val r = CycleEngine.analyze(days, "track", null)
        assertEquals(17, r.cycleDay)
        assertFalse(r.isOvulationConfirmed)
        assertEquals("early", r.ovulationStatus)
        assertTrue(r.predictionPending)
        assertEquals("2026-06-17", r.predictionEarliest)
        assertNull(r.predictionLatest)
        assertEquals(12, r.personalLuteal)
        assertEquals(0, r.lutealSamples)
        assertEquals(45, r.confidence)
        assertEquals("follicular", r.phase)
        assertEquals("unknown", r.regularity)
    }

    @Test
    fun `analyze V9 - two regular cycles, clear thermal shift confirmed yields confidence 92`() {
        DateCore.setToday("2026-05-15")
        val days = mutableMapOf<String, DayEntry>()
        for (i in 0 until 5) days[addISO("2026-04-01", i)] = DayEntry(flow = if (i < 2) "medium" else "light")
        for (i in 0 until 25) {
            val iso = addISO("2026-04-01", i)
            val temp = round2(if (i < 14) 36.3 + (i % 2) * 0.05 else 36.75 + (i % 2) * 0.05)
            val cur = days[iso] ?: DayEntry()
            days[iso] = cur.copy(bbt = temp)
        }
        for (i in 0 until 5) days[addISO("2026-04-29", i)] = DayEntry(flow = if (i < 2) "medium" else "light")
        for (i in 0 until 17) {
            val iso = addISO("2026-04-29", i)
            val temp = round2(if (i < 14) 36.3 + (i % 2) * 0.05 else 36.78 + (i % 2) * 0.05)
            val cur = days[iso] ?: DayEntry()
            days[iso] = cur.copy(bbt = temp)
        }

        val r = CycleEngine.analyze(days, "track", null)
        assertTrue(r.isOvulationConfirmed)
        assertEquals("clear", r.shiftStrength)
        assertEquals(1, r.lutealSamples)
        assertEquals(12, r.personalLuteal)
        assertEquals(14.0, r.personalLutealRaw!!, 0.001)
        assertFalse(r.predictionPending)
        assertEquals("2026-05-24", r.predictionEarliest)
        assertEquals("2026-05-26", r.predictionLatest)
        assertEquals(92, r.confidence)
        assertEquals("luteal", r.phase)
        assertFalse(r.possiblePregnancy)
        assertEquals(r.ovulatoryCycles, r.lutealSamples)
    }

    // ovulatoryCycles vs lutealSamples (2026-12-16; PWA analyze.test.js, same name): three
    // confirmed shifts with 5-day high phases. lutealSamples stays 0 (V42); ovulatoryCycles counts them.
    @Test
    fun ovulatoryCyclesCountsShiftsTooShortForTheLutealEstimate() {
        DateCore.setToday("2026-01-01")
        val days = mutableMapOf<String, DayEntry>()
        var start = "2025-01-01"
        for (c in 0 until 4) {
            for (i in 0 until 5) days[addISO(start, i)] = DayEntry(flow = if (i < 2) "medium" else "light")
            for (i in 0 until 24) {
                val iso = addISO(start, i)
                val temp = round2(if (i < 24 - 5) 36.30 + (i % 2) * 0.05 else 36.75 + (i % 2) * 0.05)
                days[iso] = (days[iso] ?: DayEntry()).copy(bbt = temp)
            }
            start = addISO(start, 24)
        }
        DateCore.setToday(addISO(start, 5))
        val r = CycleEngine.analyze(days, "track", null)
        assertEquals("possible-very-short-highphase", r.ovulationPatternNote)
        assertEquals(0, r.lutealSamples)
        assertEquals(3, r.ovulatoryCycles)
        assertEquals(r.ovulationEvaluation.confirmed, r.ovulatoryCycles)
        DateCore.setToday(null)
    }

    // §1: her onboarding answer alone flags her (wider windows) but is not a measured irregularity.
    @Test
    fun onboardingPriorAloneIsNotMeasuredIrregularity() {
        DateCore.setToday("2026-11-10")
        val days = mutableMapOf<String, DayEntry>()
        for (s in listOf("2026-10-01", "2026-10-30")) for (i in 0 until 5) days[addISO(s, i)] = DayEntry(flow = "medium")
        val told = CycleEngine.analyze(days, "track", "irregular")
        assertEquals(listOf("onboarding-prior"), told.irregularityReasons)
        assertTrue(told.isHighlyIrregular)
        assertFalse(com.dashtan.nativeapp.engine.ForecastAndProfile.measuredIrregularity(told))
        assertTrue("control", com.dashtan.nativeapp.engine.ForecastAndProfile.measuredIrregularity(told.copy(irregularityReasons = listOf("variability"))))
        DateCore.setToday(null)
    }

    @Test
    fun `analyze V10 - highly irregular cycle history sets isHighlyIrregular via variability range`() {
        DateCore.setToday("2026-06-17")
        val days = mutableMapOf<String, DayEntry>()
        val intervals = listOf(20, 40, 20, 40)
        var start = "2026-01-01"
        for (i in 0 until 5) days[addISO(start, i)] = DayEntry(flow = if (i < 2) "medium" else "light")
        for (intv in intervals) {
            start = addISO(start, intv)
            for (i in 0 until 5) days[addISO(start, i)] = DayEntry(flow = if (i < 2) "medium" else "light")
        }

        val r = CycleEngine.analyze(days, "track", null)
        assertEquals(32, r.cycleLength)
        assertTrue(r.isHighlyIrregular)
        assertEquals(listOf("variability"), r.irregularityReasons)
        assertEquals("irregular", r.regularity)
        assertEquals(20, r.minCycle)
        assertEquals(40, r.maxCycle)
    }

    @Test
    fun `analyze - hormonal contraception caps confidence at 50 while copperIud preserves ovulation detection`() {
        DateCore.setToday("2026-06-17")
        val days = mutableMapOf<String, DayEntry>()
        for (i in 0 until 5) days[addISO("2026-06-01", i)] = DayEntry(flow = if (i < 2) "medium" else "light")
        for (i in 0 until 16) {
            val iso = addISO("2026-06-01", i)
            val cur = days[iso] ?: DayEntry()
            days[iso] = cur.copy(
                bbt = 36.3 + if (i > 10) 0.5 else 0.0,
                hormonalContraception = true
            )
        }

        val hcResult = CycleEngine.analyze(days, "track", null)
        assertTrue(hcResult.contraception)
        assertEquals(50, hcResult.confidence)
        assertFalse(hcResult.isOvulationConfirmed)
        assertEquals("contraception", hcResult.ovulationStatus)

        // Copper IUD: contraceptionActive is true, but contraception (hormonal) is false
        val copperDays = days.mapValues { (_, v) -> v.copy(hormonalContraception = false) }
        val copperResult = CycleEngine.analyze(
            days = copperDays,
            trackingGoal = "track",
            contraceptionState = ContraceptionState(method = "copperIud", since = "2026-05-01")
        )
        assertTrue(copperResult.contraceptionActive)
        assertFalse(copperResult.contraception)
        assertTrue(copperResult.isOvulationConfirmed)
        assertEquals("copperIud", copperResult.pbacHeavyBleedContext)
    }

    @Test
    fun `analyze V12 - manual notPeriod override and only-data fallback coexist`() {
        DateCore.setToday("2026-06-17")
        val days = mutableMapOf<String, DayEntry>()
        for (i in 0 until 3) {
            days[addISO("2026-06-01", i)] = DayEntry(flow = "medium", notPeriod = true)
        }

        val r = CycleEngine.analyze(days, "track", null)
        assertEquals(1, r.bleedEpisodes.size)
        val ep = r.bleedEpisodes.first()
        assertEquals("2026-06-01", ep.start)
        assertEquals("2026-06-03", ep.end)
        assertEquals(3, ep.len)
        assertEquals("period", ep.classification)
        assertEquals("only-data", ep.reason)
        assertTrue(ep.manual)
        assertNull(ep.pbacTotal)
        assertFalse(ep.pbacPossibleMenorrhagia)
        assertNull(ep.walidd)
    }

    @Test
    fun `analyze V13 - possiblePregnancy is true at 35 days post-shift while phase is pms`() {
        DateCore.setToday("2026-05-20")
        val days = mutableMapOf<String, DayEntry>()
        for (i in 0 until 5) days[addISO("2026-04-01", i)] = DayEntry(flow = if (i < 2) "medium" else "light")
        for (i in 0 until 25) {
            val iso = addISO("2026-04-01", i)
            val temp = round2(if (i < 14) 36.3 + (i % 2) * 0.05 else 36.78 + (i % 2) * 0.05)
            val cur = days[iso] ?: DayEntry()
            days[iso] = cur.copy(bbt = temp)
        }

        val r = CycleEngine.analyze(days, "track", null)
        assertTrue(r.possiblePregnancy)
        assertEquals(35, r.daysSinceShift)
        assertEquals("pms", r.phase)
        assertEquals(0, r.ovulatoryCycles)
        assertEquals(0, r.lutealSamples)
    }

    @Test
    fun `analyze V14 to V18 - LH surge tightening and false-wave gate`() {
        DateCore.setToday("2026-06-18")
        val starts = listOf("2026-03-09", "2026-04-06", "2026-05-04", "2026-06-01")
        val base = CycleEngine.analyze(pwStarts(starts), "track", null)
        assertNull(base.pendingTightenedBy)
        assertEquals("2026-06-18", base.predictionEarliest)

        // V14: multi-day LH surge raises predictionEarliest to 2026-06-25
        val daysV14 = pwStarts(starts)
        listOf("2026-06-11", "2026-06-12", "2026-06-13", "2026-06-14").forEach { d ->
            daysV14[d] = DayEntry(lh = "positive")
        }
        daysV14["2026-06-15"] = DayEntry(lh = "peak")
        val r14 = CycleEngine.analyze(daysV14, "track", null)
        assertEquals("lh-surge", r14.pendingTightenedBy)
        assertEquals("2026-06-25", r14.predictionEarliest)
        assertEquals("2026-06-29", r14.predictionLatest)
        assertEquals(60, r14.confidence)

        // V15: peak mucus within +-2d corroborates (lh-surge+mucus) without changing date math
        val daysV15 = pwStarts(starts)
        listOf("2026-06-11", "2026-06-12", "2026-06-13").forEach { d ->
            daysV15[d] = DayEntry(lh = "positive")
        }
        daysV15["2026-06-14"] = DayEntry(lh = "positive", mucus = "eggwhite")
        daysV15["2026-06-15"] = DayEntry(lh = "peak")
        val r15 = CycleEngine.analyze(daysV15, "track", null)
        assertEquals("lh-surge+mucus", r15.pendingTightenedBy)
        assertEquals(r14.predictionEarliest, r15.predictionEarliest)

        // V16: confidence bump is +8 (45 -> 53) when base is low
        val shortStarts = listOf("2026-05-04", "2026-06-01")
        val daysV16 = pwStarts(shortStarts)
        daysV16["2026-06-17"] = DayEntry(lh = "peak")
        val r16 = CycleEngine.analyze(daysV16, "track", null)
        assertEquals("lh-surge", r16.pendingTightenedBy)
        assertEquals(53, r16.confidence)

        // V17: separate earlier false surge keeps the gate closed
        val daysV17 = pwStarts(starts)
        daysV17["2026-06-08"] = DayEntry(lh = "positive")
        daysV17["2026-06-17"] = DayEntry(lh = "peak")
        val r17 = CycleEngine.analyze(daysV17, "track", null)
        assertNull(r17.pendingTightenedBy)
        assertEquals(base.predictionEarliest, r17.predictionEarliest)
    }

    @Test
    fun `analyze V19 and V20 - IQR outlier ceiling narrowing vs non-outlier preservation`() {
        DateCore.setToday("2026-06-20")
        val daysV19 = pwStarts(listOf("2026-01-01", "2026-02-10", "2026-03-10", "2026-04-07", "2026-05-05", "2026-06-02"))
        val r19 = CycleEngine.analyze(daysV19, "track", null)
        assertFalse(r19.isHighlyIrregular)
        assertEquals("2026-07-04", r19.predictionLatest)

        // V20c: non-outlier 30-day cycle preserved
        DateCore.setToday("2026-06-25")
        val daysV20c = pwStarts(listOf("2026-02-10", "2026-03-10", "2026-04-07", "2026-05-06", "2026-06-05"))
        val r20c = CycleEngine.analyze(daysV20c, "track", null)
        assertEquals("2026-07-05", r20c.predictionLatest)
    }

    @Test
    fun `analyze V22 to V25 and V51 - ovulation_pain exclusion and hotFlashNote routing`() {
        DateCore.setToday("2025-04-12")
        val pHf = listOf("2025-01-01", "2025-01-29", "2025-02-26", "2025-03-26")

        // V22: ovulation_pain excluded from symptomPatterns
        val d22 = pwStarts(pHf)
        listOf("2025-01-13", "2025-01-15", "2025-02-10", "2025-02-12").forEach { logSym(d22, it, "ovulation_pain") }
        val r22 = CycleEngine.analyze(d22, "track", null)
        assertFalse(r22.symptomPatterns.any { it.id == "ovulation_pain" })
        assertNull(r22.hotFlashNote)

        // V23: hot_flash premenstrually with 0 baseline observations -> insufficient, no note
        val d23 = pwStarts(pHf)
        listOf("2025-01-01", "2025-01-29", "2025-02-26").forEach { s ->
            logSym(d23, addISO(s, -3), "hot_flash")
            logSym(d23, addISO(s, -2), "hot_flash")
        }
        val r23 = CycleEngine.analyze(d23, "track", null)
        val p23 = r23.symptomPatterns.find { it.id == "hot_flash" }
        assertNotNull(p23)
        assertEquals("insufficient", p23!!.pattern)
        assertEquals(0, p23.baseObserved)
        assertNull(r23.hotFlashNote)

        // V24 & V51: hot_flash logged mid-cycle across 2 cycles -> 'general' or 'perimenopause'
        val d24 = pwStarts(pHf)
        listOf("2025-01-13", "2025-01-15", "2025-02-10", "2025-02-12").forEach { logSym(d24, it, "hot_flash") }
        val r24 = CycleEngine.analyze(d24, "track", null, perimenopauseFlag = false)
        assertEquals("general", r24.hotFlashNote)
        val r51 = CycleEngine.analyze(d24, "track", null, perimenopauseFlag = true)
        assertEquals("perimenopause", r51.hotFlashNote)
    }

    @Test
    fun `analyze V26 to V29 - ovulationPatternNote detection and suppression`() {
        DateCore.setToday("2026-06-10")
        val flat = anovBuild { 36.40 }
        assertEquals("possible-anovulatory-pattern", CycleEngine.analyze(flat, "track", null).ovulationPatternNote)

        val shifted = anovBuild { i -> if (i < 14) 36.30 + (i % 2) * 0.03 else 36.75 + (i % 2) * 0.03 }
        assertNull(CycleEngine.analyze(shifted, "track", null).ovulationPatternNote)

        val noBbt = anovBuild { null }
        assertNull(CycleEngine.analyze(noBbt, "track", null).ovulationPatternNote)

        // V29: suppressed when cycleStage == 'new'
        assertNull(CycleEngine.analyze(flat, "track", "new").ovulationPatternNote)
    }

    @Test
    fun `analyze V30 - ovulation spotting at cycle-day 14 is classified as spotting with ovulation-anchored reason`() {
        DateCore.setToday("2026-06-17")
        val days = mutableMapOf<String, DayEntry>()
        for (i in 0 until 5) days[addISO("2026-04-01", i)] = DayEntry(flow = if (i < 3) "medium" else "light")
        for (i in 0 until 5) days[addISO("2026-04-29", i)] = DayEntry(flow = if (i < 3) "medium" else "light")
        days["2026-05-12"] = DayEntry(flow = "light")
        for (i in 0 until 20) {
            val iso = addISO("2026-04-29", i)
            val temp = round2(if (i < 13) 36.3 + (i % 2) * 0.05 else 36.75 + (i % 2) * 0.05)
            val cur = days[iso] ?: DayEntry()
            days[iso] = cur.copy(bbt = temp)
        }

        val r = CycleEngine.analyze(days, "track", null)
        assertEquals(2, r.periodsCount)
        assertEquals(listOf("2026-04-01", "2026-04-29"), r.starts)
        val spotEp = r.bleedEpisodes.find { it.start == "2026-05-12" }
        assertNotNull(spotEp)
        assertEquals("spotting", spotEp!!.classification)
        assertEquals("ovulation-anchored", spotEp.reason)
    }

    @Test
    fun `PBAC Higham scoring and menorrhagia threshold at 100`() {
        val pbac = PbacEntry(
            pads = PbacCounts(light = 2, moderate = 4, soaked = 3), // 2*1 + 4*5 + 3*20 = 82
            tampons = PbacCounts(soaked = 1),                       // 1*10 = 10
            clots = PbacClots(large = 1),                           // 1*5 = 5
            flooding = 1                                            // 1*5 = 5 -> total 102
        )
        assertEquals(102, CycleEngine.pbacDayScore(pbac))
    }

    // =========================================================================
    // 4. Coercion Threat Model & Decoy Security Tests
    // =========================================================================

    @Test
    fun `CoercionSafeStore - the fast log setup footer retires after her first fast log entry`() {
        // FastLog.jsx setupNeeded = needsProfileSetup(profile) && !seenTours.fastLogSetup (2026-11-26).
        assertTrue(CoercionSafeStore.fastLogSetupFooterShows(null, emptySet()))
        assertTrue(CoercionSafeStore.fastLogSetupFooterShows(null, setOf("calendar")))
        assertFalse(CoercionSafeStore.fastLogSetupFooterShows(null, setOf(CoercionSafeStore.FAST_LOG_SETUP_SEEN)))
        assertFalse(CoercionSafeStore.fastLogSetupFooterShows(CoercionSafeStore.DECOY_PROFILE, emptySet()))
        assertEquals("fastLogSetup", CoercionSafeStore.FAST_LOG_SETUP_SEEN)
    }

    @Test
    fun `CoercionSafeStore - needsProfileSetup is false for DECOY_PROFILE and preserveDecoyHiddenNested keeps hidden fields`() {
        // AGENTS.md: DECOY_PROFILE has completedAt = null, yet needsProfileSetup MUST return false
        assertNull(CoercionSafeStore.DECOY_PROFILE.completedAt)
        assertFalse(CoercionSafeStore.needsProfileSetup(CoercionSafeStore.DECOY_PROFILE))
        assertTrue(CoercionSafeStore.needsProfileSetup(null))

        val rawEntry = DayEntry(
            flow = "medium",
            sex = SexEntry(happened = true, protection = "unprotected"),
            notes = "Private clinical note",
            drsp = mapOf(1 to 4, 4 to 5),
            symptoms = listOf("cramps", "libido_high", "vaginal_itching"),
            pain = PainEntry(severity = 2, location = "pelvic", note = "Private pain note")
        )

        val stripped = CoercionSafeStore.applyDecoyStripToDay(rawEntry)
        assertNull(stripped.sex)
        assertNull(stripped.notes)
        assertTrue(stripped.drsp.isEmpty())
        assertEquals(listOf("cramps"), stripped.symptoms)
        assertNull(stripped.pain?.note)

        // Editing flow in decoy mode must NOT erase the hidden fields on save
        val editedInDecoy = stripped.copy(flow = "heavy")
        val saved = CoercionSafeStore.preserveDecoyHiddenNested(rawEntry, editedInDecoy, isDecoy = true)
        assertEquals("heavy", saved.flow)
        assertEquals(rawEntry.sex, saved.sex)
        assertEquals("Private clinical note", saved.notes)
        assertEquals(mapOf(1 to 4, 4 to 5), saved.drsp)
        assertTrue(saved.symptoms.containsAll(listOf("cramps", "libido_high", "vaginal_itching")))
        assertEquals("Private pain note", saved.pain?.note)

        // Parity checker self-verification
        val parity = HeadlessJsEngineBridge.compareCoreClinicalOutputs(
            CycleEngine.analyze(emptyMap()),
            CycleEngine.analyze(emptyMap())
        )
        assertTrue(parity.matches)
    }
}
