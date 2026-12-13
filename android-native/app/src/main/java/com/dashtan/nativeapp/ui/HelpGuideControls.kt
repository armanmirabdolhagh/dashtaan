package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.paneTitle
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The guides drawer's pieces (HelpGuideModal.jsx), each a port of one index.css rule, named after it
 * (as SheetControls.kt does for the day sheet):
 *   HelpGuideSheet          .help-guide-overlay, .help-guide-drawer, .drawer-handle, .help-guide-inner
 *   HelpGuideHeader         .help-guide-header, -brand, -icon-badge, -title, -subtitle, -close-btn (an .iconbtn)
 *   HelpChips / HelpChip    .help-switcher-chips, .help-chip(.is-active)
 *   HelpStepCard            .help-step-card, -meta, -badge, .help-replay-link, -title, -desc
 *   HelpProTip              .help-pro-tip, -tag, -text (dashed edge)
 *   HelpGuideFooter / HelpDots / HelpActionButton   .help-guide-footer, .help-dots, .help-dot, .help-btn-prev/-next
 * Words come from i18n keys (the × and 💡 too) and icons from the generators; nothing here is a default
 * Material part. Not ported: the overlay's 6px backdrop blur.
 */

/** A dashed 1px edge, as CSS draws `1px dashed`: 3px dashes, 3px gaps. */
internal fun Modifier.dashedBorder(color: Color, radius: androidx.compose.ui.unit.Dp) = drawBehind {
    val w = 1.dp.toPx()
    drawRoundRect(color, Offset(w / 2, w / 2), androidx.compose.ui.geometry.Size(size.width - w, size.height - w), CornerRadius(radius.toPx()),
        style = Stroke(w, pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx()))))
}

/**
 * .help-guide-overlay + .help-guide-drawer: rgba(0,0,0,.65) over the screen, the drawer at the bottom
 * (at most 540 wide and 90% tall), --surface with a --line edge and 24px top corners; the .drawer-handle
 * (40×4, --line-strong, 12/20 margins), then the inner column (12/20/20 padding). A tap outside closes it.
 */
@Composable
internal fun HelpGuideSheet(ariaLabel: String, onDismiss: () -> Unit, content: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp)
    BoxWithConstraints(Modifier.fillMaxSize().background(Color.Black.copy(alpha = 0.65f))
        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null, onClick = onDismiss)
        .semantics { paneTitle = ariaLabel }, contentAlignment = Alignment.BottomCenter) {
        Column(Modifier.widthIn(max = 540.dp).fillMaxWidth().heightIn(max = maxHeight * 0.9f).clip(shape).background(c.surface).border(1.dp, c.line, shape)
            .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {}
            .verticalScroll(rememberScrollState()).navigationBarsPadding()) {
            Box(Modifier.padding(top = 12.dp, bottom = 20.dp).width(40.dp).height(4.dp).clip(RoundedCornerShape(2.dp)).background(c.lineStrong)
                .align(Alignment.CenterHorizontally))
            Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 20.dp), content = content)
        }
        // The guide's scrim covers the header and its lock: the guide carries one (QuickLock.kt).
        QuickLockOverHeader()
    }
}

/**
 * .help-guide-header: the brand (a 44px signal-soft badge with a 1px signal edge and the screen's icon at
 * 24px, then the title in 16px bold at 1.3 and the subtitle in 11px dim on one line), and at the end a
 * 38px round .iconbtn holding the × glyph at 20px. 14px below.
 */
@Composable
internal fun HelpGuideHeader(icon: String?, title: String, subtitle: String?, closeGlyph: String, closeAria: String, onClose: () -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().padding(bottom = 14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.size(44.dp).clip(RoundedCornerShape(DashtanDimens.rMd)).background(c.signalSoft)
            .border(1.dp, c.signalLine, RoundedCornerShape(DashtanDimens.rMd)), contentAlignment = Alignment.Center) {
            icon?.let { DIcon(it, 24.dp, tint = c.signal) }
        }
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(title, fontSize = DashtanDimens.fsMd, lineHeight = 20.8.sp, fontWeight = FontWeight.Bold, color = c.text)
            subtitle?.let { Text(it, fontSize = DashtanDimens.fsXs, lineHeight = 15.4.sp, color = c.textDim, maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
        Box(Modifier.size(38.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClose).semantics { contentDescription = closeAria },
            contentAlignment = Alignment.Center) { Text(closeGlyph, fontSize = 20.sp, lineHeight = 20.sp, color = c.text) }
    }
}

/** .help-switcher-chips: one scrolling row, 8px apart, 4/2/14 padding, a --line rule below, 16px above the card. */
@Composable
internal fun HelpChips(ariaLabel: String, content: @Composable RowScope.() -> Unit) {
    val line = DashtanTheme.colors.line
    Row(Modifier.fillMaxWidth().padding(bottom = 16.dp).drawBehind {
        drawLine(line, Offset(0f, size.height - 0.5.dp.toPx()), Offset(size.width, size.height - 0.5.dp.toPx()), 1.dp.toPx())
    }.horizontalScroll(rememberScrollState()).semantics { contentDescription = ariaLabel }
        .padding(start = 2.dp, end = 2.dp, top = 4.dp, bottom = 14.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), content = content)
}

/** .help-chip: a pill (6/12 padding) on --surface-2 with a --line edge, a 15px icon and 11px weight-500 dim label; active, the CTA colours. */
@Composable
internal fun HelpChip(icon: String?, label: String, active: Boolean, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    val ink = if (active) c.ctaText else c.textDim
    Row(Modifier.clip(CircleShape).background(if (active) c.cta else c.surface2).border(1.dp, if (active) c.cta else c.line, CircleShape)
        .clickable(role = Role.Tab, onClick = onClick).semantics { selected = active }.padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        icon?.let { DIcon(it, 15.dp, tint = ink) }
        Text(label, fontSize = DashtanDimens.fsXs, lineHeight = 19.8.sp, fontWeight = FontWeight.Medium, color = ink, maxLines = 1)
    }
}

/** The replay link's words and action; absent on the first step. */
internal class HelpReplay(val label: String, val aria: String, val onClick: () -> Unit)

/**
 * .help-step-card: --surface-2 with a --line edge, r-md, 18px padding, 16px above the footer. The meta
 * row (the signal-soft step badge, and from step 2 the dim replay link with its 14px icon), then the title
 * (14px bold at 1.4), the description (12px at 1.7, 14px above the tip) and [tip].
 */
@Composable
internal fun HelpStepCard(badge: String, replay: HelpReplay?, title: String, desc: String, tip: @Composable (() -> Unit)?) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rMd)
    Column(Modifier.fillMaxWidth().padding(bottom = 16.dp).clip(shape).background(c.surface2).border(1.dp, c.line, shape).padding(19.dp)) { // .help-step-card 18 + its 1px border
        Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(badge, Modifier.clip(CircleShape).background(c.signalSoft).padding(horizontal = 10.dp, vertical = 3.dp),
                fontSize = DashtanDimens.fsXs, fontWeight = FontWeight.SemiBold, color = c.signalOnSoft)
            Box(Modifier.weight(1f))
            replay?.let { r ->
                Row(Modifier.clickable(role = Role.Button, onClick = r.onClick).semantics { contentDescription = r.aria },
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    DIcon("refresh_down", 14.dp, tint = c.textDim)
                    Text(r.label, fontSize = DashtanDimens.fsXs, color = c.textDim)
                }
            }
        }
        Text(title, Modifier.padding(bottom = 8.dp), fontSize = DashtanDimens.fsBase, lineHeight = 19.6.sp, fontWeight = FontWeight.Bold, color = c.text)
        Text(desc, Modifier.padding(bottom = if (tip != null) 14.dp else 0.dp), fontSize = DashtanDimens.fsSm, lineHeight = 20.4.sp, color = c.text)
        tip?.invoke()
    }
}

/** .help-pro-tip: --surface with a dashed --line edge, r-sm, 10/12 padding; the tag (the bulb, then the heading in 11px bold signal), the text in 11px dim at 1.6. */
@Composable
internal fun HelpProTip(bulb: String, heading: String, text: String) {
    val c = DashtanTheme.colors
    Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(DashtanDimens.rSm)).background(c.surface).dashedBorder(c.line, DashtanDimens.rSm)
        .padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(bulb, fontSize = DashtanDimens.fsXs)
            Text(heading, fontSize = DashtanDimens.fsXs, fontWeight = FontWeight.Bold, color = c.signal)
        }
        Text(text, fontSize = DashtanDimens.fsXs, lineHeight = 17.6.sp, color = c.textDim)
    }
}

/** .help-guide-footer: the dots at the start, the actions at the end, 12px apart, 8px below the card. */
@Composable
internal fun HelpGuideFooter(dots: @Composable () -> Unit, actions: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.weight(1f)) { dots() }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp), content = actions)
    }
}

/** .help-dots / .help-dot: 8px --line dots 6px apart; the current one 22 wide in the signal colour. Step tabs (24dp-tall hit areas). */
@Composable
internal fun HelpDots(total: Int, current: Int, ariaLabel: String, dotLabel: (Int) -> String, onSelect: (Int) -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.semantics { contentDescription = ariaLabel }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        for (i in 0 until total) {
            val on = i == current
            val label = dotLabel(i)
            Box(Modifier.height(24.dp).clickable(role = Role.Tab) { onSelect(i) }.semantics { contentDescription = label; selected = on },
                contentAlignment = Alignment.Center) {
                Box(Modifier.width(if (on) 22.dp else 8.dp).height(8.dp).clip(CircleShape).background(if (on) c.signal else c.line))
            }
        }
    }
}

/**
 * .help-btn-prev / .help-btn-next: a 40px-tall .btn pill, 0/16 padding, 12px weight 600, an 18px icon 6px
 * from the label (before it on «قبلی», after it on «بعدی»). Prev is .btn-quiet, next .btn-signal.
 */
@Composable
internal fun HelpActionButton(label: String, icon: String?, signal: Boolean, iconFirst: Boolean, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    val ink = if (signal) c.ctaText else c.text
    Row(Modifier.height(40.dp).clip(CircleShape).background(if (signal) c.cta else Color.Transparent)
        .border(1.dp, if (signal) c.cta else c.lineStrong, CircleShape).clickable(role = Role.Button, onClick = onClick).padding(horizontal = 16.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (iconFirst) icon?.let { DIcon(it, 18.dp, tint = ink) }
        Text(label, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.SemiBold, color = ink)
        if (!iconFirst) icon?.let { DIcon(it, 18.dp, tint = ink) }
    }
}
