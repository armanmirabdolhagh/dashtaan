package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.absoluteOffset
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.layout
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.focus.onFocusChanged
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The day sheet's controls, ported from index.css (the design 2026-10-13..16 frames) so the native
 * sheet lays out like the PWA's: glyph bands (.glyph-row), three-column outlined pills
 * (.sheet-pills / .symptom-grid.is-pills), the sex panel's grid (.sex-grid), segmented strips
 * (.seg-toggle) and hint lines (.sheet-hint). Every inset is the CSS clamp() on the screen width.
 */

/** index.css `.day-sheet`'s inset custom properties, for the current screen width. */
internal data class SheetInsets(
    val rowStart: Dp, val headStart: Dp, val headEnd: Dp,
    val glyph: Dp, val glyphTitle: Dp, val hintStart: Dp, val hintEnd: Dp,
    val pillStart: Dp, val pillEnd: Dp, val note: Dp,
)

private fun clampDp(min: Float, value: Float, max: Float) = value.coerceIn(min, max).dp

/** The CSS clamps, given the viewport width in dp (`vw` = 1% of it); the body's 22px padding is already subtracted where the CSS does. */
internal fun sheetInsetsFor(widthDp: Float): SheetInsets {
    val vw = widthDp / 100f
    return SheetInsets(
        rowStart = (clampDp(24f, 14 * vw, 57f).value - SHEET_BODY_PADDING_DP).coerceAtLeast(0f).dp,
        headStart = clampDp(24f, 14 * vw, 57f), headEnd = clampDp(10f, 5 * vw, 22f),
        glyph = clampDp(0f, 15 * vw - 22, 38f), glyphTitle = clampDp(0f, 23 * vw - 22, 70f),
        hintStart = clampDp(0f, 13 * vw - 22, 31f), hintEnd = clampDp(0f, 20 * vw - 22, 59f),
        pillStart = clampDp(0f, 14 * vw - 22, 35f), pillEnd = clampDp(0f, 15 * vw - 22, 39f),
        note = clampDp(0f, 12.5f * vw - 22, 28f),
    )
}

internal const val SHEET_BODY_PADDING_DP = 22f

@Composable
internal fun sheetInsets(): SheetInsets = sheetInsetsFor(LocalConfiguration.current.screenWidthDp.toFloat())

/** `.sheet-hint`: the 16dp hint mark, then short dim text, kept off both edges. */
@Composable
internal fun SheetHintLine(text: String, top: Dp = 22.dp) {
    val c = DashtanTheme.colors
    val i = sheetInsets()
    Row(Modifier.fillMaxWidth().padding(top = top, start = i.hintStart, end = i.hintEnd),
        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.padding(top = 2.dp)) { DIcon("hint_mark", 16.dp, tint = c.textDim) }
        Text(text, fontSize = 11.sp, lineHeight = 18.7.sp, color = c.textDim, modifier = Modifier.weight(1f))
    }
}

/** `.glyph-group-title`: bold 11sp on the glyph band's start edge. */
@Composable
internal fun GlyphGroupTitle(text: String, top: Dp = 30.dp) {
    Text(text, fontSize = 11.sp, fontWeight = FontWeight.Bold, color = DashtanTheme.colors.text,
        modifier = Modifier.fillMaxWidth().padding(top = top, start = sheetInsets().glyphTitle))
}

/** One `.glyph-btn`: its picture (drawn in [tint]) and a small label under it. */
internal class BandItem(val id: String, val label: String, val on: Boolean, val onTap: () -> Unit, val picture: @Composable (tint: Color) -> Unit)

/** `.glyph-row`: a centred band of borderless glyphs, ~72dp each (82 when there are three), no tile. */
@Composable
internal fun GlyphBand(items: List<BandItem>, groupLabel: String?, top: Dp = 22.dp) {
    val c = DashtanTheme.colors
    val i = sheetInsets()
    BoxWithConstraints(Modifier.fillMaxWidth().padding(top = top, start = i.glyph, end = i.glyph)
        .then(if (groupLabel != null) Modifier.semantics { contentDescription = groupLabel } else Modifier)) {
        val basis = if (items.size == 3) 82.dp else 72.dp
        val each = minOf(basis, maxWidth / items.size.coerceAtLeast(1))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.Top) {
            items.forEach { g ->
                Column(
                    Modifier.width(each).heightIn(min = 44.dp).clip(RoundedCornerShape(8.dp))
                        .clickable(onClick = g.onTap)
                        .semantics { selected = g.on; role = Role.Button }
                        .padding(horizontal = 2.dp, vertical = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    g.picture(if (g.on) c.signal else c.text)
                    Text(g.label, fontSize = 10.sp, lineHeight = 15.sp, textAlign = TextAlign.Center,
                        color = if (g.on) c.text else c.textDim, fontWeight = if (g.on) FontWeight.Bold else FontWeight.Normal)
                }
            }
        }
    }
}

/** A generated glyph at its drawn size (the band items' usual picture). */
internal fun iconPicture(name: String, size: Dp = 28.dp): @Composable (Color) -> Unit = { tint -> DIcon(name, size, tint = tint) }

/** `.dc-swatch`: the colour of the appearance the label names; a ring marks the chosen one. */
@Composable
internal fun DischargeSwatch(id: String, on: Boolean) {
    val c = DashtanTheme.colors
    val ring = Modifier.drawBehind {
        if (on) drawRoundRect(c.signal, topLeft = Offset(-3.5.dp.toPx(), -3.5.dp.toPx()),
            size = androidx.compose.ui.geometry.Size(size.width + 7.dp.toPx(), size.height + 7.dp.toPx()),
            cornerRadius = androidx.compose.ui.geometry.CornerRadius((size.height / 2) + 3.5.dp.toPx()), style = Stroke(1.5.dp.toPx()))
    }
    when (id) {
        // Physical left/right, as the CSS gradients draw it: cream on the left, over green on the right.
        "frothy_yellow_green" -> Box(ring.size(29.dp, 21.dp)) {
            Box(Modifier.absoluteOffset(x = 8.dp).size(21.dp).clip(CircleShape).background(Color(0xFF6EA96B)))
            Box(Modifier.absoluteOffset(x = 0.dp).size(21.dp).clip(CircleShape).background(Color(0xFFEDDCC6)))
        }
        "thick_curd_white" -> Box(ring.size(21.dp).clip(CircleShape).background(Color.White).border(1.dp, c.line, CircleShape))
        "thin_gray" -> Box(ring.size(21.dp).clip(CircleShape).background(Color(0xFF707070)))
        else -> Box(ring.size(21.dp).border(1.dp, if (on) c.signal else c.text, CircleShape))
    }
}

/** `.sheet-pills` / `.symptom-grid.is-pills`: outlined 33dp pills, [columns] to a row, between the pill insets. */
@Composable
internal fun SheetPillGrid(
    pills: List<Glyph>, isOn: (String) -> Boolean, onTap: (String) -> Unit,
    columns: Int = 3, light: Boolean = false, centred: Boolean = false, top: Dp = 20.dp, groupLabel: String? = null,
) {
    val i = sheetInsets()
    // index.css `.sheet-pills:lang(hy)`: Armenian words run about a third longer, so its pills sit two to a row
    // (three cut «Հոգնածություն» to «Հոգնածությ», 2026-12-26).
    val cols = if (columns == 3 && com.dashtan.nativeapp.i18n.I18n.baseLanguage(com.dashtan.nativeapp.i18n.I18n.locale) == "hy") 2 else columns
    Column(
        Modifier.fillMaxWidth().padding(top = top, start = i.pillStart, end = i.pillEnd)
            .then(if (groupLabel != null) Modifier.semantics { contentDescription = groupLabel } else Modifier),
        verticalArrangement = Arrangement.spacedBy(if (light) 10.dp else 13.dp)
    ) {
        pills.chunked(cols).forEach { row ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                row.forEach { p -> Box(Modifier.weight(1f)) { SheetPill(p, isOn(p.id), light, centred) { onTap(p.id) } } }
                repeat(cols - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}

@Composable
private fun SheetPill(p: Glyph, on: Boolean, light: Boolean, centred: Boolean, onTap: () -> Unit) {
    val c = DashtanTheme.colors
    val color = if (on) c.signalText else c.text
    val shape = RoundedCornerShape(12.dp)
    // CSS's box-sizing:border-box puts the border INSIDE the pill's width; Compose's border() draws over the
    // padding and takes no room. Without adding it, the label had 2dp more than the PWA's, so «سنگینی لگن»
    // (54px, 53px of room) fitted on one line where the PWA wraps it, and two-line pills were 2dp shorter.
    val line = if (on || !light) 1.dp else 0.5.dp
    Row(
        Modifier.fillMaxWidth().heightIn(min = 33.dp).clip(shape)
            .then(if (p.dashed) Modifier.drawBehind {
                // `.symp-chip.is-drsp`: the same outline, dashed (a DRSP-lit chip, not one she tapped).
                val w = line.toPx()
                drawRoundRect(if (on) c.signal else c.text, topLeft = androidx.compose.ui.geometry.Offset(w / 2, w / 2),
                    size = androidx.compose.ui.geometry.Size(size.width - w, size.height - w),
                    cornerRadius = androidx.compose.ui.geometry.CornerRadius(12.dp.toPx() - w / 2),
                    style = androidx.compose.ui.graphics.drawscope.Stroke(w,
                        pathEffect = androidx.compose.ui.graphics.PathEffect.dashPathEffect(floatArrayOf(4.dp.toPx(), 3.dp.toPx()))))
            } else Modifier.border(line, if (on) c.signal else c.text, shape))
            .clickable(onClick = onTap)
            .semantics {
                selected = on; role = Role.Button
                if (p.aria != null) contentDescription = p.aria else p.state?.let { stateDescription = it }
            }
            .padding(horizontal = 8.dp + line, vertical = 4.dp + line),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp, if (centred) Alignment.CenterHorizontally else Alignment.Start)
    ) {
        p.icon?.let { DIcon(it, 15.dp, tint = color) }
        Text(p.label, Modifier.cssMinContentWidth(), fontSize = 11.sp, lineHeight = 14.3.sp, color = color,
            fontWeight = when { on -> FontWeight.Bold; light -> FontWeight.Light; else -> FontWeight.Normal })
    }
}

/**
 * A flex item's `min-width:auto`: never narrower than its longest unbreakable word. Where the word does not
 * fit, CSS lets it run into the padding (towards the end) rather than break it; Compose would break it
 * mid-word («تحریک‌پذیر/ی», gaps row F4; a ZWNJ is not a break point in either).
 */
private fun Modifier.cssMinContentWidth(): Modifier = layout { measurable, constraints ->
    val minContent = measurable.minIntrinsicWidth(constraints.maxHeight)
    val width = maxOf(minContent, constraints.minWidth)
    val placeable = measurable.measure(
        if (minContent > constraints.maxWidth) constraints.copy(minWidth = width, maxWidth = width) else constraints)
    layout(minOf(placeable.width, constraints.maxWidth), placeable.height) { placeable.placeRelative(0, 0) }
}

/**
 * `.sex-grid`: a centred band like the other logs' glyph rows, always ONE row (2026-11-19: a wrapping
 * band stacked the two EC pills). Each option is as wide as its content, 16dp apart (a fixed third
 * wrapped «لوونورژسترل (۲ قرص)»); only on a phone too narrow for that does an option shrink and its
 * label wrap inside it (weight with fill = false).
 */
@Composable
internal fun SexGrid(items: List<BandItem>, groupLabel: String, top: Dp = 22.dp) {
    val c = DashtanTheme.colors
    val i = sheetInsets()
    // `.sex-opt:lang(hy){font-size:var(--fs-sm);gap:8px}`: at 14sp «Չորություն» broke mid-word (2026-12-26).
    val armenian = com.dashtan.nativeapp.i18n.I18n.baseLanguage(com.dashtan.nativeapp.i18n.I18n.locale) == "hy"
    Row(Modifier.fillMaxWidth().padding(top = top, start = i.pillStart, end = i.pillEnd).semantics { contentDescription = groupLabel },
        horizontalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterHorizontally)) {
        // `.sex-opt{flex:0 1 auto}` shrinks each option IN PROPORTION TO ITS WIDTH; equal weights gave a long label
        // the same third as «Ցավ» and broke it mid-word. Weight = label width (bold, its widest state) + picture.
        val measurer = androidx.compose.ui.text.rememberTextMeasurer()
        val pictureAndGap = with(androidx.compose.ui.platform.LocalDensity.current) { (24 + if (armenian) 8 else 10).dp.toPx() }
        items.forEach { g ->
            val color = if (g.on) c.signalText else c.text
            val w = measurer.measure(g.label, cssButtonLine(if (armenian) 12.sp else 14.sp).copy(fontWeight = FontWeight.Bold)).size.width + pictureAndGap
            Row(Modifier.weight(w.coerceAtLeast(1f), fill = false).heightIn(min = 44.dp).clip(RoundedCornerShape(8.dp)).clickable(onClick = g.onTap)
                .semantics { selected = g.on; role = Role.Button },
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(if (armenian) 8.dp else 10.dp)) {
                g.picture(color)
                Text(g.label, style = cssButtonLine(if (armenian) 12.sp else 14.sp), color = color,
                    fontWeight = if (g.on) FontWeight.Bold else FontWeight.Light)
            }
        }
    }
}

/** `.ec-disc`: the emergency pill's coloured disc with its slash; a ring when chosen. */
@Composable
internal fun EcDisc(type: String, on: Boolean) {
    val c = DashtanTheme.colors
    val fill = EC_DISC_COLOR[type] ?: c.text
    Box(Modifier.size(22.dp).drawBehind {
        val r = size.minDimension / 2
        if (on) drawCircle(c.signal, radius = r + 3.5.dp.toPx(), style = Stroke(1.5.dp.toPx()))
        drawCircle(fill, radius = r)
        drawLine(Color.Black, Offset(size.width * 0.95f, size.height * 0.1f), Offset(size.width * 0.05f, size.height * 0.9f), strokeWidth = 2.dp.toPx())
    })
}

/** components.jsx EC_DISC_COLOR. */
private val EC_DISC_COLOR = mapOf("lng" to Color(0xFF2F68FA), "upa" to Color(0xFF9832DC))

/** `.seg-toggle` (pill-shaped): equal segments in one outlined strip; the chosen one filled with the signal colour. */
@Composable
internal fun SegToggle(options: List<Glyph>, isOn: (String) -> Boolean, onTap: (String) -> Unit, groupLabel: String? = null) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(50)
    Row(Modifier.fillMaxWidth().clip(shape).border(1.dp, c.line, shape).background(c.surface2)
        .then(if (groupLabel != null) Modifier.semantics { contentDescription = groupLabel } else Modifier)) {
        options.forEachIndexed { idx, o ->
            val on = isOn(o.id)
            if (idx > 0) Box(Modifier.width(1.dp).heightIn(min = 40.dp).background(c.line))
            Box(Modifier.weight(1f).heightIn(min = 40.dp).background(if (on) c.signal else Color.Transparent)
                .clickable { onTap(o.id) }.semantics { selected = on; role = Role.Button }
                .padding(horizontal = 8.dp, vertical = 11.dp), contentAlignment = Alignment.Center) {
                Text(o.label, fontSize = 12.sp, textAlign = TextAlign.Center,
                    color = if (on) Color.White else c.textDim, fontWeight = if (on) FontWeight.Medium else FontWeight.Normal)
            }
        }
    }
}

/** `.clin-divider`: a hairline between the pill insets. */
@Composable
internal fun ClinDivider() {
    val i = sheetInsets()
    HorizontalDivider(Modifier.padding(top = 26.dp, start = i.pillStart, end = i.pillEnd), thickness = 1.dp, color = Color(0xFFD9D9D9))
}

/** The look of a [FieldText]: `.field-text` (14px, 11/13 padding) or an inline override of it. */
internal class FieldTextStyle(val fontSize: androidx.compose.ui.unit.TextUnit, val padH: Dp, val padV: Dp) {
    companion object {
        val Base = FieldTextStyle(14.sp, 13.dp, 11.dp)
        /** PainCard's note: `fontSize:13, padding:'8px 12px'`. */
        val PainNote = FieldTextStyle(13.sp, 12.dp, 8.dp)
    }
}

/**
 * `.field-text` as a one-line input: --surface-2 with a --line edge (--line-strong while focused), r-pill (1367),
 * line-height 1.7, the placeholder dim. Free text, so it BUFFERS (android-native AGENTS.md): [onCommit]
 * runs on Done, on focus loss and when the field leaves, never per keystroke. At most [maxLength] characters.
 */
@Composable
internal fun FieldText(value: String, placeholder: String, maxLength: Int, style: FieldTextStyle = FieldTextStyle.Base, onCommit: (String) -> Unit) {
    val c = DashtanTheme.colors
    var text by androidx.compose.runtime.remember(value) { androidx.compose.runtime.mutableStateOf(value) }
    val latestValue by androidx.compose.runtime.rememberUpdatedState(value)
    val latestCommit by androidx.compose.runtime.rememberUpdatedState(onCommit)
    fun flush() { if (text != latestValue) latestCommit(text) }
    androidx.compose.runtime.DisposableEffect(Unit) { onDispose { flush() } }
    val source = androidx.compose.runtime.remember { androidx.compose.foundation.interaction.MutableInteractionSource() }
    val focused by source.collectIsFocusedAsState()
    val shape = RoundedCornerShape(percent = 50)
    val textStyle = androidx.compose.ui.text.TextStyle(fontFamily = com.dashtan.nativeapp.ui.theme.Vazirmatn, fontSize = style.fontSize, lineHeight = style.fontSize * 1.7f, color = c.text)
    androidx.compose.foundation.text.BasicTextField(
        text, { text = it.take(maxLength) }, Modifier.fillMaxWidth().onFocusChanged { if (!it.isFocused) flush() },
        singleLine = true, textStyle = textStyle, cursorBrush = androidx.compose.ui.graphics.SolidColor(c.text), interactionSource = source,
        keyboardOptions = androidx.compose.foundation.text.KeyboardOptions(imeAction = androidx.compose.ui.text.input.ImeAction.Done),
        keyboardActions = androidx.compose.foundation.text.KeyboardActions(onDone = { flush() }),
        decorationBox = { inner ->
            Box(Modifier.fillMaxWidth().background(c.surface2, shape).border(1.dp, if (focused) c.lineStrong else c.line, shape)
                .padding(horizontal = style.padH, vertical = style.padV)) {
                if (text.isEmpty()) Text(placeholder, style = textStyle.copy(color = c.textDim), maxLines = 1)
                inner()
            }
        })
}
