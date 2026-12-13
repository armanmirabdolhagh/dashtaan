package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.CalendarMonth
import com.dashtan.nativeapp.ui.model.YearReportModel
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.intOrNull
import kotlinx.serialization.json.JsonArray
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * «گزارش‌های سالانه» against yearbrief-golden.json (scripts/native-parity-yearbrief-golden.mjs:
 * generateYearMedicalBrief and Insights.jsx's year rule, in all three calendars). Swift twin: YearReportModelTests.swift.
 */
class YearReportModelTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }
    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content

    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
        CalendarMonth.install(File("src/main/assets/calendar.json").readText())
    }

    private fun analyze(case: JsonObject): Pair<CycleEngine.AnalyzeResult, Map<String, CycleEngine.DayEntry>> {
        val input = case["input"]!!.jsonObject
        val days = PwaBackupCodec.sanitizeDays(case["days"])
        return CycleEngine.analyze(CycleEngine.AnalyzeRequest(
            days = days, trackingGoal = str(input["trackingGoal"]) ?: "track",
            cycleStage = decode<String>(input, "cycleStage"),
            perimenopauseFlag = decode<Boolean>(input, "perimenopauseFlag") ?: false,
            postpartum = decode<CycleEngine.PostpartumState>(input, "postpartum"),
            pregnantSince = decode<String>(input, "pregnantSince"),
            contraceptionState = decode<CycleEngine.ContraceptionState>(input, "contraceptionState"),
            contraceptionEvents = decode<CycleEngine.ContraceptionEvents>(input, "contraceptionEvents") ?: CycleEngine.ContraceptionEvents(),
            menarcheApprox = decode<String>(input, "menarcheApprox"),
            pregnancyHistory = decode<List<CycleEngine.PregnancyEpisode>>(input, "pregnancyHistory") ?: emptyList(),
            intents = decode<List<String>>(input, "intents"),
        )) to days
    }

    @Test fun theYearsEachCardsSummaryAndItsBriefMatchThePwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("yearbrief-golden.json")
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(str(golden["today"])!!)
        val failures = mutableListOf<String>()
        fun fail(s: String) { if (failures.size < 30) failures += s }
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val (a, days) = analyze(bySeed[seed]!!.jsonObject)
                for ((cal, yearsEl) in gc["years"]!!.jsonObject) {
                    val want = yearsEl.jsonArray.map { it.jsonObject }
                    val years = YearReportModel.years(a, cal)
                    val wantYears = want.map { it["year"]!!.jsonPrimitive.intOrNull }
                    if (years != wantYears) { fail("seed $seed $cal years: js=$wantYears kt=$years"); continue }
                    for (w in want) {
                        val year = w["year"]!!.jsonPrimitive.intOrNull!!
                        val got = YearReportModel.brief(YearReportModel.Request(a, days, year, cal))
                        val wantSummary = str(w["summary"])
                        if (got?.summary != wantSummary) { fail("seed $seed $cal $year summary:\n  js=$wantSummary\n  kt=${got?.summary}"); continue }
                        if (got == null) continue
                        val wf = (w["facts"] as? JsonArray).orEmpty().map { f -> f.jsonArray.joinToString(" = ") { it.jsonPrimitive.content } }
                        val gf = got.brief.facts.map { "${it.first} = ${it.second}" }
                        if (wf != gf) fail("seed $seed $cal $year facts: js=$wf kt=$gf")
                        val wq = (w["questions"] as? JsonArray).orEmpty().map { q -> q.jsonArray.let { "${str(it[0])} | ${str(it[1])}" } }
                        val gq = got.brief.questions.map { "${it.first} | ${it.second}" }
                        if (wq != gq) fail("seed $seed $cal $year questions:\n  js=$wq\n  kt=$gq")
                    }
                }
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }

    @Test fun deletingAYearTombstonesEveryDateAskedAndWritesNothingWhenNothingWasThere() {
        val state = com.dashtan.nativeapp.security.CoercionSafeStore.VaultState(days = mapOf(
            "2026-03-01" to CycleEngine.DayEntry(flow = "medium"), "2026-03-02" to CycleEngine.DayEntry(flow = "light"), "2025-12-30" to CycleEngine.DayEntry(flow = "light")))
        val (next, removed) = YearReportModel.withDaysDeleted(state, listOf("2026-03-01", "2026-03-02", "2026-03-09"), 42L)
        org.junit.Assert.assertEquals(2, removed)
        org.junit.Assert.assertEquals(listOf("2025-12-30"), next.days.keys.toList())
        org.junit.Assert.assertEquals(mapOf("2026-03-01" to 42L, "2026-03-02" to 42L, "2026-03-09" to 42L), next.deleted)
        val (same, none) = YearReportModel.withDaysDeleted(state, listOf("2027-01-01"), 42L)
        org.junit.Assert.assertEquals(0, none)
        org.junit.Assert.assertTrue(same.deleted.isEmpty())
    }
}
