package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The app lock's pieces (LockSettings.jsx inline in Settings, and components.jsx LockScreen), each a
 * port of one index.css rule or inline style, named after it (as SheetControls.kt does for the day sheet):
 *   SettingsDisclosurePanel   .settings-disclosure-panel (the 2px rule along the start edge)
 *   LockIntro                 .notif-desc.notif-page-intro inside it
 *   LockStatus / LockStatusIcon   .lock-status, .lock-status-icon(.is-on), .notif-desc(.lock-status-active)
 *   LockFields / LockWarn / LockActions   .lock-fields, .lock-warn, .lock-actions
 *   PinField                  .field as a PIN input (masked, digits, LTR value, the sentence placeholder at the start)
 *   LockDecoyCard / LockDecoyActive   `.lock-settings-inline .lock-card-decoy`, .lock-decoy-head/-desc/-active
 *   LockScreenGlyph           LockScreen's 56px round glyph
 * Buttons are ButtonControls.kt's `PwaButton`. Words come from i18n keys and icons from the generators;
 * nothing here is a default Material part.
 */

/** --panel-rule: color-mix(currentColor 18%), the hairline tint the Settings panels use. */
@Composable
private fun panelRule() = DashtanTheme.colors.text.copy(alpha = 0.18f)

/** .settings-disclosure-panel: a 2px rule on the start edge, the content 14px in from it, 14px below. */
@Composable
internal fun SettingsDisclosurePanel(content: @Composable ColumnScope.() -> Unit) {
    val rule = panelRule()
    Column(
        Modifier.fillMaxWidth().padding(bottom = 14.dp).drawBehind {
            val w = 2.dp.toPx()
            val x = if (layoutDirection == LayoutDirection.Rtl) size.width - w / 2 else w / 2
            drawLine(rule, Offset(x, 0f), Offset(x, size.height), strokeWidth = w)
        }.padding(start = 2.dp + 14.dp),
        content = content,
    )
}

/** `.settings-disclosure-panel .notif-page-intro`: 12px dim, 1.8, justified, 10px above the status. */
@Composable
internal fun LockIntro(text: String) {
    Text(text, Modifier.fillMaxWidth().padding(bottom = 10.dp), fontSize = DashtanDimens.fsSm, lineHeight = 21.6.sp,
        color = DashtanTheme.colors.textDim, textAlign = TextAlign.Justify)
}

/** .lock-status-icon: a 38px round chip, --surface-2 and dim; on, the signal tints (`.is-on`). The glyph is IcoLock at its 20px default. */
@Composable
internal fun LockStatusIcon(on: Boolean) {
    val c = DashtanTheme.colors
    Box(Modifier.size(38.dp).background(if (on) c.signalSoft else c.surface2, CircleShape), contentAlignment = Alignment.Center) {
        DIcon("lock", 20.dp, tint = if (on) c.signalOnSoft else c.textDim)
    }
}

/** .lock-status: the chip, the state line (.notif-desc, the signal colour when on), then [action] at the end edge (`.lock-inline-btn`). */
@Composable
internal fun LockStatus(on: Boolean, text: String, action: (@Composable () -> Unit)?) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        LockStatusIcon(on)
        Text(text, Modifier.weight(1f).padding(top = 2.dp), fontSize = DashtanDimens.fsSm, lineHeight = 18.sp, color = if (on) c.signal else c.textDim)
        action?.invoke()
    }
}

/** .lock-fields: a column, 12px between children and 12px above. */
@Composable
internal fun LockFields(content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().padding(top = 12.dp), verticalArrangement = Arrangement.spacedBy(12.dp), content = content)
}

/** .lock-warn: an outline in --warning (no fill), 8px corners, 10/12 padding, 12px text at 1.8. */
@Composable
internal fun LockWarn(text: AnnotatedString) {
    val c = DashtanTheme.colors
    Text(text, Modifier.fillMaxWidth().border(1.dp, c.signal, RoundedCornerShape(8.dp)).padding(horizontal = 12.dp, vertical = 10.dp),
        fontSize = DashtanDimens.fsSm, lineHeight = 21.6.sp, color = c.text)
}

/** .lock-actions: the buttons side by side, 8px apart, each taking an equal share (`.lock-actions .btn{flex:1}`; give each `Modifier.weight(1f)`). */
@Composable
internal fun LockActions(content: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp), content = content)
}

/** The look of a PIN [PinField]: the settings field, or LockScreen's inline style (22px, 8px tracking, centred, 12px padding). */
internal class PinFieldStyle(val fontSize: TextUnit, val tracking: TextUnit, val padding: Dp, val centred: Boolean) {
    companion object {
        /** .field: 14px, .05em tracking, 13px padding; the line box is the mono face's `normal` (1.2). */
        val Settings = PinFieldStyle(14.sp, 0.7.sp, 13.dp, centred = false)
        val LockScreen = PinFieldStyle(22.sp, 8.sp, 12.dp, centred = true)
    }
}

/**
 * .field as a PIN input: --surface-2 with a --line edge (--line-strong while focused), the 20px pill
 * radius, masked digits written left to right, and the placeholder sentence in the interface face at
 * the start edge while empty (`.field::placeholder`). The caller normalises digits (LockModel.normalizePin).
 * The backup passphrase uses it too, with [keyboard] = Password: the same masked .field, any characters.
 */
@Composable
internal fun PinField(value: String, placeholder: String?, onValueChange: (String) -> Unit, modifier: Modifier = Modifier.fillMaxWidth(),
                      style: PinFieldStyle = PinFieldStyle.Settings, keyboard: KeyboardType = KeyboardType.NumberPassword, onDone: () -> Unit = {}) {
    val c = DashtanTheme.colors
    val source = remember { MutableInteractionSource() }
    val focused by source.collectIsFocusedAsState()
    val shape = RoundedCornerShape(DashtanDimens.rLg)
    val line = style.fontSize * 1.2f
    val text = TextStyle(fontSize = style.fontSize, lineHeight = line, letterSpacing = style.tracking, color = c.text,
        textDirection = TextDirection.Ltr, textAlign = if (style.centred) TextAlign.Center else TextAlign.Left)
    BasicTextField(value, onValueChange, modifier, singleLine = true, textStyle = text, cursorBrush = SolidColor(c.text),
        visualTransformation = PasswordVisualTransformation(), interactionSource = source,
        keyboardOptions = KeyboardOptions(keyboardType = keyboard, autoCorrectEnabled = false, imeAction = ImeAction.Done),
        keyboardActions = KeyboardActions(onDone = { onDone() }),
        decorationBox = { inner ->
            Box(Modifier.fillMaxWidth().background(c.surface2, shape).border(1.dp, if (focused) c.lineStrong else c.line, shape)
                .padding(style.padding), contentAlignment = Alignment.CenterStart) {
                if (value.isEmpty() && placeholder != null) Text(placeholder, Modifier.fillMaxWidth(), fontSize = style.fontSize, lineHeight = line,
                    color = c.textDim, textAlign = if (style.centred) TextAlign.Center else TextAlign.Start, maxLines = 1)
                inner()
            }
        })
}

/** `.lock-settings-inline .lock-card-decoy`: a rule above (the panel tint), 14px either side of it; the heading (13px, 600), the description (.notif-desc at 1.8, 12px below). */
@Composable
internal fun LockDecoyCard(heading: String, desc: AnnotatedString, content: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    val rule = panelRule()
    Column(Modifier.fillMaxWidth().padding(top = 14.dp).drawBehind {
        drawLine(rule, Offset(0f, 0.5.dp.toPx()), Offset(size.width, 0.5.dp.toPx()), strokeWidth = 1.dp.toPx())
    }.padding(top = 14.dp)) {
        Text(heading, Modifier.padding(bottom = 6.dp), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, color = c.text)
        Text(desc, Modifier.fillMaxWidth().padding(bottom = 12.dp), fontSize = DashtanDimens.fsSm, lineHeight = 21.6.sp, color = c.textDim)
        content()
    }
}

/** .lock-decoy-active: the dim 13px label at the start, the action at the end. */
@Composable
internal fun LockDecoyActive(label: String, action: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(label, Modifier.weight(1f), fontSize = 13.sp, color = DashtanTheme.colors.textDim)
        action()
    }
}

/** LockScreen's glyph: a 56px circle in --surface (the page itself in dark, so it reads bare) holding IcoLock at 26px in the signal colour. */
@Composable
internal fun LockScreenGlyph() {
    val c = DashtanTheme.colors
    Box(Modifier.size(56.dp).background(c.surface, CircleShape), contentAlignment = Alignment.Center) { DIcon("lock", 26.dp, tint = c.signal) }
}
