package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Popup
import androidx.compose.ui.window.PopupProperties
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/**
 * The open list of a select (onboarding's date selects, SelectField). The PWA's open `<select>` is the
 * browser's own picker, which has no design to port, so this draws it in the app's tokens rather than
 * Material's DropdownMenu (2026-11-12): --surface, a --line edge, the 14px corner, 44px rows in the
 * interface face, the chosen one in weight 600 and the signal colour. Opens under its field, at least
 * as wide, and scrolls past 320dp.
 */
@Composable
internal fun SelectMenu(
    anchorWidthPx: Int,
    anchorHeightPx: Int,
    options: List<Pair<Int, String>>,
    selected: Int?,
    onDismiss: () -> Unit,
    onPick: (Int) -> Unit,
    /** As wide as its longest option (at least the anchor), not as wide as the screen allows: for a small anchor. */
    fitContent: Boolean = false,
) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rMd)
    val minWidth = with(LocalDensity.current) { anchorWidthPx.toDp() }
    Popup(alignment = Alignment.TopStart, offset = IntOffset(0, anchorHeightPx + 4), onDismissRequest = onDismiss,
        properties = PopupProperties(focusable = true)) {
        Column(
            (if (fitContent) Modifier.width(androidx.compose.foundation.layout.IntrinsicSize.Max) else Modifier)
                .widthIn(min = minWidth).heightIn(max = 320.dp).clip(shape).background(c.surface).border(1.dp, c.line, shape)
                .verticalScroll(rememberScrollState()).padding(vertical = 4.dp),
        ) {
            options.forEach { (value, label) ->
                val on = value == selected
                Text(label, Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button) { onDismiss(); onPick(value) }
                    .semantics { this.selected = on }.padding(horizontal = 16.dp, vertical = 12.dp),
                    fontSize = DashtanDimens.fsBase, fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal,
                    color = if (on) c.signal else c.text, maxLines = 1)
            }
        }
    }
}
