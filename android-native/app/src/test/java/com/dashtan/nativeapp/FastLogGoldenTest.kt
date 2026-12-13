package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.security.CoercionSafeStore.UserProfile
import com.dashtan.nativeapp.security.PwaBackupCodec
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * The fast log at the top of today's day sheet against fastlog-golden.json
 * (scripts/native-parity-fastlog-golden.mjs: FastLog.jsx's controls, quick symptoms, setup footer and
 * its goal per rich patient). Swift twin: FastLogGoldenTests.swift.
 */
class FastLogGoldenTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }
    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun strings(e: JsonElement?): List<String>? = e?.takeIf { it != JsonNull }?.jsonArray?.map { it.jsonPrimitive.content }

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

    private fun profile(e: JsonElement?): UserProfile? = (e as? JsonObject)?.let {
        UserProfile(lifeStage = str(it["lifeStage"])!!, intents = strings(it["intents"])!!, drspPromptSince = str(it["drspPromptSince"]))
    }

    @Test fun fastLogMatchesThePwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("fastlog-golden.json")
        val today = str(golden["today"])!!
        val defaults = strings(golden["defaultEnabledSymptoms"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val (a, days) = analyze(bySeed[seed]!!.jsonObject)
                val p = profile(gc["profile"])
                val controls = ForecastAndProfile.fastLogControls(ForecastAndProfile.FastLogRequest(
                    profile = p, a = a, entry = days[today],
                    drspEnabled = gc["drspEnabled"]!!.jsonPrimitive.booleanOrNull!!,
                    isDecoy = gc["isDecoy"]!!.jsonPrimitive.booleanOrNull!!, today = today))
                val got = listOf(controls, ForecastAndProfile.topSymptomIds(a, strings(gc["enabledSymptoms"]) ?: defaults),
                    p == null, ForecastAndProfile.symptothermalGoalKey(controls, a.trackingGoal))
                val want = listOf(strings(gc["controls"]), strings(gc["symptoms"]), gc["setupNeeded"]!!.jsonPrimitive.booleanOrNull, str(gc["goalKey"]))
                if (got != want && failures.size < 30) failures += "seed $seed: js=$want kt=$got"
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }
}
