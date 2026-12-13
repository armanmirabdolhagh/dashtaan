package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.FeedModel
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
 * Every notification-centre card src/feed.js builds for the 120 rich-golden patients at two clocks
 * (test/fixtures/native-parity/feed-golden.json, scripts/native-parity-feed-golden.mjs), rebuilt by
 * FeedModel from the same days and analyze() inputs. Swift twin: FeedModelGoldenTests.swift.
 */
class FeedModelGoldenTest {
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
    }

    @Test fun everyCardMatchesFeedJs() {
        val rich = fixture("analyze-rich-golden.json")
        val golden = fixture("feed-golden.json")
        val today = str(golden["today"])!!
        val bySeed = rich["cases"]!!.jsonArray.associateBy { it.jsonObject["seed"]!!.jsonPrimitive.content }
        val faQuotes = Json.decodeFromString<List<String>>(File("src/main/assets/content/quotes.fa.json").readText())
        val prev = DateCore._getRawToday()
        DateCore.setToday(today)
        val failures = mutableListOf<String>()
        var cards = 0
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val gc = g.jsonObject
                val seed = gc["seed"]!!.jsonPrimitive.content
                val case = bySeed[seed]!!.jsonObject
                val input = case["input"]!!.jsonObject
                val days = PwaBackupCodec.sanitizeDays(case["days"])
                val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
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
                ))
                val hour = gc["hour"]!!.jsonPrimitive.content.toInt()
                val got = FeedModel.cardsForToday(FeedModel.Request(
                    a = a, days = days, today = today, visitDue = gc["visitDue"]!!.jsonPrimitive.content.toBoolean(), calSystem = "jalali",
                    lastExportMillis = str(gc["lastExportMillis"])?.toDouble()?.toLong(), nowMillis = gc["nowMs"]!!.jsonPrimitive.content.toDouble().toLong(),
                    localHour = hour, localDayOfMonth = today.substring(8, 10).toInt(),
                    dailyQuote = gc["dailyQuote"]?.jsonPrimitive?.content?.toBoolean() == true, quotes = faQuotes,
                ))
                val want = gc["items"]!!.jsonArray.map { it.jsonObject }
                cards += want.size
                fun check(what: String, w: Any?, g2: Any?) { if (w != g2 && failures.size < 40) failures += "seed $seed @$hour $what:\n  js=$w\n  kt=$g2" }
                check("ids", want.map { str(it["id"]) }, got.map { it.id })
                want.zip(got).forEach { (w, c) ->
                    for ((k, v) in listOf("tone" to c.tone, "icon" to c.icon, "title" to c.title, "text" to c.text, "action" to c.action, "actionLabel" to c.actionLabel)) {
                        check("${c.id}.$k", str(w[k]), v)
                    }
                }
            }
        } finally { DateCore.setToday(prev) }
        assertTrue("only $cards cards", cards > 500)
        assertTrue("${failures.size} mismatches\n" + failures.joinToString("\n"), failures.isEmpty())
    }
}
