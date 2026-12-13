package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * Settings pieces ported from index.css, one composable per rule, the way SheetControls.kt does it
 * for the day sheet. Settings-only; the in-card building blocks (OutlinedCard, RowHead) stay in
 * SettingsScreen.kt beside their only callers.
 */

/** The ink of an open language card: `.settings-row-language.is-open` turns the card black. */
object LangPanelInk {
    val Fill = Color.Black
    val Text = Color.White
    /** `.settings-lang-local` inside the open card: rgba(255,255,255,.6). */
    val Local = Color.White.copy(alpha = 0.6f)
}

/**
 * `.settings-lang-option` inside the open language card (index.css "Language, open"): the language
 * named in itself (`.settings-lang-native`, fs-base 500, 700 when chosen), her interface's name for
 * it underneath (`.settings-lang-local`, fs-sm) only when that differs, and a 20px signal radio ring
 * (`.settings-lang-radio`, 1.5px), filled when chosen. 44px tall, 6px block padding, no dividers.
 */
@Composable
fun LangOption(nativeName: String, localName: String?, on: Boolean, onClick: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onClick)
            .semantics { selected = on }.padding(vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(nativeName, fontSize = DashtanDimens.fsBase, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium, color = LangPanelInk.Text)
            localName?.let { Text(it, fontSize = DashtanDimens.fsSm, color = LangPanelInk.Local) }
        }
        LangRadio(on)
    }
}

/** `.settings-lang-radio`: a 20px ring in the signal colour (1.5px), filled with it when chosen. */
@Composable
fun LangRadio(on: Boolean) {
    val signal = DashtanTheme.colors.signal
    Box(Modifier.size(20.dp).clip(CircleShape).background(if (on) signal else Color.Transparent).border(1.5.dp, signal, CircleShape))
}

/**
 * settingsRows.jsx PageLinkRow as a bare `.notif-row.settings-row-link` inside an open panel (the
 * inline notification settings: 10px block padding, 12px gap): `.notif-label` (fs-base 500) over
 * `.notif-desc` (fs-sm dim, 2px above, line-height 1.5), then a 20px ‹ that flips in LTR.
 */
@Composable
fun NotifLinkRow(label: String, desc: String?, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    val ltr = LocalLayoutDirection.current == LayoutDirection.Ltr
    Row(
        Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = label }.padding(vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column(Modifier.weight(1f)) {
            Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Medium, color = c.text)
            desc?.let { Text(it, Modifier.padding(top = 2.dp), fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = (DashtanDimens.fsSm.value * 1.5f).sp) }
        }
        Box(Modifier.graphicsLayer { scaleX = if (ltr) -1f else 1f }) { DIcon("chevron_left", 20.dp, tint = c.text) }
    }
}
