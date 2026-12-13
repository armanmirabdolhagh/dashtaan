package com.dashtan.nativeapp.ui

import android.content.Intent
import android.net.Uri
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
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/**
 * The Iranian help lines (src/crisisLines.js, 2026-11-15): under the privacy page's safety note and under
 * the «see a doctor» note of the low-mood and anxiety symptom cards. A tap opens the dialler with the
 * number filled in; nothing is called until she presses call. The copy is unreviewed crisis copy.
 */
object CrisisLineData {
    data class Line(val number: String, val descKey: String)
    val LINES = listOf(
        Line("123", "crisisLines.desc.social"),
        Line("1480", "crisisLines.desc.counsel"),
        Line("115", "crisisLines.desc.medical"),
        Line("110", "crisisLines.desc.police"),
    )
    val SYMPTOMS = setOf("depression", "anxiety")
    /** `crisisLinesShown` (crisisLines.js): Persian only. Iranian numbers under a Persian heading help no one
     *  else, so every other locale gets one line pointing at her own country's emergency number (pre-review G2). */
    val LOCALES = setOf("fa")
    fun shown(locale: String): Boolean = locale.split('-', '_').first().lowercase() in LOCALES
}

@Composable
fun CrisisLines(modifier: Modifier = Modifier) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    val shown = CrisisLineData.shown(LocalLocale.current)
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.surface2).border(1.dp, c.line, RoundedCornerShape(8.dp))
        .padding(horizontal = 13.dp, vertical = 11.dp)) { // .crisis-lines 12/10 + the 1px border
        Text(tr(if (shown) "crisisLines.header.title" else "crisisLines.generic.line"), fontSize = 12.sp, lineHeight = 21.6.sp, fontWeight = FontWeight.Medium, color = c.text)
        if (shown) CrisisLineData.LINES.forEach { line ->
            Row(Modifier.heightIn(min = 44.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.heightIn(min = 44.dp).widthIn(min = 56.dp).clip(RoundedCornerShape(6.dp))
                    .clickable { runCatching { ctx.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${line.number}"))) } },
                    contentAlignment = Alignment.Center) {
                    Text(com.dashtan.nativeapp.core.LocaleDigits.toLocaleDigits(line.number), fontSize = 15.sp, fontWeight = FontWeight.SemiBold, color = c.signalText)
                }
                Text(tr(line.descKey), fontSize = 12.sp, lineHeight = 21.6.sp, color = c.textDim, modifier = Modifier.weight(1f))
            }
        }
    }
}
