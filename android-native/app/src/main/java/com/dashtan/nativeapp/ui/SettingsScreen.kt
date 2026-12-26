package com.dashtan.nativeapp.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSize
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.core.LocaleDigits
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.ForecastAndProfile
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.EnabledTabs
import com.dashtan.nativeapp.ui.model.LockModel
import com.dashtan.nativeapp.ui.model.MrsArchive
import com.dashtan.nativeapp.ui.model.ProfileEditModel
import com.dashtan.nativeapp.ui.model.SettingsModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Everything Settings reads and the two ways it writes back. */
data class SettingsRequest(
    val vault: VaultState,
    val isDecoy: Boolean,
    val analysis: CycleEngine.AnalyzeResult,
    val onReplaceVault: (VaultState) -> Unit,
    val onPing: (String) -> Unit,
    /** Opens the privacy page (a page, not an in-place row: it is a document). */
    val onOpenPrivacy: () -> Unit = {},
    /** Asks the OS for permission to show notifications; answers whether it is granted. */
    val requestNotificationPermission: (onResult: (Boolean) -> Unit) -> Unit = { it(true) },
    /** The missed-dose chip on the contraception card (the same write as the day sheet's). */
    val onMissedDoseToggle: () -> Unit = {},
    /** Opens the MRS page (a page: eleven items plus her history is too long to open in place). */
    val onOpenMrs: () -> Unit = {},
    /** An in-place row to open on arrival (the capture tests open "notif"). */
    val initialOpen: String? = null,
    /** «پروفایل من» is a page (ProfileSettings.jsx): its row opens it, and the page replaces this one. */
    val onOpenProfile: () -> Unit = {},
    val showProfile: Boolean = false,
    val onCloseProfile: () -> Unit = {},
    /** Opens one wiki article as a page (the missed-pill link). Null under decoy. */
    val onOpenWikiArticle: ((String) -> Unit)? = null,
    /** Opens the breast self-check page: the notification panel's link while that reminder is off. */
    val onOpenBreastCheck: (() -> Unit)? = null,
)

/**
 * Settings, to the PWA's frames (src/tabs/Settings.jsx + index.css .settings-page): in-place choices
 * first (language, calendar, theme, widget, optional tabs), then the rows that open (profile, this
 * device's data, app lock). Profile and lock are ABSENT under decoy: the profile there is DECOY_PROFILE
 * and writing it back would overwrite her real one; the lock section's own copy promises the decoy
 * option is hidden. The rules live in [SettingsModel], [ProfileEditModel] and [LockModel].
 */
@Composable
fun SettingsScreen(req: SettingsRequest) {
    if (req.showProfile && !req.isDecoy) { ProfileScreen(req); return }
    val v = req.vault
    var open by remember(req.initialOpen) { mutableStateOf(req.initialOpen) }
    fun toggle(id: String) { open = if (open == id) null else id }
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // .settings-page-title (2026-12-25): --fs-lg 800, -.3px, margin 4px 2px 18px (the column's 12 plus 6 below).
        Text(tr("settings.page.title"), modifier = Modifier.padding(top = 12.dp, start = 2.dp, end = 2.dp, bottom = 6.dp), fontSize = DashtanDimens.fsLg,
            fontWeight = FontWeight.ExtraBold, letterSpacing = (-0.3).sp, color = DashtanTheme.colors.text)
        LanguageRow(v, open == "language", { toggle("language") }, req.onReplaceVault)
        CalendarRow(v, req.onReplaceVault)
        ThemeRow(v, req.onReplaceVault)
        WidgetRow(v, req.onReplaceVault)
        // Absent under decoy: the row itself would tell whoever holds the phone that she hid the app.
        if (!req.isDecoy) LauncherIconRow()
        TabsCard(v, req.onReplaceVault)
        // Absent under decoy (a native choice: the page lists her life stage and intents).
        if (!req.isDecoy) PageLinkCard("smile", tr("settings.profileRow.label"), SettingsModel.profileRowDesc(v.profile), req.onOpenProfile)
        DisclosureCard("phone", tr("dataTab.overview.title"), tr("dataTab.overview.subtitle", "count" to req.analysis.loggedCount), open == "device", { toggle("device") }) {
            DeviceDataBody(req.analysis)
        }
        // Notifications open IN PLACE, as in Settings.jsx (2026-09-23).
        DisclosureCard("notification", tr("settings.notifRow.label"), null, open == "notif", { toggle("notif") }) {
            NotifBody(v, req)
        }
        if (LockModel.canManage(req.isDecoy)) {
            DisclosureCard("lock_circle", tr("settings.lockRow.label"),
                tr(if (LockModel.isLockOn(v)) "settings.lockRow.active" else "settings.lockRow.inactive"), open == "lock", { toggle("lock") }) {
                LockBody(v, req.onReplaceVault, req.onPing)
            }
        }
        // «پشتیبان خودکار ماهانه» (2026-12-18): absent under decoy, as the lock row.
        if (com.dashtan.nativeapp.ui.model.AutoBackup.canOffer(req.isDecoy)) {
            DisclosureCard("refresh_down", tr("settings.autoBackup.title"),
                com.dashtan.nativeapp.ui.model.AutoBackup.status(v.autoBackup, v.displayPrefs.calSystem).ifEmpty { null },
                open == "autobackup", { toggle("autobackup") }) {
                AutoBackupBody(v, req)
            }
        }
        PageLinkCard("shield_tick", tr("settings.privacyRow.label"), null, req.onOpenPrivacy)
        // Asked first since 2026-12-23 (P7): the new answers replace her profile, goal and method.
        var confirmRestart by remember { mutableStateOf(false) }
        if (confirmRestart) ConfirmDrawer(
            ConfirmQuestion(tr("settings.restartRow.confirm"), tr("settings.restartRow.button"), tr("confirmDialog.button.cancel"), destructive = false),
            onConfirm = { confirmRestart = false; req.onReplaceVault(v.copy(onboardingPending = true)) }, onCancel = { confirmRestart = false })
        if (com.dashtan.nativeapp.ui.model.PrivacyModel.canRestartOnboarding(req.isDecoy)) OutlinedCard {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                RowHead("refresh_dashed", tr("settings.restartRow.label"), modifier = Modifier.weight(1f))
                // .btn-signal draws in the CTA colours since the redesign (index.css, later rule): ink on light, smoke on dark.
                Box(
                    Modifier.heightIn(min = 44.dp).clip(CircleShape).background(DashtanTheme.colors.cta)
                        .clickable(role = Role.Button) { confirmRestart = true }
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    contentAlignment = Alignment.Center,
                ) { Text(tr("settings.restartRow.button"), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = DashtanTheme.colors.ctaText) }
            }
        }
        Spacer(Modifier.height(NavClearance))
    }
}

// ── Building blocks (.notif-row inside an outlined card, .seg-toggle) ────────────────────────

/**
 * One row, one card (index.css "Settings, 2026-10-11 redesign"): a 1px outline in the text colour
 * (currentColor), 17px corners, 20px inline padding, at least 68px tall, no fill of its own.
 */
@Composable
private fun OutlinedCard(fill: Color? = null, content: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(17.dp)
    Column(
        Modifier.fillMaxWidth().heightIn(min = 68.dp).then(if (fill != null) Modifier.clip(shape).background(fill) else Modifier)
            .border(1.dp, fill ?: c.text, shape).padding(horizontal = 21.dp, vertical = 12.dp), // padding-inline 20 + border
        verticalArrangement = Arrangement.spacedBy(12.dp, Alignment.CenterVertically), content = content,
    )
}

/** settingsRows.jsx RowHead: glyph, then the label (.notif-label, weight 500) over its dim second line. */
@Composable
private fun RowHead(icon: String?, label: String, value: String? = null, modifier: Modifier = Modifier, ink: Color? = null) {
    val c = DashtanTheme.colors
    Row(modifier, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        icon?.let { DIcon(it, 24.dp, tint = ink ?: c.text) }
        Column {
            // An inked (open, black) card bolds its label: `.settings-row-language.is-open .notif-label`.
            Text(label, fontSize = DashtanDimens.fsBase, fontWeight = if (ink != null) FontWeight.Bold else FontWeight.Medium, color = ink ?: c.text)
            value?.let { Text(it, fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 18.sp) }
        }
    }
}

/** settingsRows.jsx PageLinkRow: the whole card opens a page; ‹ says so (an in-place row has ⌄). */
@Composable
private fun PageLinkCard(icon: String, label: String, desc: String?, onClick: () -> Unit) {
    OutlinedCard {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onClick).semantics { contentDescription = label },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RowHead(icon, label, desc, Modifier.weight(1f))
            ForwardChevron(20.dp, DashtanTheme.colors.text)
        }
    }
}

/** [blackWhenOpen]: the language card's open state (index.css "Language, open") — black, white ink, no value line. */
@Composable
private fun DisclosureCard(icon: String?, label: String, value: String?, isOpen: Boolean, onToggle: () -> Unit,
    blackWhenOpen: Boolean = false, body: @Composable ColumnScope.() -> Unit) {
    val black = blackWhenOpen && isOpen
    OutlinedCard(if (black) LangPanelInk.Fill else null) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button, onClick = onToggle).semantics { contentDescription = label },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            RowHead(icon, label, value.takeUnless { black }, Modifier.weight(1f), ink = if (black) LangPanelInk.Text else null)
            DisclosureChevron(isOpen, 20.dp, if (black) LangPanelInk.Text else DashtanTheme.colors.text)
        }
        if (isOpen) body()
    }
}

/** .settings-cal-toggle: plain words, the chosen one in a signal pill (5×12px), each a 44px target. */
@Composable
private fun Segmented(options: List<Pair<String, @Composable (Color) -> Unit>>, selected: String, aria: (String) -> String?, onSelect: (String) -> Unit) {
    val c = DashtanTheme.colors
    Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
        options.forEach { (id, content) ->
            val on = id == selected
            Box(
                Modifier.heightIn(min = 44.dp).clip(CircleShape).clickable(role = Role.Button) { onSelect(id) }
                    .semantics { aria(id)?.let { contentDescription = it } }.padding(horizontal = 2.dp),
                contentAlignment = Alignment.Center,
            ) {
                Box(Modifier.clip(CircleShape).background(if (on) c.signal else Color.Transparent).padding(horizontal = 12.dp, vertical = 5.dp)) {
                    content(if (on) Color.White else c.text)
                }
            }
        }
    }
}

@Composable
private fun SegText(text: String, color: Color) = Text(text, fontSize = DashtanDimens.fsXs, fontWeight = FontWeight.Medium, color = color)

/** .settings-theme-toggle: two bare 44px glyphs, the active one in the signal colour, no fill. */
@Composable
private fun GlyphToggle(options: List<Pair<String, String>>, selected: String, aria: (String) -> String, onSelect: (String) -> Unit) {
    val c = DashtanTheme.colors
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
        options.forEach { (id, icon) ->
            val on = id == selected
            val label = aria(id)
            Box(
                Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button) { onSelect(id) }
                    .semantics { contentDescription = label; this.selected = on },
                contentAlignment = Alignment.Center,
            ) { DIcon(icon, 26.dp, tint = if (on) c.signal else c.text) }
        }
    }
}

@Composable
private fun Hint(text: String, color: Color = DashtanTheme.colors.textDim) = Text(text, fontSize = DashtanDimens.fsSm, color = color, lineHeight = 21.sp)

// ── In-place choices ─────────────────────────────────────────────────────────────────────────

@Composable
private fun LanguageRow(v: VaultState, isOpen: Boolean, onToggle: () -> Unit, onReplaceVault: (VaultState) -> Unit) {
    val current = I18n.baseLanguage(v.displayPrefs.locale)
    val catalog = AppContent.catalog(androidx.compose.ui.platform.LocalContext.current)
    // Each language named in ITSELF (Settings.jsx LANGUAGE_LABELS), so a reader who cannot read the
    // current interface still finds hers; the list stays open after a switch so a stray tap is undone in one.
    DisclosureCard(null, tr("settings.language.label"), SettingsModel.nativeName(catalog, current), isOpen, onToggle, blackWhenOpen = true) {
        Column { // .settings-lang-list: options touch, no gap between them
            I18n.SHIPPED.forEach { l ->
                val on = l == current
                LangOption(SettingsModel.nativeName(catalog, l), SettingsModel.localName(catalog, l), on) {
                    if (!on) onReplaceVault(v.copy(displayPrefs = v.displayPrefs.copy(locale = l)))
                }
            }
        }
    }
}

@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
private fun CalendarRow(v: VaultState, onReplaceVault: (VaultState) -> Unit) {
    OutlinedCard {
        // .settings-row-calendar{flex-wrap:wrap} .settings-cal-toggle{margin-inline-start:auto}: when the label and the
        // three options do not fit on one line, the options go to their own line at the end. The label is never
        // squeezed: a weighted label broke «Օրացույց» one letter per line on a narrow phone (2026-12-26).
        androidx.compose.foundation.layout.FlowRow(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            RowHead("menu_board", tr("settings.calendar.label"), modifier = Modifier.align(Alignment.CenterVertically).padding(end = 12.dp))
            Box(Modifier.weight(1f).align(Alignment.CenterVertically), contentAlignment = Alignment.CenterEnd) {
                Segmented(
                    SettingsModel.CAL_SYSTEMS.map { id -> id to @Composable { col: Color -> SegText(SettingsModel.calSystemLabel(id), col) } },
                    SettingsModel.shownCalSystem(v.displayPrefs.calSystem), { null },
                ) { onReplaceVault(v.copy(displayPrefs = v.displayPrefs.copy(calSystem = it))) }
            }
        }
    }
}

@Composable
private fun ThemeRow(v: VaultState, onReplaceVault: (VaultState) -> Unit) {
    OutlinedCard {
        Row(verticalAlignment = Alignment.CenterVertically) {
            RowHead("brush", tr("settings.theme.label"), modifier = Modifier.weight(1f))
            GlyphToggle(
                listOf("light" to "lamp_on", "dark" to "lamp_off"),
                v.displayPrefs.theme, { if (it == "light") I18n.t("settings.theme.lightAriaLabel") else I18n.t("settings.theme.darkAriaLabel") },
            ) { onReplaceVault(v.copy(displayPrefs = v.displayPrefs.copy(theme = it))) }
        }
    }
}

/**
 * The home-screen widget's cycle line. Its description IS the informed consent for the one setting
 * that writes cycle text outside the app, and names the discreet widget as the alternative. Default OFF.
 */
@Composable
private fun WidgetRow(v: VaultState, onReplaceVault: (VaultState) -> Unit) {
    OutlinedCard {
        RowHead(null, tr("settings.widget.label"))
        Hint(tr("settings.widget.desc"))
        Segmented(
            listOf("on" to @Composable { col: Color -> SegText(tr("settings.widget.on"), col) }, "off" to @Composable { col: Color -> SegText(tr("settings.widget.off"), col) }),
            if (v.widgetDetail) "on" else "off", { null },
        ) { onReplaceVault(v.copy(widgetDetail = it == "on")) }
    }
}

/**
 * The launcher icon (LauncherIcon.kt): the mascot's face, the «د», or the disguised icon. The options
 * are the icons themselves, drawn from the same layers the launcher draws (the mascot and the «د»
 * share the name «دشتان», so names alone could not tell them apart). The description names the
 * disguised launcher name and what the disguise does not hide.
 */
@Composable
private fun LauncherIconRow() {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val c = DashtanTheme.colors
    var choice by remember { mutableStateOf(LauncherIcon.current(ctx)) }
    val disguisedName = LauncherIcon.launcherLabel(ctx, true)
    OutlinedCard {
        RowHead(null, tr("settings.launcherIcon.label"))
        Hint(tr("settings.launcherIcon.desc", "name" to disguisedName))
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
            LauncherIcon.CHOICES.forEach { id ->
                val on = id == choice
                val (fg, bg) = launcherPreviewLayers(id)
                val aria = tr(launcherIconAriaKey(id))
                Box(
                    Modifier.size(52.dp).clip(RoundedCornerShape(13.dp))
                        .border(2.dp, if (on) c.signal else Color.Transparent, RoundedCornerShape(13.dp))
                        .clickable(role = Role.Button) {
                            if (id != choice) {
                                LauncherIcon.set(ctx, id)
                                choice = id
                                // Placed widgets carry the launcher name as their title: redraw them now, not at the next log.
                                com.dashtan.nativeapp.notifications.NativeWidgetStore.refreshAll(ctx)
                                (ctx as? android.app.Activity)?.let(LauncherIcon::applyTaskLabel)
                            }
                        }
                        .semantics { contentDescription = aria; selected = on },
                    contentAlignment = Alignment.Center,
                ) {
                    // The adaptive icon's 108-unit layer shows its middle 72 units: 44dp of icon is 66dp of layer.
                    Box(Modifier.size(44.dp).clip(RoundedCornerShape(10.dp)).background(androidx.compose.ui.res.colorResource(bg)), contentAlignment = Alignment.Center) {
                        androidx.compose.foundation.Image(
                            androidx.compose.ui.res.painterResource(fg), contentDescription = null,
                            modifier = Modifier.requiredSize(66.dp),
                        )
                    }
                }
            }
        }
    }
}

/** (foreground drawable, background colour) of each choice's adaptive icon (mipmap-anydpi-v26). */
internal fun launcherPreviewLayers(choice: String): Pair<Int, Int> = when (choice) {
    LauncherIcon.LETTER -> com.dashtan.nativeapp.R.drawable.ic_launcher_letter_foreground to com.dashtan.nativeapp.R.color.ic_launcher_background
    LauncherIcon.DISGUISED -> com.dashtan.nativeapp.R.drawable.ic_launcher_disguised_foreground to com.dashtan.nativeapp.R.color.ic_launcher_disguised_background
    else -> com.dashtan.nativeapp.R.drawable.ic_launcher_foreground to com.dashtan.nativeapp.R.color.ic_launcher_background
}

/** Each option's spoken name: the options are pictures, so TalkBack needs words (same keys as iOS). */
internal fun launcherIconAriaKey(choice: String): String = when (choice) {
    LauncherIcon.LETTER -> "settings.launcherIcon.letterAria"
    LauncherIcon.DISGUISED -> "settings.launcherIcon.disguisedAria"
    else -> "settings.launcherIcon.mascotAria"
}

@Composable
private fun TabsCard(v: VaultState, onReplaceVault: (VaultState) -> Unit) {
    val c = DashtanTheme.colors
    val chosen = EnabledTabs.read(v.backupPassthroughJson)
    // Settings.jsx capBinds (2026-11-03): with the pool no larger than the cap the count line would
    // invite her to add a tab that does not exist, so it shows only while the cap can bind.
    val capBinds = EnabledTabs.OPTIONAL.size > EnabledTabs.MAX
    val atLimit = capBinds && chosen.size >= EnabledTabs.MAX
    OutlinedCard {
        RowHead(null, tr("settings.tabs.label"))
        Hint(tr("settings.tabs.desc", "max" to EnabledTabs.MAX))
        if (capBinds) Text(
            if (atLimit) tr("settings.tabs.countFull", "max" to EnabledTabs.MAX) else tr("settings.tabs.count", "n" to chosen.size, "max" to EnabledTabs.MAX),
            fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Bold, color = c.text,
        )
        EnabledTabs.OPTIONAL.forEach { id ->
            val on = id in chosen
            val blocked = !on && atLimit
            val label = SettingsModel.tabLabel(id)
            Row(Modifier.fillMaxWidth().padding(top = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = if (blocked) c.textDim else c.text)
                        DIcon(SettingsModel.TAB_ICONS.getValue(id), 17.dp, tint = c.text)
                    }
                    Hint(SettingsModel.tabDesc(id))
                }
                CssToggle(on, label, { onReplaceVault(v.copy(backupPassthroughJson = EnabledTabs.write(v.backupPassthroughJson, if (on) chosen - id else chosen + id))) },
                    ToggleColors.settingsPage(), enabled = !blocked)
            }
        }
    }
}

// ── «پروفایل من» (ProfileSettings.jsx: life stage, intents, goal, DRSP) ─────────────────────

/**
 * The «پروفایل من» page (ProfileSettings.jsx, a .notif-page): the title with × at the head, then the
 * page's intro and its sections. Opened from its row, the fast log's setup footer and a profile
 * proposal; never under decoy (the caller refuses too).
 */
@Composable
private fun ProfileScreen(req: SettingsRequest) {
    val c = DashtanTheme.colors
    val closeLabel = tr("profileSettings.header.closeAriaLabel")
    // .notif-page: max(safe-area + 14px, 56px) above the head, which sits 10px over the intro (2026-11-14:
    // it used the status bar + 14 alone, so with no inset the whole page sat 42dp higher than the PWA's).
    val top = notifPageTop()
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter).padding(top = top)) {
        Row(Modifier.fillMaxWidth().padding(bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(tr("profileSettings.header.title"), modifier = Modifier.weight(1f), fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.ExtraBold, color = c.text)
            // Full screen over the header: it carries the quick-lock (QuickLock.kt).
            QuickLockButton()
            Box(
                Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = req.onCloseProfile)
                    .semantics { contentDescription = closeLabel },
                contentAlignment = Alignment.Center,
            ) { Text("×", fontSize = 22.sp, color = c.text) }
        }
        ProfileBody(req)
        Spacer(Modifier.height(NavClearance))
    }
}

/**
 * A .card on a .notif-page: the surface colour, a hairline, 24px corners, 24px padding (25 here: CSS counts
 * the border inside) and 24px below. Until 2026-11-14 its padding was 10 above and below and the page put
 * 12 between cards, so each card was about 30dp shorter than the PWA's.
 */
@Composable
private fun ProfileCard(content: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    Column(
        Modifier.padding(bottom = 24.dp).fillMaxWidth().clip(RoundedCornerShape(DashtanDimens.rCard)).background(c.surface)
            .border(1.dp, c.line, RoundedCornerShape(DashtanDimens.rCard)).padding(25.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp), content = content,
    )
}

/** ProfileSettings.jsx Field: label, dim description, the control; a hairline under all but the last. */
@Composable
private fun ProfileField(label: String, desc: String?, last: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    val c = DashtanTheme.colors
    Column(Modifier.fillMaxWidth().padding(vertical = 14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Column {
            Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Medium, color = c.text)
            desc?.let { Hint(it) }
        }
        content()
    }
    if (!last) Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
}

/** components.jsx SelectableCard: a filled row, tinted with a filled check circle when chosen. */
@Composable
private fun SelectableRow(title: String, selected: Boolean, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    val shape = RoundedCornerShape(10.dp)
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(shape).background(if (selected) c.signalSoft else c.surface2)
            .border(1.dp, if (selected) c.signal else c.line, shape)
            .clickable(role = Role.Button, onClick = onClick).semantics { this.selected = selected }
            // 14 + the 1dp border: CSS counts the border inside the box, Compose's border() draws over the padding.
            .padding(15.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text(title, modifier = Modifier.weight(1f), style = cssButtonLine(DashtanDimens.fsBase), fontWeight = FontWeight.Medium, color = c.text)
        if (selected) Box(Modifier.size(20.dp).clip(CircleShape).background(c.signal), contentAlignment = Alignment.Center) {
            DIcon("check", 13.dp, tint = Color.White)
        }
    }
}

/** .seg-toggle at full width: one pill, equal segments, hairline dividers, the chosen one filled with the signal colour. */
@Composable
private fun FullWidthSegmented(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    val c = DashtanTheme.colors
    val shape = CircleShape
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min).clip(shape).background(c.surface2).border(1.dp, c.line, shape)) {
        options.forEachIndexed { i, (id, label) ->
            if (i > 0) Box(Modifier.width(1.dp).fillMaxHeight().background(c.line))
            val on = id == selected
            Box(
                Modifier.weight(1f).heightIn(min = 44.dp).background(if (on) c.signal else Color.Transparent)
                    .clickable(role = Role.Button) { onSelect(id) }.semantics { this.selected = on }.padding(horizontal = 8.dp, vertical = 11.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(label, fontSize = DashtanDimens.fsSm, fontWeight = if (on) FontWeight.Medium else FontWeight.Normal,
                    color = if (on) Color.White else c.textDim, textAlign = TextAlign.Center)
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ProfileBody(req: SettingsRequest) {
    val v = req.vault
    val onReplaceVault = req.onReplaceVault
    val onPing = req.onPing
    val c = DashtanTheme.colors
    val today = DateCore.todayISO()
    val p = v.profile
    var confirmPrevent by remember { mutableStateOf(false) }
    fun apply(r: ProfileEditModel.Result) { onReplaceVault(r.state); r.pingKey?.let(onPing) }

    // .notif-page-intro: 2px above, 14px below, 2px in.
    Text(tr("profileSettings.header.intro"), Modifier.padding(start = 2.dp, end = 2.dp, top = 2.dp, bottom = 14.dp),
        fontSize = DashtanDimens.fsSm, color = c.textDim, lineHeight = 24.sp, textAlign = TextAlign.Justify)

    // Card 1 (.profile-card-lifestage): life stage, then what depends on it.
    ProfileCard {
        ProfileField(tr("profileSettings.lifeStage.label"), tr("profileSettings.lifeStage.desc")) {
            ForecastAndProfile.LIFE_STAGE_OPTIONS.forEach { o ->
                SelectableRow(I18n.t(o.labelKey), p?.lifeStage == o.id) {
                    if (p?.lifeStage != o.id) apply(ProfileEditModel.setLifeStage(v, o.id, today))
                }
            }
        }
        // ProfileSettings.jsx: the first-period row, read-only, only for the menarche stage. The year is shown
        // as a number so it takes her digits (menarcheApprox is 'YYYY-MM').
        if (p?.lifeStage == "menarche") Column(Modifier.fillMaxWidth().padding(vertical = 14.dp)) {
            Text(tr("profileSettings.menarche.label"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Medium, color = c.text)
            Hint(p?.menarcheApprox?.take(4)?.toIntOrNull()?.let { tr("profileSettings.menarche.recorded", "year" to it) }
                ?: tr("profileSettings.menarche.unrecorded"))
        }
        PostpartumBlock(req)
        if (MrsArchive.rowVisible(v.perimenopauseFlag, MrsArchive.read(v.backupPassthroughJson))) {
            Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button, onClick = req.onOpenMrs), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(tr("profileSettings.mrs.label"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Medium, color = c.text)
                    Hint(tr("profileSettings.mrs.desc"))
                }
                ForwardChevron(20.dp, c.text)
            }
        }
    }

    // Card 2 (.profile-card-contraception).
    ProfileCard { ContraceptionBlock(req) }

    // Card 3 (.profile-card-intents): priorities, the goal, symptoms, DRSP.
    ProfileCard {
        val intents = p?.intents.orEmpty()
        ProfileField(tr("profileSettings.intents.label"), tr("profileSettings.intents.desc")) {
            // .symptom-grid: two equal columns of .symp-chip.
            ForecastAndProfile.INTENT_OPTIONS.chunked(2).forEach { pair ->
                Row(Modifier.height(IntrinsicSize.Min), horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    pair.forEach { o ->
                        val on = o.id in intents
                        Box(
                            Modifier.weight(1f).fillMaxHeight().heightIn(min = 44.dp).clip(RoundedCornerShape(DashtanDimens.rMd))
                                .background(if (on) c.signalSoft else c.surface).border(1.dp, if (on) c.signal else c.line, RoundedCornerShape(DashtanDimens.rMd))
                                .clickable(role = Role.Button) { apply(ProfileEditModel.setIntents(v, ProfileEditModel.toggleIntent(intents, o.id), today)) }
                                .semantics { selected = on }.padding(horizontal = 13.dp, vertical = 9.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(I18n.t(o.labelKey), fontSize = DashtanDimens.fsSm, fontWeight = if (on) FontWeight.Medium else FontWeight.Normal,
                                color = if (on) c.text else c.textDim, textAlign = TextAlign.Center)
                        }
                    }
                    if (pair.size == 1) Spacer(Modifier.weight(1f))
                }
            }
            if (ProfileEditModel.showAvoidHint(intents, v.trackingGoal)) Hint(tr("profileSettings.intents.avoidFamHint"), c.text)
        }
        ProfileField(tr("profileSettings.goal.label"), tr("profileSettings.goal.desc")) {
            FullWidthSegmented(SettingsModel.GOALS.map { it to SettingsModel.goalLabel(it) }, v.trackingGoal) { g ->
                if (ProfileEditModel.needsPreventConfirm(v.trackingGoal, g)) confirmPrevent = true
                else apply(ProfileEditModel.setGoal(v, g, today))
            }
        }
        SymptomSettingsBlock(v, onReplaceVault)
        ProfileField(tr("profileSettings.drsp.label"), null, last = true) {
            val drspOn = v.drspEnabled == true
            Hint(tr(if (drspOn) "profileSettings.drsp.active" else "profileSettings.drsp.inactive"))
            PillButton(tr(if (drspOn) "profileSettings.drsp.disableAction" else "profileSettings.drsp.enableAction"), primary = !drspOn) {
                onReplaceVault(v.copy(drspEnabled = !drspOn))
                onPing(if (drspOn) "profileSettings.drsp.disabledPing" else "profileSettings.drsp.enabledPing")
            }
        }
    }

    // §11.5: the FAM warning survives into the profile editor, in the same reviewed words as onboarding.
    if (confirmPrevent) ConfirmDrawer(
        ConfirmQuestion("${tr("onboarding.preventGate.famWarning")} ${tr("profileSettings.goal.preventConfirmQuestion")}", tr("profileSettings.goal.prevent"),
            tr("lockSettings.panel.cancelButton"), destructive = false),
        onConfirm = { confirmPrevent = false; apply(ProfileEditModel.setGoal(v, "prevent", today)) }, onCancel = { confirmPrevent = false })
}

/**
 * «بارداری و زایمان» in place (PostpartumSettings.jsx inline): the pregnancy switch and its explicit end,
 * then a delivery date with breastfeeding and the LAM line. The writes are [ProfileEditModel]'s.
 */
@Composable
private fun PostpartumBlock(req: SettingsRequest) {
    val c = DashtanTheme.colors
    val v = req.vault
    val cal = v.displayPrefs.calSystem
    val today = DateCore.todayISO()
    val since = v.postpartum?.since
    val pregnantSince = v.pregnantSince
    var open by remember { mutableStateOf(false) }
    var pendingDate by remember(since) { mutableStateOf(since) }
    var confirmEnd by remember { mutableStateOf(false) }
    fun date(iso: String) = DateText.format(iso, cal, withYear = true)
    val desc = when {
        since != null -> tr("profileSettings.postpartum.deliveryDate", "date" to date(since))
        pregnantSince != null -> tr("profileSettings.postpartum.pregnantStatus")
        else -> tr("profileSettings.postpartum.unrecorded")
    }
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button) { open = !open }
        .semantics { contentDescription = I18n.t("profileSettings.postpartum.label") }, verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(tr("profileSettings.postpartum.label"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
            Hint(desc)
        }
        DisclosureChevron(open, 18.dp, c.text)
    }
    if (!open) return
    if (since == null) {
        NotifRow(tr("postpartumSettings.currentlyPregnant.label"), tr("postpartumSettings.currentlyPregnant.desc"), pregnantSince != null) { on ->
            req.onReplaceVault(if (on) ProfileEditModel.startPregnancy(v, today) else ProfileEditModel.pregnancyOff(v, today))
        }
        if (pregnantSince != null) {
            Text(tr("postpartumSettings.fromDate.label"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
            Hint(date(pregnantSince))
            Hint(tr("postpartumSettings.pregnancyEnd.desc"))
            if (!confirmEnd) PillButton(tr("postpartumSettings.pregnancyEnd.button"), primary = false) { confirmEnd = true }
            else Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.weight(1f)) { PillButton(tr("postpartumSettings.pregnancyEnd.confirm"), primary = false) { confirmEnd = false; req.onReplaceVault(ProfileEditModel.pregnancyEnded(v, today)) } }
                Box(Modifier.weight(1f)) { PillButton(tr("postpartumSettings.pregnancyEnd.cancel"), primary = false) { confirmEnd = false } }
            }
        }
    }
    Hint(tr("postpartumSettings.delivery.intro"))
    if (since == null) {
        DatePicker(pendingDate, cal, today) { pendingDate = it }
        PillButton(tr("postpartumSettings.delivery.saveDate"), primary = false) { pendingDate?.let { req.onReplaceVault(ProfileEditModel.setDelivery(v, it)) } }
    } else {
        Text(tr("postpartumSettings.delivery.recordedDate"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
        Hint(date(since))
        NotifRow(tr("postpartumSettings.breastfeeding.label"), tr("postpartumSettings.breastfeeding.desc"), v.postpartum.breastfeeding) {
            req.onReplaceVault(ProfileEditModel.setBreastfeeding(v, it))
        }
        // LAM's three published conditions, stated plainly — never phrased as "you're protected".
        req.analysis.lamLikelyEffective?.let { lam ->
            Text(tr("postpartumSettings.lam.label"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
            Hint(tr(if (lam) "postpartumSettings.lam.active" else "postpartumSettings.lam.inactive"))
        }
        PillButton(tr("postpartumSettings.delivery.clearDate"), primary = false) { pendingDate = null; req.onReplaceVault(ProfileEditModel.clearDelivery(v)) }
    }
}

/**
 * ContraceptionSinceEditor (components.jsx, PWA 2026-11-18, ported 2026-11-24): «از {date}» and «تاریخش رو عوض کن»
 * on one line until she asks, so nobody who started today meets a date picker; then the hint, the picker,
 * the two refusals stated while she picks, and «ذخیره» / «انصراف». The write is
 * ProfileEditModel.setContraceptionSince, which refuses again under decoy.
 */
@Composable
private fun ContraceptionSinceEditor(req: SettingsRequest, since: String) {
    val c = DashtanTheme.colors
    val v = req.vault
    val cal = v.displayPrefs.calSystem
    val today = DateCore.todayISO()
    var editing by remember { mutableStateOf(false) }
    var pending by remember { mutableStateOf<String?>(since) }
    if (!editing) {
        Row(Modifier.fillMaxWidth().padding(top = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(tr("contraception.since.label", "date" to DateText.format(since, cal, withYear = true)), Modifier.weight(1f),
                fontSize = 12.5.sp, color = c.textDim)
            PwaButton(tr("contraception.since.editButton"), null, BtnKind.Ghost, small = true) { pending = since; editing = true }
        }
        return
    }
    val bounds = com.dashtan.nativeapp.ui.model.ContraceptionDates.bounds(v.contraceptionState?.history.orEmpty(), today)
    val chosen = pending
    val tooLate = chosen != null && chosen > bounds.max
    val tooEarly = chosen != null && bounds.min != null && chosen < bounds.min
    Column(Modifier.padding(top = 10.dp)) {
        Hint(tr("contraception.since.editHint"))
        DatePicker(chosen, cal, today) { pending = it }
        if (tooLate) Hint(tr("contraception.since.errorFuture"))
        if (tooEarly) Hint(tr("contraception.since.errorBeforePrevious"))
        Row(Modifier.padding(top = 10.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PwaButton(tr("contraception.since.saveButton"), null, BtnKind.Plain, enabled = chosen != null && !tooLate && !tooEarly,
                modifier = Modifier.weight(1f)) {
                chosen?.let { ProfileEditModel.setContraceptionSince(v, it, today, req.isDecoy) }?.let { req.onReplaceVault(it); editing = false }
            }
            PwaButton(tr("contraception.since.cancelButton"), null, BtnKind.Ghost, modifier = Modifier.weight(1f)) { editing = false }
        }
    }
}

/**
 * The contraception card (components.jsx ContraceptionControl + ProfileSettings.jsx's footnote). Tapping a
 * method means using / renewing it as of today and never clears by re-tap; stopping is its own button.
 * The missed-dose chip shows only for a dosed method (hasMissableDose is a WHITELIST) and keys its
 * pressed state off the MANUAL flag, so an auto-derived late injectable cannot render as a dead button.
 */
@Composable
private fun ContraceptionBlock(req: SettingsRequest) {
    val c = DashtanTheme.colors
    val v = req.vault
    val a = req.analysis
    val today = DateCore.todayISO()
    val active = ProfileEditModel.activeMethod(v)
    val methods = AppContent.catalog(androidx.compose.ui.platform.LocalContext.current).contraceptionMethods
    // ContraceptionControl's `.editor-section` carries `marginTop: 18` inside the card's padding.
    Row(Modifier.padding(top = 18.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(tr("contraception.card.sectionTitle"), Modifier.weight(1f), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
        DIcon("pill", 15.dp, tint = c.text)
    }
    // .seg-toggle.seg-grid: two columns of outlined 14px-corner cells, the chosen one filled; one named group.
    val methodsLabel = tr("contraception.card.groupAriaLabel")
    // 12dp between rows, as they had directly in ProfileCard's column.
    Column(Modifier.semantics { contentDescription = methodsLabel }, verticalArrangement = Arrangement.spacedBy(12.dp)) {
    methods.chunked(2).forEach { row ->
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            row.forEach { m ->
                val on = m.id == active
                val cell = RoundedCornerShape(DashtanDimens.rMd)
                Box(Modifier.weight(1f).heightIn(min = 44.dp).clip(cell).background(if (on) c.signal else c.surface2).border(1.dp, if (on) c.signal else c.line, cell)
                    .clickable(role = Role.Button) { req.onReplaceVault(ProfileEditModel.setContraception(v, m.id, today)) }
                    .semantics { selected = on }.padding(horizontal = 10.dp), contentAlignment = Alignment.Center) {
                    Text(tr(m.labelKey), fontSize = DashtanDimens.fsSm, color = if (on) Color.White else c.textDim, textAlign = TextAlign.Center)
                }
            }
        }
    }
    }
    Text(tr(ProfileEditModel.contraceptionStatusKey(v)), modifier = Modifier.fillMaxWidth(), fontSize = DashtanDimens.fsSm, color = c.textDim, textAlign = TextAlign.Center)
    // Between the status line and «قطعش کردم», as ContraceptionControl places it; keyed like its React `key`.
    val since = v.contraceptionState?.since
    if (active != null && since != null && !req.isDecoy) androidx.compose.runtime.key(active + since) { ContraceptionSinceEditor(req, since) }
    if (active != null) PillButton(tr("contraception.card.stopButton"), primary = false) { req.onReplaceVault(ProfileEditModel.stopContraception(v, today)) }
    if (a.justStoppedContraception) Hint(tr("contraception.card.justStoppedNote"), c.text)
    if (active != null && CycleEngine.hasMissableDose(active)) {
        PillButton(tr(if (a.missedDoseManuallyActive) "contraception.missedDose.cancelButton" else "contraception.missedDose.toggleButton"),
            primary = a.missedDoseManuallyActive, onClick = req.onMissedDoseToggle)
        if (a.missedDoseActive) Hint(tr("contraception.missedDose.activeNote"), c.text)
        // Which rule applies depends on WHICH pill, which the app does not know: the answer is the article
        // that asks, not a sentence here that would be wrong for some women (ContraceptionControl, 2026-11-01).
        val openArticle = req.onOpenWikiArticle
        if (openArticle != null && com.dashtan.nativeapp.ui.model.WikiMoments.showsMissedPillLink(a.missedDoseActive, req.isDecoy)) {
            PillButton(tr("wikiMoment.missedPill.link"), primary = false) { openArticle("missed-pill") }
        }
        if (a.missedDoseActive && !a.missedDoseManuallyActive) Hint(tr("contraception.missedDose.autoOnlyNote"), c.text)
    }
    // Under the control as a footnote, below a hairline (ProfileSettings.jsx).
    Box(Modifier.fillMaxWidth().height(1.dp).background(c.line))
    Hint(tr("profileSettings.contraception.crossRefNote"))
}

/** «انتخاب علائم قابل ثبت» (SymptomSettings.jsx), in place: the defaults, all, and one chip per symptom. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SymptomSettingsBlock(v: VaultState, onReplaceVault: (VaultState) -> Unit) {
    val c = DashtanTheme.colors
    val catalog = AppContent.catalog(androidx.compose.ui.platform.LocalContext.current)
    val all = catalog.symptoms.all.map { it.id }
    var open by remember { mutableStateOf(false) }
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Button) { open = !open }.semantics { contentDescription = I18n.t("profileSettings.symptomSettings.label") },
        verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(tr("profileSettings.symptomSettings.label"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
            Hint(tr("profileSettings.symptomSettings.desc"))
        }
        DisclosureChevron(open, 18.dp, c.text)
    }
    if (!open) return
    Hint(tr("symptomSettings.header.intro"))
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        Box(Modifier.weight(1f)) { PillButton(tr("symptomSettings.action.defaultBtn"), primary = false) { onReplaceVault(v.copy(enabledSymptoms = catalog.symptoms.defaultEnabled.toSet())) } }
        Box(Modifier.weight(1f)) { PillButton(tr("symptomSettings.action.allBtn"), primary = false) { onReplaceVault(v.copy(enabledSymptoms = null)) } }
    }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        catalog.symptoms.all.forEach { s ->
            val on = com.dashtan.nativeapp.ui.model.SymptomSettingsModel.isOn(v.enabledSymptoms, s.id)
            Box(Modifier.heightIn(min = 44.dp).clip(CircleShape).background(if (on) c.signal else Color.Transparent)
                .border(1.dp, if (on) c.signal else c.line, CircleShape)
                .clickable(role = Role.Checkbox) { onReplaceVault(v.copy(enabledSymptoms = com.dashtan.nativeapp.ui.model.SymptomSettingsModel.toggled(v.enabledSymptoms, s.id, all))) }
                .semantics { selected = on }.padding(horizontal = 12.dp), contentAlignment = Alignment.Center) {
                Text(tr(s.labelKey), fontSize = DashtanDimens.fsSm, color = if (on) Color.White else c.text)
            }
        }
    }
}

@Composable
private fun PillButton(label: String, primary: Boolean, enabled: Boolean = true, danger: Boolean = false, onClick: () -> Unit) {
    val c = DashtanTheme.colors
    // .btn-danger: transparent, the signal colour for text and outline.
    if (danger) return Box(
        Modifier.fillMaxWidth().heightIn(min = 46.dp).clip(CircleShape).border(1.dp, c.signalLine, CircleShape)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Text(label, style = cssButtonLine(DashtanDimens.fsBase), fontWeight = FontWeight.Medium, color = c.signalText) }
    Box(
        Modifier.fillMaxWidth().heightIn(min = 46.dp).clip(CircleShape)
            // .btn-signal draws in the CTA colours since the redesign (ink on light, smoke on dark).
            .then(if (primary) Modifier.background(c.cta) else Modifier.border(1.dp, c.line, CircleShape))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) { Text(label, style = cssButtonLine(DashtanDimens.fsBase), fontWeight = FontWeight.Medium, color = if (primary) c.ctaText else if (enabled) c.text else c.textDim) }
}

// ── «پشتیبان خودکار ماهانه» (monthly backup) ─────────────────────────────────────────────

/**
 * Off: her choice of encrypted (the passphrase asked twice, the export rule) or plain (after a warning), then the
 * system folder picker. On: the folder, «الان پشتیبان بگیر», a change of folder, and turning it off (which gives the
 * folder permission back). The file itself is written by MainActivity's unlock effect (NativeAutoBackup).
 */
@Composable
private fun AutoBackupBody(v: VaultState, req: SettingsRequest) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val c = v.autoBackup
    var encryptedChoice by remember { mutableStateOf(true) }
    var askPass by remember { mutableStateOf(false) }
    var askPlain by remember { mutableStateOf(false) }
    var pendingPass by remember { mutableStateOf<String?>(null) }
    val pick = androidx.activity.compose.rememberLauncherForActivityResult(androidx.activity.result.contract.ActivityResultContracts.OpenDocumentTree()) { uri ->
        val pass = pendingPass; pendingPass = null
        if (uri == null) return@rememberLauncherForActivityResult
        val name = com.dashtan.nativeapp.notifications.NativeAutoBackup.takeFolder(ctx, uri)
        if (name == null) { req.onPing("settings.autoBackup.folderRefused"); return@rememberLauncherForActivityResult }
        if (c.folder != null && c.folder != uri.toString()) com.dashtan.nativeapp.notifications.NativeAutoBackup.releaseFolder(ctx, c.folder)
        val encrypted = if (c.enabled) c.encrypted else encryptedChoice
        val next = c.copy(enabled = true, encrypted = encrypted, folder = uri.toString(), folderName = name,
            passphrase = if (encrypted) pass ?: c.passphrase else null)
        req.onReplaceVault(v.copy(autoBackup = com.dashtan.nativeapp.ui.model.AutoBackup.runNow(next)))
    }
    Hint(tr("settings.autoBackup.desc"))
    if (!c.enabled) {
        FullWidthSegmented(listOf("encrypted" to tr("settings.autoBackup.formatEncrypted"), "plain" to tr("settings.autoBackup.formatPlain")),
            if (encryptedChoice) "encrypted" else "plain") { encryptedChoice = it == "encrypted" }
        if (encryptedChoice) Hint(tr("settings.autoBackup.passphraseNote"))
        PillButton(tr("settings.autoBackup.chooseFolder"), primary = true) { if (encryptedChoice) askPass = true else askPlain = true }
    } else {
        c.folderName?.let { Hint(it) }
        PillButton(tr("settings.autoBackup.runNow"), primary = true) {
            req.onReplaceVault(v.copy(autoBackup = com.dashtan.nativeapp.ui.model.AutoBackup.runNow(c)))
        }
        PillButton(tr("settings.autoBackup.changeFolder"), primary = false) { pick.launch(null) }
        PillButton(tr("settings.autoBackup.turnOff"), primary = false, danger = true) {
            com.dashtan.nativeapp.notifications.NativeAutoBackup.releaseFolder(ctx, c.folder)
            req.onReplaceVault(v.copy(autoBackup = com.dashtan.nativeapp.security.AutoBackupConfig()))
        }
    }
    if (askPass) PassphraseDialog(export = true, onCancel = { askPass = false }) { p -> askPass = false; pendingPass = p; pick.launch(null) }
    if (askPlain) ConfirmDrawer(ConfirmQuestion(tr("settings.autoBackup.plainWarning"), tr("confirmDialog.button.confirm"), tr("confirmDialog.button.cancel"), destructive = false),
        onConfirm = { askPlain = false; pick.launch(null) }, onCancel = { askPlain = false })
}

// ── «تنظیم اعلان‌ها» (NotificationSettings.jsx) ───────────────────────────────────────────────

@Composable
private fun NotifBody(v: VaultState, req: SettingsRequest) {
    val s = v.notifSettings
    fun save(next: com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotificationSettings) =
        req.onReplaceVault(v.copy(notifSettings = next))
    fun flip(key: String, on: Boolean) {
        if (!com.dashtan.nativeapp.ui.model.NotifSettingsModel.needsPermission(key, on)) return save(com.dashtan.nativeapp.ui.model.NotifSettingsModel.with(s, key, on))
        req.requestNotificationPermission { granted ->
            if (granted) save(com.dashtan.nativeapp.ui.model.NotifSettingsModel.with(s, key, on))
            else req.onPing("notifSettings.pushRelay.permissionDenied")
        }
    }
    // A reminder shows on only while the phone lets it through (NotifPermissionPrompt.shownOn, 2026-12-25): after
    // «فعلاً نه» on Calendar's ask, or a refusal, no switch here shows on and delivers nothing. Read on every
    // composition; turning a switch on asks and saves, which composes this again.
    val permitted = com.dashtan.nativeapp.notifications.NativeNotificationDispatcher.hasNotificationPermission(androidx.compose.ui.platform.LocalContext.current)
    val hours = com.dashtan.nativeapp.notifications.NotificationsAndWidgets.reminderHours(s)
    Hint(tr("notifSettings.header.intro"))
    NotifRow(tr("notifSettings.hideContent.label"), tr("notifSettings.hideContent.desc"), s.hideContent) { flip("hideContent", it) }
    com.dashtan.nativeapp.ui.model.NotifSettingsModel.TOGGLES.forEach { tg ->
        val desc = when (tg.key) {
            "dailyLog" -> tr(tg.descKey, "time" to com.dashtan.nativeapp.ui.model.NotifSettingsModel.hourLabel(hours.dailyLog))
            else -> tr(tg.descKey)
        }
        NotifRow(tr(tg.labelKey), desc, com.dashtan.nativeapp.ui.model.NotifPermissionPrompt.shownOn(
            com.dashtan.nativeapp.ui.model.NotifSettingsModel.isOn(s, tg.key), tg.key, permitted)) { flip(tg.key, it) }
    }
    // Her hours (2026-10-29): start, the daily-log time while that reminder is on, and end.
    Text(tr("notifSettings.hours.title"), modifier = Modifier.padding(top = 8.dp), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = DashtanTheme.colors.text)
    HourRow(tr("notifSettings.hours.from.label"), tr("notifSettings.hours.from.desc"), hours.from,
        com.dashtan.nativeapp.notifications.NotificationsAndWidgets.REMINDER_FROM_OPTIONS) { save(com.dashtan.nativeapp.ui.model.NotifSettingsModel.withHour(s, "reminderFrom", it)) }
    if (s.dailyLog) HourRow(tr("notifSettings.hours.dailyLog.label"), null, hours.dailyLog,
        com.dashtan.nativeapp.ui.model.NotifSettingsModel.dailyLogOptions(hours)) { save(com.dashtan.nativeapp.ui.model.NotifSettingsModel.withHour(s, "dailyLogHour", it)) }
    HourRow(tr("notifSettings.hours.until.label"), tr("notifSettings.hours.until.desc"), hours.until,
        com.dashtan.nativeapp.notifications.NotificationsAndWidgets.REMINDER_UNTIL_OPTIONS) { save(com.dashtan.nativeapp.ui.model.NotifSettingsModel.withHour(s, "reminderUntil", it)) }
    // Switched ON only from the breast-check page (which explains it); here only the way to turn it off.
    // Off: a link to the page, so she knows the reminder exists (NotificationSettings.jsx .notif-row-breastCheck-link).
    if (!s.breastCheck) req.onOpenBreastCheck?.let { NotifLinkRow(tr("notifSettings.toggles.breastCheck.label"), tr("notifSettings.toggles.breastCheck.offDesc"), it) }
    if (s.breastCheck) NotifRow(tr("notifSettings.toggles.breastCheck.label"), tr("notifSettings.toggles.breastCheck.desc"), true) {
        save(com.dashtan.nativeapp.ui.model.NotifSettingsModel.withBreastCheckReminder(s, it, DateCore.todayISO()))
    }
}

/** A .notif-row: the whole row toggles, not only the switch. */
/** One hour picker (NotificationSettings.jsx HourRow). */
@Composable
private fun HourRow(label: String, desc: String?, value: Int, options: List<Int>, onPick: (Int) -> Unit) {
    val c = DashtanTheme.colors
    Row(Modifier.fillMaxWidth().heightIn(min = 44.dp).padding(vertical = 4.dp), verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
            if (desc != null) Hint(desc)
        }
        val hourLabel = com.dashtan.nativeapp.ui.model.NotifSettingsModel::hourLabel
        SelectField(hourLabel(value), label, options.map { it to hourLabel(it) }, onPick)
    }
}

@Composable
private fun NotifRow(label: String, desc: String, on: Boolean, onChange: (Boolean) -> Unit) {
    val c = DashtanTheme.colors
    Row(
        Modifier.fillMaxWidth().heightIn(min = 44.dp).clickable(role = Role.Switch) { onChange(!on) }.padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(label, fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
            Hint(desc)
        }
        CssToggle(on, label, onChange, ToggleColors.settingsPage())
    }
}

// ── «حریم خصوصی» (components.jsx PrivacyPolicy, what is true natively — PrivacyModel) ────────

/** The privacy page. [safety] is the locale's SAFETY_NOTE (assets/content/safety.<l>.json). */
/** The privacy body's type: 13px at `line-height:2`. */
private val PrivacyBodySize = 13.sp
private val PrivacyBodyLine = 26.sp

@Composable
fun PrivacyScreen(safety: Map<String, String>?, onClose: () -> Unit) {
    val c = DashtanTheme.colors
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(tr("privacyPolicy.dialog.title"), modifier = Modifier.padding(top = 8.dp), fontSize = DashtanDimens.fsMd, fontWeight = FontWeight.Bold, color = c.text)
        // components.jsx PrivacyPolicy's body: 13px at line-height 2; the intro (600) 10px over the list, the
        // list's items 8px apart and 14px over the paragraphs, each paragraph 10px over the next.
        Column {
            Text(tr(com.dashtan.nativeapp.ui.model.PrivacyModel.INTRO), Modifier.padding(bottom = 10.dp), style = cssLine(PrivacyBodySize, PrivacyBodyLine),
                fontWeight = FontWeight.SemiBold, color = c.text)
            BulletList(com.dashtan.nativeapp.ui.model.PrivacyModel.ITEMS.map { BulletItem(tr(it.labelKey), tr(it.textKey)) },
                BulletListStyle(PrivacyBodySize, PrivacyBodyLine, gap = 8.dp))
            com.dashtan.nativeapp.ui.model.PrivacyModel.PARAGRAPHS.forEachIndexed { i, key ->
                Text(tr(key), Modifier.padding(top = if (i == 0) 14.dp else 10.dp), style = cssLine(PrivacyBodySize, PrivacyBodyLine), color = c.text)
            }
        }
        safety?.let { n ->
            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(8.dp)).background(c.surface2).border(1.dp, c.line, RoundedCornerShape(8.dp)).padding(12.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)) {
                n["title"]?.let { Text(it, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.text) }
                listOf("text", "appFeatures").forEach { k -> n[k]?.let { Hint(it) } }
                n["closing"]?.let { Text(it, fontSize = DashtanDimens.fsSm, color = c.text, lineHeight = 21.sp) }
            }
        }
        CrisisLines()
        Hint(tr("privacyPolicy.dialog.footer"))
        PillButton(tr("privacyPolicy.dialog.closeButton"), primary = false, onClick = onClose)
        Spacer(Modifier.height(NavClearance))
    }
}

// ── «پرسشنامهٔ علائم یائسگی» (MrsSettings.jsx) ────────────────────────────────────────────────

/**
 * The MRS page: the eleven items by domain, each a 0–4 severity row, submitted only when complete; then her
 * history newest first with each total's change. Reached only from «پروفایل من», which is absent under decoy.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MrsScreen(vault: VaultState, onReplaceVault: (VaultState) -> Unit, onClose: () -> Unit) {
    val c = DashtanTheme.colors
    val list = MrsArchive.read(vault.backupPassthroughJson)
    var draft by remember { mutableStateOf(mapOf<Int, Int>()) }
    var showForm by remember { mutableStateOf(MrsArchive.formOpensFirst(list)) }
    val digits = { n: Int -> LocaleDigits.toLocaleDigits(n.toString(), I18n.locale) }
    fun save(next: List<MrsArchive.Assessment>) = onReplaceVault(vault.copy(backupPassthroughJson = MrsArchive.write(vault.backupPassthroughJson, next)))
    androidx.activity.compose.BackHandler(onBack = onClose)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // A .notif-page: full screen (MainActivity drops the app header and nav), title with × at the head,
        // max(safe-area + 14px, 56px) from the top as on «پروفایل من».
        Row(Modifier.padding(top = notifPageTop()), verticalAlignment = Alignment.CenterVertically) {
            Text(tr("mrsSettings.header.title"), Modifier.weight(1f), fontSize = DashtanDimens.fsLg, fontWeight = FontWeight.ExtraBold, color = c.text)
            QuickLockButton()
            Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button, onClick = onClose)
                .semantics { contentDescription = I18n.t("mrsSettings.header.closeAriaLabel") }, contentAlignment = Alignment.Center) {
                Text("×", fontSize = 22.sp, color = c.text)
            }
        }
        Hint(tr("mrsSettings.header.intro"))
        if (!showForm) PillButton(tr("mrsSettings.form.newAssessment"), primary = true) { draft = emptyMap(); showForm = true }
        if (showForm) OutlinedCard {
            MrsArchive.DOMAINS.forEach { (domain, labelKey) ->
                Text(tr(labelKey), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
                com.dashtan.nativeapp.engine.DrspAndMrsEngine.MRS_ITEMS.filter { it.domain == domain }.forEach { item ->
                    Text(tr(item.labelKey), fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Medium, color = c.text)
                    Hint(tr(item.descKey))
                    Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        MrsArchive.SEVERITY.forEach { (v, key) ->
                            val on = draft[item.n] == v
                            Column(Modifier.weight(1f).heightIn(min = 52.dp).clip(RoundedCornerShape(10.dp)).background(if (on) c.signal else c.surface2)
                                .clickable(role = Role.RadioButton) { draft = draft + (item.n to v) }.semantics { selected = on }.padding(vertical = 6.dp),
                                horizontalAlignment = Alignment.CenterHorizontally) {
                                Text(digits(v), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = if (on) Color.White else c.text)
                                Text(tr(key), fontSize = 10.sp, color = if (on) Color.White else c.textDim, maxLines = 1)
                            }
                        }
                    }
                }
            }
            Hint(tr("mrsSettings.form.answeredCount", "answered" to digits(draft.size), "total" to digits(com.dashtan.nativeapp.engine.DrspAndMrsEngine.MRS_ITEMS.size)))
            PillButton(tr("mrsSettings.form.submit"), primary = MrsArchive.isComplete(draft), enabled = MrsArchive.isComplete(draft)) {
                val now = System.currentTimeMillis()
                save(MrsArchive.added(list, MrsArchive.NewAssessment(draft, DateCore.todayISO(), MrsArchive.newId(now), now)))
                draft = emptyMap(); showForm = false
            }
        }
        val rows = MrsArchive.history(list)
        if (rows.isNotEmpty()) Text(tr("mrsSettings.history.title"), fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
        rows.forEach { row ->
            val s = row.assessment.score
            val delta = when {
                row.delta == null -> ""
                row.delta == 0 -> tr("mrsSettings.delta.noChange")
                row.delta > 0 -> tr("mrsSettings.delta.increase", "delta" to digits(row.delta))
                else -> tr("mrsSettings.delta.decrease", "delta" to digits(row.delta))
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(tr("mrsSettings.history.totalScore", "date" to DateText.format(row.assessment.date, vault.displayPrefs.calSystem, withYear = true), "score" to digits(s.total)),
                        fontSize = DashtanDimens.fsBase, fontWeight = FontWeight.Bold, color = c.text)
                    Hint(tr("mrsSettings.history.scoreBreakdown", "somatic" to digits(s.somatic), "psychological" to digits(s.psychological), "urogenital" to digits(s.urogenital)) + delta)
                }
                Box(Modifier.size(44.dp).clip(CircleShape).clickable(role = Role.Button) { save(MrsArchive.removed(list, row.assessment.id)) }
                    .semantics { contentDescription = I18n.t("mrsSettings.history.deleteAriaLabel") }, contentAlignment = Alignment.Center) {
                    Text("×", fontSize = 18.sp, color = c.text)
                }
            }
        }
        Spacer(Modifier.height(NavClearance))
    }
}

// ── «فقط روی این دستگاه» ─────────────────────────────────────────────────────────────────────

@Composable
private fun DeviceDataBody(a: CycleEngine.AnalyzeResult) {
    val c = DashtanTheme.colors
    @Composable fun kv(k: String, value: String) = Row(Modifier.fillMaxWidth()) {
        Text(k, modifier = Modifier.weight(1f), fontSize = DashtanDimens.fsSm, color = c.textDim)
        Text(value, fontSize = DashtanDimens.fsSm, fontWeight = FontWeight.Bold, color = c.text)
    }
    kv(tr("dataTab.overview.loggedDaysLabel"), tr("dataTab.overview.loggedDaysValue", "count" to a.loggedCount))
    kv(tr("dataTab.overview.periodsLabel"), LocaleDigits.toLocaleDigits(if (a.hasData) a.periodsCount else 0))
    kv(tr("dataTab.overview.cycleLengthLabel"), tr("dataTab.overview.cycleLengthValue", "count" to a.cycleLength))
    kv(tr("dataTab.overview.regularityLabel"), if (a.hasData) SettingsModel.regularityLabel(a.regularity) else "—")
    Hint(tr("dataTab.overview.footer"))
}

// ── «قفل برنامه» (LockSettings.jsx) ──────────────────────────────────────────────────────────

@Composable
private fun LockBody(v: VaultState, onReplaceVault: (VaultState) -> Unit, onPing: (String) -> Unit) {
    val c = DashtanTheme.colors
    val ctx = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()
    var mode by remember { mutableStateOf<String?>(null) } // null | set | off | decoySet
    var p1 by remember { mutableStateOf("") }
    var p2 by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var confirmEnable by remember { mutableStateOf(false) }
    var confirmRemoveDecoy by remember { mutableStateOf(false) }
    fun reset() { mode = null; p1 = ""; p2 = "" }
    // PBKDF2 at 600k rounds takes seconds on a low-end phone: off the main thread, buttons disabled meanwhile.
    fun run(work: () -> LockModel.Outcome) {
        if (busy) return
        busy = true
        scope.launch {
            val o = withContext(Dispatchers.Default) { work() }
            busy = false
            when (o) {
                is LockModel.Outcome.Done -> { onReplaceVault(o.state); onPing(o.pingKey); reset() }
                is LockModel.Outcome.Refused -> onPing(o.pingKey)
            }
        }
    }
    @Composable fun pinField(value: String, placeholderKey: String, onChange: (String) -> Unit) =
        PinField(value, tr(placeholderKey), { onChange(LockModel.normalizePin(it)) })
    @Composable fun bold(key: String) = androidx.compose.ui.text.buildAnnotatedString {
        val parts = I18n.t(key).split("{bold}")
        append(parts[0]); pushStyle(androidx.compose.ui.text.SpanStyle(fontWeight = FontWeight.Bold)); append(I18n.t("$key.bold")); pop()
        if (parts.size > 1) append(parts[1])
    }
    val on = LockModel.isLockOn(v)

    // LockSettings.jsx inline: the intro, the status line with its one action, then the fields for the open mode.
    SettingsDisclosurePanel {
        LockIntro(tr("lockSettings.panel.desc"))
        LockStatus(on, tr(if (on) "lockSettings.panel.activeStatus" else "settings.lockRow.inactive"), action = when {
            !on && mode != "set" -> ({ PwaButton(tr("lockSettings.panel.enableButton"), null, BtnKind.Signal, modifier = Modifier) { mode = "set" } })
            on && mode != "off" -> ({ PwaButton(tr("lockSettings.panel.turnOffButton"), null, BtnKind.Ghost, modifier = Modifier) { mode = "off"; p1 = "" } })
            else -> null
        })
        if (!on && mode == "set") LockFields {
            LockWarn(bold("lockSettings.panel.warningBox"))
            pinField(p1, "lockSettings.panel.newPinPlaceholder") { p1 = it }
            pinField(p2, "lockSettings.panel.repeatPinPlaceholder") { p2 = it }
            // The PIN is the key to her data on Android (PinVault): a longer one is much harder to try exhaustively.
            Hint(tr("lockSettings.panel.pinLengthHint"))
            LockActions {
                PwaButton(tr("lockSettings.panel.saveButton"), null, BtnKind.Signal, enabled = !busy, modifier = Modifier.weight(1f)) {
                    // The mismatch/length checks come first, as in the PWA; the confirm only for a PIN that would be saved.
                    if (p1.length < LockModel.PIN_MIN) onPing("lockSettings.ping.pinTooShort")
                    else if (p1 != p2) onPing("lockSettings.ping.pinMismatch")
                    else confirmEnable = true
                }
                PwaButton(tr("lockSettings.panel.cancelButton"), null, BtnKind.Ghost, modifier = Modifier.weight(1f)) { reset() }
            }
        }
        if (on && mode == "off") LockFields {
            pinField(p1, "lockSettings.panel.currentPinPlaceholder") { p1 = it }
            LockActions {
                // `.btn.lock-danger-text`: a bare .btn with the warning colour for its label.
                PwaButton(tr("lockSettings.panel.confirmTurnOffButton"), null, BtnKind.Plain, enabled = !busy, modifier = Modifier.weight(1f), ink = c.signal) {
                    // The PIN layer comes off (the vault first, then the header) before the screen saves.
                    val cur = p1; run { LockModel.disable(v, cur).also { if (it is LockModel.Outcome.Done) com.dashtan.nativeapp.notifications.NativeVaultPersistence.disablePin(ctx, it.state) } }
                }
                PwaButton(tr("lockSettings.panel.cancelButton"), null, BtnKind.Ghost, modifier = Modifier.weight(1f)) { reset() }
            }
        }
        if (on) LockDecoyCard(tr("lockSettings.decoy.heading"), bold("lockSettings.decoy.desc")) {
            // What the PIN does not protect, said where she sets it (2026-12-23, P10; security/DecoyCopy.kt).
            Hint(tr("lockSettings.decoy.deviceCopyNote"))
            when {
                v.decoyHash != null -> LockDecoyActive(tr("lockSettings.decoy.activeLabel")) {
                    PwaButton(tr("lockSettings.decoy.removeButton"), null, BtnKind.Danger, small = true) { confirmRemoveDecoy = true }
                }
                mode == "decoySet" -> LockFields {
                    pinField(p1, "lockSettings.decoy.newPinPlaceholder") { p1 = it }
                    pinField(p2, "lockSettings.decoy.repeatPinPlaceholder") { p2 = it }
                    LockActions {
                        PwaButton(tr("lockSettings.panel.saveButton"), null, BtnKind.Signal, enabled = !busy, modifier = Modifier.weight(1f)) {
                            val a = p1; val b = p2; run { LockModel.setDecoy(v, a, b) }
                        }
                        PwaButton(tr("lockSettings.panel.cancelButton"), null, BtnKind.Ghost, modifier = Modifier.weight(1f)) { reset() }
                    }
                }
                else -> PwaButton(tr("lockSettings.decoy.setButton"), null, BtnKind.Quiet, small = true) { mode = "decoySet"; p1 = ""; p2 = "" }
            }
        }
    }

    if (confirmEnable) ConfirmDrawer(
        ConfirmQuestion(tr("lockSettings.confirm.enable"), tr("lockSettings.panel.saveButton"), tr("lockSettings.panel.cancelButton"), destructive = false),
        onConfirm = {
            confirmEnable = false; val a = p1; val b = p2
            // The PIN layer goes on with the PIN in hand (header first; PinVault), before the screen saves.
            run { LockModel.enable(v, a, b).also { if (it is LockModel.Outcome.Done) com.dashtan.nativeapp.notifications.NativeVaultPersistence.enablePin(ctx, a, it.state) } }
        }, onCancel = { confirmEnable = false })
    if (confirmRemoveDecoy) ConfirmDrawer(
        ConfirmQuestion(tr("lockSettings.decoy.confirmRemove"), tr("lockSettings.decoy.removeButton"), tr("lockSettings.panel.cancelButton"), destructive = true),
        onConfirm = { confirmRemoveDecoy = false; val r = LockModel.removeDecoy(v); onReplaceVault(r.state); onPing(r.pingKey) },
        onCancel = { confirmRemoveDecoy = false })
}

