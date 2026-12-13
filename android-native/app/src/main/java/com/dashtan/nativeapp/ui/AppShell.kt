package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.absoluteOffset
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.em
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/**
 * The PWA's header (App.jsx `.head`): the «دشتان» wordmark with DASHTAAN under it at the inline
 * start, the round icon actions at the inline end. The wordmark is the brand, not copy, so it is
 * not a message key (App.jsx writes it literally too).
 *
 * index.css `.head` (22px / 6% / 20px padding, at least 10vh), `.brand` (2px gap), `.wordmark`
 * (--fs-2xl, 700, .02em, line-height 1), `.wordmark-en` (a quarter of that size, 500, .2em, 6px above it)
 * and `.head-actions` (8px gap, 44px buttons, 20px glyphs).
 */
@Composable
fun AppHeader(onNotifications: () -> Unit, onSettings: () -> Unit, onQuickLock: (() -> Unit)?, unreadNotifs: Int = 0, onHelp: (() -> Unit)? = null, activeTab: String? = null) {
    val c = DashtanTheme.colors
    val i = shellInsets()
    val inline = i.gutter + i.headInline
    Row(
        Modifier.fillMaxWidth().statusBarsPadding().heightIn(min = i.headMinHeight).padding(start = inline, end = inline, top = 22.dp, bottom = 20.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween,
    ) {
        Column(horizontalAlignment = Alignment.Start) {
            Text("دشتان", Modifier.cssTightLines(DashtanDimens.fs2xl, 1.em), style = cssLine(DashtanDimens.fs2xl, 1.em, tracking = 0.02.em), fontWeight = FontWeight.Bold, color = c.text)
            Spacer(Modifier.height(WordmarkGap))
            Text("DASHTAAN", Modifier.cssTightLines(DashtanDimens.fs2xl * 0.25f, 1.em), style = cssLine(DashtanDimens.fs2xl * 0.25f, 1.em, tracking = 0.2.em), fontWeight = FontWeight.Medium, color = c.text)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            // App.jsx's order: help, bell, settings, then the quick lock. The bell and the gear take the
            // signal colour while their tab is open (and a second tap goes back, in the caller).
            onHelp?.let { HeaderAction("help", tr("helpGuide.header.helpBtnAria"), it) }
            // The bell's own accent circle fills tangerine while anything is unread (icons.jsx IcoBell `dot`).
            HeaderAction("bell", if (unreadNotifs > 0) tr("app.nav.notifsUnreadAria", "count" to unreadNotifs) else tr("app.nav.notifsAria"), onNotifications,
                dot = unreadNotifs > 0, active = activeTab == "notifications")
            HeaderAction("settings", tr("app.nav.settingsAria"), onSettings, active = activeTab == "settings")
            // Only with a PIN set (App.jsx `lock?.enabled`): without one it locked into a screen any input opened.
            onQuickLock?.let { HeaderAction("lock", tr("app.nav.quickLockAria"), it) }
        }
    }
}

/** `.brand`'s 2px gap plus `.wordmark-en`'s 6px top margin. */
private val WordmarkGap = 8.dp

/** `.head-actions svg`: the header glyphs are 20px in their 44px buttons. */
private val HeaderGlyph = 20.dp

@Composable
private fun HeaderAction(icon: String, label: String, onClick: () -> Unit, dot: Boolean = false, active: Boolean = false) {
    Box(
        Modifier.size(44.dp).clip(CircleShape).clickable(onClick = onClick)
            .semantics { contentDescription = label; role = Role.Button },
        contentAlignment = Alignment.Center,
    ) {
        DIcon(icon, HeaderGlyph, tint = if (active) DashtanTheme.colors.signal else DashtanTheme.colors.text)
        // Over the glyph's circle (cx 19.5, cy 5.5, r 2.5 of a 24 viewBox), the #CC4429 of the reference SVG.
        if (dot) Box(Modifier.size(HeaderGlyph)) {
            val unit = HeaderGlyph / 24
            // Physical, not start-relative: the glyph is not mirrored in RTL, so neither is its accent.
            Box(Modifier.align(androidx.compose.ui.AbsoluteAlignment.TopLeft).absoluteOffset(x = unit * 17, y = unit * 3).size(unit * 5).clip(CircleShape).background(androidx.compose.ui.graphics.Color(0xFFCC4429)))
        }
    }
}

/**
 * The floating pill nav (index.css `.nav`, 2026-10 pass): icons only, 44×48 tap cells, the active
 * tab in the signal text colour. Each button's label stays as its accessibility name. Dark keeps a
 * hairline (`[data-theme="dark"] .nav{border:1px solid var(--line)}`) on every page palette, the ink
 * pill of the Settings and Notifications tabs included.
 */
@Composable
fun FloatingNav(tabs: List<String>, active: String, onSelect: (String) -> Unit, modifier: Modifier = Modifier,
    surface: com.dashtan.nativeapp.ui.theme.PageSurface = com.dashtan.nativeapp.ui.theme.PageSurface.Default) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(50)
    // On the Settings and Notifications tabs the pill is solid ink and every glyph one colour (index.css .full-cream-theme .nav).
    val themedGlyph = com.dashtan.nativeapp.ui.theme.PageSurfaces.navGlyph(surface)
    val navLabel = tr("app.nav.mainAria")  // `<nav aria-label>`
    Row(
        modifier
            .semantics { contentDescription = navLabel }
            .navigationBarsPadding()
            .padding(bottom = if (c.isDark) 15.dp else 16.dp)
            .then(
                if (themedGlyph != null) Modifier.background(com.dashtan.nativeapp.ui.theme.PageSurfaces.NavPill, shape)
                else Modifier.background(c.surface2, shape)
            )
            // The hairline sits outside the 48px row, as a CSS border does.
            .then(if (c.isDark) Modifier.border(1.dp, c.line, shape).padding(1.dp) else Modifier)
            .padding(horizontal = 20.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        tabs.forEach { id ->
            val on = id == active
            val label = tr("app.tabs.$id")
            Box(
                Modifier.width(44.dp).height(48.dp).clip(RoundedCornerShape(50)).clickable { onSelect(id) }
                    .semantics { contentDescription = label; selected = on; role = Role.Tab },
                contentAlignment = Alignment.Center,
            ) { DIcon(NAV_ICONS[id] ?: "dots", 24.dp, tint = themedGlyph ?: if (on) c.signalText else c.text) }
        }
    }
}

/** The PWA's nav glyph for each tab (App.jsx nav). */
val NAV_ICONS = mapOf(
    "calendar" to "cal", "insights" to "insight", "data" to "data",
    "games" to "game", "screening" to "checklist",
)
