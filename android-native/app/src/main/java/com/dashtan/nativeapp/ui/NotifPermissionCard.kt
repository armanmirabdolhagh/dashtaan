package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/** What Calendar needs to draw the notification ask (NotifPermissionPrompt decides whether it is due). */
data class NotifAsk(val onAllow: () -> Unit, val onLater: () -> Unit)

/**
 * src/NotifPermissionCard.jsx (`.notif-ask`, 2026-12-25): what reminders are for, before the system dialog.
 * --surface-2, a --line edge, --r-md, 16 inside; the title --fs-md 700 with the bell, the body --fs-sm at 1.9,
 * then «روشن کن» and «فعلاً نه» side by side, each at least 44 tall.
 */
@Composable
internal fun NotifPermissionCard(ask: NotifAsk) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rMd)
    Column(
        Modifier.padding(bottom = 14.dp).fillMaxWidth().clip(shape).background(c.surface2).border(1.dp, c.line, shape).padding(17.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
            modifier = Modifier.semantics { heading() }) {
            DIcon("notification", 20.dp, tint = c.text)
            Text(tr("notifAsk.card.title"), fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text)
        }
        Text(tr("notifAsk.card.body"), style = cssLine(DashtanDimens.fsSm, 1.9.em), color = c.text,
            modifier = Modifier.padding(top = 8.dp, bottom = 14.dp))
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PwaButton(tr("notifAsk.card.allow"), null, BtnKind.Signal, small = true, modifier = Modifier.weight(1f).heightIn(min = 44.dp), onClick = ask.onAllow)
            PwaButton(tr("notifAsk.card.later"), null, BtnKind.Ghost, small = true, modifier = Modifier.weight(1f).heightIn(min = 44.dp), onClick = ask.onLater)
        }
    }
}
