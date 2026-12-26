package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.DrspAndMrsEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.FeedModel
import kotlinx.serialization.json.Json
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
 * A bleed after a year or more without one, against longgap-golden.json (scripts/native-parity-longgap-golden.mjs):
 * the note, the dates and phase it holds back, and the card. Swift twin: LongGapGoldenTests.swift.
 */
class LongGapGoldenTest {
    private val json = Json { ignoreUnknownKeys = true }

    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }

    private inline fun <reified T> decode(o: JsonObject, key: String): T? =
        o[key]?.takeIf { it != JsonNull }?.let { json.decodeFromJsonElement<T>(it) }

    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content

    @Before fun bundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
        I18n.setLocale("fa")
    }

    private fun analyze(case: JsonObject, days: Map<String, CycleEngine.DayEntry>): CycleEngine.AnalyzeResult {
        val input = case["input"]!!.jsonObject
        return CycleEngine.analyze(CycleEngine.AnalyzeRequest(
            days = days,
            trackingGoal = decode<String>(input, "trackingGoal") ?: "track",
            cycleStage = decode<String>(input, "cycleStage"),
            perimenopauseFlag = decode<Boolean>(input, "perimenopauseFlag") ?: false,
            postpartum = decode<CycleEngine.PostpartumState>(input, "postpartum"),
            pregnantSince = decode<String>(input, "pregnantSince"),
            contraceptionState = decode<CycleEngine.ContraceptionState>(input, "contraceptionState"),
            menarcheApprox = decode<String>(input, "menarcheApprox"),
            pregnancyHistory = decode<List<CycleEngine.PregnancyEpisode>>(input, "pregnancyHistory"),
        ))
    }

    @Test fun everyCaseMatchesThePwa() {
        val prev = DateCore._getRawToday()
        val failures = mutableListOf<String>()
        try {
            for (element in fixture("longgap-golden.json")["cases"]!!.jsonArray) {
                val case = element.jsonObject
                val today = str(case["today"])!!
                DateCore.setToday(today)
                val days = PwaBackupCodec.sanitizeDays(case["days"])
                val a = analyze(case, days)
                val windows = ForecastAndProfile.forecastWindows(a)
                val cards = FeedModel.cardsForToday(FeedModel.Request(
                    a = a, days = days, today = today, visitDue = false, calSystem = "jalali", lastExportMillis = null,
                    nowMillis = 0, localHour = 9, localDayOfMonth = today.takeLast(2).toInt()))
                val card = cards.firstOrNull { it.id == "bleedAfterLongGap" }
                val wantCard = case["card"] as? JsonObject
                fun check(what: String, want: Any?, got: Any?) {
                    if (want != got) failures += "${str(case["name"])} $what: js=$want kt=$got"
                }
                check("note", decode<DrspAndMrsEngine.BleedAfterLongGap>(case, "note"), a.bleedAfterLongGap)
                check("periodDateApplies", decode<Boolean>(case, "periodDateApplies"), ForecastAndProfile.periodDateApplies(a))
                check("claimablePhase", str(case["claimablePhase"]), ForecastAndProfile.claimablePhase(a))
                check("pmsClaimApplies", decode<Boolean>(case, "pmsClaimApplies"), ForecastAndProfile.pmsClaimApplies(a))
                check("has a headline", str(case["headline"]) != null, ForecastAndProfile.nextPeriodHeadline(a, today).key != null)
                check("predicted period days", decode<Int>(case, "predictedPeriodDays"), windows.predictedPeriod.size)
                check("PMS days", decode<Int>(case, "pmsDays"), windows.pms.size)
                check("fertile days", decode<Int>(case, "fertileDays"), windows.fertile.size)
                check("fertile window", decode<Boolean>(case, "hasFertileWindow"), ForecastAndProfile.calendarFertileWindow(a) != null)
                check("card", wantCard?.let { listOf(str(it["tone"]), str(it["title"]), str(it["text"])) }, card?.let { listOf(it.tone, it.title, it.text) })
                check("predicted-date card", case["predictedDateCard"]!!.jsonPrimitive.content.toBoolean(), cards.any { it.id == "predictionPending" })
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }
}
