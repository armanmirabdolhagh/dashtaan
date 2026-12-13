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
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Popup
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The Data tab's shared pieces, each a port of one index.css rule, named after it (as SheetControls.kt
 * does for the day sheet and ReportControls.kt for the report):
 *   DataRow / DataRowBody / DataRowSubtitle   .data-row, -head, -title-line, -icon, -chevron, -subtitle(-badge),
 *                                             .data-row.expanded, .data-row.danger, .data-row-body
 *   DataNote                                  .note, and `.data-row-body .note`
 *   SelectField                               select.field, `.data-row-body select.field`
 *   ProfileNameInput                          .data-profile-name-input
 *   VisitPrepLink / VisitPrepFacts /
 *   VisitPrepQTitle / VisitPrepQuestion /
 *   RingCheck / VisitPrepQNote                .visitprep-link, -facts, -q-title, -q, -q-ring (= .danger-check-ring), -q-note
 * Buttons are ButtonControls.kt's `PwaButton`. An open row is the ink card in both themes (var(--ink) is
 * not theme-adaptive), so everything inside a
 * [DataRowBody] reads [LocalOnInk] and takes the `.data-row-body …` colours, as the CSS descendant rules do.
 * Words come from i18n keys and icons from the generators; nothing here is a default Material part.
 */

// ── Inks ──

/** var(--ink): the open row's card in either theme, and the white-alpha inks drawn on it. */
internal object DataInk {
    val card = Color(0xFF141414)
    val text = Color.White
    /** rgba(255,255,255,.65): `.data-row.expanded .data-row-subtitle`, `.data-row-body .note`, the chevron. */
    val dim = Color.White.copy(alpha = 0.65f)
}

/** True inside an open row's body: the pieces below take their `.data-row-body …` colours. */
internal val LocalOnInk = staticCompositionLocalOf { false }

// ── .data-row ──

private val RowHeadPadH = 20.dp
private val RowHeadPadV = 18.dp
private val RowGap = 14.dp
/** `.data-row.danger{margin-top:26px}`: the wipe row stands apart from the list. */
private val DangerRowTop = 26.dp
private val RowIcon = 18.dp
private val RowChevron = 16.dp
/** body line-height 1.8 on the 14px title. */
private val TitleLine = 25.2.sp
private val SubtitleLine = 19.2.sp

/** How a .data-row opens: a page (‹, never expanded), or its body in place (⌄, turned over when open). */
internal sealed interface RowOpen {
    data class Page(val onNavigate: () -> Unit) : RowOpen
    data class InPlace(val expanded: Boolean, val onToggle: () -> Unit) : RowOpen
}

/** One row's head: the icon (a generated `dicon_*`), the title and the subtitle under them. */
internal class RowHead(val icon: String, val title: String, val subtitle: String?, val badge: Boolean = false, val danger: Boolean = false)

/**
 * .data-row: a --surface-2 card (r-card) with its head as one button. Open, it turns into the ink
 * card (white title, signal icon, dimmed subtitle and chevron) and shows [body] in a [DataRowBody].
 * The danger row is transparent with a 1.5px signal outline while closed, and its title stays
 * --signal-text in both states.
 */
@Composable
internal fun DataRow(head: RowHead, open: RowOpen, hideSubtitleWhenOpen: Boolean = false, body: @Composable ColumnScope.() -> Unit = {}) {
    val c = DashtanTheme.colors
    val expanded = open is RowOpen.InPlace && open.expanded
    val shape = RoundedCornerShape(DashtanDimens.rCard)
    val card = when {
        expanded -> Modifier.background(DataInk.card)
        head.danger -> Modifier.border(1.5.dp, c.signalLine, shape)
        else -> Modifier.background(c.surface2)
    }
    val onClick = when (open) { is RowOpen.Page -> open.onNavigate; is RowOpen.InPlace -> open.onToggle }
    Column(Modifier.fillMaxWidth().padding(top = if (head.danger) DangerRowTop else 0.dp, bottom = RowGap).clip(shape).then(card)) {
        Column(
            Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onClick)
                .semantics { contentDescription = head.title; if (open is RowOpen.InPlace) stateDescription = if (expanded) "expanded" else "collapsed" }
                .padding(horizontal = RowHeadPadH, vertical = RowHeadPadV),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                DIcon(head.icon, RowIcon, tint = if (expanded) c.signal else c.text)
                val titleColor = when { head.danger -> c.signalText; expanded -> DataInk.text; else -> c.text }
                Text(head.title, Modifier.weight(1f), fontSize = DashtanDimens.fsBase, lineHeight = TitleLine, fontWeight = FontWeight.Bold, color = titleColor)
                val chevronTint = if (expanded) DataInk.dim else c.textDim
                when (open) {
                    is RowOpen.Page -> DIcon("chevron_left", RowChevron, tint = chevronTint)
                    is RowOpen.InPlace -> DisclosureChevron(expanded, RowChevron, chevronTint)
                }
            }
            if (head.subtitle != null && !(expanded && hideSubtitleWhenOpen)) DataRowSubtitle(head.subtitle, head.badge, expanded)
        }
        if (expanded) DataRowBody(body)
    }
}

/** .data-row-subtitle (6px under the title, 12/19.2) and its opt-in status pill, .data-row-subtitle-badge. */
@Composable
private fun DataRowSubtitle(text: String, badge: Boolean, expanded: Boolean) {
    val c = DashtanTheme.colors
    val color = if (expanded) DataInk.dim else c.textDim
    val pill = if (!badge) Modifier else {
        val fill = if (expanded) Color.White.copy(alpha = 0.1f) else c.surface
        val edge = if (expanded) Color.White.copy(alpha = 0.25f) else c.line
        Modifier.border(1.dp, edge, CircleShape).background(fill, CircleShape).padding(horizontal = 11.dp, vertical = 4.dp) // .data-row-subtitle-badge 10/3 + border
    }
    Text(text, Modifier.padding(top = 6.dp).then(pill), fontSize = DashtanDimens.fsSm, lineHeight = SubtitleLine, color = color)
}

/** .data-row-body: `padding:4px 20px 20px`, white on the ink card. */
@Composable
private fun DataRowBody(content: @Composable ColumnScope.() -> Unit) {
    CompositionLocalProvider(LocalOnInk provides true) {
        Column(Modifier.fillMaxWidth().padding(start = RowHeadPadH, end = RowHeadPadH, top = 4.dp, bottom = 20.dp), content = content)
    }
}

// ── .note ──

/** .note: 12px, line-height 1.8, dim (white .65 on the ink card). [top] is its margin-top (12px unless the call site sets 0). */
@Composable
internal fun DataNote(text: String, top: Dp = 12.dp, bottom: Dp = 0.dp, color: Color? = null) {
    val dim = if (LocalOnInk.current) DataInk.dim else DashtanTheme.colors.textDim
    Text(text, Modifier.fillMaxWidth().padding(top = top, bottom = bottom), fontSize = DashtanDimens.fsSm, lineHeight = 21.6.sp, color = color ?: dim)
}

// ── select.field ──

/**
 * select.field: a 20px-radius field (13px padding, 14px text in the interface face) showing the chosen
 * option, with the select's chevron at the end edge; the option text keeps its own direction, as
 * Chromium draws it («My Calendar» sits against the chevron in an RTL page). Tapping opens the options
 * in a popup. On the ink card it takes `.data-row-body select.field`'s white-alpha fill and edge.
 */
@Composable
internal fun SelectField(options: List<Pair<String, String>>, selectedId: String, ariaLabel: String, onSelect: (String) -> Unit) {
    require(options.isNotEmpty()) { "SelectField needs at least one option" }
    val c = DashtanTheme.colors
    val onInk = LocalOnInk.current
    val fill = if (onInk) Color.White.copy(alpha = 0.08f) else c.surface2
    val edge = if (onInk) Color.White.copy(alpha = 0.2f) else c.line
    val ink = if (onInk) DataInk.text else c.text
    val shape = RoundedCornerShape(DashtanDimens.rLg)
    val label = options.firstOrNull { it.first == selectedId }?.second ?: options.first().second
    var open by remember { mutableStateOf(false) }
    Box {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 44.dp).clip(shape).background(fill).border(1.dp, edge, shape)
                .clickable(role = Role.DropdownList) { open = true }.semantics { contentDescription = ariaLabel }
                .padding(start = 13.dp, end = 6.dp, top = 13.dp, bottom = 13.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text(label, Modifier.weight(1f), fontSize = DashtanDimens.fsBase, lineHeight = 22.sp, color = ink,
                style = TextStyle(textDirection = TextDirection.Content, textAlign = TextAlign.Start))
            DIcon("chevron_down", 14.dp, tint = ink)
        }
        if (open) Popup(onDismissRequest = { open = false }) {
            Column(Modifier.clip(RoundedCornerShape(DashtanDimens.rMd)).background(c.surface2).border(1.dp, c.line, RoundedCornerShape(DashtanDimens.rMd))) {
                options.forEach { (id, text) ->
                    Text(text, Modifier.heightIn(min = 44.dp).clickable(role = Role.Button) { open = false; onSelect(id) }
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                        fontSize = DashtanDimens.fsBase, color = c.text, fontWeight = if (id == selectedId) FontWeight.Bold else FontWeight.Normal)
                }
            }
        }
    }
}

// ── .data-profile-name-input ──

/** .data-profile-name-input: --surface-2, a --line-strong edge, r-sm, 10/13 padding, 20px bold; the placeholder in the same face, dim. */
@Composable
internal fun ProfileNameInput(value: String, placeholder: String, onValueChange: (String) -> Unit, onDone: () -> Unit, modifier: Modifier = Modifier) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(DashtanDimens.rSm)
    val style = TextStyle(fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.Bold, color = c.text)
    BasicTextField(value, onValueChange, modifier, singleLine = true, textStyle = style, cursorBrush = SolidColor(c.text),
        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done), keyboardActions = KeyboardActions(onDone = { onDone() }),
        decorationBox = { inner ->
            Box(Modifier.fillMaxWidth().background(c.surface2, shape).border(1.dp, c.lineStrong, shape).padding(horizontal = 13.dp, vertical = 10.dp)) {
                if (value.isEmpty()) Text(placeholder, style = style.copy(color = c.textDim), maxLines = 1)
                inner()
            }
        })
}

// ── «آماده‌سازی برای ویزیت» (.visitprep-*) ──

/** .visitprep-link: a 22px white glyph, then the label in bold 12px signal, underlined by a 1px signal rule 6px below. */
@Composable
internal fun VisitPrepLink(label: String, icon: String, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    Row(
        Modifier.padding(bottom = 14.dp).heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onClick)
            .semantics { contentDescription = label }.padding(top = 6.dp, bottom = 10.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        DIcon(icon, 22.dp, tint = DataInk.text)
        Text(label, Modifier.drawBehind {
            val y = size.height - 0.5.dp.toPx()
            drawLine(c.signal, Offset(0f, y), Offset(size.width, y), strokeWidth = 1.dp.toPx())
        }.padding(bottom = 6.dp), fontSize = DashtanDimens.fsSm, lineHeight = 21.6.sp, fontWeight = FontWeight.Bold, color = c.signal)
    }
}

/** .visitprep-facts: label/value lines in a white .07 inset box (12px radius, 10/12 padding, 6px apart), 18px above the questions. */
@Composable
internal fun VisitPrepFacts(facts: List<Pair<String, String>>) {
    if (facts.isEmpty()) return
    Column(Modifier.fillMaxWidth().padding(bottom = 18.dp).clip(RoundedCornerShape(12.dp)).background(Color.White.copy(alpha = 0.07f))
        .padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        facts.forEach { (k, v) ->
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(k, Modifier.weight(1f), fontSize = DashtanDimens.fsXs, lineHeight = 16.5.sp, color = DataInk.dim)
                Text(v, fontSize = DashtanDimens.fsXs, lineHeight = 16.5.sp, fontWeight = FontWeight.Medium, color = DataInk.text, textAlign = TextAlign.End)
            }
        }
    }
}

/** .visitprep-q-title: a 22px #DFDFEC glyph, then the heading in bold 14px white; 12px above the list. */
@Composable
internal fun VisitPrepQTitle(text: String, icon: String) {
    Row(Modifier.padding(bottom = 12.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        DIcon(icon, 22.dp, tint = Color(0xFFDFDFEC))
        Text(text, fontSize = DashtanDimens.fsBase, lineHeight = TitleLine, fontWeight = FontWeight.Bold, color = DataInk.text)
    }
}

/** .visitprep-q: a [RingCheck], then the question (12px, 1.6; white .55 once asked) and its evidence line (11px, white .6). */
@Composable
internal fun VisitPrepQuestion(question: String, evidence: String?, asked: Boolean, onToggle: () -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 32.dp).clickable(role = Role.Checkbox, onClick = onToggle)
            .semantics { contentDescription = question; stateDescription = if (asked) "checked" else "unchecked" },
        verticalAlignment = Alignment.Top, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        RingCheck(asked)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(question, fontSize = DashtanDimens.fsSm, lineHeight = 19.2.sp, color = if (asked) Color.White.copy(alpha = 0.55f) else DataInk.text)
            evidence?.let { Text(it, fontSize = DashtanDimens.fsXs, lineHeight = 17.6.sp, color = Color.White.copy(alpha = 0.6f)) }
        }
    }
}

/**
 * .visitprep-q-ring / .danger-check-ring: a 20px circle with a 1.5px signal edge (1px inline margin);
 * ticked, it fills with the signal colour and shows the ::after tick, a 5×9 white L with a 2px stroke,
 * turned 45° and lifted 1px.
 */
@Composable
internal fun RingCheck(on: Boolean) {
    val signal = DashtanTheme.colors.signal
    Canvas(Modifier.padding(horizontal = 1.dp).size(20.dp)) {
        val stroke = 1.5.dp.toPx()
        if (on) drawCircle(signal, radius = size.minDimension / 2)
        else drawCircle(signal, radius = (size.minDimension - stroke) / 2, style = Stroke(stroke))
        if (!on) return@Canvas
        val w = 5.dp.toPx(); val h = 9.dp.toPx(); val line = 2.dp.toPx()
        // The ::after box's right and bottom borders, centred, then rotated about the centre.
        val cx = center.x; val cy = center.y - 1.dp.toPx()
        val tick = Path().apply {
            moveTo(cx + w / 2 - line / 2, cy - h / 2)
            lineTo(cx + w / 2 - line / 2, cy + h / 2 - line / 2)
            lineTo(cx - w / 2, cy + h / 2 - line / 2)
        }
        rotate(45f, Offset(cx, cy)) { drawPath(tick, Color.White, style = Stroke(line, cap = StrokeCap.Butt, join = StrokeJoin.Miter)) }
    }
}

/** .visitprep-q-note: 11px, white .5, 14px under the list. */
@Composable
internal fun VisitPrepQNote(text: String) {
    Spacer(Modifier.height(14.dp))
    Text(text, Modifier.fillMaxWidth(), fontSize = DashtanDimens.fsXs, lineHeight = 17.6.sp, color = Color.White.copy(alpha = 0.5f))
}

/** A fixed vertical gap, for the call sites' inline `marginBottom`s. */
@Composable
internal fun Gap(h: Dp) = Spacer(Modifier.height(h).width(0.dp))
