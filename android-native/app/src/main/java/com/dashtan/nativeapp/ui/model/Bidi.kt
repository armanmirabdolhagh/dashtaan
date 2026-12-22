package com.dashtan.nativeapp.ui.model

import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Bidi isolation of Latin runs inside right-to-left text: the twin of src/bidi.js (2026-12-21).
 *
 * In an RTL paragraph a Latin run with neutrals in it («(Levonorgestrel / Plan B / NorLevo)») is reordered
 * when a line wraps inside it: at 360dp the Urdu EC guide drew "(/ Levonorgestrel / Plan B" over "NorLevo)".
 * Each run, with the neutrals between its Latin tokens and the brackets that enclose it, is wrapped in
 * FIRST STRONG ISOLATE … POP DIRECTIONAL ISOLATE, so it is laid out as one LTR unit. Applied to the copy a
 * screen draws, never to the content assets: their bytes carry the review record. RTL locales only.
 * The run rule is bidi.js's exactly; BidiTest.kt holds the same vectors as test/bidi-isolate.test.js.
 */
object Bidi {
    const val FSI = '\u2068'
    const val PDI = '\u2069'

    /** Data, not drawn text: a link target, an id, a self-check tier's key and its CSS colour token. */
    private val NOT_TEXT = setOf("href", "id", "key", "color")
    private val PAIRS = listOf('(' to ')', '[' to ']')

    private fun isLatin(c: Char) = c in 'A'..'Z' || c in 'a'..'z' || c in '\u00C0'..'\u024F'
    private fun isStrongEnd(c: Char) = isLatin(c) || c in '0'..'9'
    private val NEUTRAL_TYPES = setOf(
        Character.SPACE_SEPARATOR, Character.CONNECTOR_PUNCTUATION, Character.DASH_PUNCTUATION,
        Character.START_PUNCTUATION, Character.END_PUNCTUATION, Character.INITIAL_QUOTE_PUNCTUATION,
        Character.FINAL_QUOTE_PUNCTUATION, Character.OTHER_PUNCTUATION, Character.MATH_SYMBOL,
        Character.CURRENCY_SYMBOL, Character.MODIFIER_SYMBOL, Character.OTHER_SYMBOL,
    ).map { it.toInt() }.toSet()
    private fun isNeutral(c: Char) = c in '0'..'9' || Character.getType(c) in NEUTRAL_TYPES

    private fun runs(text: String): List<IntRange> {
        val out = mutableListOf<IntRange>()
        var i = 0
        while (i < text.length) {
            if (!isLatin(text[i])) { i++; continue }
            var last = i
            var k = i + 1
            while (k < text.length) {
                val c = text[k]
                if (isStrongEnd(c)) last = k else if (c == '\n' || !isNeutral(c)) break
                k++
            }
            var s = i
            var e = last
            val core = text.substring(s, e + 1)
            for ((o, cl) in PAIRS) {
                val open = core.count { it == o }
                val close = core.count { it == cl }
                if (open > close && text.getOrNull(e + 1) == cl) e++
                else if (close > open && text.getOrNull(s - 1) == o) s--
                else if (open == close && text.getOrNull(s - 1) == o && text.getOrNull(e + 1) == cl) { s--; e++ }
            }
            out += s..e
            i = e + 1
        }
        return out
    }

    /** [text] with every Latin run isolated when [rtl]; otherwise [text] itself. Idempotent. */
    fun isolateLatin(text: String, rtl: Boolean): String {
        if (!rtl || text.indexOf(FSI) >= 0 || text.none(::isLatin)) return text
        val sb = StringBuilder()
        var at = 0
        for (r in runs(text)) {
            sb.append(text, at, r.first).append(FSI).append(text, r.first, r.last + 1).append(PDI)
            at = r.last + 1
        }
        return sb.append(text, at, text.length).toString()
    }

    private val json = Json { ignoreUnknownKeys = true }

    private fun walk(e: JsonElement): JsonElement = when (e) {
        is JsonObject -> JsonObject(e.mapValues { (k, v) -> if (k in NOT_TEXT) v else walk(v) })
        is JsonArray -> JsonArray(e.map(::walk))
        is JsonPrimitive -> if (e.isString) JsonPrimitive(isolateLatin(e.content, true)) else e
    }

    /** A copy of a content model (guides, an article) with every drawn string isolated, when [rtl]. */
    fun <T> isolate(value: T, serializer: KSerializer<T>, rtl: Boolean): T =
        if (!rtl) value else json.decodeFromJsonElement(serializer, walk(json.encodeToJsonElement(serializer, value)))
}
