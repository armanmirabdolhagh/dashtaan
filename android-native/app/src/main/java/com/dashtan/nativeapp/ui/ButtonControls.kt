package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The PWA's buttons (index.css `.btn` and its variants), shared by every screen that ports them:
 *   PwaButton / BtnKind   .btn, .btn-signal, .btn-ghost, .btn-quiet, .btn-danger, `.btn[disabled]`, .btn-sm,
 *                         and inside an open Data row (LocalOnInk) `.data-row-body .btn-*`
 * Not a Material button: no ripple tint, elevation or minimum-width rules of its own.
 */

/** The .btn variants. [Plain] is a bare `.btn`: the class sets no background, so Chromium's own button face shows (#EFEFEF, black text). */
internal enum class BtnKind { Plain, Signal, Ghost, Quiet, Danger }

/** Chromium's default button colours (ButtonFace / ButtonText in its light scheme), which a bare `.btn` keeps. */
private val UaButtonFace = Color(0xFFEFEFEF)
private val UaButtonText = Color(0xFF000000)

/** A button's line box: Chromium's `line-height:normal` for Vazirmatn at 14px, measured on the PWA's frame. */
private val BtnLine = 21.sp

/**
 * .btn: a pill (r-full), 15px padding, 14px weight 500, a 16px icon 8px before the label; full width
 * unless [modifier] says otherwise (`.lock-inline-btn`, the lock screen's 180px). Signal is the CTA
 * fill (ink on light, smoke on dark, since the redesign), ghost is filled (--surface-2, --line), quiet
 * is an outline (--line-strong), danger an outline in the signal colour, so a destructive action never
 * reads as the main one. [ink] recolours the label alone (`.lock-danger-text`). Disabled is
 * `.btn[disabled]`. [small] is .btn-sm (9/14 padding, 12px).
 */
@Composable
internal fun PwaButton(
    label: String, icon: String?, kind: BtnKind, enabled: Boolean = true, small: Boolean = false,
    modifier: Modifier = if (small) Modifier else Modifier.fillMaxWidth(), ink: Color? = null, onClick: () -> Unit,
) {
    val c = DashtanTheme.colors
    val onInk = LocalOnInk.current
    val (fill, edge, text) = when {
        !enabled -> Triple(c.surface2, c.lineStrong, c.textDim)
        kind == BtnKind.Plain -> Triple(UaButtonFace, Color.Transparent, UaButtonText)
        kind == BtnKind.Signal -> Triple(c.cta, c.cta, c.ctaText)
        kind == BtnKind.Danger -> Triple(Color.Transparent, c.signalLine, c.signal)
        kind == BtnKind.Ghost && onInk -> Triple(Color.White.copy(alpha = 0.1f), Color.White.copy(alpha = 0.25f), DataInk.text)
        kind == BtnKind.Ghost -> Triple(c.surface2, c.line, c.text)
        onInk -> Triple(Color.Transparent, Color.White.copy(alpha = 0.4f), DataInk.text)
        else -> Triple(Color.Transparent, c.lineStrong, c.text)
    }
    val tint = if (enabled) ink ?: text else text
    Row(
        modifier.heightIn(min = 44.dp).alpha(if (enabled) 1f else 0.6f).clip(CircleShape).background(fill).border(1.dp, edge, CircleShape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = if (small) 14.dp else 15.dp, vertical = if (small) 9.dp else 15.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
    ) {
        icon?.let { DIcon(it, 16.dp, tint = tint) }
        // `text-align:center`: a label that wraps keeps every line centred.
        Text(withArrowFont(label), fontSize = if (small) DashtanDimens.fsSm else DashtanDimens.fsBase, lineHeight = BtnLine, fontWeight = FontWeight.Medium, color = tint,
            textAlign = TextAlign.Center)
    }
}

/**
 * L7 (2026-12-26): Vazirmatn has no arrows (U+2190–U+21FF), so a label's «←» was drawn by whatever font Android fell
 * back to: thin and small, where the PWA's is bold and short. Each run of arrows is set in the system sans-serif, bold;
 * every other run keeps the Text's own font. One string, one Text, so the key stays whole and the word order is the
 * bundle's. Swift twin: `withArrowFont` in DashtanTheme.swift (iOS's L6).
 */
internal fun withArrowFont(text: String): AnnotatedString = buildAnnotatedString {
    var i = 0
    while (i < text.length) {
        val arrow = text[i].code in 0x2190..0x21FF
        var j = i
        while (j < text.length && (text[j].code in 0x2190..0x21FF) == arrow) j++
        if (arrow) withStyle(SpanStyle(fontFamily = FontFamily.SansSerif, fontWeight = FontWeight.Bold)) { append(text.substring(i, j)) }
        else append(text.substring(i, j))
        i = j
    }
}
