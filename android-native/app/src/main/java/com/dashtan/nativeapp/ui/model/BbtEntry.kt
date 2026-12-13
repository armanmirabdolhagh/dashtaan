package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.LocaleDigits

/**
 * What a typed BBT value does: whether it is stored, and which warning (if any) she sees. A port of
 * the PWA's src/bbtEntry.js (lifted out of components.jsx's BBTField, 2026-11-24), held to it by
 * BbtEntryTest against test/fixtures/native-parity/bbt-entry-cases.json. Celsius only.
 *
 * Before this, Android stored anything from 30 to 45 silently: no "looks like Fahrenheit", no
 * "are you sure?", and 45.0 itself was stored where the PWA refuses it.
 */
object BbtEntry {
    data class Verdict(val store: Boolean, val value: Double?, val warnKey: String?)

    private const val FAHRENHEIT_FROM = 45.0 // ≥45 can only be °F (or a typo); never stored
    private const val TYPING_BELOW = 10.0    // a single digit is most likely mid-typing
    private const val HUMAN_FLOOR = 30.0     // below this is not a body temperature
    private const val USUAL_MIN = 35.0       // outside 35–38: stored, with a warning
    private const val USUAL_MAX = 38.0

    private fun normalized(text: String) = LocaleDigits.toLatinDigits(text).replace('٫', '.').replace(',', '.').trim()

    /**
     * What the field does with the whole text she has typed (2026-12-04; the PWA's bbtFieldState and iOS's
     * BbtEntry.fieldState, all three held to test/fixtures/native-parity/bbt-field-cases.json by
     * BbtFieldCasesTest). Only a COMPLETE number (digits, optionally one separator followed by digits) that
     * [verdict] stores is saved. Anything else is not saved and shows a warning: [verdict]'s own, or
     * [INCOMPLETE_KEY] where it has none («3», «36.», «36.4x»). Before this the field committed [verdict]
     * alone, which reads «36.» as 36 (Kotlin's toDoubleOrNull accepts a trailing point) and stored it, and
     * showed no warning for a text it did not save (the Android parity audit R1).
     */
    data class FieldState(val saves: Boolean, val value: Double?, val warnKey: String?)
    const val INCOMPLETE_KEY = "bbtField.warning.incomplete"
    private val COMPLETE_NUMBER = Regex("^[0-9]+(\\.[0-9]+)?$")

    fun fieldState(text: String): FieldState {
        val s = normalized(text)
        if (s.isEmpty()) return FieldState(true, null, null) // cleared: the value goes
        if (!COMPLETE_NUMBER.matches(s)) return FieldState(false, null, INCOMPLETE_KEY)
        val v = verdict(s)
        return if (v.store) FieldState(true, v.value, v.warnKey) else FieldState(false, null, v.warnKey ?: INCOMPLETE_KEY)
    }

    /** What is stored once she commits [text]: the number she typed when the field saves it, otherwise [baseline]. */
    fun nextStored(text: String, baseline: Double?): Double? = fieldState(text).let { if (it.saves) it.value else baseline }

    /**
     * A temperature as she reads it (the placeholder and a stored value put back in the field): her digits, and
     * the Arabic decimal separator «٫» wherever those digits are not Latin (۳۶٫۴۵, ٣٦٫٤٥), as iOS's
     * BbtEntry.display. Until 2026-12-04 the placeholder was a Latin «36.45» in Persian. [verdict] reads it back.
     */
    fun display(latin: String, locale: String = LocaleDigits.getLocale()): String {
        val shown = LocaleDigits.toLocaleDigits(latin, locale)
        val latinDigits = LocaleDigits.DIGIT_SETS[LocaleDigits.baseLanguage(locale)] == "0123456789"
        return if (latinDigits) shown else shown.replace('.', '٫')
    }

    /** [text] as typed, in any of the app's digit sets. */
    fun verdict(text: String): Verdict {
        val s = normalized(text)
        if (s.isEmpty()) return Verdict(true, null, null) // cleared
        val v = s.toDoubleOrNull() ?: return Verdict(false, null, null)
        return when {
            v >= FAHRENHEIT_FROM -> Verdict(false, null, "bbtField.warning.fahrenheit")
            v < TYPING_BELOW -> Verdict(false, null, null)
            v < HUMAN_FLOOR -> Verdict(false, null, "bbtField.warning.tooLow")
            v < USUAL_MIN || v > USUAL_MAX -> Verdict(true, v, "bbtField.warning.outOfRange")
            else -> Verdict(true, v, null)
        }
    }
}
