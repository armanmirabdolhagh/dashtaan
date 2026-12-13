package com.dashtan.nativeapp.ui

import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.LineBreak
import androidx.compose.ui.text.style.LineHeightStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The app shell's CSS, ported from index.css so the tabs sit on the PWA's column and line grid:
 *   ShellInsets / shellInsets()   .app's gutter, .head's 6% inline padding, the 28px (12px up to 380px wide)
 *                                 inset of .cycle-headline-block and .cal-section, .insights-page's clamp,
 *                                 and the vh-based minimum heights (.head, the headline block, the month)
 *   cssLine()                     a CSS line box: `line-height` on every line, first and last included
 *   cssTightLines()               the same for a line height under the font's own (1.5): Compose will not
 *                                 draw a line shorter than the font, so the box is cut to size instead
 *   cssBalanced()                 `text-wrap:balance`
 *   cssUppercase()                `text-transform:uppercase` in the app's language
 *   Eyebrow                       .eyebrow
 * Every inset is the CSS expression on the screen size, as SheetControls.kt does for the day sheet.
 */

/** index.css's shell insets and minimum heights for the current screen. */
internal data class ShellInsets(
    /** `.app{padding:0 var(--md)}`: the page column's side padding. */
    val gutter: Dp,
    /** `.head{padding:… 6% …}`: 6% of the page column, inside the gutter. */
    val headInline: Dp,
    /** `.cycle-headline-block` / `.cal-section` `padding-inline`: 28px, 12px up to 380px wide. */
    val blockInline: Dp,
    /** `.insights-page{padding-inline:clamp(4px, calc(10vw - 16px), 24px)}`. */
    val insightsInline: Dp,
    /** `.head{min-height:10vh}`. */
    val headMinHeight: Dp,
    /** `.cycle-headline-block{min-height:17vh}`. */
    val headlineMinHeight: Dp,
    /** `.cal-section{min-height:42vh}`. */
    val monthMinHeight: Dp,
)

internal const val SHELL_GUTTER_DP = 16f
internal const val NARROW_SCREEN_DP = 380f

/** The CSS expressions, given the viewport in dp (`vw`/`vh` = 1% of it). */
internal fun shellInsetsFor(widthDp: Float, heightDp: Float): ShellInsets {
    val vw = widthDp / 100f
    val vh = heightDp / 100f
    return ShellInsets(
        gutter = SHELL_GUTTER_DP.dp,
        headInline = ((widthDp - 2 * SHELL_GUTTER_DP) * 0.06f).dp,
        blockInline = if (widthDp <= NARROW_SCREEN_DP) 12.dp else 28.dp,
        insightsInline = (10 * vw - 16).coerceIn(4f, 24f).dp,
        headMinHeight = (10 * vh).dp,
        headlineMinHeight = (17 * vh).dp,
        monthMinHeight = (42 * vh).dp,
    )
}

@Composable @ReadOnlyComposable
internal fun shellInsets(): ShellInsets =
    LocalConfiguration.current.let { shellInsetsFor(it.screenWidthDp.toFloat(), it.screenHeightDp.toFloat()) }

/** `body{line-height:1.8}`: what a block of text inherits when its rule sets no line height. */
internal val CssBodyLine = 1.8.em

/** Chromium's `line-height:normal` for Vazirmatn (what a `<button>` keeps): 1.5 of the font size. */
internal val CssNormalLine = 1.5.em

private val CssLineBox = LineHeightStyle(LineHeightStyle.Alignment.Center, LineHeightStyle.Trim.None)

/**
 * A CSS line box. Compose trims the first line's top and the last line's bottom back to the font's own
 * height, so a one-line text ignores `lineHeight` and a paragraph comes out shorter than CSS draws it.
 * This keeps [line] on every line, glyphs centred in it (CSS half-leading). [tracking] is `letter-spacing`.
 */
@Composable @ReadOnlyComposable
internal fun cssLine(size: TextUnit, line: TextUnit = CssBodyLine, tracking: TextUnit = 0.sp): TextStyle =
    LocalTextStyle.current.merge(TextStyle(fontSize = size, lineHeight = line, letterSpacing = tracking, lineHeightStyle = CssLineBox))

/**
 * Text inside a `<button>`: Chromium does not inherit `line-height` into form controls, so a button's text sits on
 * `normal` (1.5 for Vazirmatn), not on the body's 1.8 that a bare Text() now takes from the theme.
 */
@Composable @ReadOnlyComposable
internal fun cssButtonLine(size: TextUnit): TextStyle = cssLine(size, CssNormalLine)

/** [cssButtonLine] for every Text in [content]: for a control whose labels its callers pass in. */
@Composable
internal fun CssButtonText(content: @Composable () -> Unit) = androidx.compose.runtime.CompositionLocalProvider(
    LocalTextStyle provides LocalTextStyle.current.merge(TextStyle(lineHeight = CssNormalLine, lineHeightStyle = CssLineBox)),
    content = content,
)

/**
 * For a `line-height` under the font's own (headings at 1 to 1.4): Compose keeps each line at least as tall
 * as the font, so [cssLine] alone leaves the box too tall. This reports the CSS height, [line] per line, and
 * centres the text in it; the glyphs overflow the box evenly, as they do in CSS. Pass the same [size] and
 * [line] as the text's [cssLine].
 */
internal fun Modifier.cssTightLines(size: TextUnit, line: TextUnit): Modifier = layout { measurable, constraints ->
    val placeable = measurable.measure(constraints)
    val fontPx = size.toPx()
    val linePx = if (line.isEm) fontPx * line.value else line.toPx()
    val natural = fontPx * CssNormalLine.value
    if (linePx >= natural) return@layout layout(placeable.width, placeable.height) { placeable.place(0, 0) }
    val lines = (placeable.height / natural).roundToInt().coerceAtLeast(1)
    val height = (lines * linePx).roundToInt()
    layout(placeable.width, height) { placeable.place(0, (height - placeable.height) / 2) }
}

/** `text-wrap:balance`: lines of even length instead of one long line and a stub. */
internal fun TextStyle.cssBalanced(): TextStyle = copy(lineBreak = LineBreak.Heading)

/** `text-transform:uppercase`, by the app's language (a no-op for Persian, Arabic, Urdu and Pashto). */
internal fun cssUppercase(text: String): String = text.uppercase(java.util.Locale.forLanguageTag(I18n.locale))

/**
 * .eyebrow: the small dim label over a card (--fs-sm, weight 500, .05em tracking, upper case). Its 16px
 * bottom margin is the caller's, since `.personal-answer-head .eyebrow` drops it.
 */
@Composable
internal fun Eyebrow(text: String, modifier: Modifier = Modifier, color: Color = DashtanTheme.colors.textDim) {
    Text(cssUppercase(text), modifier.semantics { heading() }, style = cssLine(DashtanDimens.fsSm, tracking = 0.05.em),
        fontWeight = FontWeight.Medium, color = color)
}

/** .eyebrow with a leading glyph (`display:flex; gap:8px`), the glyph at [iconSize] (`<IcoTwin size={14}/>`). */
@Composable
internal fun IconEyebrow(icon: String, text: String, modifier: Modifier = Modifier, iconSize: androidx.compose.ui.unit.Dp = 14.dp) {
    val dim = DashtanTheme.colors.textDim
    androidx.compose.foundation.layout.Row(modifier, verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
        horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp)) {
        DIcon(icon, iconSize, tint = dim)
        Eyebrow(text, color = dim)
    }
}
