package com.dashtan.nativeapp.i18n

/**
 * src/nameCopy.js: her display name (the Data tab's «اسمت رو وارد کن», `profileName`) in a few warm
 * places: the Calendar greeting, the gentle notification bodies, and the Rest tab's results and turns.
 * Never in clinical copy, the doctor report, or share messages.
 *
 * A named string is its own whole key, `<plain key>.named`, never a name glued onto another key;
 * [tName] uses it when there is a name and the plain key when there is none.
 */
object NameCopy {
    private const val MAX_NAME_CHARS = 20
    // JS `\s` (trim and split): Unicode spaces and the BOM, unlike Java's ASCII-only `\s`.
    private val JS_SPACE = Regex("[\\s\\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF]+")

    /** First word, capped at [MAX_NAME_CHARS] code points: a full name must not wreck a notification line. */
    fun shortName(profileName: String?): String {
        val first = profileName.orEmpty().split(JS_SPACE).firstOrNull { it.isNotEmpty() } ?: return ""
        val points = first.codePoints().limit(MAX_NAME_CHARS.toLong()).toArray()
        return String(points, 0, points.size)
    }

    fun tName(namedKey: String, plainKey: String, profileName: String?, values: Map<String, Any?> = emptyMap()): String {
        val name = shortName(profileName)
        return if (name.isNotEmpty()) I18n.t(namedKey, values + ("name" to name)) else I18n.t(plainKey, values)
    }

    /** The Calendar greeting has no plain version: with no name there is no greeting at all. */
    fun greetingKey(hour: Int): String = when (hour) {
        in 5..11 -> "calendar.greeting.morning"
        in 12..16 -> "calendar.greeting.afternoon"
        in 17..20 -> "calendar.greeting.evening"
        else -> "calendar.greeting.night"
    }
}
