package com.dashtan.nativeapp

import com.dashtan.nativeapp.i18n.I18n
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.doubleOrNull
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.File

/** I18n.t() must render exactly what the PWA's t() renders (test/fixtures/native-parity/i18n-golden.json). */
class I18nGoldenTest {
    private val golden by lazy {
        val f = listOf("../../test/fixtures/native-parity/i18n-golden.json", "../test/fixtures/native-parity/i18n-golden.json").map(::File).first { it.exists() }
        Json.parseToJsonElement(f.readText()).jsonObject
    }

    @Before fun installRepoBundles() {
        I18n.install { l -> File("src/main/assets/i18n/$l.json").takeIf { it.exists() }?.readText() }
    }

    @After fun resetLocale() = I18n.setLocale("fa")

    @Test fun `plural categories match Intl PluralRules for every shipped locale`() {
        val bad = mutableListOf<String>()
        for ((l, table) in golden["plural"]!!.jsonObject) for ((n, cat) in table.jsonObject) {
            val got = I18n.pluralCategory(l, n.toLong())
            if (got != cat.jsonPrimitive.content) bad += "$l $n: js=${cat.jsonPrimitive.content} kotlin=$got"
        }
        assertTrue(bad.take(20).joinToString("\n"), bad.isEmpty())
    }

    @Test fun `every placeholder key renders like the PWA in every locale`() {
        val bad = mutableListOf<String>()
        for (c in golden["cases"]!!.jsonArray) {
            val o = c.jsonObject
            I18n.setLocale(o["locale"]!!.jsonPrimitive.content)
            val values = o["values"]!!.jsonObject.mapValues { (_, v) -> (v as JsonPrimitive).let { if (it.isString) it.content else it.doubleOrNull } }
            val got = I18n.t(o["key"]!!.jsonPrimitive.content, values)
            val want = o["expected"]!!.jsonPrimitive.content
            if (got != want) bad += "${o["locale"]} ${o["key"]} ${o["values"]}:\n  js=$want\n  kotlin=$got"
        }
        assertTrue(bad.take(10).joinToString("\n"), bad.isEmpty())
    }

    @Test fun `an unknown locale falls back to Persian`() {
        I18n.setLocale("de-DE")
        assertEquals("fa", I18n.locale)
    }
}
