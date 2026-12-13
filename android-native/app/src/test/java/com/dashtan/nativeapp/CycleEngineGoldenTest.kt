package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Cross-platform parity against the REAL PWA engine.
 *
 * `scripts/native-parity-golden.mjs` runs `src/engine.js` over seeded synthetic patients and writes
 * `test/fixtures/native-parity/analyze-golden.json`. This test replays every case through
 * `CycleEngine.analyze` and fails on any difference in the compared fields. When the PWA engine
 * changes, regenerate the file; this test then names exactly what the Kotlin port has not caught up on.
 */
class CycleEngineGoldenTest {

    private fun goldenFile(): File {
        val candidates = listOf("../../test/fixtures/native-parity/analyze-golden.json", "../test/fixtures/native-parity/analyze-golden.json")
        return candidates.map(::File).firstOrNull { it.exists() }
            ?: error("analyze-golden.json not found; run `node scripts/native-parity-golden.mjs` from the repo root")
    }

    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content

    private fun toDays(obj: JsonObject): Map<String, CycleEngine.DayEntry> = obj.mapValues { (_, v) ->
        val o = v.jsonObject
        CycleEngine.DayEntry(flow = str(o["flow"]), bbt = (o["bbt"] as? JsonPrimitive)?.doubleOrNull, lh = str(o["lh"]), mucus = str(o["mucus"]))
    }

    private fun toContraception(e: JsonElement?): CycleEngine.ContraceptionState? {
        val o = (e as? JsonObject) ?: return null
        val history = (o["history"] as? JsonArray)?.map {
            val h = it.jsonObject
            CycleEngine.ContraceptionEpoch(method = str(h["method"])!!, since = str(h["since"])!!, stoppedAt = str(h["stoppedAt"])!!)
        } ?: emptyList()
        return CycleEngine.ContraceptionState(method = str(o["method"]), since = str(o["since"]), stoppedAt = str(o["stoppedAt"]), history = history)
    }

    private fun toPostpartum(e: JsonElement?): CycleEngine.PostpartumState? {
        val o = (e as? JsonObject) ?: return null
        return CycleEngine.PostpartumState(since = str(o["since"]), breastfeeding = o["breastfeeding"]?.jsonPrimitive?.booleanOrNull ?: false)
    }

    private fun toPregnancies(e: JsonElement?): List<CycleEngine.PregnancyEpisode> =
        (e as? JsonArray)?.map { CycleEngine.PregnancyEpisode(since = str(it.jsonObject["since"])!!, endedOn = str(it.jsonObject["endedOn"])!!) } ?: emptyList()

    private fun actualFields(a: CycleEngine.AnalyzeResult): Map<String, Any?> = mapOf(
        "hasData" to a.hasData, "cycleLength" to a.cycleLength, "periodLength" to a.periodLength, "starts" to a.starts,
        "nextStart" to a.nextStart, "daysToNext" to a.daysToNext, "cycleDay" to a.cycleDay, "phase" to a.phase,
        "predictionPending" to a.predictionPending, "predictionEarliest" to a.predictionEarliest,
        "predictionLatest" to a.predictionLatest, "fertileStart" to a.fertileStart, "fertileEnd" to a.fertileEnd,
        "confidence" to a.confidence, "regularity" to a.regularity, "isHighlyIrregular" to a.isHighlyIrregular,
        "contraception" to a.contraception, "contraceptionActive" to a.contraceptionActive,
        "predictionsSuspended" to a.predictionsSuspended, "possiblePregnancy" to a.possiblePregnancy,
        "unusuallyLongCycle" to a.unusuallyLongCycle,
    )

    /** JSON value → the Kotlin value shape `actualFields` produces. */
    private fun normalize(e: JsonElement?): Any? = when (e) {
        null, JsonNull -> null
        is JsonArray -> e.map { normalize(it) }
        is JsonPrimitive -> when {
            e.isString -> e.content
            e.booleanOrNull != null -> e.booleanOrNull
            else -> e.doubleOrNull?.let { if (it == Math.floor(it)) it.toInt() else it }
        }
        else -> e.toString()
    }

    @Test
    fun `Kotlin analyze matches src engine js on every golden case`() {
        val root = Json.parseToJsonElement(goldenFile().readText()).jsonObject
        val fields = root["fields"]!!.jsonArray.map { it.jsonPrimitive.content }
        val prevToday = DateCore._getRawToday()
        DateCore.setToday(root["today"]!!.jsonPrimitive.content)
        val failures = mutableListOf<String>()
        val perField = sortedMapOf<String, Int>()
        try {
            for (c in root["cases"]!!.jsonArray) {
                val case = c.jsonObject
                val input = case["input"]!!.jsonObject
                val a = CycleEngine.analyze(
                    CycleEngine.AnalyzeRequest(
                        days = toDays(case["days"]!!.jsonObject),
                        trackingGoal = str(input["trackingGoal"]) ?: "track",
                        postpartum = toPostpartum(input["postpartum"]),
                        pregnantSince = str(input["pregnantSince"]),
                        contraceptionState = toContraception(input["contraceptionState"]),
                        contraceptionEvents = CycleEngine.ContraceptionEvents(),
                        pregnancyHistory = toPregnancies(input["pregnancyHistory"]),
                    )
                )
                val actual = actualFields(a)
                val expected = case["expected"]!!.jsonObject
                for (f in fields) {
                    if (!expected.containsKey(f)) continue // undefined in JS: no claim to compare
                    val e = normalize(expected[f]); val got = actual[f]
                    if (e != got) {
                        perField[f] = (perField[f] ?: 0) + 1
                        if (failures.size < 40) failures += "seed ${case["seed"]} (${str(case["situation"])}) $f: js=$e kotlin=$got"
                    }
                }
            }
        } finally {
            DateCore.setToday(prevToday)
        }
        assertTrue("Kotlin drifted from src/engine.js. Mismatches per field: $perField\n" + failures.joinToString("\n"), failures.isEmpty())
    }
}
