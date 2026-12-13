package com.dashtan.nativeapp.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/*
 * The quick-lock on every surface that covers the header (2026-12-01; the Android parity audit Q1–Q5).
 * The header's lock is out of reach under a drawer, a sheet or a full-screen page, which is exactly when she
 * may need it fastest. As iOS does (batch Y8, `quickLockAction`), the action is set ONCE at the root
 * (MainActivity provides [LocalQuickLock], the same lambda the header's button gets, null without a PIN) and
 * the shared chrome draws the button, so no presenter has to remember it:
 *   PwaDrawer, HelpGuideSheet, TourOverlay  [QuickLockOverHeader]: over the dim, where the header's lock was
 *   the day sheet's head, the year brief, the .notif-page heads (profile, MRS, report, wiki)  [QuickLockButton]
 * QuickLockCoverageTest lists every presenter in the code and fails on one that draws neither, unless it is
 * exempted with a reason.
 */

/** The header's quick-lock action, for whatever covers the header. Null without a PIN, as the header's button. */
val LocalQuickLock = staticCompositionLocalOf<(() -> Unit)?> { null }

/** Test tag of every quick-lock outside the header (the header's is found by its words). */
internal const val QUICK_LOCK_TAG = "quickLock"

/** The quick-lock as a 44px round button with the 20px lock glyph, the header's words; nothing without a PIN. */
@Composable
internal fun QuickLockButton(tint: Color = DashtanTheme.colors.text) {
    val lock = LocalQuickLock.current ?: return
    val label = tr("app.nav.quickLockAria")
    Box(Modifier.size(44.dp).clip(CircleShape).clickable(onClick = lock).testTag(QUICK_LOCK_TAG)
        .semantics { contentDescription = label; role = Role.Button }, contentAlignment = Alignment.Center) {
        DIcon("lock", 20.dp, tint = tint)
    }
}

/**
 * The quick-lock where the header's own sits (AppHeader: the status bar, then 22px down, the head's inline
 * padding in from the end), drawn over a scrim. White: whatever the theme, it sits on a dim of .6 black or more.
 * [statusTop] is read by the caller where a Dialog's own window would report no inset.
 */
@Composable
internal fun BoxScope.QuickLockOverHeader(statusTop: Dp = WindowInsets.statusBars.asPaddingValues().calculateTopPadding()) {
    if (LocalQuickLock.current == null) return
    val i = shellInsets()
    Box(Modifier.align(Alignment.TopEnd).padding(top = statusTop + 22.dp, end = i.gutter + i.headInline)) { QuickLockButton(Color.White) }
}

/** A plain sheet's bar: the quick-lock alone at the end of a row above the sheet's content. */
@Composable
internal fun QuickLockBar() {
    if (LocalQuickLock.current == null) return
    Box(Modifier.fillMaxWidth().padding(horizontal = 12.dp), contentAlignment = Alignment.CenterEnd) { QuickLockButton() }
}
