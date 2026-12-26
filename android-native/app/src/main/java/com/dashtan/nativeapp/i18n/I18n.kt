package com.dashtan.nativeapp.i18n

import com.dashtan.nativeapp.core.LocaleDigits
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * Port of `src/i18n.js`'s `t()`: the PWA's own bundles (copied into `assets/i18n/` by
 * `node scripts/native-i18n.mjs`; never edit them here), `{name}` placeholders and nothing else,
 * plural categories as KEY SUFFIXES (`.zero` .. `.other`, picked by [pluralCategory]), and the
 * same degradation: a missing key renders the key, an unfilled placeholder stays visible, a
 * non-finite number counts as missing. Numbers are rendered in the active locale's digits.
 *
 * `I18nGoldenTest` holds this to what the PWA's real `t()` renders
 * (`test/fixtures/native-parity/i18n-golden.json`).
 */
object I18n {
    const val FALLBACK = "fa"
    val SHIPPED = listOf("fa", "ar", "ur", "ps", "en", "es", "fr", "hy")
    private val PLACEHOLDER = Regex("\\{(\\w+)\\}")
    private val CATEGORIES = listOf("zero", "one", "two", "few", "many", "other")

    /** Supplies a bundle's JSON text (assets on device, the repo copy in unit tests). */
    fun interface BundleSource { fun read(locale: String): String? }

    @Volatile private var source: BundleSource = BundleSource { null }
    private val bundles = java.util.concurrent.ConcurrentHashMap<String, Map<String, String>>()
    @Volatile var locale: String = FALLBACK
        private set

    fun install(src: BundleSource) { source = src; bundles.clear() }

    /** Changes the language for `t()` AND for digits (LocaleDigits); callers redraw afterwards. */
    fun setLocale(tag: String) {
        locale = baseLanguage(tag).takeIf { it in SHIPPED } ?: FALLBACK
        LocaleDigits.setLocale(locale)
    }

    fun baseLanguage(tag: String): String = tag.substringBefore('-').substringBefore('_').lowercase()

    private fun bundle(l: String): Map<String, String> = bundles.getOrPut(l) {
        val text = source.read(l) ?: return@getOrPut emptyMap()
        (Json.parseToJsonElement(text) as JsonObject).mapNotNull { (k, v) -> (v as? JsonPrimitive)?.takeIf { it.isString }?.content?.let { k to it } }.toMap()
    }

    /** CLDR cardinal categories for whole numbers, as `Intl.PluralRules` returns them. */
    fun pluralCategory(l: String, n: Long): String {
        val a = kotlin.math.abs(n)
        return when (baseLanguage(l)) {
            "ar" -> when {
                a == 0L -> "zero"; a == 1L -> "one"; a == 2L -> "two"
                a % 100 in 3..10 -> "few"; a % 100 in 11..99 -> "many"; else -> "other"
            }
            "fa", "hy" -> if (a == 0L || a == 1L) "one" else "other"
            "fr" -> when { a == 0L || a == 1L -> "one"; a != 0L && a % 1_000_000 == 0L -> "many"; else -> "other" }
            "es" -> when { a == 1L -> "one"; a != 0L && a % 1_000_000 == 0L -> "many"; else -> "other" }
            else -> if (a == 1L) "one" else "other" // en, ur, ps
        }
    }

    private fun countOf(values: Map<String, Any?>): Long? {
        val c = values["count"] as? Number ?: return null
        val d = c.toDouble()
        if (d.isNaN() || d.isInfinite() || d != Math.floor(d)) return null
        return d.toLong()
    }

    private fun templateFor(key: String, values: Map<String, Any?>): String? {
        for (l in listOf(locale, FALLBACK).distinct()) {
            val b = bundle(l)
            val n = countOf(values)
            if (n != null) {
                val cat = pluralCategory(l, n)
                b["$key.$cat"]?.let { return it }
                b["$key.other"]?.let { return it }
            }
            b[key]?.let { return it }
        }
        return null
    }

    private fun isMissing(v: Any?): Boolean = v == null || (v is Number && v.toDouble().let { it.isNaN() || it.isInfinite() })

    private fun render(v: Any): String = when (v) {
        is Double, is Float -> {
            val d = (v as Number).toDouble()
            LocaleDigits.toLocaleDigits(if (d == Math.floor(d) && kotlin.math.abs(d) < 1e15) d.toLong().toString() else d.toString(), locale)
        }
        is Number -> LocaleDigits.toLocaleDigits(v.toString(), locale)
        else -> v.toString()
    }

    fun t(key: String, values: Map<String, Any?> = emptyMap()): String {
        val template = templateFor(key, values) ?: return key
        return PLACEHOLDER.replace(template) { m ->
            val v = values[m.groupValues[1]]
            if (isMissing(v)) m.value else render(v!!)
        }
    }
}
