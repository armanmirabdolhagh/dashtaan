package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.security.CoercionSafeStore
import com.dashtan.nativeapp.security.PwaBackupCodec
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
import kotlinx.serialization.json.longOrNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * Holds the two hand-ported data-safety functions to the PWA (2026-11-14): CycleEngine.mergeDays
 * against src/engine.js mergeDays (merge-import must never destroy what is on the device) and
 * CoercionSafeStore.applyDecoyStrip against src/App.jsx applyDecoyStrip (what the decoy view may show).
 * Every `expected` in test/fixtures/native-parity/merge-decoy-golden.json comes from the real PWA code;
 * regenerate with `node scripts/native-parity-merge-decoy-golden.mjs`.
 */
class MergeDecoyGoldenTest {

    private val golden: JsonObject by lazy {
        val f = listOf("../../test/fixtures/native-parity/merge-decoy-golden.json", "../test/fixtures/native-parity/merge-decoy-golden.json")
            .map(::File).firstOrNull { it.exists() } ?: error("merge-decoy-golden.json not found; run `node scripts/native-parity-merge-decoy-golden.mjs`")
        Json.parseToJsonElement(f.readText()).jsonObject
    }

    /** Comparable form; inside a day an empty array or object is dropped (JS keeps `[]`, the typed port cannot). */
    private fun canon(e: JsonElement?, inDay: Boolean = false): Any? = when (e) {
        null, JsonNull -> null
        is JsonArray -> e.map { canon(it) }
        is JsonObject -> e.entries.mapNotNull { (k, v) ->
            if (inDay && ((v is JsonArray && v.isEmpty()) || (v is JsonObject && v.isEmpty()))) null else k to canon(v, inDay)
        }.toMap()
        is JsonPrimitive -> when {
            e.isString -> e.content
            e.booleanOrNull != null -> e.booleanOrNull
            else -> e.doubleOrNull
        }
    }

    private fun days(o: JsonElement?) = PwaBackupCodec.sanitizeDays(o)
    private fun tombstones(o: JsonElement?): Map<String, Long> =
        (o as? JsonObject)?.mapValues { it.value.jsonPrimitive.longOrNull ?: 0L } ?: emptyMap()
    private fun canonDays(d: Map<String, CycleEngine.DayEntry>) = canon(PwaBackupCodec.daysToJson(d), inDay = true)

    @Test
    fun `every merge vector gives exactly what the PWA's mergeDays gives`() {
        val failures = mutableListOf<String>()
        for (c in golden["merge"]!!.jsonArray) {
            val case = c.jsonObject
            val (mergedDays, mergedDel) = CycleEngine.mergeDays(
                remoteDays = days(case["remoteDays"]), localDays = days(case["localDays"]),
                remoteDel = tombstones(case["remoteDel"]), localDel = tombstones(case["localDel"]),
                preferLocalOnConflict = case["preferLocalOnConflict"]!!.jsonPrimitive.booleanOrNull == true,
            )
            val want = case["expected"]!!.jsonObject
            val name = case["name"]!!.jsonPrimitive.content
            if (canonDays(mergedDays) != canon(want["days"], inDay = true)) failures += "$name days:\n  pwa=${canon(want["days"], true)}\n  kotlin=${canonDays(mergedDays)}"
            if (mergedDel != tombstones(want["deleted"])) failures += "$name deleted:\n  pwa=${tombstones(want["deleted"])}\n  kotlin=$mergedDel"
        }
        assertTrue(failures.take(10).joinToString("\n"), failures.isEmpty())
    }

    @Test
    fun `the decoy strip hides exactly what the PWA's applyDecoyStrip hides`() {
        val failures = mutableListOf<String>()
        for (c in golden["decoy"]!!.jsonArray) {
            val case = c.jsonObject
            val stripped = CoercionSafeStore.applyDecoyStrip(days(case["days"]), case["isDecoy"]!!.jsonPrimitive.booleanOrNull == true)
            val want = canon(case["expected"], inDay = true)
            if (canonDays(stripped) != want) failures += "${case["name"]!!.jsonPrimitive.content}:\n  pwa=$want\n  kotlin=${canonDays(stripped)}"
        }
        assertTrue(failures.joinToString("\n"), failures.isEmpty())
    }
}
