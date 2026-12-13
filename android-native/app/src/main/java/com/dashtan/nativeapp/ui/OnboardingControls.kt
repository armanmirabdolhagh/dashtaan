package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * Onboarding's own pieces (Onboarding.jsx's inline styles), named after what they are, as SheetControls.kt
 * names its rules. The buttons are ButtonControls.kt's `PwaButton` (.btn-signal, .btn-ghost, .btn-sm) and
 * the calendar switch is SheetControls.kt's `SegToggle` (.seg-toggle):
 *   PreventGateWarning   the prevent gate's FAM warning: 13px at 1.9, 12px padding, 18px below
 *   PrecautionBox        the effort step's precaution: 12px at 1.6, 10px padding, 12px above
 * Both sit on --signal-soft with a 1px DASHED --signal-line edge and 8px corners, text at the start edge.
 * (Their `color:var(--oxide)` names a token index.css never defines, so the text keeps --text.)
 */

/** The dashed signal box both use. */
@Composable
private fun DashedSignalBox(text: AnnotatedString, fontSize: Float, lineHeight: Float, padding: Float, modifier: Modifier) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(8.dp)
    Box(modifier.fillMaxWidth().clip(shape).background(c.signalSoft).dashedBorder(c.signalLine, 8.dp).padding(padding.dp)) {
        Text(text, Modifier.fillMaxWidth(), fontSize = fontSize.sp, lineHeight = lineHeight.sp, color = c.text, textAlign = TextAlign.Start)
    }
}

/** Onboarding.jsx preventGate's warning box. */
@Composable
internal fun PreventGateWarning(text: String) =
    DashedSignalBox(AnnotatedString(text), fontSize = 13f, lineHeight = 13f * 1.9f, padding = 12f, modifier = Modifier.padding(bottom = 18.dp))

/** Onboarding.jsx effort's precaution box (the shipped flow's prevent-mode precaution). */
@Composable
internal fun PrecautionBox(text: AnnotatedString) =
    DashedSignalBox(text, fontSize = 12f, lineHeight = 12f * 1.6f, padding = 10f, modifier = Modifier.padding(top = 12.dp))
