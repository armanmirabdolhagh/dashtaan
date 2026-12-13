package com.dashtan.nativeapp

import com.dashtan.nativeapp.engine.CycleEngine.ContraceptionEpoch
import com.dashtan.nativeapp.engine.CycleEngine.ContraceptionState
import com.dashtan.nativeapp.ui.model.ContraceptionDates
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/** ContraceptionDates against the PWA's src/contraceptionDates.js, through the shared case file test/contraception-since.test.js also checks. */
class ContraceptionDatesTest {
    private fun fixture(name: String) =
        listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }.readText()

    private fun str(e: JsonElement?) = if (e == null || e is JsonNull) null else e.jsonPrimitive.content
    private fun epochs(e: JsonElement?) = e!!.jsonArray.map { h ->
        val o = h.jsonObject; ContraceptionEpoch(str(o["method"])!!, str(o["since"])!!, str(o["stoppedAt"])!!)
    }

    @Test fun matchesThePwaOnEveryCase() {
        val cases = Json.parseToJsonElement(fixture("contraception-since-cases.json")).jsonObject["cases"]!!.jsonArray.map { it.jsonObject }
        assertTrue(cases.isNotEmpty())
        for (c in cases) {
            val name = str(c["name"])
            val today = str(c["today"])!!
            val history = epochs(c["history"])
            val cur = (c["contraception"] as? JsonObject)?.let { ContraceptionState(str(it["method"]), str(it["since"]), str(it["stoppedAt"]), history) }
            val b = c["bounds"]!!.jsonObject
            assertEquals("$name bounds", ContraceptionDates.Bounds(str(b["min"]), str(b["max"])!!), ContraceptionDates.bounds(history, today))
            val got = ContraceptionDates.withSince(cur, str(c["iso"])!!, today)
            val want = c["expected"] as? JsonObject
            if (want == null) assertEquals("$name: refused", null, got)
            else {
                assertEquals("$name since", str(want["since"]), got?.since)
                assertEquals("$name history", epochs(want["history"]), got?.history)
            }
        }
    }
}
