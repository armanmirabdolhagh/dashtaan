package com.dashtan.nativeapp.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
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
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentSize
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.CalendarNotes
import com.dashtan.nativeapp.ui.model.Catalog
import com.dashtan.nativeapp.ui.model.HabitModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/** What the blocks under the month read and write. */
data class CalendarSectionsRequest(
    val vault: VaultState,
    val isDecoy: Boolean,
    val catalog: Catalog,
    val onReplaceVault: (VaultState) -> Unit,
)

private data class SectionInput(val req: CalendarSectionsRequest, val a: CycleEngine.AnalyzeResult, val days: Map<String, CycleEngine.DayEntry>, val today: String)

/**
 * What sits under the month on the Calendar tab, in Calendar.jsx's order: the unconfirmed-fertile note,
 * the phase note (MicroInsight), today's suggestions (DailyHabitCard) and the share card (ShareMessage).
 * The rules live in [CalendarNotes] and [HabitModel]; this file paints them. Swift twin: CalendarSections.swift.
 */
@Composable
fun CalendarSections(req: CalendarSectionsRequest, a: CycleEngine.AnalyzeResult, days: Map<String, CycleEngine.DayEntry>, onOpenToday: () -> Unit) {
    val today = DateCore.todayISO()
    val phase = ForecastAndProfile.claimablePhase(a)
    val cardKey = ForecastAndProfile.phaseCardKey(a, today)
    val input = SectionInput(req, a, days, today)
    // L2: the day of the app's today (DateCore), as microInsight, not the device clock.
    val note = CalendarNotes.phaseNote(cardKey, today.substring(8, 10).toInt())
    // DailyHabit.jsx: under decoy the twin state is not even read, and the card is absent.
    val habitRows = if (req.isDecoy) emptyList() else HabitModel.rows(HabitModel.Request(a, days, today, java.time.LocalTime.now().hour, req.vault.backupPassthroughJson, req.catalog))
    val share = CalendarNotes.share(phase)
    Column {
        FertileNote(input, onOpenToday)
        // L5 (2026-12-26): each block is a `.micro-section{margin:28px 0 26px}`, and on the PWA the 26 under one and the
        // 28 over the next COLLAPSE to 28. A Column adds them (54), so every block takes the 28 above it and only the
        // last keeps the 26 under it. Same as iOS's L4.
        note?.let { PhaseNote(it, cardKey.orEmpty(), Modifier.padding(top = 28.dp, bottom = if (habitRows.isEmpty() && share == null) 26.dp else 0.dp)) }
        if (habitRows.isNotEmpty()) HabitCard(input, habitRows, Modifier.padding(top = 28.dp, bottom = if (share == null) 26.dp else 0.dp))
        share?.let { ShareCard(it, Modifier.padding(top = 28.dp, bottom = 26.dp)) }
    }
}

/** .cal-fertile-note: why some days are dashed, how she closes them, and a × that hides it for this cycle. */
@Composable
private fun FertileNote(input: SectionInput, onOpenToday: () -> Unit) {
    val c = DashtanTheme.colors
    val win = ForecastAndProfile.calendarFertileWindow(input.a) ?: return
    val dismissed = BreastCheckTwinAndImporters.isNoteDismissed(input.req.vault.noteDismissals, CalendarNotes.FERTILE_NOTE_ID, input.a.lastStart)
    if (!win.unconfirmed || input.today > win.end || dismissed) return
    val line = c.fertileLine
    val closeLabel = tr("app.banner.close")
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 12.dp)
            .drawBehind {
                drawRoundRect(line, cornerRadius = CornerRadius(DashtanDimens.rMd.toPx()), style = Stroke(1.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(10f, 8f))))
            }
            .padding(horizontal = 16.dp, vertical = 8.dp),
    ) {
        Row(verticalAlignment = Alignment.Top) {
            Text(tr(if (win.basis == "calendar" && !win.heldForShift) "calendar.fertileOpen.noteCalendar" else "calendar.fertileOpen.note"),
                Modifier.weight(1f).padding(top = 10.dp), fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 22.sp)
            Box(Modifier.size(44.dp).clickable(role = Role.Button) {
                val v = input.req.vault
                input.req.onReplaceVault(v.copy(noteDismissals = BreastCheckTwinAndImporters.withNoteDismissed(v.noteDismissals, CalendarNotes.FERTILE_NOTE_ID, input.a.lastStart)))
            }.semantics { contentDescription = closeLabel }, contentAlignment = Alignment.Center) {
                Text("×", fontSize = DashtanDimens.fsLg, color = c.textDim)
            }
        }
        Box(Modifier.heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onOpenToday), contentAlignment = Alignment.CenterStart) {
            Text(tr("calendar.fertileOpen.action"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Bold, color = c.signalText)
        }
    }
}

/** .micro-section .micro-tip: a soft card, the text at the start, with the phase's colour as a stripe on the inline start. */
@Composable
private fun PhaseNote(note: CalendarNotes.PhaseNote, cardKey: String, modifier: Modifier) {
    val c = DashtanTheme.colors
    val stripe = when (cardKey) { "luteal" -> c.pms; "follicular", "fertile" -> c.fertileLine; else -> c.signal }
    Row(
        modifier.fillMaxWidth().height(IntrinsicSize.Min)
            .clip(RoundedCornerShape(DashtanDimens.rCard)).background(c.surface2),
    ) {
        Box(Modifier.width(5.dp).fillMaxHeight().background(stripe)) // inset-inline-start
        Text(
            buildAnnotatedString {
                withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(tr(note.titleKey) + ": ") }
                append(tr(note.lineKey))
            },
            Modifier.weight(1f).padding(horizontal = 22.dp, vertical = 20.dp),
            fontSize = DashtanDimens.fsSm, color = c.text, textAlign = TextAlign.Start, lineHeight = 24.sp,
        )
    }
}

private val HABIT_ICONS = mapOf("movement" to "battery", "nutrition" to "bowl", "sleep" to "moon", "stress" to "breath", "hydration" to "cup", "cycle" to "ring")

/** DailyHabitCard: a plain heading and three open rows; a tap ticks the row and teaches the habit weights. */
@Composable
private fun HabitCard(input: SectionInput, rows: List<HabitModel.Row>, modifier: Modifier) {
    val c = DashtanTheme.colors
    val req = input.req
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(tr("twin.actions.title"), Modifier.padding(bottom = 8.dp).semantics { heading() }, fontSize = DashtanDimens.fsLg, color = c.text)
        rows.forEach { row ->
            Row(
                Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(RoundedCornerShape(DashtanDimens.rMd))
                    .clickable(role = Role.Checkbox) {
                        val next = HabitModel.withToggled(req.vault.backupPassthroughJson,
                            HabitModel.Toggle(row.id, rows.map { it.id }, input.today, java.time.LocalTime.now().hour))
                        req.onReplaceVault(req.vault.copy(backupPassthroughJson = next))
                    }
                    .semantics { selected = row.done }
                    .padding(horizontal = 4.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(16.dp),
            ) {
                HabitIcon(HABIT_ICONS[row.category] ?: "leaf", row.done)
                val deco = if (row.done) TextDecoration.LineThrough else null
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    // .habit-title{line-height:1.6}
                    Text(tr(row.titleKey), style = cssLine(DashtanDimens.fsBase, 1.6.em), color = if (row.done) c.textDim else c.text, textDecoration = deco)
                    Text(tr(row.descKey), fontSize = DashtanDimens.fsSm, color = if (row.done) c.textDim else c.text, textDecoration = deco, lineHeight = 22.sp)
                }
            }
        }
    }
}

/** .habit-cat: the category icon, dimmed when done, with the done badge (.habit-check) on its corner. */
@Composable
internal fun HabitIcon(icon: String, done: Boolean) {
    val c = DashtanTheme.colors
    // The .55 dim is one alpha layer over icon AND badge (CSS group opacity: the icon does not show through the
    // badge), and an alpha layer clips to its own bounds. So the layer is 6dp wider and 4dp taller than the 32dp
    // the row lays out: room for the badge's overhang (4dp end, 2dp down, .habit-check) plus 2dp for the
    // habit-pop peak (1.12 × 16dp). Before 2026-12-16 the layer was the 32dp box and cut the badge flat on two
    // sides (G4, seen on an emulator; HabitBadgeTest).
    Box(Modifier.size(32.dp).wrapContentSize(Alignment.TopStart, unbounded = true)) {
        Box(Modifier.size(38.dp, 36.dp).alpha(if (done) 0.55f else 1f)) {
            Box(Modifier.size(32.dp), contentAlignment = Alignment.Center) { DIcon(icon, 26.dp, tint = c.text) }
            // habit-pop (G4): the check pops as it appears; still when motion is reduced.
            if (done) Box(Modifier.align(Alignment.BottomEnd).padding(end = 2.dp, bottom = 2.dp).motionPop().size(16.dp).background(c.fertileLine, CircleShape), contentAlignment = Alignment.Center) {
                DIcon("check", 10.dp, tint = c.bg)
            }
        }
    }
}

/** ShareMessage: icon and title, the lead over a hairline, two text tabs, the message in an outlined box with a round send button, and «کپی متن». */
@Composable
private fun ShareCard(share: CalendarNotes.Share, modifier: Modifier) {
    val c = DashtanTheme.colors
    val ctx = LocalContext.current
    var audience by remember { mutableStateOf("partner") }
    val text = tr(if (audience == "partner") share.partnerKey else share.friendKey)
    val toggleLabel = tr("shareMessage.toggle.ariaLabel")
    val previewLabel = tr("shareMessage.preview.label")
    val sendLabel = tr("shareMessage.actions.send")
    Column(modifier.fillMaxWidth().clip(RoundedCornerShape(28.dp)).background(c.surface2).padding(horizontal = 22.dp, vertical = 24.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp), modifier = Modifier.padding(bottom = 14.dp)) {
            DIcon("chat_bubbles", 26.dp, tint = c.text)
            Text(tr("shareMessage.card.title"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
        }
        Text(tr("shareMessage.card.lead"), Modifier.padding(bottom = 18.dp), fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 24.sp)
        HorizontalDivider(thickness = 0.5.dp, color = c.line)
        Row(Modifier.padding(top = 6.dp, bottom = 10.dp).semantics { contentDescription = toggleLabel }, horizontalArrangement = Arrangement.spacedBy(28.dp)) {
            listOf("partner" to "shareMessage.audience.partner", "friend" to "shareMessage.audience.friend").forEach { (id, key) ->
                val on = audience == id
                Box(Modifier.heightIn(min = 44.dp).clickable(role = Role.Tab) { audience = id }.semantics { selected = on }.padding(horizontal = 6.dp), contentAlignment = Alignment.Center) {
                    Text(tr(key), fontSize = DashtanDimens.fsSm, fontWeight = if (on) FontWeight.Bold else FontWeight.Medium, color = if (on) c.signalText else c.textDim)
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().border(1.dp, c.text, RoundedCornerShape(28.dp)).padding(start = 14.dp, end = 18.dp, top = 16.dp, bottom = 16.dp)
                .semantics { contentDescription = previewLabel },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Box(Modifier.size(44.dp).clip(CircleShape).background(c.text).clickable(role = Role.Button) { send(ctx, text) }
                .semantics { contentDescription = sendLabel }, contentAlignment = Alignment.Center) {
                DIcon("send_tilted", 22.dp, tint = c.signal)
            }
            Text(text, Modifier.weight(1f), fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 24.sp)
        }
        Box(Modifier.fillMaxWidth().padding(top = 4.dp), contentAlignment = Alignment.Center) {
            Box(Modifier.heightIn(min = 44.dp).clickable(role = Role.Button) { copy(ctx, text) }.padding(horizontal = 12.dp), contentAlignment = Alignment.Center) {
                Text(tr("shareMessage.actions.copy"), fontSize = DashtanDimens.fsSm, color = c.textDim, textDecoration = TextDecoration.Underline)
            }
        }
    }
}

/** navigator.share: the system share sheet. */
private fun send(ctx: Context, text: String) {
    ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
}

private fun copy(ctx: Context, text: String) {
    (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText(null, text))
    Haptics.pulse(ctx, com.dashtan.nativeapp.ui.model.HapticRule.COPY)
}
