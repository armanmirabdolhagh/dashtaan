package com.dashtan.nativeapp.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The guided tour's pieces (SpotlightTour.jsx), each a port of one index.css rule, named after it
 * (as SheetControls.kt does for the day sheet):
 *   SpotlightScrim           .spotlight-overlay(.is-fallback-backdrop) + .spotlight-cutout
 *   SpotlightCard            .spotlight-card (its arrow is clipped by the card on the PWA, so none here)
 *   SpotlightTopbar / SpotlightSeg / SpotlightSkip / SpotlightNext   .spotlight-topbar, -progress, -seg, -skip-btn, -next-btn
 *   SpotlightTitle / SpotlightDesc / SpotlightProTip / SpotlightCatalogLink   .spotlight-title, -desc, -pro-tip, -catalog-link
 * The card keeps one dark palette in both themes (SpotlightInk: the CSS's local --sl-* tokens), since it
 * always sits on a dark scrim. Words come from i18n keys (the 💡 too) and nothing here is a default
 * Material part. Not ported: the cutout's 2.2s pulse (the ring is drawn at its resting keyframe) and the
 * fallback backdrop's 2px blur.
 */

/** .spotlight-card's local tokens (--sl-bg, --sl-line, --sl-title, --sl-body, --sl-quiet, --sl-track) and the next button's ink. */
internal object SpotlightInk {
    val bg = Color(0xFF1D1D20)
    val line = Color.White.copy(alpha = 0.08f)
    val title = Color(0xFFF5F5F7)
    val body = Color(0xFFA4A4AC)
    val quiet = Color(0xFF8D8D95)
    val track = Color.White.copy(alpha = 0.22f)
    val nextText = Color(0xFF18181B)
}

/** SpotlightTour's cutout padding around the target, and its corner radius. */
internal val SpotlightCutoutPad = 6.dp
private val SpotlightCutoutRadius = 14.dp

/** The card's width: `min(100vw - 32px, 360px)`. */
internal fun spotlightCardWidth(viewport: Dp): Dp = minOf(viewport - 32.dp, 360.dp)

/**
 * .spotlight-overlay with its .spotlight-cutout: the cutout clear, everything outside it under
 * rgba(0,0,0,.72). The cutout's 2px signal ring and pink glow are LATER shadows in the same box-shadow,
 * and CSS paints the first shadow on top, so the scrim covers them: the ring shows dimmed, as on the PWA
 * (the pulse's resting frame). With no cutout (the step's target is not on this screen) it is the
 * fallback backdrop, rgba(0,0,0,.65).
 */
@Composable
internal fun SpotlightScrim(cutout: Rect?) {
    val signal = DashtanTheme.colors.signal
    Canvas(Modifier.fillMaxSize().graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }) {
        if (cutout == null) { drawRect(Color.Black.copy(alpha = 0.65f)); return@Canvas }
        val radius = CornerRadius(SpotlightCutoutRadius.toPx())
        // `0 0 16px rgba(255,107,138,.25)`: the glow, as rings fading outward, before the cutout is cleared.
        val glow = 16.dp.toPx()
        for (k in 8 downTo 1) {
            val spread = glow * k / 8f
            drawRoundRect(Color(0xFFFF6B8A).copy(alpha = 0.25f / 8f), Offset(cutout.left - spread, cutout.top - spread),
                Size(cutout.width + 2 * spread, cutout.height + 2 * spread), CornerRadius(radius.x + spread))
        }
        val ring = 2.dp.toPx()
        drawRoundRect(signal, Offset(cutout.left - ring / 2, cutout.top - ring / 2), Size(cutout.width + ring, cutout.height + ring),
            CornerRadius(radius.x + ring / 2), style = Stroke(ring))
        // The first shadow, on top: the scrim over everything outside the cutout, ring and glow included.
        drawRect(Color.Black.copy(alpha = 0.72f))
        drawRoundRect(Color.Transparent, cutout.topLeft, cutout.size, radius, blendMode = BlendMode.Clear)
    }
}

/**
 * .spotlight-card: --sl-bg, a 1px --sl-line edge, 22px corners, 14/18/18 padding, a deep shadow. No arrow:
 * the PWA's .spotlight-card-arrow sits 8px outside a card that is `overflow-y:auto`, so the card clips
 * it and it never shows.
 */
@Composable
internal fun SpotlightCard(modifier: Modifier, content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(22.dp)
    Column(modifier.fillMaxWidth().shadow(24.dp, shape, ambientColor = Color.Black, spotColor = Color.Black)
        .clip(shape).background(SpotlightInk.bg).border(1.dp, SpotlightInk.line, shape)
        .padding(start = 19.dp, end = 19.dp, top = 15.dp, bottom = 19.dp), content = content) // .spotlight-card 14/18/18 + border
}

/** .spotlight-topbar: the progress segments at the start edge, skip and next at the end, 14px above the body. */
@Composable
internal fun SpotlightTopbar(progress: @Composable () -> Unit, actions: @Composable () -> Unit) {
    Row(Modifier.fillMaxWidth().padding(bottom = 14.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Box(Modifier.weight(1f), contentAlignment = Alignment.CenterStart) { progress() }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) { actions() }
    }
}

/** .spotlight-progress: the segments 6px apart. */
@Composable
internal fun SpotlightProgress(content: @Composable () -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) { content() }
}

/** .spotlight-seg: a 22×3 pill on the --sl-track colour; the current one 36 wide in --sl-title. A step tab, so it is tappable (a 24dp-tall hit area). */
@Composable
internal fun SpotlightSeg(active: Boolean, label: String, onClick: () -> Unit) {
    Box(Modifier.height(24.dp).clickable(role = Role.Tab, onClick = onClick).semantics { contentDescription = label; selected = active },
        contentAlignment = Alignment.Center) {
        Box(Modifier.width(if (active) 36.dp else 22.dp).height(3.dp).clip(CircleShape).background(if (active) SpotlightInk.title else SpotlightInk.track))
    }
}

/** .spotlight-skip-btn: bare 12px text in --sl-quiet, 4/2 padding. */
@Composable
internal fun SpotlightSkip(label: String, aria: String, onClick: () -> Unit) {
    Text(label, Modifier.clip(RoundedCornerShape(6.dp)).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = aria }
        .padding(horizontal = 2.dp, vertical = 4.dp), fontSize = DashtanDimens.fsSm, color = SpotlightInk.quiet)
}

/** .spotlight-next-btn: a --sl-title pill with #18181b text, 8/18 padding, 12px weight 600. */
@Composable
internal fun SpotlightNext(label: String, onClick: () -> Unit) {
    Text(label, Modifier.clip(CircleShape).background(SpotlightInk.title).clickable(role = Role.Button, onClick = onClick)
        .padding(horizontal = 18.dp, vertical = 8.dp), fontSize = DashtanDimens.fsSm, lineHeight = 19.sp, fontWeight = FontWeight.SemiBold,
        color = SpotlightInk.nextText)
}

/** .spotlight-title: 20px bold --sl-title at 1.45, 8px above the description. */
@Composable
internal fun SpotlightTitle(text: String) {
    Text(text, Modifier.fillMaxWidth().padding(bottom = 8.dp), fontSize = DashtanDimens.fsLg, lineHeight = 29.sp, fontWeight = FontWeight.Bold,
        color = SpotlightInk.title)
}

/** .spotlight-desc: 12px --sl-body at 1.7. */
@Composable
internal fun SpotlightDesc(text: String) {
    Text(text, Modifier.fillMaxWidth(), fontSize = DashtanDimens.fsSm, lineHeight = 20.4.sp, color = SpotlightInk.body)
}

/**
 * .spotlight-pro-tip: a white .05 box (r-sm, 9/11 padding) with a 3px signal rule on its start edge, 12px
 * below the description: the bulb glyph (14px), then the tip in 11px --sl-body at 1.6, 6px apart.
 */
@Composable
internal fun SpotlightProTip(bulb: String, text: String) {
    val signal = DashtanTheme.colors.signal
    val shape = RoundedCornerShape(DashtanDimens.rSm)
    Row(Modifier.fillMaxWidth().padding(top = 12.dp).clip(shape).background(Color.White.copy(alpha = 0.05f)).drawBehind {
        val w = 3.dp.toPx()
        val x = if (layoutDirection == LayoutDirection.Rtl) size.width - w else 0f
        drawRect(signal, Offset(x, 0f), Size(w, size.height))
    }.padding(start = 3.dp + 11.dp, end = 11.dp, top = 9.dp, bottom = 9.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(bulb, fontSize = 14.sp, lineHeight = 17.6.sp)
        Text(text, Modifier.weight(1f), fontSize = DashtanDimens.fsXs, lineHeight = 17.6.sp, color = SpotlightInk.body)
    }
}

/** .spotlight-catalog-link: an underlined 11px --sl-quiet link, 12px below. */
@Composable
internal fun SpotlightCatalogLink(label: String, onClick: () -> Unit) {
    Text(label, Modifier.padding(top = 12.dp).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label },
        fontSize = DashtanDimens.fsXs, color = SpotlightInk.quiet, textDecoration = TextDecoration.Underline)
}

/** SpotlightTour's cutout: the target grown by [padPx] on every side. */
internal fun spotlightCutout(target: Rect, padPx: Float): Rect =
    Rect(target.left - padPx, target.top - padPx, target.right + padPx, target.bottom + padPx)
