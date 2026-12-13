package com.dashtan.nativeapp

import com.dashtan.nativeapp.ui.model.BbtEntry
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonNull
import kotlinx.serialization.json.boolean
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

/**
 * The BBT field's store/warn rule against the PWA's (src/bbtEntry.js), through the shared
 * test/fixtures/native-parity/bbt-entry-cases.json that test/bbt-entry.test.js checks on the PWA side.
 */
class BbtEntryTest {
    private fun fixture(name: String): String {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return f.readText()
    }

    @Test fun matchesThePwaRuleOnEveryCase() {
        val cases = Json.parseToJsonElement(fixture("bbt-entry-cases.json")).jsonObject["cases"]!!.jsonArray
        assertTrue(cases.isNotEmpty())
        for (c in cases.map { it.jsonObject }) {
            val input = c["input"]!!.jsonPrimitive.content
            val expected = BbtEntry.Verdict(
                store = c["store"]!!.jsonPrimitive.boolean,
                value = c["value"]!!.let { if (it is JsonNull) null else it.jsonPrimitive.doubleOrNull },
                warnKey = c["warnKey"]!!.let { if (it is JsonNull) null else it.jsonPrimitive.contentOrNull },
            )
            assertEquals("input \"$input\"", expected, BbtEntry.verdict(input))
        }
    }

    // The field's own rule, with every digit set, is BbtFieldCasesTest (bbt-field-cases.json).
    @Test fun readsPersianDigitsAndDecimalSeparator() {
        assertEquals(BbtEntry.Verdict(true, 36.45, null), BbtEntry.verdict("۳۶٫۴۵"))
        assertEquals(BbtEntry.Verdict(false, null, "bbtField.warning.fahrenheit"), BbtEntry.verdict("۹۸٫۶"))
    }
}
