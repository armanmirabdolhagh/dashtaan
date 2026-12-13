package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.security.PwaBackupCodec
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.decodeFromJsonElement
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
 * Every `analyze()` output field against the REAL PWA engine, for patients who log everything.
 * `test/fixtures/native-parity/analyze-rich-golden.json` is written by
 * `node scripts/native-parity-rich-golden.mjs`. Days are in sanitized backup shape and are read with
 * this app's own port of the PWA sanitizer ([PwaBackupCodec.sanitizeDays]).
 */
class CycleEngineRichGoldenTest {
    private val json = Json { ignoreUnknownKeys = true; encodeDefaults = true; explicitNulls = true }

    private fun golden(): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/analyze-rich-golden.json", "../test/fixtures/native-parity/analyze-rich-golden.json")
            .map(::File).firstOrNull { it.exists() } ?: error("run `node scripts/native-parity-rich-golden.mjs`")
        return Json.parseToJsonElement(f.readText()).jsonObject
    }

    /** Sorted keys, integral numbers without a fraction; a null value equals an absent key. */
    private fun canon(e: JsonElement?): String = when (e) {
        null, JsonNull -> "null"
        is JsonArray -> e.joinToString(",", "[", "]") { canon(it) }
        is JsonObject -> e.entries.filter { it.value != JsonNull }.sortedBy { it.key }
            .joinToString(",", "{", "}") { "\"${it.key}\":" + canon(it.value) }
        is JsonPrimitive -> when {
            e.isString -> "\"${e.content}\""
            e.booleanOrNull != null -> e.content
            else -> e.doubleOrNull!!.let { if (it == Math.floor(it) && Math.abs(it) < 1e15) it.toLong().toString() else it.toString() }
        }
    }

    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }

    @Test
    fun `every analyze field matches src engine js on every rich golden case`() {
        val root = golden()
        val prev = DateCore._getRawToday()
        DateCore.setToday(root["today"]!!.jsonPrimitive.content)
        val perField = sortedMapOf<String, Int>()
        val examples = mutableListOf<String>()
        try {
            for (c in root["cases"]!!.jsonArray) {
                val case = c.jsonObject
                val input = case["input"]!!.jsonObject
                val a = CycleEngine.analyze(
                    CycleEngine.AnalyzeRequest(
                        days = PwaBackupCodec.sanitizeDays(case["days"]),
                        trackingGoal = (input["trackingGoal"] as? JsonPrimitive)?.content ?: "track",
                        cycleStage = decode<String>(input, "cycleStage"),
                        perimenopauseFlag = decode<Boolean>(input, "perimenopauseFlag") ?: false,
                        postpartum = decode<CycleEngine.PostpartumState>(input, "postpartum"),
                        pregnantSince = decode<String>(input, "pregnantSince"),
                        contraceptionState = decode<CycleEngine.ContraceptionState>(input, "contraceptionState"),
                        contraceptionEvents = decode<CycleEngine.ContraceptionEvents>(input, "contraceptionEvents") ?: CycleEngine.ContraceptionEvents(),
                        menarcheApprox = decode<String>(input, "menarcheApprox"),
                        pregnancyHistory = decode<List<CycleEngine.PregnancyEpisode>>(input, "pregnancyHistory") ?: emptyList(),
                        intents = decode<List<String>>(input, "intents"),
                    )
                )
                val actual = json.encodeToJsonElement(CycleEngine.AnalyzeResult.serializer(), a).jsonObject
                for ((key, want) in case["expected"]!!.jsonObject) {
                    val w = canon(want); val g = canon(actual[key])
                    if (w != g) {
                        perField[key] = (perField[key] ?: 0) + 1
                        if (examples.size < 25) examples += "seed ${case["seed"]} (${case["situation"]}) $key:\n  js=${w.take(600)}\n  kotlin=${g.take(600)}"
                    }
                }
            }
        } finally {
            DateCore.setToday(prev)
        }
        assertTrue("Kotlin drifted from src/engine.js. Mismatches per field: $perField\n" + examples.joinToString("\n"), perField.isEmpty())
    }
}
