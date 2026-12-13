package com.dashtan.nativeapp.ui.theme

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.R

/**
 * The PWA's design system (src/index.css `:root` and `[data-theme="dark"]`), as Compose
 * tokens. Flat and minimal: no shadows, thin outlines, full-pill radii, tangerine for the period,
 * cobalt for PMS, violet for the fertile window. Values are copied from index.css; when a token
 * changes there, change it here (and in ios-native/Dashtan/UI/DashtanTheme.swift).
 */
@Immutable
data class DashtanColors(
    val bg: Color,
    val surface: Color,
    val surface2: Color,
    val text: Color,
    val textDim: Color,
    val line: Color,
    val lineStrong: Color,
    val cta: Color,
    val ctaText: Color,
    /** A FILL colour (period cells, the period legend dot). For text use [signalText]. */
    val signal: Color,
    val signalText: Color,
    val signalSoft: Color,
    /** Text on a [signalSoft] fill (index.css --signal-on-soft, 2026-11-15): [signalText] measured 4.2:1 there. */
    val signalOnSoft: Color,
    val signalLine: Color,
    val pms: Color,
    val pmsSoft: Color,
    val fertileLine: Color,
    val fertileSoft: Color,
    val isDark: Boolean,
)

private val Paper = Color(0xFFFFFFFF)
private val Smoke = Color(0xFFF5F5F5)
private val Ink = Color(0xFF141414)
private val Tangerine = Color(0xFFCC4429)
private val Cobalt = Color(0xFF1A69C9)
private val Violet = Color(0xFF9717EC)

val LightDashtanColors = DashtanColors(
    bg = Paper, surface = Paper, surface2 = Smoke,
    text = Ink, textDim = Color(0xFF626262),
    line = Color(0xFFE4E4E4), lineStrong = Ink,
    cta = Ink, ctaText = Paper,
    signal = Tangerine, signalText = Color(0xFFC74228), signalSoft = Color(0xFFF9E9E4), signalOnSoft = Color(0xFFB83C24), signalLine = Tangerine,
    pms = Cobalt, pmsSoft = Color(0xFFE9F1FB),
    fertileLine = Violet, fertileSoft = Color(0xFFF2EAFE),
    isDark = false,
)

val DarkDashtanColors = DashtanColors(
    bg = Ink, surface = Ink, surface2 = Color(0xFF242424),
    text = Smoke, textDim = Color(0xFF9DA1A6),
    line = Color(0xFF333333), lineStrong = Smoke,
    cta = Smoke, ctaText = Ink,
    signal = Tangerine, signalText = Color(0xFFF55231), signalSoft = Color(0xFF3B221B), signalOnSoft = Color(0xFFFF6A4D), signalLine = Tangerine,
    pms = Color(0xFF5E97DD), pmsSoft = Color(0xFF182A40),
    fertileLine = Color(0xFFB07FF7), fertileSoft = Color(0xFF2A2144),
    isDark = true,
)

private val Almond = Color(0xFFEDDCC6)
private val WarmDark = Color(0xFF1A150E)

/**
 * Which page palette a screen sits on (index.css): [Settings] is `.app.full-cream-theme.settings-white`,
 * [Cream] is `.app.full-cream-theme` (the Notifications tab) and `.notif-page` (the full-screen pages:
 * «پروفایل من», privacy, MRS). Dark mode paints all three the warm #1A150E; light paints Settings white
 * and the rest almond. The whole screen takes it, header and nav included.
 */
enum class PageSurface { Default, Settings, Cream }

object PageSurfaces {
    @Composable @ReadOnlyComposable
    fun background(surface: PageSurface): Color {
        val c = DashtanTheme.colors
        return when {
            surface == PageSurface.Default -> c.bg
            c.isDark -> WarmDark
            surface == PageSurface.Settings -> Paper
            else -> Almond
        }
    }

    /** `.full-cream-theme .nav`: a solid ink pill whose glyphs are almond (white on Settings), active one included. */
    fun navGlyph(surface: PageSurface): Color? = when (surface) {
        PageSurface.Default -> null
        PageSurface.Settings -> Paper
        PageSurface.Cream -> Almond
    }

    val NavPill: Color = Ink

    /**
     * `.settings-page .toggle` / `.notification-settings-page .toggle`: the track stays one colour in
     * both states (ink; in dark the text colour at 28%, since ink is the page there) and only the knob
     * changes, almond when off and the signal colour when on.
     */
    @Composable @ReadOnlyComposable
    fun toggleTrack(): Color = DashtanTheme.colors.let { if (it.isDark) it.text.copy(alpha = 0.28f) else Ink }
    val ToggleKnobOff: Color = Almond
}

/** The PWA's type scale (--fs-*) and radii (--r-*). */
object DashtanDimens {
    val fs2xs = 10.sp; val fsXs = 11.sp; val fsSm = 12.sp; val fsBase = 14.sp
    val fsMd = 16.sp; val fsLg = 20.sp; val fsXl = 26.sp; val fs2xl = 34.sp
    val rSm = 9.dp; val rMd = 14.dp; val rLg = 20.dp; val rCard = 24.dp; val rSheet = 28.dp
    val gutter = 16.dp
}

/** Vazirmatn, the PWA's --fa face, bundled as res/font (OFL 1.1; licence in android-native/third_party/vazirmatn/). */
val Vazirmatn = FontFamily(
    Font(R.font.vazirmatn_regular, FontWeight.Normal),
    Font(R.font.vazirmatn_medium, FontWeight.Medium),
    Font(R.font.vazirmatn_bold, FontWeight.Bold),
    Font(R.font.vazirmatn_black, FontWeight.Black),
)

private val LocalDashtanColors = staticCompositionLocalOf { DarkDashtanColors }

object DashtanTheme {
    val colors: DashtanColors
        @Composable @ReadOnlyComposable get() = LocalDashtanColors.current
}

/**
 * Material's scheme derived from the tokens, so every Material component already on screen (chips,
 * switches, text fields, sheets) takes the design's colours without being rewritten one by one.
 */
private fun DashtanColors.materialScheme(): ColorScheme {
    val base = if (isDark) darkColorScheme() else lightColorScheme()
    return base.copy(
        primary = signal, onPrimary = Paper,
        primaryContainer = signalSoft, onPrimaryContainer = text,
        secondary = pms, onSecondary = Paper,
        secondaryContainer = pmsSoft, onSecondaryContainer = text,
        tertiary = fertileLine, onTertiary = Paper,
        tertiaryContainer = fertileSoft, onTertiaryContainer = text,
        background = bg, onBackground = text,
        surface = bg, onSurface = text,
        surfaceVariant = surface2, onSurfaceVariant = textDim,
        surfaceContainerLowest = bg, surfaceContainerLow = surface2,
        surfaceContainer = surface2, surfaceContainerHigh = surface2, surfaceContainerHighest = surface2,
        surfaceTint = Color.Transparent,
        outline = line, outlineVariant = line,
        inverseSurface = cta, inverseOnSurface = ctaText,
        error = signalText, onError = Paper,
    )
}

private fun typography(): Typography {
    val base = Typography()
    // Vazirmatn, and `letter-spacing: normal` as CSS has it: Material's styles add up to 0.5sp of
    // tracking, which widened every line that set none of its own (a pill's «تحریک‌پذیری» broke mid-word).
    fun TextStyle.fa() = copy(fontFamily = Vazirmatn, letterSpacing = 0.sp)
    return Typography(
        displayLarge = base.displayLarge.fa(), displayMedium = base.displayMedium.fa(), displaySmall = base.displaySmall.fa(),
        headlineLarge = base.headlineLarge.fa(), headlineMedium = base.headlineMedium.fa(), headlineSmall = base.headlineSmall.fa(),
        titleLarge = base.titleLarge.fa(), titleMedium = base.titleMedium.fa(), titleSmall = base.titleSmall.fa(),
        // bodyLarge is what a bare Text() inherits. Material's is a fixed 24sp line, so a screen that set no
        // line of its own drew 12px text at 2.0 and 14px at 1.71; the PWA's body{line-height:1.8} scales
        // with the size. The line box keeps the CSS half-leading (see cssLine in ShellControls.kt).
        bodyLarge = base.bodyLarge.fa().copy(lineHeight = 1.8.em,
            lineHeightStyle = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)), bodyMedium = base.bodyMedium.fa(), bodySmall = base.bodySmall.fa(),
        labelLarge = base.labelLarge.fa(), labelMedium = base.labelMedium.fa(), labelSmall = base.labelSmall.fa(),
    )
}

private val DashtanShapes = Shapes(
    extraSmall = RoundedCornerShape(DashtanDimens.rSm),
    small = RoundedCornerShape(DashtanDimens.rMd),
    medium = RoundedCornerShape(DashtanDimens.rCard),
    large = RoundedCornerShape(DashtanDimens.rCard),
    extraLarge = RoundedCornerShape(DashtanDimens.rSheet),
)

/**
 * The day sheet's palette (index.css `.day-sheet`): black, with the DARK tokens in BOTH themes, so
 * the sheet looks the same whatever the app theme is.
 */
@Composable
fun DashtanDaySheetTheme(content: @Composable () -> Unit) {
    val colors = DarkDashtanColors.copy(bg = Color.Black, surface = Color.Black)
    CompositionLocalProvider(LocalDashtanColors provides colors) {
        MaterialTheme(colorScheme = colors.materialScheme(), typography = typography(), shapes = DashtanShapes, content = content)
    }
}

/** `theme` is the vault's display preference: "light" or anything else (dark-first). */
@Composable
fun DashtanMaterialTheme(theme: String, content: @Composable () -> Unit) {
    val colors = if (theme == "light") LightDashtanColors else DarkDashtanColors
    CompositionLocalProvider(LocalDashtanColors provides colors) {
        MaterialTheme(colorScheme = colors.materialScheme(), typography = typography(), shapes = DashtanShapes, content = content)
    }
}
