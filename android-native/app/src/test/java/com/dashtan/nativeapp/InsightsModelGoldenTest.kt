package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.InsightsModel
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/**
 * Every string the PWA's rendered <Insights> shows for the 120 rich-golden patients
 * (test/fixtures/native-parity/insights-golden.json, scripts/native-parity-insights-golden.mjs),
 * rebuilt by InsightsModel from the same days and analyze() inputs. Swift twin:
 * InsightsModelGoldenTests.swift.
 */
class InsightsModelGoldenTest {
    private val json = Json { ignoreUnknownKeys = true }

    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }

    private inline fun <reified T> decode(input: JsonObject, key: String): T? =
        input[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }

    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun strs(e: JsonElement?): List<String> = (e as? JsonArray)?.map { str(it)!! }.orEmpty()
    private fun pairs(e: JsonElement?): List<Pair<String, String>> = (e as? JsonArray)?.map { p -> strs(p).let { it[0] to it[1] } }.orEmpty()

    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    @Test fun everyPageMatchesTheRenderedPwa() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("insights-golden.json")
        val today = str(golden["today"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val case = bySeed[seed]!!.jsonObject
                val input = case["input"]!!.jsonObject
                val days = PwaBackupCodec.sanitizeDays(case["days"])
                val trackingGoal = str(input["trackingGoal"]) ?: "track"
                val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
                    days = days, trackingGoal = trackingGoal,
                    cycleStage = decode<String>(input, "cycleStage"),
                    perimenopauseFlag = decode<Boolean>(input, "perimenopauseFlag") ?: false,
                    postpartum = decode<CycleEngine.PostpartumState>(input, "postpartum"),
                    pregnantSince = decode<String>(input, "pregnantSince"),
                    contraceptionState = decode<CycleEngine.ContraceptionState>(input, "contraceptionState"),
                    contraceptionEvents = decode<CycleEngine.ContraceptionEvents>(input, "contraceptionEvents") ?: CycleEngine.ContraceptionEvents(),
                    menarcheApprox = decode<String>(input, "menarcheApprox"),
                    pregnancyHistory = decode<List<CycleEngine.PregnancyEpisode>>(input, "pregnancyHistory") ?: emptyList(),
                    intents = decode<List<String>>(input, "intents"),
                ))
                val p = gc["profile"]!!.jsonObject
                val profile = CoercionSafeStore.UserProfile(lifeStage = str(p["lifeStage"])!!, intents = strs(p["intents"]), conceiveSince = str(p["conceiveSince"]))
                val want = gc["page"]!!.jsonObject
                fun check(what: String, w: Any?, got: Any?) { if (w != got && failures.size < 40) failures += "seed $seed $what:\n  js=$w\n  kt=$got" }

                val empty = InsightsModel.empty(a)
                val e = want["empty"]?.jsonObject
                if (e != null) {
                    check("empty", Triple(str(e["title"]), strs(e["body"]), strs(e["buttons"])), empty?.let { Triple(it.title, listOf(it.body), listOf(it.button)) })
                    continue
                }
                check("hasPage", null, empty)
                val page = InsightsModel.build(InsightsModel.Request(a, days, today, profile, trackingGoal, "jalali", listOf("games"), emptyMap(),
                    mrsAssessments = com.dashtan.nativeapp.ui.model.MrsArchive.sanitize(gc["mrsAssessments"])))
                check("title", str(want["title"]), page.title)
                check("chips", pairs(want["chips"]), page.chips)
                check("phaseChip", str(want["phaseChip"]), page.phaseChip)
                check("confidence", str(want["confidence"]), page.confidence)
                check("legend", strs(want["legend"]), page.legend)
                check("summaryTitle", str(want["summaryTitle"]), page.summaryTitle)
                check("tiles", pairs(want["tiles"]), page.tiles)
                check("fullAnalysis", str(want["fullAnalysis"]), page.fullAnalysis)
                val wantNotes = want["notes"]!!.jsonArray.map { it.jsonObject }
                check("note titles", wantNotes.map { str(it["title"]) }, page.notes.map { it.title })
                wantNotes.zip(page.notes).forEach { (wn, n) ->
                    check("note ${n.title} lines", strs(wn["lines"]), n.lines)
                    check("note ${n.title} items", strs(wn["items"]), n.items)
                    check("note ${n.title} buttons", strs(wn["buttons"]), n.buttons.map { it.label })
                }
                val h = want["history"]!!.jsonObject
                check("history title", str(h["title"]), page.historyTitle)
                check("history rows", h["rows"]!!.jsonArray.map { r -> str(r.jsonObject["title"]) to strs(r.jsonObject["stats"]) },
                    page.history.map { it.title to it.stats.map { s -> s.text } })
                check("history buttons", strs(h["buttons"]), listOfNotNull(page.historyToggle))
                check("disclaimer", str(want["disclaimer"]), page.disclaimer)
            }
        } finally { DateCore.setToday(prev) }
        assertTrue("${failures.size} mismatches\n" + failures.joinToString("\n"), failures.isEmpty())
    }
}
