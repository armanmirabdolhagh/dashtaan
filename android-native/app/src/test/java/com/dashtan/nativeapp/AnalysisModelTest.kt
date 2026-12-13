package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.AnalysisModel
import com.dashtan.nativeapp.ui.model.Catalog
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.booleanOrNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * «تحلیل کامل سیکل» against analysis-golden.json (scripts/native-parity-analysis-golden.mjs: the rendered
 * <CycleAnalysis> per rich patient, as ordered blocks of text and spoken labels). Swift twin: AnalysisModelTests.swift.
 */
class AnalysisModelTest {
    private val json = Json { ignoreUnknownKeys = true }
    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }
    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private val catalog = Catalog.parse(File("src/main/assets/catalogs.json").readText())
    private val guide = json.decodeFromString<AnalysisModel.IrregularGuide>(File("src/main/assets/content/irregularGuide.fa.json").readText())

    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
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

    @Test fun everyBlockAndSentenceMatchesThePwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("analysis-golden.json")
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(str(golden["today"])!!)
        val failures = mutableListOf<String>()
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val (a, days) = analyze(bySeed[seed]!!.jsonObject)
                val drsp = gc["drspEnabled"]?.jsonPrimitive?.booleanOrNull ?: false
                val got = AnalysisModel.build(AnalysisModel.Request(a, days, "jalali", drsp, catalog, guide))
                val want = gc["blocks"]!!.jsonArray.map { b -> b.jsonObject.let { o -> str(o["kind"]) + "|" + o["tokens"]!!.jsonArray.joinToString(" ¦ ") { it.jsonPrimitive.content } } }
                val have = got.map { it.kind.id + "|" + it.tokens.joinToString(" ¦ ") }
                for (i in 0 until maxOf(want.size, have.size)) {
                    val w = want.getOrNull(i) ?: "∅"
                    val h = have.getOrNull(i) ?: "∅"
                    if (w != h && failures.size < 30) failures += "seed $seed block $i:\n  js=$w\n  kt=$h"
                }
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }

    /** analysis-extras-golden.json: hand-built patients (days + input inside the case), e.g. one of each symptom-pattern verdict. */
    @Test fun handBuiltPatientsMatchThePwa() {
        val golden = fixture("analysis-extras-golden.json")
        val prev = DateCore._getRawToday()
        DateCore.setToday(str(golden["today"])!!)
        val failures = mutableListOf<String>()
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val (a, days) = analyze(gc)
                val got = AnalysisModel.build(AnalysisModel.Request(a, days, "jalali", false, catalog, guide))
                val want = gc["blocks"]!!.jsonArray.map { b -> b.jsonObject.let { o -> str(o["kind"]) + "|" + o["tokens"]!!.jsonArray.joinToString(" ¦ ") { it.jsonPrimitive.content } } }
                val have = got.map { it.kind.id + "|" + it.tokens.joinToString(" ¦ ") }
                for (i in 0 until maxOf(want.size, have.size)) {
                    val w = want.getOrNull(i) ?: "∅"
                    val h = have.getOrNull(i) ?: "∅"
                    if (w != h) failures += "${str(gc["name"])} block $i:\n  js=$w\n  kt=$h"
                }
                assertTrue("the fixture must reach the mid-cycle group", have.any { it.contains(I18n.t("insights.symptomPattern.midTitle")) })
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }
}
