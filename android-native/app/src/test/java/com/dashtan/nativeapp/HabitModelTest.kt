package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.HabitModel
import com.dashtan.nativeapp.ui.model.Passthrough
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * The Calendar's «پیشنهادهای امروز» against habits-golden.json (scripts/native-parity-habits-golden.mjs:
 * digital-twin.js getTodayActions for every rich patient, a twin state each, two hours), plus the card's
 * write rule. Swift twin: HabitModelTests.swift.
 */
class HabitModelTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }
    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private val catalog = Catalog.parse(File("src/main/assets/catalogs.json").readText())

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

    @Test fun todaysSuggestionsMatchThePwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("habits-golden.json")
        val today = str(golden["today"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val (a, days) = analyze(bySeed[seed]!!.jsonObject)
                val pass = Passthrough.with(null, "twin", gc["twin"]!!)
                for ((hour, want) in gc["actions"]!!.jsonObject) {
                    val got = HabitModel.todayActions(HabitModel.Request(a, days, today, hour.toInt(), pass, catalog)).map { it.id }
                    val w = want.jsonArray.map { it.jsonPrimitive.content }
                    if (got != w && failures.size < 30) failures += "seed $seed hour $hour: js=$w kt=$got"
                }
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }

    @Test fun aTickRecordsEveryActionShownAndKeepsTheOtherTwinFields() {
        val start = """{"twin":{"graceModeActive":true,"clinicalLabs":{"amh":2},"actionHistory":[{"date":"2026-10-20","actions":[{"id":"x","completed":true,"hour":7}]}]},"tests":[]}"""
        val t = HabitModel.Toggle("b", listOf("a", "b", "c"), "2026-10-25", 21)
        val once = HabitModel.withToggled(start, t)
        val twin = HabitModel.twin(once)
        // Rest mode retired 2026-11-19 (2c3259b): a stored true now reads as off.
        assertFalse(twin.graceModeActive)
        assertNotNull((Passthrough.get(once, "twin") as JsonObject)["clinicalLabs"])
        assertNotNull(Passthrough.get(once, "tests"))
        val todayEntry = twin.actionHistory.last()
        assertEquals("2026-10-25", todayEntry.date)
        assertEquals(listOf("a", "b", "c"), todayEntry.actions.map { it.id })
        assertEquals(listOf(false, true, false), todayEntry.actions.map { it.completed })
        assertEquals(listOf(null, 21, null), todayEntry.actions.map { it.hour })
        val twice = HabitModel.twin(HabitModel.withToggled(once, t))
        assertEquals(2, twice.actionHistory.size)
        assertTrue(twice.actionHistory.last().actions.none { it.completed })
    }
}
