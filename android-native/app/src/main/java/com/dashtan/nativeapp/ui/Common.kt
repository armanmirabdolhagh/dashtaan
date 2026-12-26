package com.dashtan.nativeapp.ui

import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.foundation.layout.Box
import android.content.Context
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.compositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.JalaliCalendar
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.model.Catalog

/** Generated data the app ships in assets/ (scripts/native-*.mjs). Loaded once, off the UI's way. */
object AppContent {
    @Volatile private var catalogCache: Catalog? = null
    private val textCache = java.util.concurrent.ConcurrentHashMap<String, String>()

    @Volatile private var initialised = false

    /** [init] unless this process already ran it: widgets redraw often, and init clears the bundle cache. */
    fun ensureInit(ctx: Context) { if (!initialised) init(ctx) }

    fun init(ctx: Context) {
        initialised = true
        val app = ctx.applicationContext
        I18n.install { l -> readAsset(app, "i18n/$l.json") }
        // The Hijri table and the Gregorian/Hijri names (scripts/native-calendar.mjs).
        readAsset(app, "calendar.json")?.let { runCatching { com.dashtan.nativeapp.ui.model.CalendarMonth.install(it) } }
    }

    fun readAsset(ctx: Context, path: String): String? = textCache[path] ?: runCatching {
        ctx.applicationContext.assets.open(path).bufferedReader(Charsets.UTF_8).use { it.readText() }
    }.getOrNull()?.also { textCache[path] = it }

    fun catalog(ctx: Context): Catalog = catalogCache ?: Catalog.parse(readAsset(ctx, "catalogs.json") ?: error("catalogs.json missing from assets"))
        .also { catalogCache = it }
}

/** The active language; reading it in a composable is what makes `tr()` text recompose on change. */
val LocalLocale = compositionLocalOf { "fa" }

/** `t()` for Compose. */
@Composable
fun tr(key: String, vararg values: Pair<String, Any?>): String {
    LocalLocale.current
    return I18n.t(key, values.toMap())
}

/** Her Data-tab name (`profileName`), provided once by MainActivity for the screens that greet her. */
val LocalProfileName = compositionLocalOf { "" }

/** NameCopy.tName for Compose: the `.named` sentence when she has a name, the plain one otherwise. */
@Composable
fun trName(namedKey: String, plainKey: String, vararg values: Pair<String, Any?>): String {
    LocalLocale.current
    return com.dashtan.nativeapp.i18n.NameCopy.tName(namedKey, plainKey, LocalProfileName.current, values.toMap())
}

fun isRtlLocale(locale: String) = I18n.baseLanguage(locale) in setOf("fa", "ar", "ur", "ps")

/** One of the PWA's icons (res/drawable/dicon_*), tinted like the web's currentColor. */
@Composable
fun DIcon(name: String, size: Dp = 24.dp, tint: Color = LocalContentColor.current, contentDescription: String? = null) {
    val id = DashtanIcons.byName[name] ?: return
    Icon(painterResource(id), contentDescription = contentDescription, tint = tint, modifier = Modifier.size(size))
}

/**
 * `chevron_left` turned to the reading direction: as drawn (left) in RTL, flipped in LTR. The PWA does this per class
 * (`html[dir="ltr"] .settings-link-chevron`, `.screen-row-chev`); four rows here drew it unflipped and pointed back in
 * English, Spanish, French and Armenian (2026-12-26).
 */
@Composable
internal fun ForwardChevron(size: Dp, tint: Color) {
    val ltr = androidx.compose.ui.platform.LocalLayoutDirection.current == androidx.compose.ui.unit.LayoutDirection.Ltr
    Box(Modifier.graphicsLayer { scaleX = if (ltr) -1f else 1f }) { DIcon("chevron_left", size, tint = tint) }
}

/** format.js `fmtDate` for Jalali and Gregorian; Hijri falls back to Gregorian, as the PWA does without ICU. */
object DateText {
    /** format.js fmtDate in all three calendars; Hijri falls back to Gregorian where the table has no answer. */
    fun format(iso: String, calSystem: String, withYear: Boolean = false): String {
        val (gy, gm, gd) = iso.split("-").map { it.toInt() }
        val locale = I18n.locale
        if (calSystem == "hijri") {
            com.dashtan.nativeapp.core.HijriCalendar.g2h(gy, gm, gd)?.let { h ->
                val d = "${LocaleDigits.toLocaleDigits(h.day, locale)} ${com.dashtan.nativeapp.ui.model.CalendarMonth.monthName("hijri", h.month)}"
                return if (withYear) "$d ${LocaleDigits.toLocaleDigits(h.year, locale)}" else d
            }
            return format(iso, "gregorian", withYear)
        }
        if (calSystem == "jalali") {
            val j = JalaliCalendar.g2jFromISO(iso)
            val d = "${LocaleDigits.toLocaleDigits(j.day, locale)} ${I18n.t("month.jalali.${j.month}")}"
            return if (withYear) "$d ${LocaleDigits.toLocaleDigits(j.year, locale)}" else d
        }
        val d = "${LocaleDigits.toLocaleDigits(gd, locale)} ${com.dashtan.nativeapp.ui.model.CalendarMonth.monthName("gregorian", gm)}"
        return if (withYear) "$d ${LocaleDigits.toLocaleDigits(gy, locale)}" else d
    }

    fun today(calSystem: String) = format(DateCore.todayISO(), calSystem, withYear = true)

    /** format.js fmtMonth: the month name alone, in the calendar on screen; same Hijri fallback as [format]. */
    fun month(iso: String, calSystem: String): String {
        val (gy, gm, gd) = iso.split("-").map { it.toInt() }
        if (calSystem == "hijri") {
            com.dashtan.nativeapp.core.HijriCalendar.g2h(gy, gm, gd)?.let { return com.dashtan.nativeapp.ui.model.CalendarMonth.monthName("hijri", it.month) }
            return com.dashtan.nativeapp.ui.model.CalendarMonth.monthName("gregorian", gm)
        }
        if (calSystem == "jalali") return I18n.t("month.jalali.${JalaliCalendar.g2jFromISO(iso).month}")
        return com.dashtan.nativeapp.ui.model.CalendarMonth.monthName("gregorian", gm)
    }

    /** format.js `fmtDayHeading`: «امروز، {date}» for today, «{weekday}، {date}» otherwise. */
    fun dayHeading(iso: String, today: String, calSystem: String): String {
        val date = format(iso, calSystem, withYear = true)
        if (iso == today) return I18n.t("calendar.dayHeading.today", mapOf("date" to date))
        // weekday.full.N is indexed like JS getUTCDay(): 0 = Sunday.
        val dow = java.time.LocalDate.parse(iso).dayOfWeek.value % 7
        return I18n.t("calendar.dayHeading.weekday", mapOf("weekday" to I18n.t("weekday.full.$dow"), "date" to date))
    }
}

@Composable
fun SheetHint(text: String) {
    Text(text, fontSize = 12.sp, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.7f), lineHeight = 20.sp)
}

@Composable
fun SectionTitle(text: String) {
    Text(text, fontSize = 13.sp, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(top = 6.dp))
}

/** A glyph button: icon over its label, outlined; selected = signal colour (the PWA's .glyph-btn). */
/** [state]: spoken after the label when set (a selected symptom's level), never drawn. */
/**
 * [dashed]: SheetPill draws its outline dashed (`.symp-chip.is-drsp`, a chip lit only by her DRSP rating).
 * [aria]: SheetPill's spoken name in place of label + state (GranularSymptomGrid's `aria-label`).
 */
data class Glyph(val id: String, val label: String, val icon: String?, val state: String? = null,
                 val dashed: Boolean = false, val aria: String? = null)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun GlyphRow(glyphs: List<Glyph>, isOn: (String) -> Boolean, onTap: (String) -> Unit, groupLabel: String? = null) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        modifier = if (groupLabel != null) Modifier.semantics { contentDescription = groupLabel } else Modifier
    ) {
        glyphs.forEach { g ->
            val on = isOn(g.id)
            val color = if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
            OutlinedButton(
                onClick = { onTap(g.id) },
                border = BorderStroke(1.dp, if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier.widthIn(min = 64.dp).semantics { selected = on }
            ) {
                Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    g.icon?.let { DIcon(it, 24.dp, tint = color) }
                    Text(g.label, fontSize = 12.sp, color = color, textAlign = TextAlign.Center)
                }
            }
        }
    }
}

/** Outlined pills (the PWA's .sheet-pill / symptom pills); optional leading icon. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun PillRow(pills: List<Glyph>, isOn: (String) -> Boolean, onTap: (String) -> Unit) {
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        pills.forEach { p ->
            val on = isOn(p.id)
            val color = if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface
            OutlinedButton(
                onClick = { onTap(p.id) },
                border = BorderStroke(1.dp, if (on) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outline),
                shape = RoundedCornerShape(50),
                modifier = Modifier.semantics { selected = on }
            ) {
                p.icon?.let { DIcon(it, 16.dp, tint = color) }
                Text(p.label, fontSize = 13.sp, color = color, modifier = Modifier.padding(start = if (p.icon != null) 6.dp else 0.dp))
            }
        }
    }
}

/** A disclosure chevron: points down when closed and is turned over when open (the PWA's .hist-chevron). */
@Composable
fun DisclosureChevron(open: Boolean, size: Dp = 18.dp, tint: Color = LocalContentColor.current) {
    Box(Modifier.graphicsLayer { rotationZ = if (open) 180f else 0f }) { DIcon("chevron_down", size, tint) }
}
