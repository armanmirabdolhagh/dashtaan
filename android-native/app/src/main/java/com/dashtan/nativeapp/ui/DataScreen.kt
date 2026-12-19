package com.dashtan.nativeapp.ui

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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.ui.model.ArchiveModel
import com.dashtan.nativeapp.ui.model.DataTabModel
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme

/** What the Data tab writes back; the screen never touches storage itself. */
data class DataScreenActions(
    val onReplaceVault: (VaultState) -> Unit,
    val onPing: (String) -> Unit,
    /** Only reachable outside decoy (DataTabModel.canWipe), and refused by the caller under decoy too. */
    val onWipeAll: () -> Unit,
    /** Opens a page by tab id: "doctor", "tests", "breastcheck", "report". */
    val onOpenTab: (String) -> Unit = {},
    /** «آماده‌سازی برای ویزیت»: the brief, and her ticks (kept in memory only, cleared on lock). */
    val visitPrep: VisitPrep? = null,
)

/** The visit-prep row's inputs: the brief from the DISPLAY analysis, and the in-memory ticks. */
data class VisitPrep(val brief: com.dashtan.nativeapp.ui.model.VisitBriefModel.Brief?, val ticks: Set<String>, val onToggle: (String) -> Unit)

/**
 * The Data tab, to the PWA's frames (src/tabs/DataTab.jsx + index.css .data-row): the name heading,
 * then one row per thing she can do with her data. The rules live in [DataTabModel] and
 * [com.dashtan.nativeapp.ui.model.BackupFlow]; this file only lays them out.
 */
@Composable
fun DataScreen(vault: VaultState, isDecoy: Boolean, actions: DataScreenActions) {
    val calSystem = vault.displayPrefs.calSystem
    val backup = rememberBackupActions(vault, isDecoy, actions.onReplaceVault, actions.onPing)
    var openRow by remember { mutableStateOf<String?>(null) }
    fun row(id: String) = RowOpen.InPlace(openRow == id) { openRow = if (openRow == id) null else id }
    fun page(tab: String) = RowOpen.Page { actions.onOpenTab(tab) }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = DashtanDimens.gutter)) {
        ProfileNameHeading(vault, actions.onReplaceVault)
        // The archives' subtitles read the DISPLAY lists (empty under decoy), as DataTab.jsx's do.
        val p = vault.backupPassthroughJson
        val doctors = ArchiveModel.visible(ArchiveModel.doctors(p), isDecoy).size
        val visits = ArchiveModel.visible(ArchiveModel.visits(p), isDecoy).size
        DataRow(RowHead("briefcase", tr("dataTab.doctor.title"),
            if (doctors + visits > 0) tr("dataTab.doctor.subtitleWithData", "doctors" to doctors, "visits" to visits) else tr("dataTab.doctor.subtitleEmpty")), page("doctor"))
        val tests = ArchiveModel.visible(ArchiveModel.tests(p), isDecoy).size
        DataRow(RowHead("microscope", tr("dataTab.test.title"),
            if (tests > 0) tr("dataTab.test.subtitleWithData", "count" to tests) else tr("dataTab.test.subtitleEmpty")), page("tests"))
        val lastCheck = ArchiveModel.visible(vault.breastChecks, isDecoy).maxOfOrNull { it.date }
        // DataTab.jsx's order: the self-check page, then visit prep.
        DataRow(RowHead("self_check", tr("breastCheck.page.title"),
            lastCheck?.let { tr("dataTab.breastCheck.subtitleLast", "date" to DateText.format(it, calSystem)) } ?: tr("dataTab.breastCheck.subtitleEmpty")), page("breastcheck"))
        actions.visitPrep?.let { prep ->
            // `.data-row-visitprep.expanded .data-row-subtitle{display:none}`: open, the title stands alone.
            DataRow(RowHead("rx_pad", tr("dataTab.visitPrep.title"), tr("dataTab.visitPrep.subtitle")), row("visitprep"), hideSubtitleWhenOpen = true) {
                VisitPrepBody(prep) { actions.onOpenTab("report") }
            }
        }
        DataRow(RowHead("calendar_tick", tr("dataTab.visitReminder.title"), DataTabModel.visitSubtitle(vault.doctorVisits, calSystem), badge = true), row("visitreminder")) {
            VisitReminderBody(vault, calSystem, actions)
        }
        DataRow(RowHead("two_squares", tr("dataTab.foreign.title"), tr("dataTab.foreign.subtitle")), row("foreign")) {
            ForeignImportBody(backup)
        }
        // DataTab.jsx renders this row only in the native runtime; this is it.
        DataRow(RowHead("two_squares", tr("dataTab.healthConnect.title"), tr("dataTab.healthConnect.subtitle")), row("healthconnect")) {
            HealthConnectBody(backup)
        }
        // C1 (2026-12-18): DataTab.jsx's two rows. «پشتیبان آفلاین» always, with the «آخرین: …» chip; the
        // encrypted row (the lock, IcoLock) once a PIN is set, as `lock?.enabled` gates it on the PWA.
        DataRow(RowHead("refresh_down", tr("dataTab.backup.title"), DataTabModel.backupSubtitle(vault.lastExportMillis, calSystem), badge = true), row("backup")) {
            BackupBody(vault, backup)
        }
        if (DataTabModel.showEncryptedRow(hasPin = vault.pinHash != null)) {
            DataRow(RowHead("lock", tr("dataTab.encrypted.title"), tr("dataTab.encrypted.subtitle")), row("encrypted")) {
                EncryptedBody(isDecoy, backup)
            }
        }
        if (DataTabModel.canWipe(isDecoy)) {
            DataRow(RowHead("trash_lines", tr("dataTab.wipe.title"), tr("dataTab.wipe.subtitle"), danger = true), row("wipe")) {
                WipeBody(com.dashtan.nativeapp.ui.model.AutoBackup.wipeNoteApplies(vault.autoBackup), actions.onWipeAll)
            }
        }
        DataFooter()
        Spacer(Modifier.height(NavClearance))
    }
}

/** .data-footer: "built with love" tagline and social links at the bottom of the Data tab. */
@Composable
private fun DataFooter() {
    val uri = LocalUriHandler.current
    Column(
        Modifier.fillMaxWidth().padding(top = 40.dp, bottom = 8.dp),
        horizontalAlignment = androidx.compose.ui.Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text(
            tr("dataTab.footer.builtWithLove"),
            fontSize = DashtanDimens.fsSm,
            lineHeight = 21.6.sp,
            color = DashtanTheme.colors.textDim,
            textAlign = androidx.compose.ui.text.style.TextAlign.Center
        )
        Row(horizontalArrangement = Arrangement.spacedBy(20.dp)) {
            listOf(
                tr("dataTab.footer.website") to "https://dashtaan.com",
                "Instagram" to "https://www.instagram.com/dashtaancom",
                "Telegram" to "https://t.me/dashtaancom",
                "YouTube" to "https://youtube.com/@dashtaan-1405"
            ).forEach { (label, url) ->
                Text(
                    label,
                    Modifier.clickable { uri.openUri(url) },
                    fontSize = DashtanDimens.fsSm,
                    color = DashtanTheme.colors.textDim.copy(alpha = 0.7f)
                )
            }
        }
    }
}


/** DataTab.jsx's visit-prep body: the report link, the facts, then the questions she can tick off at the visit (VisitQuestions). */
@Composable
private fun VisitPrepBody(prep: VisitPrep, onOpenReport: () -> Unit) {
    VisitPrepLink(tr("dataTab.pdf.previewButton"), "doc_fold", onOpenReport)
    val brief = prep.brief
    val title = tr("visitBrief.panel.questionsHeading")
    if (brief == null || brief.questions.isEmpty()) {
        VisitPrepQTitle(title, "clipboard")
        DataNote(tr("dataTab.brief.pingNoData"), top = 0.dp)
        return
    }
    VisitPrepFacts(brief.facts)
    VisitPrepQTitle(title, "clipboard")
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        brief.questions.forEach { (q, ev) ->
            VisitPrepQuestion(q, ev?.let { tr("visitBrief.panel.evidence", "ev" to it) }, q in prep.ticks) { prep.onToggle(q) }
        }
    }
    VisitPrepQNote(tr("dataTab.visitPrep.ticksNote"))
}

// ── The name heading (.data-profile-head) ────────────────────────────────────────────────────

@Composable
private fun ProfileNameHeading(vault: VaultState, onReplaceVault: (VaultState) -> Unit) {
    val c = DashtanTheme.colors
    val name = DataTabModel.profileName(vault.backupPassthroughJson)
    var editing by remember { mutableStateOf(false) }
    var draft by remember { mutableStateOf(name) }
    fun save() {
        onReplaceVault(vault.copy(backupPassthroughJson = DataTabModel.withProfileName(vault.backupPassthroughJson, draft)))
        editing = false
    }
    // V1 (2026-12-06): .data-profile-head's 2px inline margin, and (below) .data-profile-name-btn's 4px padding.
    Row(Modifier.fillMaxWidth().padding(top = 12.dp, bottom = 28.dp, start = 2.dp, end = 2.dp), verticalAlignment = Alignment.CenterVertically) {
        if (editing) {
            // .data-profile-head's row: the name field, then a .btn-sm.btn-ghost «ذخیره», 10px apart.
            Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                ProfileNameInput(draft, tr("dataTab.profileName.placeholder"), { draft = it }, ::save, Modifier.weight(1f))
                PwaButton(tr("dataTab.profileName.save"), null, BtnKind.Ghost, small = true, onClick = ::save)
            }
        } else {
            Row(
                Modifier.heightIn(min = 44.dp).clickable(role = Role.Button) { draft = name; editing = true }.padding(horizontal = 4.dp),
                verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(name.ifEmpty { tr("dataTab.profileName.placeholderButton") }, style = cssButtonLine(DashtanDimens.fsXl), fontWeight = FontWeight.Black, color = c.text)
                DIcon("edit", 18.dp, tint = c.textDim)
            }
        }
    }
}

// ── Row bodies ───────────────────────────────────────────────────────────────────────────────

@Composable
private fun VisitReminderBody(vault: VaultState, calSystem: String, actions: DataScreenActions) {
    val c = DashtanTheme.colors
    val today = DateCore.todayISO()
    var date by remember { mutableStateOf(today) }
    DataNote(tr("dataTab.visitReminder.desc"), top = 0.dp, bottom = 14.dp)
    DatePicker(date, if (calSystem == "gregorian") "gregorian" else "jalali", today) { date = it }
    Gap(12.dp)
    PwaButton(tr("dataTab.visitReminder.addButton"), "calendar_plus", BtnKind.Ghost) {
        actions.onReplaceVault(vault.copy(doctorVisits = DataTabModel.addVisit(vault.doctorVisits, date)))
        actions.onPing("dataTab.visitReminder.pingAdded")
    }
    DataTabModel.visitsNewestFirst(vault.doctorVisits).forEach { iso ->
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            // `.data-row-body .kv .k`: the open row is the ink card in both themes, so the dates are its dimmed white.
            Text(DateText.format(iso, calSystem, withYear = true), modifier = Modifier.weight(1f), fontSize = DashtanDimens.fsSm, color = DataInk.dim)
            val remove = tr("dataTab.visitReminder.removeAriaLabel")
            Box(
                Modifier.size(44.dp).clip(CircleShape).semantics { contentDescription = remove }
                    .clickable(role = Role.Button) { actions.onReplaceVault(vault.copy(doctorVisits = DataTabModel.removeVisit(vault.doctorVisits, iso))) },
                contentAlignment = Alignment.Center,
            ) { DIcon("close", 18.dp, tint = DataInk.dim) }
        }
    }
}

@Composable
private fun ForeignImportBody(backup: BackupActions) {
    DataNote(tr("dataTab.foreign.desc"), top = 0.dp, bottom = 14.dp)
    if (DataTabModel.IMPORTERS.isEmpty()) { DataNote(tr("dataTab.foreign.noneAvailable"), top = 0.dp); return }
    // DataTab.jsx: the source app in a select, then one «انتخاب فایل خروجی» for whichever is chosen.
    var sourceId by remember { mutableStateOf(DataTabModel.IMPORTERS.first().first) }
    SelectField(DataTabModel.IMPORTERS, sourceId, tr("dataTab.foreign.sourceAriaLabel")) { sourceId = it }
    Gap(10.dp)
    val label = DataTabModel.IMPORTERS.first { it.first == sourceId }.second
    PwaButton(tr("dataTab.foreign.chooseFile"), "up", BtnKind.Quiet, enabled = !backup.busy) { backup.importForeign(label) }
}

@Composable
private fun HealthConnectBody(backup: BackupActions) {
    DataNote(tr("dataTab.healthConnect.desc"), top = 0.dp, bottom = 14.dp)
    val label = if (backup.healthConnectSyncing) tr("dataTab.healthConnect.syncing")
        else tr("dataTab.healthConnect.syncButton", "days" to com.dashtan.nativeapp.notifications.NativeHealthConnect.LOOKBACK_DAYS, "count" to com.dashtan.nativeapp.notifications.NativeHealthConnect.LOOKBACK_DAYS)
    PwaButton(label, "up", BtnKind.Quiet, enabled = !backup.healthConnectSyncing, onClick = backup.syncHealthConnect)
}

@Composable
private fun BackupBody(vault: VaultState, backup: BackupActions) {
    val c = DashtanTheme.colors
    DataNote(tr("dataTab.backup.desc"), top = 0.dp, bottom = 14.dp)
    // DataTab.jsx's age line: 12px / 1.8, the signal colour once stale.
    DataTabModel.backupAge(vault.lastExportMillis, System.currentTimeMillis())?.let { age ->
        DataNote(age.text, top = 0.dp, bottom = 12.dp, color = if (age.stale) c.signal else null)
    }
    PwaButton(tr("dataTab.backup.exportButton"), "down", BtnKind.Ghost, enabled = !backup.busy, onClick = backup.exportPlain)
    Gap(8.dp)
    // Restore offers merge always; replace and every encrypted restore are refused under decoy inside the flow.
    PwaButton(tr("dataTab.backup.restoreButton"), "refresh_down", BtnKind.Quiet, enabled = !backup.busy, onClick = backup.restore)
}

/** DataTab.jsx's «پشتیبان رمزنگاری‌شده» row: its restore button is absent under decoy (`isDecoy===false`). */
@Composable
private fun EncryptedBody(isDecoy: Boolean, backup: BackupActions) {
    DataNote(tr("dataTab.encrypted.desc"), top = 0.dp, bottom = 14.dp)
    PwaButton(tr("dataTab.encrypted.exportButton"), "lock", BtnKind.Ghost, enabled = !backup.busy, onClick = backup.exportEncrypted)
    if (!isDecoy) {
        Gap(8.dp)
        PwaButton(tr("dataTab.encrypted.restoreButton"), "refresh_down", BtnKind.Quiet, enabled = !backup.busy, onClick = backup.restore)
    }
}

@Composable
private fun WipeBody(autoBackupOn: Boolean, onWipeAll: () -> Unit) {
    var confirm by remember { mutableStateOf(false) }
    // .btn-danger: an outline in the signal colour, so the destructive action never reads as the main one.
    PwaButton(tr("dataTab.wipe.button"), "trash_lines", BtnKind.Danger) { confirm = true }
    DataNote(tr("dataTab.wipe.desc"))
    // With the monthly backup on, the question says a copy may remain in her folder (a separate sentence).
    val question = if (autoBackupOn) tr("dataTab.wipe.confirm") + " " + tr("dataTab.wipe.confirmAutoBackupNote") else tr("dataTab.wipe.confirm")
    if (confirm) ConfirmDrawer(ConfirmQuestion(question, tr("dataTab.wipe.button"), tr("dataTab.passphrase.cancel"), destructive = true),
        onConfirm = { confirm = false; onWipeAll() }, onCancel = { confirm = false })
}
