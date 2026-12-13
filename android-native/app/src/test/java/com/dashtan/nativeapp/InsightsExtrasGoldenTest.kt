package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.InsightsModel
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * The two Insights additions of 2026-11-24, against the PWA MOUNTED and tapped open
 * (test/fixtures/native-parity/insights-extras-golden.json, scripts/native-parity-insights-extras-golden.mjs):
 * the confidence explanation with «ثبت پریودهای قبلی», and the «؟» phase explanation with her usual
 * premenstrual symptoms under the PMS one (the adolescent gate included, in `extra`).
 */
class InsightsExtrasGoldenTest {
    private val json = Json { ignoreUnknownKeys = true }
    private val catalog = Catalog.parse(File("src/main/assets/catalogs.json").readText())

    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }

    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }

    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun strs(e: JsonElement?): List<String> = (e as? JsonArray)?.map { str(it)!! }.orEmpty()
    private fun norm(s: String?) = s?.replace(Regex("\\s+"), " ")?.trim()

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

    /** Compares one rendered page (null = the "come back later" card) with what the model builds. */
    private fun compare(label: String, want: JsonElement?, a: CycleEngine.AnalyzeResult, days: Map<String, CycleEngine.DayEntry>, today: String, failures: MutableList<String>) {
        fun check(what: String, w: Any?, got: Any?) { if (w != got && failures.size < 40) failures += "$label $what:\n  js=$w\n  kt=$got" }
        val empty = InsightsModel.empty(a)
        if (want == null || want == JsonNull) { check("empty", true, empty != null); return }
        check("hasPage", null, empty)
        val page = InsightsModel.build(InsightsModel.Request(a, days, today, null, "track", "jalali", listOf("games"), emptyMap()))
        val w = want.jsonObject
        val conf = w["confidence"]!!.jsonObject
        check("confidence lines", strs(conf["lines"]).map { norm(it) }, page.confidenceExplainer.map { norm(it) })
        val pp = conf["pastPeriods"]?.takeIf { it != JsonNull }?.jsonObject
        check("pastPeriods", pp?.let { Triple(norm(str(it["hint"])), norm(str(it["action"])), str(it["opens"])) },
            page.confidencePastPeriods?.let { Triple(norm(it.hint), norm(it.action), it.opensTab) })
        val ph = w["phase"]?.takeIf { it != JsonNull }?.jsonObject
        check("phase explanation", norm(ph?.let { str(it["text"]) }), norm(page.phaseExplanation))
        check("usual symptoms", norm(ph?.let { str(it["usual"]) }), norm(InsightsModel.usualSymptomsLine(page, catalog)))
    }

    @Test fun theOpenedCardsMatchTheMountedPwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("insights-extras-golden.json")
        val today = str(golden["today"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        var pastPeriodsSeen = 0
        var usualSeen = 0
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val (a, days) = analyze(bySeed[seed]!!.jsonObject)
                val page = gc["page"]
                if (page is JsonObject) {
                    if (page["confidence"]!!.jsonObject["pastPeriods"] !is JsonNull) pastPeriodsSeen++
                    if ((page["phase"] as? JsonObject)?.get("usual") is JsonPrimitive && page["phase"]!!.jsonObject["usual"] !is JsonNull) usualSeen++
                }
                compare("seed $seed", page, a, days, today, failures)
            }
            for (x in golden["extra"]!!.jsonArray) {
                val xo = x.jsonObject
                val (base, _) = analyze(bySeed[xo["seed"]!!.jsonPrimitive.content]!!.jsonObject)
                val patch = xo["patch"]!!.jsonObject
                val patterns = patch["symptomPatterns"]!!.jsonArray.map { p ->
                    val o = p.jsonObject
                    CycleEngine.SymptomPattern(str(o["id"])!!, str(o["pattern"])!!, o["cycles"]!!.jsonPrimitive.int,
                        o["premMean"]?.jsonPrimitive?.content?.toDouble(), o["baseMean"]?.jsonPrimitive?.content?.toDouble(), 0, 0)
                }
                val a = base.copy(phase = str(patch["phase"]), developmentallyNormal = patch["developmentallyNormal"]!!.jsonPrimitive.content.toBoolean(),
                    symptomPatterns = patterns)
                compare("extra ${str(xo["name"])}", xo["page"], a, emptyMap(), today, failures)
            }
        } finally { DateCore.setToday(prev) }
        assertTrue("${failures.size} mismatches\n" + failures.joinToString("\n"), failures.isEmpty())
        // The fixture must keep exercising both additions, or this suite would pass on nothing.
        assertTrue("past-periods cases: $pastPeriodsSeen", pastPeriodsSeen > 0)
        assertTrue("usual-symptom cases: $usualSeen", usualSeen > 0)
    }

    private val pattern = { id: String, cycles: Int, kind: String -> CycleEngine.SymptomPattern(id, kind, cycles, 0.8, 0.1, 0, 0) }

    @Test fun usualPmsSymptomIdsSharesThePushGate() {
        val ps = listOf(pattern("bloating", 5, "premenstrual"), pattern("headache", 4, "premenstrual"), pattern("acne", 2, "premenstrual"),
            pattern("cramps", 3, "midcycle"), pattern("fatigue", 3, "premenstrual"), pattern("breast_tender", 3, "premenstrual"))
        val rich = fixture("analyze-rich-golden.json")
        val (base, _) = analyze(rich["cases"]!!.jsonArray[0].jsonObject)
        val a = base.copy(symptomPatterns = ps, developmentallyNormal = false)
        assertEquals(listOf("bloating", "headache", "fatigue"), NotificationsAndWidgets.usualPmsSymptomIds(a))
        assertEquals(3, NotificationsAndWidgets.USUAL_PMS_SYMPTOMS_MAX)
        val teen = a.copy(developmentallyNormal = true)
        assertEquals(emptyList<String>(), NotificationsAndWidgets.usualPmsSymptomIds(teen))
        assertEquals(null, NotificationsAndWidgets.personalizedPhaseSymptom(teen))
        assertEquals(emptyList<String>(), NotificationsAndWidgets.usualPmsSymptomIds(null))
    }
}
