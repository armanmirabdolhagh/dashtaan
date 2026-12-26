package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.DrspAndMrsEngine
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.FeedModel
import com.dashtan.nativeapp.ui.model.NotifSubjectIcon
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

private val Tangerine = Color(0xFFCC4429)
private val Cobalt = Color(0xFF1A69C9)
private val Bubble = Color(0xFF141414)

/** What the cards' buttons lead to, by the action names feed.js gives them. */
fun interface NotificationAction { fun run(action: String) }

/** The article link a long-cycle card adds (NotifCenter.jsx); null under decoy. */
data class LateArticleLink(val label: String, val open: () -> Unit)

/**
 * The notification centre (src/NotifCenter.jsx): today's unread cards from [FeedModel], each with
 * its icon bubble and a check that marks it read, then the last week's read cards. Under decoy the
 * pregnancy-danger, IUD-pregnancy and late-injection signals never surface (they would disclose what
 * the decoy hides).
 */
@Composable
fun NotificationsScreen(cards: List<FeedModel.Card>, vault: VaultState, isDecoy: Boolean,
                        onReplaceVault: (VaultState) -> Unit, lateArticle: LateArticleLink? = null, onAction: NotificationAction) {
    val c = DashtanTheme.colors
    val haptic = rememberHaptic()
    val today = DateCore.todayISO()
    val unread = cards.filter { !FeedModel.isRead(it, today, vault.notifRead) }
    val history = if (isDecoy) FeedModel.decoyReadHistory(cards, vault.notifRead, today) else FeedModel.readHistory(vault.notifRead, today)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter)) {
        // .notif-tab{padding-top:4px} .notif-page-title: --fs-lg, weight 800, -.3px, margin 4px 2px 18px.
        Text(tr("notifCenter.header.title"), style = cssLine(DashtanDimens.fsLg, tracking = (-0.3).sp), fontWeight = FontWeight.ExtraBold, color = c.text,
            modifier = Modifier.padding(start = 2.dp, end = 2.dp, top = 8.dp, bottom = 18.dp))
        // .notif-section-label: --fs-base, 700, margin 14px 4px 8px. Both vertical margins collapse into a
        // larger neighbour's: the 18px or 20px above it, and a card's 30px below it.
        Text(tr("notifCenter.section.new"), style = cssLine(DashtanDimens.fsBase), fontWeight = FontWeight.Bold, color = c.text,
            modifier = Modifier.padding(start = 4.dp, end = 4.dp, bottom = if (unread.isEmpty()) 8.dp else 0.dp))
        if (unread.isEmpty()) {
            Text(tr("notifCenter.section.empty"), fontSize = DashtanDimens.fsBase, color = Color(0xFF707070),
                modifier = Modifier.fillMaxWidth().padding(top = 20.dp).border(1.dp, Color(0xFF707070), RoundedCornerShape(DashtanDimens.rCard)).padding(22.dp))
        }
        unread.forEach { card ->
            UnreadCard(card, onRead = { onReplaceVault(vault.copy(notifRead = FeedModel.markRead(card, today, vault.notifRead))); haptic(com.dashtan.nativeapp.ui.model.HapticRule.TICK) }, lateArticle = lateArticle, onAction = onAction)
        }
        // The last card's own 8px (between two cards it collapses into the next one's 30px).
        if (unread.isNotEmpty()) Spacer(Modifier.height(8.dp))
        if (history.isNotEmpty()) {
            Box(Modifier.fillMaxWidth().padding(vertical = 18.dp).height(1.dp).background(c.line))
            Text(tr("notifCenter.section.old"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text, modifier = Modifier.padding(bottom = 8.dp))
            history.forEach { (key, e) -> OldCard(e.title, e.text, DateText.format(key.take(10), vault.displayPrefs.calSystem)) }
        }
        Spacer(Modifier.height(NavClearance))
    }
}

/**
 * .ncard-signal (tangerine) / .ncard-info (cobalt) / .ncard-warn / .ncard-plain (tangerine outline).
 * .ncard: 22px 18px 18px padding, 30px over it (room for the bubble) and 8px under; .ncard-title --fs-md 800,
 * 6px over the text; .ncard-text --fs-base at line-height 1.9; .ncard-action a .btn-sm 12px under the text.
 * The bubble shows what the card is about ([NotifSubjectIcon]). .ncard-check (2026-12-25): a tick alone looked
 * like a status, not a button, so it is a 44px row at the bottom with the tick and its words, --fs-sm 600, in
 * the card's own text colour (black on the filled tones was under 4.5:1 once it became words).
 */
@Composable
private fun UnreadCard(card: FeedModel.Card, onRead: () -> Unit, lateArticle: LateArticleLink?, onAction: NotificationAction) {
    val c = DashtanTheme.colors
    val filled = card.tone == "signal" || card.tone == "info" || card.tone == "warn"
    val bg = when (card.tone) { "info" -> Cobalt; "signal", "warn" -> Tangerine; else -> Color.Transparent }
    val fg = if (filled) Color.White else c.text
    Box(Modifier.fillMaxWidth().padding(top = 30.dp)) {
        Column(
            Modifier.fillMaxWidth().clip(RoundedCornerShape(DashtanDimens.rCard)).background(bg)
                .then(if (filled) Modifier else Modifier.border(1.dp, Tangerine, RoundedCornerShape(DashtanDimens.rCard)))
                .padding(start = 18.dp, end = 18.dp, top = 22.dp, bottom = 8.dp),
        ) {
            Text(card.title, style = cssLine(DashtanDimens.fsMd), fontWeight = FontWeight.ExtraBold, color = fg, modifier = Modifier.padding(bottom = 6.dp))
            Text(card.text, style = cssLine(DashtanDimens.fsBase, 1.9.em), color = fg.copy(alpha = if (filled) 0.94f else 1f))
            if (card.action != null) CardButton(card.actionLabel ?: tr("notifCenter.action.view"), filled, fg) { onAction.run(card.action) }
            if (card.lateArticle && lateArticle != null) CardButton(lateArticle.label, filled, fg, lateArticle.open)
            // margin 4px 0 -10px: the 44px row takes 10px of the card's 18px bottom padding (8 below).
            Row(Modifier.padding(top = 4.dp).heightIn(min = 44.dp)
                .clickable(role = Role.Button, onClick = onRead), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                DIcon("check", 16.dp, tint = fg)
                Text(I18n.t("notifCenter.action.markReadAriaLabel"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.SemiBold, color = fg)
            }
        }
        // The icon bubble sits on the card's top edge at the inline start.
        Box(Modifier.offset(x = 16.dp, y = (-22).dp).size(46.dp).clip(RoundedCornerShape(16.dp, 16.dp, 16.dp, 4.dp)).background(Bubble), contentAlignment = Alignment.Center) {
            DIcon(NotifSubjectIcon.iconFor(card.id, card.icon), 18.dp, tint = Color(0xFFDFDFEC))
        }
    }
}

/** .ncard-action: a .btn-sm pill, 12px under what is above it. */
@Composable
private fun CardButton(label: String, filled: Boolean, fg: Color, onClick: () -> Unit) {
    Box(Modifier.padding(top = 12.dp).heightIn(min = 44.dp).clip(CircleShape).background(if (filled) Color.White.copy(alpha = 0.14f) else Color.Transparent)
        .border(1.dp, if (filled) Color.White.copy(alpha = 0.5f) else DashtanTheme.colors.line, CircleShape)
        .clickable(role = Role.Button, onClick = onClick).padding(horizontal = 14.dp), contentAlignment = Alignment.Center) {
        Text(label, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = fg)
    }
}

@Composable
private fun OldCard(title: String, text: String?, date: String) {
    val col = if (DashtanTheme.colors.isDark) Color(0xFF9A9A9A) else Color(0xFF707070)
    Column(Modifier.fillMaxWidth().padding(top = 12.dp).border(1.dp, if (DashtanTheme.colors.isDark) Color(0xFF5A5A5A) else Color(0xFF707070), RoundedCornerShape(DashtanDimens.rCard))
        .padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(title, fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.ExtraBold, color = col)
        text?.let { Text(it, fontSize = DashtanDimens.fsBase, color = col, lineHeight = 27.sp) }
        Text(date, fontSize = DashtanDimens.fsXs, color = col.copy(alpha = 0.8f))
    }
}
