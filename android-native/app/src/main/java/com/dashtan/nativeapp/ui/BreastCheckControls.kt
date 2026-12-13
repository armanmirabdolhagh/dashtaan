package com.dashtan.nativeapp.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.ui.unit.em
import androidx.compose.ui.semantics.Role
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.clickable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The breast self-check guide's pieces, ported from index.css one rule each (the way SheetControls.kt
 * does the day sheet): the step cards and their numbered badges, and the illustration box.
 */

/** `.bc-steps`: the numbered steps, 24px below what precedes them, 14px apart. */
@Composable
fun BcSteps(content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().padding(top = 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp), content = content)

/**
 * `.bc-step`: one step as its own card (surface, 1px line, card corners, 18px padding: 19 here, as CSS counts the border inside), the
 * `.bc-step-head` (badge then `.bc-h` title, 10px apart, 8px above the text), then `.bc-p`, then [figures].
 */
@Composable
fun BcStep(number: Int, title: String, text: String, figures: @Composable ColumnScope.() -> Unit = {}) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rCard)
    Column(Modifier.fillMaxWidth().clip(shape).background(c.surface).border(1.dp, c.line, shape).padding(19.dp)) {
        Row(Modifier.padding(bottom = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            BcStepNum(number)
            Text(title, style = cssLine(DashtanDimens.fsMd, 1.6.em), fontWeight = FontWeight.Bold, color = c.text)
        }
        BcText(text)
        figures()
    }
}

/** `.bc-step-num`: a 28px signal disc, the step's number in white (fs-sm 700) in her digits. Not spoken (aria-hidden). */
@Composable
fun BcStepNum(number: Int) {
    Box(Modifier.size(28.dp).clip(CircleShape).background(DashtanTheme.colors.signal).clearAndSetSemantics {}, contentAlignment = Alignment.Center) {
        Text(LocaleDigits.toLocaleDigits(number.toString(), I18n.locale), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Bold, color = Color.White)
    }
}

/**
 * `.bc-illustration`: the PWA's drawing (assets/breastcheck/<name>-<lang>-<theme>.webp, made by
 * scripts/native-breastcheck-illustrations.mjs) in a surface-2 box (14px padding, md corners, 14px
 * above), with `.bc-illustration-caption` under it (fs-xs dim, centred). Spoken once, as its caption.
 * The caller leaves it out under decoy.
 */
@Composable
fun BcIllustration(name: String, caption: String) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    val file = "breastcheck/$name-${I18n.baseLanguage(I18n.locale)}-${if (c.isDark) "dark" else "light"}.webp"
    val bitmap = remember(file) {
        runCatching { ctx.assets.open(file).use { android.graphics.BitmapFactory.decodeStream(it) }?.asImageBitmap() }.getOrNull()
    } ?: return
    Column(
        Modifier.fillMaxWidth().padding(top = 14.dp, bottom = 4.dp).clip(RoundedCornerShape(DashtanDimens.rMd)).background(c.surface2)
            .padding(14.dp).semantics(mergeDescendants = true) { contentDescription = caption },
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Image(bitmap, contentDescription = null, modifier = Modifier.fillMaxWidth(), contentScale = ContentScale.FillWidth)
        Text(caption, Modifier.padding(top = 8.dp).clearAndSetSemantics {}, fontSize = DashtanDimens.fsXs, color = c.textDim,
            textAlign = TextAlign.Center, lineHeight = (DashtanDimens.fsXs.value * 1.6f).sp)
    }
}

/*
 * The page around the guide (2026-11-14), ported from the same index.css block: before this the page
 * used the generic PagePieces (12px text, 16px cards, 46dp buttons), so every line wrapped differently
 * from the PWA and the reminder had no rule above it.
 */

/** `.notif-tab .notif-page-title`: --fs-lg, weight 800, -.3px, the icon 18px with 6px after it; 18px below. */
@Composable
internal fun BcTitle(text: String) {
    val c = DashtanTheme.colors
    Row(Modifier.padding(top = 8.dp, bottom = 18.dp).padding(horizontal = 2.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        DIcon("self_check", 18.dp, tint = c.signalText)
        Text(text, style = cssLine(DashtanDimens.fsLg, CssNormalLine, tracking = (-0.3).sp), fontWeight = FontWeight.ExtraBold, color = c.text)
    }
}

/** `.bc-intro` / `.bc-p`: --fs-base at 1.9. [dim] is `.bc-p-dim` (--fs-sm, 1.8, dim). */
@Composable
internal fun BcText(text: String, modifier: Modifier = Modifier, dim: Boolean = false) {
    val c = DashtanTheme.colors
    if (dim) Text(text, modifier, style = cssLine(DashtanDimens.fsSm, 1.8.em), color = c.textDim)
    else Text(text, modifier, style = cssLine(DashtanDimens.fsBase, 1.9.em), color = c.text)
}

/** `.bc-h`: --fs-md, 700, 1.6, 8px below. */
@Composable
internal fun BcHeading(text: String) =
    Text(text, Modifier.padding(bottom = 8.dp), style = cssLine(DashtanDimens.fsMd, 1.6.em), fontWeight = FontWeight.Bold, color = DashtanTheme.colors.text)

/**
 * `.bc-section`: 28px above, 2px in from each side. Right after a `.bc-card` the card's 16px bottom margin
 * collapses into these 28 in CSS, which Compose does not do: pass [afterCard] there.
 */
@Composable
internal fun BcSection(afterCard: Boolean = false, content: @Composable ColumnScope.() -> Unit) =
    Column(Modifier.fillMaxWidth().padding(top = if (afterCard) 12.dp else 28.dp, start = 2.dp, end = 2.dp), content = content)

/**
 * `.bc-card`: --surface, 1px --line, card corners, 20px padding (21 here: CSS counts the border inside),
 * 16px below. `.bc-status[data-state="due"]` fills it --signal-soft with a --signal-line edge; [soft] is
 * `.bc-next` / `.bc-card-soft` (--surface-2, no edge).
 */
@Composable
internal fun BcCard(due: Boolean = false, soft: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rCard)
    val fill = when { due -> c.signalSoft; soft -> c.surface2; else -> c.surface }
    val edge = when { due -> c.signalLine; soft -> Color.Transparent; else -> c.line }
    Column(Modifier.padding(bottom = 16.dp).fillMaxWidth().clip(shape).background(fill).border(1.dp, edge, shape).padding(21.dp), content = content)
}

/** `.bc-status-line` (--fs-md, 700, 1.7) and `.bc-status-sub` (--fs-sm, dim, 1.7, 4px above). */
@Composable
internal fun BcStatus(line: String, sub: String?) {
    val c = DashtanTheme.colors
    Text(line, style = cssLine(DashtanDimens.fsMd, 1.7.em), fontWeight = FontWeight.Bold, color = c.text)
    sub?.let { Text(it, Modifier.padding(top = 4.dp), style = cssLine(DashtanDimens.fsSm, 1.7.em), color = c.textDim) }
}

/**
 * `.btn` in the page's round form: 15px padding (16 with the 1px border CSS counts inside), --fs-base 500,
 * the icon 8px before the text. [primary] is `.btn-signal` (the --cta fill here), else `.btn-quiet`
 * (a --line-strong edge).
 */
@Composable
internal fun BcButton(label: String, primary: Boolean = false, icon: String? = null, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Row(
        Modifier.fillMaxWidth().clip(CircleShape)
            .then(if (primary) Modifier.background(c.cta) else Modifier.border(1.dp, c.lineStrong, CircleShape))
            .clickable(role = Role.Button, onClick = onClick).padding(16.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally),
    ) {
        val tint = if (primary) c.ctaText else c.text
        icon?.let { DIcon(it, 16.dp, tint = tint) }
        Text(label, style = cssButtonLine(DashtanDimens.fsBase), fontWeight = FontWeight.Medium, color = tint)
    }
}

/**
 * `.bc-reminder.notif-row`: a 1px --line rule 18px below the actions, 14px above the row, nothing under it.
 * The label is `.notif-label` (--fs-base 500), the text `.notif-desc` (--fs-sm, dim, 1.5, 2px above), and
 * the switch the shared `.toggle` (--line-strong off).
 */
@Composable
internal fun BcReminderRow(label: String, desc: String, on: Boolean, onChange: (Boolean) -> Unit) {
    val c = DashtanTheme.colors
    Column(Modifier.fillMaxWidth().padding(top = 18.dp)) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
        Row(Modifier.fillMaxWidth().padding(top = 14.dp).clickable(role = Role.Switch) { onChange(!on) }, verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(label, style = cssLine(DashtanDimens.fsBase, CssNormalLine), fontWeight = FontWeight.Medium, color = c.text)
                Text(desc, Modifier.padding(top = 2.dp), style = cssLine(DashtanDimens.fsSm, 1.5.em), color = c.textDim)
            }
            CssToggle(on, label, onChange)
        }
    }
}

/** `.bc-list`: --fs-base at 1.9, 20px in at the start, 4px between items, 10px below; [signs] marks them --signal. */
@Composable
internal fun BcList(points: List<String>, signs: Boolean = false) {
    val c = DashtanTheme.colors
    Column(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        points.forEach { p ->
            Row {
                Text("•", Modifier.width(20.dp), style = cssLine(DashtanDimens.fsBase, 1.9.em), color = if (signs) c.signal else c.text, textAlign = TextAlign.Center)
                Text(p, Modifier.weight(1f), style = cssLine(DashtanDimens.fsBase, 1.9.em), color = c.text)
            }
        }
    }
}

/** `.bc-rule`: --surface-2, md corners, 12/14 padding, --fs-sm at 1.8, 6px above. */
@Composable
internal fun BcRule(text: String) =
    Text(text, Modifier.padding(top = 6.dp).fillMaxWidth().clip(RoundedCornerShape(DashtanDimens.rMd)).background(DashtanTheme.colors.surface2)
        .padding(horizontal = 14.dp, vertical = 12.dp), style = cssLine(DashtanDimens.fsSm, 1.8.em), color = DashtanTheme.colors.text)

/** `.bc-tip`: --fs-sm, dim, 1.8, 12px above, 4px in from each side. */
@Composable
internal fun BcTip(text: String) =
    Text(text, Modifier.padding(top = 12.dp, start = 4.dp, end = 4.dp), style = cssLine(DashtanDimens.fsSm, 1.8.em), color = DashtanTheme.colors.textDim)
