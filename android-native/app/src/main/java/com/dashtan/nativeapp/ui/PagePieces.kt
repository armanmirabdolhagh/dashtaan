package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

// The building blocks of the archive pages (breast check, doctor, tests, the report): one set, so the
// four pages read as one kind of page. Settings and the Data tab keep their own, older private copies.

@Composable
internal fun PageTitle(text: String, icon: String? = null) {
    val c = DashtanTheme.colors
    Row(Modifier.padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        icon?.let { DIcon(it, 18.dp, tint = c.signalText) }
        Text(text, fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text)
    }
}

@Composable
internal fun PageHeading(text: String) = Text(text, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = DashtanTheme.colors.text)

@Composable
internal fun PageText(text: String, dim: Boolean = false) =
    Text(text, fontSize = DashtanDimens.fsSm, color = if (dim) DashtanTheme.colors.textDim else DashtanTheme.colors.text, lineHeight = 23.sp)

@Composable
internal fun PageBullets(points: List<String>) = points.forEach { PageText("• $it") }

/** A card (.bc-card / .card): the outlined block a section sits in. [tinted] fills it --surface-2; [fill] names another fill. */
@Composable
internal fun PageCard(tinted: Boolean = false, fill: Color? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(17.dp)).background(fill ?: if (tinted) c.surface2 else Color.Transparent)
            .border(1.dp, c.line, RoundedCornerShape(17.dp)).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp), content = content,
    )
}

/**
 * A full-width pill button: filled when primary (.btn-signal, which the redesign made the CTA pill: white in dark, ink in light),
 * outlined otherwise. [line] is the label's line height: a `<button>`'s `normal` unless the PWA draws this one as a
 * `<label class="btn">` (the file pickers), which inherits the body's 1.8.
 */
@Composable
internal fun PageButton(label: String, primary: Boolean = false, enabled: Boolean = true, icon: String? = null,
    line: androidx.compose.ui.unit.TextUnit = CssNormalLine, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Row(
        Modifier.fillMaxWidth().heightIn(min = 46.dp).clip(CircleShape)
            .then(if (primary && enabled) Modifier.background(c.cta) else Modifier.border(1.dp, c.line, CircleShape))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick).padding(horizontal = 14.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally),
    ) {
        val tint = if (primary && enabled) c.ctaText else if (enabled) c.text else c.textDim
        icon?.let { DIcon(it, 16.dp, tint = tint) }
        Text(label, style = cssLine(DashtanDimens.fsBase, line), fontWeight = FontWeight.Medium, color = tint)
    }
}

/** A selectable chip (.symp-chip); selection is announced, not only coloured. */
@Composable
internal fun PageChip(label: String, on: Boolean, modifier: Modifier = Modifier, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Box(
        modifier.heightIn(min = 44.dp).clip(CircleShape).background(if (on) c.signal else c.surface2)
            .clickable(role = Role.Button, onClick = onClick).semantics { selected = on }.padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center,
    ) { Text(label, fontSize = DashtanDimens.fsSm, color = if (on) Color.White else c.text) }
}

/** A .notif-row: label, description and a switch; the whole row toggles. */
@Composable
internal fun PageSwitchRow(label: String, desc: String, on: Boolean, onChange: (Boolean) -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Switch) { onChange(!on) }, verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
            PageText(desc, dim = true)
        }
        CssToggle(on, label, onChange, ToggleColors(trackOff = c.surface2, trackOn = c.signal, thumbOff = c.text, thumbOn = Color.White))
    }
}

/** A 44dp icon button with a spoken label (the × / trash of a history row). */
@Composable
internal fun PageIconButton(icon: String, aria: String, onClick: () -> Unit) {
    Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = aria },
        contentAlignment = Alignment.Center) { DIcon(icon, 18.dp, tint = DashtanTheme.colors.text) }
}

/** .archive-add-fab's fill and glyph: --almond and --ink, the same in both themes. */
private val FAB_FILL = Color(0xFFEDDCC6)
private val FAB_INK = Color(0xFF141414)

/**
 * .archive-toolbar: the page's intro (or its sub-tabs) with the round «+» on the far side. The «+» submits
 * the form below it, as the PWA's `<button form=…>` does — the form has no add button of its own.
 */
@Composable
internal fun ArchiveToolbar(fabLabel: String, onAdd: () -> Unit, leading: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().padding(bottom = 4.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        leading()
        Box(Modifier.size(44.dp).clip(CircleShape).background(FAB_FILL).clickable(role = Role.Button, onClick = onAdd).semantics { contentDescription = fabLabel },
            contentAlignment = Alignment.Center) { DIcon("plus", 22.dp, FAB_INK) }
    }
}
