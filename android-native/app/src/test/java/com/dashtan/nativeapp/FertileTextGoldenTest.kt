package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.security.PwaBackupCodec
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Which text the fertile card and the push carry, against fertiletext-golden.json
 * (scripts/native-parity-fertiletext-golden.mjs): forecast.js fertileAlertTextKey for hand-built patients that
 * reach every branch (usual, bleeding-day, irregular calendar-only, its keep-logging form), and the card under
 * the calendar that day (forecast.js phaseCardKey). Swift twin:
 * FertileTextGoldenTests.swift.
 */
class FertileTextGoldenTest {
    private fun fixture(name: String): JsonObject {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return Json.parseToJsonElement(f.readText()).jsonObject
    }

    @Test fun fertileTextKeyMatchesThePwa() {
        val golden = fixture("fertiletext-golden.json")
        val prev = DateCore._getRawToday()
        val failures = mutableListOf<String>()
        try {
            for (g in golden["cases"]!!.jsonArray) {
                val c = g.jsonObject
                val today = c["today"]!!.jsonPrimitive.content
                DateCore.setToday(today)
                val input = c["input"]!!.jsonObject
                val a = CycleEngine.analyze(CycleEngine.AnalyzeRequest(
                    days = PwaBackupCodec.sanitizeDays(c["days"]),
                    trackingGoal = input["trackingGoal"]!!.jsonPrimitive.content,
                    cycleStage = input["cycleStage"]?.jsonPrimitive?.content,
                    contraceptionState = input["contraceptionState"]?.let { Json.decodeFromJsonElement<CycleEngine.ContraceptionState>(it) },
                ))
                val got = ForecastAndProfile.fertileAlertTextKey(a, today)
                val want = c["key"]!!.jsonPrimitive.content
                if (got != want) failures += "${c["name"]!!.jsonPrimitive.content}: js=$want kt=$got"
                val card = ForecastAndProfile.phaseCardKey(a, today)
                val wantCard = c["card"]!!.jsonPrimitive.contentOrNull
                if (card != wantCard) failures += "${c["name"]!!.jsonPrimitive.content}, card: js=$wantCard kt=$card"
            }
        } finally { DateCore.setToday(prev) }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }
}
