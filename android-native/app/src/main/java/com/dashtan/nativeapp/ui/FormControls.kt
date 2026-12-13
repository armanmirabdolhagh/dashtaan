package com.dashtan.nativeapp.ui

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import com.dashtan.nativeapp.ui.theme.PageSurfaces

/*
 * The PWA's form controls (index.css), shared by every screen that ports them:
 *   FieldText / FieldTone   .field-text (11/13 padding, 1.7 line, the 20px r-pill), inside .archive-form
 *   LabInput                TestsPage.jsx's lab input (60px wide, 4/8 padding, 4px corners, 13px centred)
 *   ArchiveSubtab           .archive-subtabs button (--cta pill; .on is --signal)
 *   CssToggle / ToggleColors .toggle (44×26 track, 20px thumb 3px in; 21px across when on)
 *   SelectField             select.field.notif-hour-select (r-pill, 8/14 padding, 15px, min 112px, a chevron)
 *   BulletList              a `<ul>` of `<li><b>lead</b> — text</li>` (disc markers, 18px inset)
 * Not Material parts: no ripple tint, indicator, elevation or minimum size rules of their own.
 */

/** `.archive-form`'s two outlines: the tangerine edge, and the notes textarea's --line-strong. */
internal enum class FieldTone { Archive, Notes }

/** Options for [FieldText]. [ltrWhenFilled]: the phone input's `dir="ltr"` once it holds a number (start-aligned, so left). */
internal data class FieldTextOptions(
    val tone: FieldTone = FieldTone.Archive,
    val minLines: Int = 1,
    val keyboard: KeyboardType = KeyboardType.Text,
    val ltrWhenFilled: Boolean = false,
)

/** .field-text's line box: 1.7 of 14px. */
private val FieldTextLine = 23.8.sp

/** .archive-form .field-text: --surface fill, a 1px tone edge, the 20px r-pill, 11/13 padding, 14px at 1.7. */
@Composable
internal fun FieldText(value: String, onChange: (String) -> Unit, placeholder: String, options: FieldTextOptions = FieldTextOptions()) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rLg)
    val edge = if (options.tone == FieldTone.Notes) c.lineStrong else c.signalLine
    val ltr = options.ltrWhenFilled && value.isNotEmpty()
    val style = cssLine(DashtanDimens.fsBase, FieldTextLine).copy(
        color = c.text, textDirection = if (ltr) TextDirection.Ltr else TextDirection.Content,
        textAlign = if (ltr) TextAlign.Left else TextAlign.Start,
    )
    BasicTextField(value, onChange, Modifier.fillMaxWidth().semantics { contentDescription = placeholder },
        singleLine = options.minLines == 1, minLines = options.minLines, textStyle = style,
        keyboardOptions = KeyboardOptions(keyboardType = options.keyboard), cursorBrush = SolidColor(c.signal),
        decorationBox = { inner ->
            Box(Modifier.fillMaxWidth().background(c.surface, shape).border(1.dp, edge, shape).padding(horizontal = 13.dp, vertical = 11.dp)) {
                if (value.isEmpty()) Text(placeholder, style = cssLine(DashtanDimens.fsBase, FieldTextLine), color = c.textDim)
                // The input's own box spans the field, so its text-align has the whole width to work in.
                Box(Modifier.fillMaxWidth(), propagateMinConstraints = true) { inner() }
            }
        })
}

/** TestsPage.jsx's lab input: 60px wide, 4/8 padding, 4px corners, a --line edge, no fill (--card-bg is undefined), 13px centred. */
@Composable
internal fun LabInput(value: String, onChange: (String) -> Unit, aria: String) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(4.dp)
    BasicTextField(value, onChange, Modifier.size(width = 60.dp, height = LabInputHeight).semantics { contentDescription = aria },
        singleLine = true, cursorBrush = SolidColor(c.text),
        textStyle = cssLine(13.sp, LabInputLine).copy(color = c.text, textAlign = TextAlign.Center),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
        decorationBox = { inner ->
            Box(Modifier.fillMaxWidth().border(1.dp, c.line, shape).padding(horizontal = 8.dp, vertical = 4.dp), contentAlignment = Alignment.Center) { inner() }
        })
}

/** Chromium's `line-height:normal` for Vazirmatn at 13px, and the box it makes with 4px padding and a 1px edge. */
private val LabInputLine = 19.sp
private val LabInputHeight = 29.dp

/** .archive-subtabs button: the --cta pill (white in dark, ink in light), 10/22 padding, 12px weight 600, 44px tall; .on is --signal with white. */
@Composable
internal fun ArchiveSubtab(label: String, on: Boolean, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Box(
        Modifier.heightIn(min = 44.dp).background(if (on) c.signal else c.cta, CircleShape)
            .clickable(role = Role.Tab, onClick = onClick).semantics { selected = on }
            .padding(horizontal = 22.dp, vertical = 10.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.SemiBold, color = if (on) Color.White else c.ctaText) }
}

/** .archive-subtabs: the buttons 8px apart, each its own width. */
@Composable
internal fun ArchiveSubtabs(content: @Composable RowScope.() -> Unit) =
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically, content = content)

/** A .toggle's four colours. */
internal data class ToggleColors(val trackOff: Color, val trackOn: Color, val thumbOff: Color, val thumbOn: Color) {
    companion object {
        /** The shared .toggle: --line-strong off, --signal on, a white thumb. */
        @Composable
        fun standard(): ToggleColors = DashtanTheme.colors.let { ToggleColors(it.lineStrong, it.signal, Color.White, Color.White) }

        /** `.settings-page .toggle` / `.notification-settings-page .toggle`: one track colour, only the thumb changes (almond off, signal on). */
        @Composable
        fun settingsPage(): ToggleColors = PageSurfaces.toggleTrack().let { ToggleColors(it, it, PageSurfaces.ToggleKnobOff, DashtanTheme.colors.signal) }
    }
}

internal val ToggleTrackWidth = 44.dp
internal val ToggleTrackHeight = 26.dp
internal val ToggleThumb = 20.dp
internal val ToggleInset = 3.dp
/** `inset-inline-start:21px` when on. */
internal val ToggleThumbOn = 21.dp

/**
 * .toggle: a 44×26 track (r-md) and a 20px round thumb 3px in from the start, sliding 18px to the end when
 * on (.2s). The hit area is 44px tall around it. [enabled] false dims it (`.toggle input:disabled`).
 */
@Composable
internal fun CssToggle(on: Boolean, label: String, onChange: (Boolean) -> Unit, colors: ToggleColors = ToggleColors.standard(), enabled: Boolean = true) {
    val start by animateDpAsState(if (on) ToggleThumbOn else ToggleInset, tween(if (reducedMotion()) 0 else 200), label = "toggle")
    Box(
        Modifier.size(ToggleTrackWidth, 44.dp).alpha(if (enabled) 1f else 0.5f)
            .toggleable(on, enabled = enabled, role = Role.Switch, onValueChange = onChange).semantics { contentDescription = label },
        contentAlignment = Alignment.CenterStart,
    ) {
        Box(Modifier.size(ToggleTrackWidth, ToggleTrackHeight).background(if (on) colors.trackOn else colors.trackOff, RoundedCornerShape(DashtanDimens.rMd))) {
            // The lambda offset reads the animated position at layout, not in composition: no recomposition per frame.
            Box(Modifier.offset { androidx.compose.ui.unit.IntOffset(start.roundToPx(), ToggleInset.roundToPx()) }.size(ToggleThumb).background(if (on) colors.thumbOn else colors.thumbOff, CircleShape))
        }
    }
}

/**
 * select.field.notif-hour-select: the r-pill, --surface-2 with a --line edge, 8/14 padding, 15px in the
 * interface face, at least 112px wide. Like Chromium's closed select, it is as wide as its longest option,
 * with the arrow at the left and the value just after it. Opens a plain list.
 */
@Composable
internal fun SelectField(shown: String, aria: String, options: List<Pair<Int, String>>, onPick: (Int) -> Unit) {
    val c = DashtanTheme.colors
    var open by remember { mutableStateOf(false) }
    var size by remember { mutableStateOf(IntSize.Zero) }
    val shape = RoundedCornerShape(DashtanDimens.rLg)
    Box {
        CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
            Row(
                Modifier.widthIn(min = 112.dp).heightIn(min = 44.dp).background(c.surface2, shape).border(1.dp, c.line, shape)
                    .onSizeChanged { size = it }.clickable(role = Role.DropdownList) { open = true }.semantics { contentDescription = "$aria: $shown" }
                    .padding(horizontal = 14.dp, vertical = 8.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(SelectArrowGap),
            ) {
                DIcon("chevron_down", SelectArrow, tint = c.text)
                // Every option laid in the same place, unseen, so the box takes the longest one's width.
                Box {
                    options.forEach { (_, label) -> Text(label, Modifier.alpha(0f), fontSize = SelectText, color = c.text, maxLines = 1) }
                    Text(shown, fontSize = SelectText, color = c.text, maxLines = 1)
                }
            }
        }
        if (open) SelectMenu(size.width, size.height, options, options.firstOrNull { it.second == shown }?.first, { open = false }, onPick)
    }
}

private val SelectText = 15.sp
private val SelectArrow = 16.dp
private val SelectArrowGap = 12.dp

/** One `<li><b>lead</b> — text</li>`. */
internal data class BulletItem(val lead: String, val text: String)

/** The `<li>` text: the lead in bold, then « — » and the rest. */
internal fun bulletText(item: BulletItem): AnnotatedString = buildAnnotatedString {
    withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(item.lead) }
    append(" — ")
    append(item.text)
}

/** Options for [BulletList]: the list's type ([size], [line]) and the gap between items. */
internal data class BulletListStyle(val size: androidx.compose.ui.unit.TextUnit, val line: androidx.compose.ui.unit.TextUnit, val gap: Dp)

/** The ul's 18px inline-start padding, and where Chromium draws a disc in it (a 5px disc, its centre 12.5px before the text). */
private val BulletInset = 18.dp
private val BulletDisc = 5.dp
private val BulletGap = 10.dp

/** A `<ul>` (disc markers, `padding-inline-start:18px`) of [BulletItem]s; each disc sits on its item's first line. */
@Composable
internal fun BulletList(items: List<BulletItem>, style: BulletListStyle) {
    val c = DashtanTheme.colors
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(style.gap)) {
        items.forEach { item ->
            val disc = c.text
            Text(bulletText(item), Modifier.fillMaxWidth().padding(start = BulletInset).drawBehind {
                val r = BulletDisc.toPx() / 2
                val firstLine = style.line.toPx() / 2
                val x = BulletGap.toPx() + r
                val cx = if (layoutDirection == androidx.compose.ui.unit.LayoutDirection.Rtl) size.width + x else -x
                drawCircle(disc, r, Offset(cx, firstLine))
            }, style = cssLine(style.size, style.line), color = c.text)
        }
    }
}
