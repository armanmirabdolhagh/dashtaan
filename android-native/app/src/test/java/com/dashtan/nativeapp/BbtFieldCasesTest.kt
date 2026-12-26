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
 * The BBT FIELD's save rule (BbtEntry.fieldState) against the one spec all three apps share,
 * test/fixtures/native-parity/bbt-field-cases.json: the PWA's test/bbt-field.test.js and iOS's BbtEntryTests
 * read the same file (2026-12-04, the Android parity audit R1). It includes Persian and Arabic-Indic digits and «٫».
 */
class BbtFieldCasesTest {
    private fun fixture(name: String): String {
        val f = listOf("../../test/fixtures/native-parity/$name", "../test/fixtures/native-parity/$name").map(::File).first { it.exists() }
        return f.readText()
    }

    @Test fun matchesTheSharedCaseFile() {
        val cases = Json.parseToJsonElement(fixture("bbt-field-cases.json")).jsonObject["cases"]!!.jsonArray
        assertTrue(cases.isNotEmpty())
        assertTrue("the case file must carry Persian digits", cases.any { it.jsonObject["input"]!!.jsonPrimitive.content.contains('۳') })
        for (c in cases.map { it.jsonObject }) {
            val input = c["input"]!!.jsonPrimitive.content
            val expected = BbtEntry.FieldState(
                saves = c["saves"]!!.jsonPrimitive.boolean,
                value = c["value"]!!.let { if (it is JsonNull) null else it.jsonPrimitive.doubleOrNull },
                warnKey = c["warnKey"]!!.let { if (it is JsonNull) null else it.jsonPrimitive.contentOrNull },
            )
            assertEquals("input \"$input\"", expected, BbtEntry.fieldState(input))
        }
    }

    // The field commits on Done / focus loss / leaving: a text it does not save leaves what was stored.
    @Test fun aTextItDoesNotSaveKeepsTheStoredValue() {
        for (typed in listOf("364", "۳۶۴", "3", "36.", "۳۶٫", "36.4x", "25")) assertEquals(typed, 36.2, BbtEntry.nextStored(typed, 36.2))
        assertEquals(36.45, BbtEntry.nextStored("۳۶٫۴۵", 36.2))
        assertEquals(null, BbtEntry.nextStored("", 36.2))
    }

    @Test fun displaysInHerDigits() {
        assertEquals("۳۶٫۴۵", BbtEntry.display("36.45", "fa"))
        assertEquals("٣٦٫٤٥", BbtEntry.display("36.45", "ar"))
        assertEquals("36.45", BbtEntry.display("36.45", "en"))
        // What it shows, it reads back.
        for (loc in listOf("fa", "ar", "ur", "ps", "en", "es", "fr", "hy")) assertEquals(loc, 36.45, BbtEntry.fieldState(BbtEntry.display("36.45", loc)).value)
    }
}
