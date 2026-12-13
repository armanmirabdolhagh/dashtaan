package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The fast log's pieces (FastLog.jsx), each a port of one index.css rule, named after it (as
 * SheetControls.kt does for the rest of the day sheet):
 *   FastLogPanelBox   .quicklog-panel + .quicklog-head (.quicklog-title, .quicklog-saves)
 *   FastLogRow        .quicklog-row + .quicklog-row-label (a --line rule under every row but the last)
 *   FastLogBbt        .quicklog-bbt + .ql-unit
 *   FastLogNote       .quicklog-note
 *   FastLogSetup      .quicklog-setup, -title, -text (its button is a .btn-ghost PwaButton)
 * The controls inside the rows are the day sheet's own (FlowControl, EnergyControl, PainCard…), as the
 * PWA's fast log reuses its day-editor components. Words come from i18n keys; nothing here is a
 * default Material part.
 */

/** .quicklog-panel: a 1.5px --signal-line outline, 22px corners, 14/16/12 padding, 22px below; its head is the title (14px, 800) and «خودکار ذخیره می‌شه» (10px dim) on one baseline. */
@Composable
internal fun FastLogPanelBox(title: String, saves: String, content: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    Column(Modifier.fillMaxWidth().padding(bottom = 22.dp).border(1.5.dp, c.signalLine, RoundedCornerShape(22.dp))
        .padding(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 12.dp).semantics { contentDescription = title }) {
        Row(Modifier.fillMaxWidth().padding(bottom = 2.dp), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(title, Modifier.weight(1f), fontSize = DashtanDimens.fsBase, lineHeight = 25.2.sp, fontWeight = FontWeight.ExtraBold, color = c.text)
            Text(saves, fontSize = DashtanDimens.fs2xs, lineHeight = 18.sp, color = c.textDim)
        }
        content()
    }
}

/** .quicklog-row: 16px above and below, a --line rule under it unless it is the [last]; its label (12px, 500, --text) 10px above the control. */
@Composable
internal fun FastLogRow(label: String, last: Boolean, content: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    Column(Modifier.fillMaxWidth()) {
        Column(Modifier.fillMaxWidth().padding(vertical = 16.dp)) {
            Text(label, Modifier.padding(bottom = 10.dp), fontSize = DashtanDimens.fsSm, lineHeight = 21.6.sp, fontWeight = FontWeight.Medium, color = c.text)
            content()
        }
        if (!last) Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
    }
}

/** .quicklog-bbt: the temperature field, then its unit hint (12px dim), 10px apart. */
@Composable
internal fun FastLogBbt(field: @Composable () -> Unit, unit: String) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        field()
        Text(unit, fontSize = DashtanDimens.fsSm, color = DashtanTheme.colors.textDim)
    }
}

/** .quicklog-note: 12px dim at 1.85, justified, 10px under the control (2px in from either side). */
@Composable
internal fun FastLogNote(text: String) {
    Text(text, Modifier.fillMaxWidth().padding(top = 10.dp, start = 2.dp, end = 2.dp), fontSize = DashtanDimens.fsSm, lineHeight = 22.2.sp,
        color = DashtanTheme.colors.textDim, textAlign = TextAlign.Justify)
}

/** .quicklog-setup: --surface-2 with a --line edge, 12px corners, 14px padding, 14px above; the title (12px, 500), the text (12.5px dim at 1.9, justified, 12px above the button). */
@Composable
internal fun FastLogSetup(title: String, text: String, button: @Composable () -> Unit) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(12.dp)
    Column(Modifier.fillMaxWidth().padding(top = 14.dp).clip(shape).background(c.surface2).border(1.dp, c.line, shape).padding(15.dp)) { // 14 + the 1px border
        Text(title, Modifier.padding(bottom = 6.dp), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.text)
        Text(text, Modifier.fillMaxWidth().padding(bottom = 12.dp), fontSize = 12.5.sp, lineHeight = 23.75.sp, color = c.textDim, textAlign = TextAlign.Justify)
        button()
    }
}
