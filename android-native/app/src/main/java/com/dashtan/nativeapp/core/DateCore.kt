package com.dashtan.nativeapp.core

import java.time.DateTimeException
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZoneOffset
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.roundToLong

/**
 * Pure Kotlin port of `src/date-core.js`, `src/format.js` (Jalali <-> Gregorian),
 * `src/locale-core.js` (7-locale digit sets, RTL directionality, arrow/swipe navigation),
 * and `src/hijri.js` (umm al-Qura, from the PWA's own ICU table — see HijriCalendar).
 *
 * Rules preserved from `src/date-core.js`:
 * 1. `dISO` / `todayISO` reflect the device's LOCAL calendar day.
 * 2. `isoTime` / `addISO` / `diff` use UTC anchoring (`86_400_000L` ms per day) so day-stepping
 * math is 100% immune to local DST transitions.
 * 3. `setToday` / `_getRawToday` provide the exact deterministic test hook shared by the engine and UI.
 */
object DateCore {
    const val MS_PER_DAY = 86_400_000L
    val ISO_DATE_REGEX = Regex("^\\d{4}-\\d{2}-\\d{2}$")
    val ISO_MONTH_REGEX = Regex("^\\d{4}-(0[1-9]|1[0-2])$")

    fun isValidIsoDate(value: String?): Boolean =
        value != null && ISO_DATE_REGEX.matches(value)

    fun isValidIsoMonth(value: String?): Boolean =
        value != null && ISO_MONTH_REGEX.matches(value)

    fun computeSeededHash32(seed: String): Long {
        var hash = 0L
        for (ch in seed) {
            hash = (hash * 31L + ch.code.toLong()) and 0xFFFFFFFFL
        }
        return hash
    }

    @Volatile
    private var pinnedToday: String? = null

    fun pad(n: Int): String = n.toString().padStart(2, '0')

    fun dISO(date: LocalDate = LocalDate.now(ZoneId.systemDefault())): String =
        "${date.year}-${pad(date.monthValue)}-${pad(date.dayOfMonth)}"

    private fun parseAsciiInt(s: String, start: Int, endExclusive: Int): Int {
        var result = 0
        for (i in start until endExclusive) {
            val d = s[i] - '0'
            require(d in 0..9) { "Invalid ISO date: $s" }
            result = result * 10 + d
        }
        return result
    }

    fun isoTime(iso: String): Long {
        require(iso.length == 10 && iso[4] == '-' && iso[7] == '-') { "Invalid ISO date: $iso" }
        val y = parseAsciiInt(iso, 0, 4)
        val m = parseAsciiInt(iso, 5, 7)
        val d = parseAsciiInt(iso, 8, 10)
        return LocalDate.of(y, m, d).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()
    }

    fun addISO(iso: String, n: Int): String {
        if (n == 0) return iso
        val targetMillis = isoTime(iso) + n.toLong() * MS_PER_DAY
        val utcDate = Instant.ofEpochMilli(targetMillis).atZone(ZoneOffset.UTC).toLocalDate()
        return "${utcDate.year}-${pad(utcDate.monthValue)}-${pad(utcDate.dayOfMonth)}"
    }

    inline fun forEachIsoInRange(
        fromIso: String,
        toIso: String,
        maxDays: Int = 400,
        action: (String) -> Unit
    ) {
        if (fromIso > toIso) return
        var cur = fromIso
        var steps = 0
        while (cur <= toIso && steps < maxDays) {
            action(cur)
            cur = addISO(cur, 1)
            steps++
        }
    }

    fun diff(a: String, b: String): Int =
        ((isoTime(b) - isoTime(a)).toDouble() / MS_PER_DAY.toDouble()).roundToInt()

    /** A per-thread "today" for [withToday]; wins over [setToday]'s pin and the clock. */
    private val threadToday = ThreadLocal<String?>()

    fun todayISO(): String = threadToday.get() ?: pinnedToday ?: dISO()

    /**
     * Runs [block] with "today" = [iso] on THIS thread only (NotificationPlan computes future days on a
     * background thread). Never [setToday] for that: it is global, and the open app would see the future day.
     */
    fun <T> withToday(iso: String, block: () -> T): T {
        require(isValidIsoDate(iso)) { "bad date $iso" }
        val previous = threadToday.get()
        threadToday.set(iso)
        try {
            return block()
        } finally {
            threadToday.set(previous)
        }
    }

    fun setToday(t: String?) {
        pinnedToday = t
    }

    fun _getRawToday(): String? = pinnedToday

    fun laterISO(a: String?, b: String?): String? = when {
        a == null -> b
        b == null -> a
        a >= b -> a
        else -> b
    }

    fun earlierISO(a: String?, b: String?): String? = when {
        a == null -> b
        b == null -> a
        a <= b -> a
        else -> b
    }

    /**
     * Port of `datesInYear(days, year, yearOf)` from `src/date-core.js`.
     * Returns a sorted list of ISO keys belonging to `year` according to the injected `yearOf`
     * calendar projection, ignoring malformed keys safely.
     */
    fun <T> datesInYear(days: Map<String, T>?, year: Int, yearOf: (String) -> Int): List<String> {
        if (days == null) return emptyList()
        val out = mutableListOf<String>()
        for (iso in days.keys) {
            if (!isValidIsoDate(iso)) continue
            val y = try {
                yearOf(iso)
            } catch (_: IllegalArgumentException) {
                continue
            } catch (_: DateTimeException) {
                continue
            }
            if (y == year) out.add(iso)
        }
        return out.sorted()
    }
}

/**
 * Exact Kotlin port of `jalali` in `src/format.js` (`g2j`, `j2g`, `daysIn`).
 * Uses `Math.floorDiv` and `Math.floorMod` throughout so remainder math is never negative.
 */
object JalaliCalendar {
    private val GDM = intArrayOf(31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)
    private val JDM = intArrayOf(31, 31, 31, 31, 31, 31, 30, 30, 30, 30, 30, 29)
    private val LEAP_REMAINDERS = setOf(1, 5, 9, 13, 17, 22, 26, 30)

    data class JalaliDate(val year: Int, val month: Int, val day: Int)
    data class GregorianDate(val year: Int, val month: Int, val day: Int)

    fun g2j(gy: Int, gm: Int, gd: Int): JalaliDate {
        val gy2 = gy - 1600
        val gm2 = gm - 1
        val gd2 = gd - 1
        var n = 365 * gy2 + Math.floorDiv(gy2 + 3, 4) - Math.floorDiv(gy2 + 99, 100) + Math.floorDiv(gy2 + 399, 400)
        for (i in 0 until gm2) n += GDM[i]
        if (gm2 > 1 && ((gy % 4 == 0 && gy % 100 != 0) || gy % 400 == 0)) n++
        n += gd2
        var j = n - 79
        val jnp = Math.floorDiv(j, 12053)
        j = Math.floorMod(j, 12053)
        var jy = 979 + 33 * jnp + 4 * Math.floorDiv(j, 1461)
        j = Math.floorMod(j, 1461)
        if (j >= 366) {
            jy += Math.floorDiv(j - 1, 365)
            j = Math.floorMod(j - 1, 365)
        }
        var i = 0
        while (i < 11 && j >= JDM[i]) {
            j -= JDM[i]
            i++
        }
        return JalaliDate(jy, i + 1, j + 1)
    }

    fun g2jFromISO(iso: String): JalaliDate {
        val parts = iso.split("-")
        return g2j(parts[0].toInt(), parts[1].toInt(), parts[2].toInt())
    }

    fun j2g(jy: Int, jm: Int, jd: Int): GregorianDate {
        val jy2 = jy - 979
        val jm2 = jm - 1
        val jd2 = jd - 1
        var n = 365 * jy2 + Math.floorDiv(jy2, 33) * 8 + Math.floorDiv(Math.floorMod(jy2, 33) + 3, 4)
        for (i in 0 until jm2) n += JDM[i]
        n += jd2
        var g = n + 79
        var gy = 1600 + 400 * Math.floorDiv(g, 146097)
        g = Math.floorMod(g, 146097)
        var leap = true
        if (g >= 36525) {
            g--
            gy += 100 * Math.floorDiv(g, 36524)
            g = Math.floorMod(g, 36524)
            if (g >= 365) g++ else leap = false
        }
        gy += 4 * Math.floorDiv(g, 1461)
        g = Math.floorMod(g, 1461)
        if (g >= 366) {
            leap = false
            g--
            gy += Math.floorDiv(g, 365)
            g = Math.floorMod(g, 365)
        }
        var i = 0
        while (g >= GDM[i] + if (i == 1 && leap) 1 else 0) {
            g -= GDM[i] + if (i == 1 && leap) 1 else 0
            i++
        }
        return GregorianDate(gy, i + 1, g + 1)
    }

    fun j2gISO(jy: Int, jm: Int, jd: Int): String {
        val g = j2g(jy, jm, jd)
        return "${g.year}-${DateCore.pad(g.month)}-${DateCore.pad(g.day)}"
    }

    fun daysIn(jy: Int, jm: Int): Int {
        if (jm <= 6) return 31
        if (jm <= 11) return 30
        return if (LEAP_REMAINDERS.contains(Math.floorMod(jy, 33))) 30 else 29
    }
}

/**
 * `src/hijri.js` (umm al-Qura), answered from the PWA's OWN table: `assets/calendar.json`'s
 * `hijriMonthStarts`, read from ICU by `scripts/native-calendar.mjs`. Until 2026-10-24 this asked
 * `java.time.chrono.HijrahChronology`, a separate umm al-Qura implementation that the PWA never sees,
 * so a Hijri date could differ by a day between the PWA and this app. With no table installed, or a
 * date outside it, every function returns null — hijri.js's "this calendar is not offered here".
 */
object HijriCalendar {
    data class HijriDate(val year: Int, val month: Int, val day: Int)

    private class Table(val firstYear: Int, val startsEpochDay: LongArray)

    @Volatile private var table: Table? = null

    /** [firstYear] is the Hijri year of the first start; each entry is the ISO date a month begins. */
    fun install(firstYear: Int, monthStarts: List<String>) {
        require(monthStarts.size >= 2) { "a Hijri table needs at least two month starts" }
        table = Table(firstYear, LongArray(monthStarts.size) { LocalDate.parse(monthStarts[it]).toEpochDay() })
    }

    fun uninstall() { table = null }

    /** hijri.js isAvailable(): offered only when the table is here. */
    fun isAvailable(): Boolean = table != null

    fun g2h(gy: Int, gm: Int, gd: Int): HijriDate? {
        val t = table ?: return null
        val day = try { LocalDate.of(gy, gm, gd).toEpochDay() } catch (_: DateTimeException) { return null }
        val s = t.startsEpochDay
        if (day < s.first() || day >= s.last()) return null
        var i = java.util.Arrays.binarySearch(s, day)
        if (i < 0) i = -i - 2
        return HijriDate(t.firstYear + i / 12, i % 12 + 1, (day - s[i]).toInt() + 1)
    }

    fun h2g(hy: Int, hm: Int, hd: Int): JalaliCalendar.GregorianDate? {
        val t = table ?: return null
        if (hm !in 1..12) return null
        val i = (hy - t.firstYear) * 12 + (hm - 1)
        if (i < 0 || i + 1 >= t.startsEpochDay.size) return null
        val len = (t.startsEpochDay[i + 1] - t.startsEpochDay[i]).toInt()
        if (hd !in 1..len) return null
        val d = LocalDate.ofEpochDay(t.startsEpochDay[i] + hd - 1)
        return JalaliCalendar.GregorianDate(d.year, d.monthValue, d.dayOfMonth)
    }

    fun daysIn(hy: Int, hm: Int): Int? {
        val t = table ?: return null
        if (hm !in 1..12) return null
        val i = (hy - t.firstYear) * 12 + (hm - 1)
        if (i < 0 || i + 1 >= t.startsEpochDay.size) return null
        return (t.startsEpochDay[i + 1] - t.startsEpochDay[i]).toInt()
    }
}

/**
 * Exact Kotlin port of `src/locale-core.js`.
 * Supports all 8 Dashtan locales (`fa`, `ar`, `en`, `ur`, `ps`, `es`, `fr`, `hy`),
 * RTL directionality (`fa`, `ar`, `ur`, `ps`), arrow/swipe direction stepping,
 * and locale-specific digit conversion (`toLocaleDigits`, `toLatinDigits`).
 */
object LocaleDigits {
    private const val PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹"
    private const val ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"
    private const val LATIN_DIGITS = "0123456789"

    val DIGIT_SETS: Map<String, String> = mapOf(
        "fa" to PERSIAN_DIGITS,
        "ar" to ARABIC_DIGITS,
        "en" to LATIN_DIGITS,
        "es" to LATIN_DIGITS,
        "fr" to LATIN_DIGITS,
        "hy" to LATIN_DIGITS,
        "ur" to PERSIAN_DIGITS,
        "ps" to PERSIAN_DIGITS
    )

    val LOCALES = listOf("fa", "ar", "en", "ur", "ps", "es", "fr", "hy")
    val RTL_LOCALES = listOf("fa", "ar", "ur", "ps")

    @Volatile
    private var activeLocale: String = "fa"

    fun baseLanguage(locale: String?): String =
        (locale ?: "").split("-").firstOrNull().orEmpty()

    fun setLocale(locale: String) {
        val base = baseLanguage(locale)
        require(LOCALES.contains(base)) {
            "setLocale: unknown locale \"$locale\" (expected one of ${LOCALES.joinToString(", ")}, optionally with a region subtag)"
        }
        activeLocale = locale
    }

    fun getLocale(): String = activeLocale

    fun isRtl(locale: String? = null): Boolean =
        RTL_LOCALES.contains(baseLanguage(locale ?: activeLocale))

    fun getDirection(locale: String? = null): String =
        if (isRtl(locale)) "rtl" else "ltr"

    fun arrowKeyStep(key: String, locale: String? = null): String? {
        if (key != "ArrowLeft" && key != "ArrowRight") return null
        val forwardKey = if (isRtl(locale)) "ArrowLeft" else "ArrowRight"
        return if (key == forwardKey) "next" else "prev"
    }

    fun swipeStep(dx: Double, locale: String? = null): String? {
        if (dx == 0.0) return null
        val forwardIsRight = isRtl(locale)
        return if ((dx > 0.0) == forwardIsRight) "next" else "prev"
    }

    fun toLocaleDigits(value: Any?, locale: String? = null): String {
        if (value == null) return ""
        val table = DIGIT_SETS[baseLanguage(locale ?: activeLocale)] ?: PERSIAN_DIGITS
        val str = value.toString()
        return buildString(str.length) {
            for (ch in str) {
                when (ch) {
                    in '0'..'9' -> append(table[ch - '0'])
                    else -> append(ch)
                }
            }
        }
    }

    fun toPersianDigits(input: String): String = buildString(input.length) {
        for (ch in input) {
            when (ch) {
                in '0'..'9' -> append(PERSIAN_DIGITS[ch - '0'])
                in '٠'..'٩' -> append(PERSIAN_DIGITS[ch - '٠'])
                else -> append(ch)
            }
        }
    }

    fun toLatinDigits(input: String?): String {
        if (input == null) return ""
        return buildString(input.length) {
            for (ch in input) {
                when (ch) {
                    in '۰'..'۹' -> append(('0'.code + (ch - '۰')).toChar())
                    in '٠'..'٩' -> append(('0'.code + (ch - '٠')).toChar())
                    else -> append(ch)
                }
            }
        }
    }
}
