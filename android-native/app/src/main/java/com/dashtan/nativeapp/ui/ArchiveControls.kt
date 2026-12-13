package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import com.dashtan.nativeapp.ui.theme.Vazirmatn

/*
 * The doctor and test archives' shared pieces, each a port of one index.css rule (DoctorPage.jsx,
 * TestsPage.jsx), named after it as SheetControls.kt does for the day sheet:
 *   ArchiveListHead    .archive-list-head (+ its dim count)
 *   ArchiveSearch      .archive-search, .archive-search-icon, .archive-search-input, .archive-search-clear
 *   ArchiveDoctorCard  .archive-doctor-card, -avatar, -name, -badge, -meta, -phone-link, .archive-remove-btn
 *   ArchiveEmpty       .archive-empty
 * Words come from i18n keys and glyphs from the icon generator; nothing here is a default Material part.
 */

/** --r-pill, the search field's corner. */
private val RPill = 20.dp

/** .archive-list-head: a dim glyph, the label (--fs-base, 700), and, if given, a dim --fs-xs count after it. */
@Composable
internal fun ArchiveListHead(icon: String, label: String, count: String? = null) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().padding(top = 22.dp, bottom = 12.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        DIcon(icon, 16.dp, tint = c.textDim)
        Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
        if (count != null) Text(count, fontSize = DashtanDimens.fsXs, color = c.textDim, maxLines = 1, softWrap = false)
    }
}

/**
 * .archive-search: a 48dp pill on --surface-2, borderless at rest; focused, it lifts to --surface with
 * a --signal border and a soft signal ring, and the leading glyph turns --signal-text. Its own 36dp
 * round clear button while there is text (the PWA's replaces WebKit's).
 */
@Composable
internal fun ArchiveSearch(value: String, onChange: (String) -> Unit, placeholder: String, clearAria: String) {
    val c = DashtanTheme.colors
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    val shape = RoundedCornerShape(RPill)
    Box(Modifier.fillMaxWidth().padding(bottom = 14.dp)
        .then(if (focused) Modifier.border(3.dp, c.signal.copy(alpha = 0.22f), RoundedCornerShape(RPill + 3.dp)).padding(3.dp) else Modifier.padding(3.dp))) {
        BasicTextField(value, onChange, Modifier.fillMaxWidth().semantics { contentDescription = placeholder },
            singleLine = true, interactionSource = interaction, cursorBrush = SolidColor(c.signal),
            textStyle = TextStyle(fontFamily = Vazirmatn, fontSize = DashtanDimens.fsBase, lineHeight = 21.sp, color = c.text),
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
            decorationBox = { field ->
                Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(shape).background(if (focused) c.surface else c.surface2)
                    .border(1.dp, if (focused) c.signal else Color.Transparent, shape),
                    verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.padding(start = 16.dp, end = 12.dp)) { DIcon("search", 18.dp, tint = if (focused) c.signalText else c.textDim) }
                    Box(Modifier.weight(1f).padding(vertical = 12.dp)) {
                        if (value.isEmpty()) Text(placeholder, fontSize = DashtanDimens.fsBase, color = c.textDim, maxLines = 1)
                        field()
                    }
                    if (value.isNotEmpty()) Box(Modifier.padding(end = 6.dp).size(36.dp).clip(CircleShape)
                        .clickable(role = Role.Button) { onChange("") }.semantics { contentDescription = clearAria },
                        contentAlignment = Alignment.Center) { DIcon("close", 16.dp, tint = c.textDim) }
                    else Box(Modifier.size(48.dp))
                }
            })
    }
}

/** One doctor as .archive-doctor-card shows her: the words already in the reader's language. */
internal data class DoctorCard(
    val name: String,
    /** «پیشنهادی» for a suggested entry, else null. */
    val badge: String?,
    /** Each number as shown, and what to dial; joined by [phoneSeparator]. */
    val phones: List<Pair<String, String>>,
    val phoneSeparator: String,
    val address: String,
    val removeAria: String,
)

/**
 * .archive-doctor-card: --surface-2, --r-card corners, 16×18 padding, 12 below; the empty 52dp avatar
 * ring (1.5px --line-strong), then the name (--fs-base, 600) with its badge (--fs-xs, dim), then the
 * meta lines (--fs-sm, dim, line-height 1.8): a call glyph and the numbers (left-to-right, each one
 * dials), a pin glyph and the address. The bin (.archive-remove-btn, 44dp, dim) closes the row.
 */
@Composable
internal fun ArchiveDoctorCard(d: DoctorCard, onDial: (String) -> Unit, onRemove: () -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 12.dp).clip(RoundedCornerShape(DashtanDimens.rCard)).background(c.surface2)
        .padding(horizontal = 18.dp, vertical = 16.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(52.dp).border(1.5.dp, c.lineStrong, CircleShape))
        Column(Modifier.weight(1f)) {
            Text(buildAnnotatedString {
                append(d.name)
                if (d.badge != null) {
                    append(" ")
                    withStyle(SpanStyle(fontSize = DashtanDimens.fsXs, fontWeight = FontWeight.Normal, color = c.textDim)) { append(d.badge) }
                }
            }, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.SemiBold, color = c.text, lineHeight = 24.sp)
            Column(Modifier.padding(top = 4.dp)) {
                if (d.phones.isNotEmpty()) MetaLine("call") {
                    // Each number reads left to right (dir="ltr" on its link); the list runs in her direction.
                    Row {
                        d.phones.forEachIndexed { i, (shown, dial) ->
                            if (i > 0) MetaText(d.phoneSeparator)
                            MetaText(shown, Modifier.clickable(role = Role.Button) { onDial(dial) }, ltr = true)
                        }
                    }
                }
                if (d.address.isNotEmpty()) MetaLine("location_pin") { MetaText(d.address) }
            }
        }
        Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onRemove).semantics { contentDescription = d.removeAria },
            contentAlignment = Alignment.Center) { DIcon("trash", 16.dp, tint = c.textDim) }
    }
}

/** One .archive-doctor-meta line: a 12dp glyph 4dp before its text, the glyph on the text's first line. */
@Composable
private fun MetaLine(icon: String, text: @Composable () -> Unit) {
    Row(verticalAlignment = Alignment.Top) {
        Box(Modifier.padding(top = 5.dp, end = 4.dp)) { DIcon(icon, 12.dp, tint = DashtanTheme.colors.textDim) }
        text()
    }
}

@Composable
private fun MetaText(text: String, modifier: Modifier = Modifier, ltr: Boolean = false) =
    Text(text, modifier, fontSize = DashtanDimens.fsSm, color = DashtanTheme.colors.textDim, lineHeight = 21.6.sp,
        style = if (ltr) TextStyle(textDirection = TextDirection.Ltr) else TextStyle.Default)

/** .archive-empty: a centred dim --fs-sm line with 24×8 padding. */
@Composable
internal fun ArchiveEmpty(text: String) {
    Text(text, Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 24.dp), fontSize = DashtanDimens.fsSm,
        color = DashtanTheme.colors.textDim, textAlign = TextAlign.Center)
}
