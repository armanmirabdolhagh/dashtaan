package com.dashtan.nativeapp

import com.dashtan.nativeapp.core.Narengi
import com.dashtan.nativeapp.core.NarengiLooks
import com.dashtan.nativeapp.security.PwaBackupCodec
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.int
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * The Calendar mascot's rules (core/Narengi.kt) against narengi-golden.json, written from the real
 * src/narengi.js by scripts/native-parity-narengi-golden.mjs: state, variant and look (with and without
 * decoy), occasion look, every tap step, and the log reaction. Mismatches are collected and reported
 * together, so one run lists everything the port must catch up on.
 */
class NarengiGoldenTest {
    private val golden: JsonObject by lazy {
        val name = "narengi-golden.json"
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        Json.parseToJsonElement(f.readText()).jsonObject
    }
    private fun cases(key: String) = golden.getValue(key).jsonArray.map { it.jsonObject }
    private fun str(e: JsonElement?): String? = (e as? JsonPrimitive)?.takeIf { it !is JsonNull }?.content
    private fun JsonObject.s(key: String) = getValue(key).jsonPrimitive.content
    private fun JsonObject.i(key: String) = getValue(key).jsonPrimitive.int
    private fun JsonObject.b(key: String) = getValue(key).jsonPrimitive.boolean

    private fun assertNone(what: String, misses: List<String>) =
        assertTrue("$what: ${misses.size} mismatches\n" + misses.take(40).joinToString("\n"), misses.isEmpty())

    @Test
    fun `state matches narengiState for every logged day, gap and hour`() {
        val misses = cases("states").mapNotNull { c ->
            val got = Narengi.state(PwaBackupCodec.sanitizeDays(c["days"]), c.s("today"), c.i("hour"))
            if (got == c.s("state")) null else "${c.s("name")}: want ${c.s("state")}, got $got"
        }
        assertNone("narengiState", misses)
    }

    @Test
    fun `variant and look match, and decoy never reaches a decoy-hidden look`() {
        val misses = cases("variants").mapNotNull { c ->
            val state = c.s("state")
            val decoy = c.b("decoy")
            val v = Narengi.variant(state, c.s("dateIso"), decoy)
            val look = Narengi.look(state, v)
            when {
                v != c.i("variant") || look != c.s("look") -> "$state ${c.s("dateIso")} decoy=$decoy: want ${c.i("variant")}/${c.s("look")}, got $v/$look"
                decoy && v >= Narengi.VARIANTS.getValue(state) - (NarengiLooks.decoyHidden[state] ?: 0) -> "$state ${c.s("dateIso")}: decoy-hidden look $look"
                else -> null
            }
        }
        assertNone("narengiVariant", misses)
    }

    @Test
    fun `occasion look matches narengiOccasionLook`() {
        val misses = cases("occasions").mapNotNull { c ->
            val occasion = Narengi.occasion(c.s("dateIso"))
            val look = Narengi.occasionLook(c.s("state"), c.s("dateIso"))
            if (occasion == str(c["occasion"]) && look == str(c["look"])) null
            else "${c.s("dateIso")} ${c.s("state")}: want ${str(c["occasion"])}/${str(c["look"])}, got $occasion/$look"
        }
        assertNone("narengiOccasionLook", misses)
    }

    @Test
    fun `every tap step matches narengiTapStep`() {
        val misses = cases("taps").mapNotNull { c ->
            val step = c.getValue("step").jsonObject
            val want = when (step.s("pose")) {
                "stand" -> Narengi.TapStep.Stand(step.s("reaction"))
                "sit" -> Narengi.TapStep.Sit(step.s("look"))
                else -> Narengi.TapStep.Deadpan(step.s("look"))
            }
            val got = Narengi.tapStep(c.s("state"), c.s("look"), c.i("tapInRun"))
            if (got == want) null else "${c.s("state")} ${c.s("look")} tap ${c.i("tapInRun")}: want $want, got $got"
        }
        assertNone("narengiTapStep", misses)
    }

    @Test
    fun `log reaction matches logReaction`() {
        val misses = cases("reactions").mapNotNull { c ->
            val got = Narengi.logReaction(c.b("wasLogged"), c.b("isLogged"), c.s("state"))
            if (got == str(c["reaction"])) null else "${c.s("state")} ${c.b("wasLogged")}->${c.b("isLogged")}: want ${str(c["reaction"])}, got $got"
        }
        assertNone("logReaction", misses)
    }

    @Test
    fun `every look a day or a tap can reach has a drawing`() {
        val reachable = NarengiLooks.dailyLooks.values.flatten() + NarengiLooks.occasions.values.flatMap { listOf(it.day, it.evening) } +
            NarengiLooks.blinkLooks.values + NarengiLooks.tapLooks.values.filterNotNull().flatMap { listOfNotNull(it.sit, it.deadpan) }
        assertEquals(emptyList<String>(), reachable.filter { it !in NarengiLooks.allLooks })
    }
}
