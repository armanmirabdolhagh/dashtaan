package com.dashtan.nativeapp.ui

import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.text.style.TextAlign
import com.dashtan.nativeapp.ui.theme.DashtanDimens
import com.dashtan.nativeapp.ui.theme.DashtanTheme
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.PwaBackupCodec
import com.dashtan.nativeapp.ui.model.BackupFlow
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** What the Data rows can start; the dialogs they lead to are hosted by [rememberBackupActions]. */
class BackupActions(
    /** «دریافت فایل پشتیبان»: the plaintext warning first (DataTab.exportBackup), then the JSON file. */
    val exportPlain: () -> Unit,
    val exportEncrypted: () -> Unit,
    val restore: () -> Unit,
    val importForeign: (label: String) -> Unit,
    /** «همگام‌سازی از Health Connect»: asks for the read permission if needed, then the import drawer. */
    val syncHealthConnect: () -> Unit,
    val busy: Boolean,
    val healthConnectSyncing: Boolean,
)

/**
 * Backup export and restore, in the PWA's own file format (src/tabs/DataTab.jsx): the encrypted file
 * the PWA writes opens here and the file this writes opens in the PWA. Rules carried over:
 * the passphrase is masked, asked twice on export and strength-checked on EXPORT only; a REPLACE
 * (and therefore any encrypted restore) is absent under decoy, where it would destroy what the
 * decoy view hides; a merge never clobbers newer entries and never resurrects a deleted day.
 * A file from another app goes through the same merge/replace drawer, with the importer's report.
 */
@Composable
fun rememberBackupActions(
    vault: VaultState,
    isDecoy: Boolean,
    onReplaceVault: (VaultState) -> Unit,
    onPing: (String) -> Unit,
): BackupActions {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var askExport by remember { mutableStateOf(false) }
    var askPlain by remember { mutableStateOf(false) }
    var picked by remember { mutableStateOf<BackupFlow.Picked?>(null) }
    var confirmReplace by remember { mutableStateOf<Pair<String, () -> Unit>?>(null) }
    var restoreIsNewer by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    var foreignLabel by remember { mutableStateOf<String?>(null) }
    var hcSyncing by remember { mutableStateOf(false) }

    suspend fun readText(uri: Uri): String? =
        withContext(Dispatchers.IO) { runCatching { ctx.contentResolver.openInputStream(uri)!!.bufferedReader().use { it.readText() } }.getOrNull() }

    /** Writes the pending file where she chose; both exports stamp «آخرین: …». With nothing to write it says so. */
    fun writeExport(uri: Uri?, okKey: String, failKey: String) {
        val blob = PendingExport.text; PendingExport.text = null
        if (uri == null) return
        scope.launch {
            val ok = withContext(Dispatchers.IO) {
                val written = blob != null && runCatching { ctx.contentResolver.openOutputStream(uri)!!.use { it.write(blob.toByteArray()) } }.isSuccess
                // The picker already made the file: an empty one left behind would look like a backup.
                if (!written) runCatching { android.provider.DocumentsContract.deleteDocument(ctx.contentResolver, uri) }
                written
            }
            if (ok) onReplaceVault(vault.copy(lastExportMillis = System.currentTimeMillis()))
            onPing(if (ok) okKey else failKey)
        }
    }
    val create = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("text/plain")) { uri: Uri? ->
        writeExport(uri, "dataTab.encrypted.pingReady", "dataTab.encrypted.pingEncryptError")
    }
    val createPlain = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri: Uri? ->
        writeExport(uri, "dataTab.backup.pingReady", "dataTab.backup.pingSaveError")
    }
    val open = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            val read = readText(uri)?.let { BackupFlow.classify(it, vault) } ?: BackupFlow.Picked.Unreadable
            // DataTab.jsx: under decoy an encrypted file is «unreadable» (its restore is a replace, which decoy never
            // offers); before 2026-11-24 Android dropped it without a word.
            val p = if (isDecoy && read is BackupFlow.Picked.Encrypted) BackupFlow.Picked.Unreadable else read
            when (p) {
                BackupFlow.Picked.NotDashtan -> onPing("dataTab.backup.pingNotDashtan")
                BackupFlow.Picked.Unreadable -> onPing("dataTab.backup.pingUnreadable")
                else -> picked = p
            }
        }
    }
    val openForeign = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
        val label = foreignLabel; foreignLabel = null
        if (uri == null || label == null) return@rememberLauncherForActivityResult
        scope.launch {
            val text = readText(uri)
            if (text == null) { onPing("dataTab.foreign.pingUnreadable"); return@launch }
            val p = runCatching { BackupFlow.classifyForeign(text, label, vault) }.getOrNull()
            when (p) {
                null -> onPing("dataTab.foreign.pingUnreadable")
                is BackupFlow.Picked.NotDashtan -> onPing("dataTab.foreign.pingUnrecognized")
                else -> picked = p
            }
        }
    }

    // DataTab.syncHealthConnect: the last LOOKBACK_DAYS of basal readings, through the foreign-file drawer.
    fun readHealthConnect() {
        hcSyncing = true
        scope.launch {
            val today = DateCore.todayISO()
            val r = com.dashtan.nativeapp.notifications.NativeHealthConnect.read(ctx,
                DateCore.addISO(today, -com.dashtan.nativeapp.notifications.NativeHealthConnect.LOOKBACK_DAYS)..today)
            hcSyncing = false
            when (r) {
                is com.dashtan.nativeapp.notifications.NativeHealthConnect.Outcome.Failed -> onPing(r.messageKey)
                is com.dashtan.nativeapp.notifications.NativeHealthConnect.Outcome.Read ->
                    BackupFlow.classifyHealthConnect(r.result, vault)?.let { picked = it } ?: onPing("dataTab.healthConnect.noNewData")
            }
        }
    }
    val askHealthConnect = rememberLauncherForActivityResult(androidx.health.connect.client.PermissionController.createRequestPermissionResultContract()) { granted: Set<String> ->
        if (granted.containsAll(com.dashtan.nativeapp.notifications.NativeHealthConnect.PERMISSIONS)) readHealthConnect()
        else onPing("dataTab.healthConnect.error.permissionDenied")
    }
    fun syncHealthConnect() {
        if (hcSyncing) return
        com.dashtan.nativeapp.notifications.NativeHealthConnect.unavailableKey(ctx)?.let { onPing(it); return }
        scope.launch {
            if (com.dashtan.nativeapp.notifications.NativeHealthConnect.hasPermission(ctx)) readHealthConnect()
            else askHealthConnect.launch(com.dashtan.nativeapp.notifications.NativeHealthConnect.PERMISSIONS)
        }
    }

    fun apply(backup: kotlinx.serialization.json.JsonObject, mode: PwaBackupCodec.ImportMode, encrypted: Boolean) {
        when (val r = PwaBackupCodec.applyImport(PwaBackupCodec.ImportRequest(vault, backup, mode, isDecoy, System.currentTimeMillis()))) {
            is PwaBackupCodec.ImportOutcome.Applied -> {
                val orphaned = com.dashtan.nativeapp.ui.model.AttachmentModel.filesOrphanedBy(vault.backupPassthroughJson, r.state.backupPassthroughJson)
                onReplaceVault(r.state)
                // A replace swaps the attachment metadata for the backup's: delete the files it no longer points at.
                val files = com.dashtan.nativeapp.notifications.NativeAttachmentStore.files(ctx)
                orphaned.forEach { runCatching { files.delete(it) } }
                onPing(BackupFlow.importDoneKey(r.state, mode, r.state.trackingGoal, encrypted))
            }
            PwaBackupCodec.ImportOutcome.RefusedUnderDecoy -> Unit
        }
        picked = null
    }

    /** The PWA backup document. Attachments added on this device live in files; the backup carries them as data URLs. */
    fun exportDocument(): kotlinx.serialization.json.JsonObject {
        val withFiles = vault.copy(backupPassthroughJson = com.dashtan.nativeapp.ui.model.AttachmentModel.forExport(
            vault.backupPassthroughJson, com.dashtan.nativeapp.notifications.NativeAttachmentStore.files(ctx)))
        return PwaBackupCodec.toDocument(withFiles, PwaBackupCodec.DocumentOptions(isDecoy = isDecoy, exportedIso = java.time.Instant.now().toString()))
    }

    // DataTab.exportBackup: the plaintext warning, then the file. Under decoy the document is the decoy view's.
    if (askPlain) ConfirmDrawer(ConfirmQuestion(tr("dataTab.backup.confirmPlaintext"), tr("confirmDialog.button.confirm"), tr("confirmDialog.button.cancel"), destructive = false),
        onCancel = { askPlain = false }, onConfirm = {
            askPlain = false; busy = true
            scope.launch {
                val blob = withContext(Dispatchers.Default) { runCatching { PwaBackupCodec.encode(exportDocument()) }.getOrNull() }
                busy = false
                if (blob == null) onPing("dataTab.backup.pingSaveError") else { PendingExport.text = blob; createPlain.launch(BackupFlow.plainExportFileName(DateCore.todayISO())) }
            }
        })

    if (askExport) PassphraseDialog(export = true, onCancel = { askExport = false }) { pass ->
        askExport = false; busy = true
        scope.launch {
            // 600k PBKDF2 rounds: off the main thread, or the UI freezes for seconds on a low-end phone.
            val blob = withContext(Dispatchers.Default) {
                runCatching { PwaBackupCodec.encryptedExport(exportDocument(), pass) }.getOrNull()
            }
            busy = false
            if (blob == null) onPing("dataTab.encrypted.pingEncryptError") else { PendingExport.text = blob; create.launch(BackupFlow.exportFileName(DateCore.todayISO())) }
        }
    }

    when (val p = picked) {
        is BackupFlow.Picked.Plain -> ImportDrawer(p, isDecoy,
            onMerge = { apply(p.backup, PwaBackupCodec.ImportMode.MERGE, false) },
            onReplace = { confirmReplace = "dataTab.importDrawer.replaceConfirm" to { apply(p.backup, PwaBackupCodec.ImportMode.REPLACE, false) } },
            onCancel = { picked = null })
        is BackupFlow.Picked.Encrypted -> if (isDecoy) { picked = null } else PassphraseDialog(export = false, onCancel = { picked = null }) { pass ->
            busy = true
            scope.launch {
                val r = withContext(Dispatchers.Default) { BackupFlow.openEncrypted(p.text, pass) }
                busy = false
                when (r) {
                    is BackupFlow.Restore.Failed -> { onPing(r.messageKey); picked = null }
                    is BackupFlow.Restore.Ready -> { picked = null; restoreIsNewer = r.fromNewerVersion; confirmReplace = "dataTab.encrypted.confirmReplace" to { apply(r.backup, PwaBackupCodec.ImportMode.REPLACE, true) } }
                }
            }
        }
        else -> Unit
    }

    confirmReplace?.let { (messageKey, go) ->
        val warning = if (restoreIsNewer) tr("dataTab.importDrawer.newerVersion") + " " else ""
        ConfirmDrawer(ConfirmQuestion(warning + tr(messageKey), tr("dataTab.importDrawer.replaceButton"), tr("dataTab.passphrase.cancel"), destructive = true),
            onConfirm = { confirmReplace = null; restoreIsNewer = false; go() }, onCancel = { confirmReplace = null; restoreIsNewer = false })
    }

    return BackupActions(
        exportPlain = { askPlain = true },
        exportEncrypted = { askExport = true },
        restore = { open.launch(arrayOf("*/*")) },
        importForeign = { label -> foreignLabel = label; openForeign.launch(arrayOf("text/*", "application/json", "*/*")) },
        syncHealthConnect = ::syncHealthConnect,
        busy = busy,
        healthConnectSyncing = hcSyncing,
    )
}

/**
 * The backup text while she picks where to save it (2026-12-23, fix list P2). It was held by the screen, and Android
 * recreates the screen when the phone turns or the picker takes long: the text was gone, the file stayed empty, and
 * nothing told her. The process outlives the screen. Never in the saved instance state: that would write her data to disk.
 */
private object PendingExport { @Volatile var text: String? = null }

/**
 * DataTab's import drawer (.drawer): what the file holds, the foreign app's report in its grey box, merge
 * always (a bare .btn), the overlap note, replace never under decoy (.btn-ghost in --warning), cancel.
 */
@Composable
private fun ImportDrawer(p: BackupFlow.Picked.Plain, isDecoy: Boolean, onMerge: () -> Unit, onReplace: () -> Unit, onCancel: () -> Unit) {
    val c = DashtanTheme.colors
    PwaDrawer(tr("dataTab.importDrawer.title"), onCancel) {
        DrawerTitle(tr("dataTab.importDrawer.title"))
        DrawerSub((p.foreign?.first ?: "") + tr("dataTab.importDrawer.fileContains", "count" to p.fileDays) + tr("dataTab.importDrawer.currentlyHave", "count" to p.haveDays))
        if (p.fromNewerVersion) Text(tr("dataTab.importDrawer.newerVersion"), Modifier.fillMaxWidth().padding(bottom = 14.dp),
            style = cssLine(DashtanDimens.fsSm, ReportLine), color = c.signal)
        p.foreign?.second?.takeIf { it.isNotEmpty() }?.let { lines ->
            val box = RoundedCornerShape(8.dp)
            Column(Modifier.fillMaxWidth().padding(bottom = 14.dp).background(c.surface2, box).border(1.dp, c.line, box).padding(horizontal = 13.dp, vertical = 11.dp)) { // 12/10 + the 1px border
                lines.forEach { Text(it, style = cssLine(DashtanDimens.fsSm, ReportLine), color = c.textDim) }
            }
        }
        PwaButton(tr("dataTab.importDrawer.mergeButton", "count" to p.newDays), null, BtnKind.Plain, onClick = onMerge)
        Spacer(Modifier.height(10.dp))
        if (p.overlap > 0) Text(tr("dataTab.importDrawer.overlapNote", "count" to p.overlap), Modifier.fillMaxWidth().padding(bottom = 14.dp),
            style = cssLine(DashtanDimens.fsSm, OverlapLine), color = c.textDim, textAlign = TextAlign.Center)
        if (!isDecoy) {
            PwaButton(tr("dataTab.importDrawer.replaceButton"), null, BtnKind.Ghost, ink = c.signal, onClick = onReplace)
            Spacer(Modifier.height(10.dp))
        }
        PwaButton(tr("dataTab.importDrawer.cancelButton"), null, BtnKind.Ghost, onClick = onCancel)
    }
}

/** The foreign report box's line box (12px at 1.9) and the overlap note's (12px at 1.7). */
private val ReportLine = 22.8.sp
private val OverlapLine = 20.4.sp

/**
 * DataTab's PassphraseDialog (.drawer): masked .field inputs written left to right, no reveal toggle,
 * asked twice on export, the rule shown up front and replaced by the error in --warning. Same order of
 * checks as the PWA: an empty field does nothing, then the mismatch, then the strength rule.
 */
@Composable
internal fun PassphraseDialog(export: Boolean, onCancel: () -> Unit, onSubmit: (String) -> Unit) {
    var first by remember { mutableStateOf("") }
    var second by remember { mutableStateOf("") }
    var errKey by remember { mutableStateOf<String?>(null) }
    val c = DashtanTheme.colors
    fun submit() {
        when (val form = BackupFlow.checkPassphraseForm(export, first, second)) {
            BackupFlow.PassphraseForm.Incomplete -> Unit
            is BackupFlow.PassphraseForm.Invalid -> errKey = form.messageKey
            BackupFlow.PassphraseForm.Ready -> onSubmit(first)
        }
    }
    PwaDrawer(tr(if (export) "dataTab.passphrase.exportTitle" else "dataTab.passphrase.restoreTitle"), onCancel) {
        DrawerTitle(tr(if (export) "dataTab.passphrase.exportTitle" else "dataTab.passphrase.restoreTitle"))
        DrawerSub(tr(if (export) "dataTab.passphrase.exportDesc" else "dataTab.passphrase.restoreDesc"))
        val fieldAria = tr("dataTab.passphrase.fieldAria"); val repeatAria = tr("dataTab.passphrase.repeatAria")
        PinField(first, tr("dataTab.passphrase.placeholder"), { first = it; errKey = null },
            Modifier.fillMaxWidth().padding(bottom = 10.dp).semantics { contentDescription = fieldAria },
            keyboard = KeyboardType.Password, onDone = { if (!export) submit() })
        if (export) PinField(second, tr("dataTab.passphrase.repeatPlaceholder"), { second = it; errKey = null },
            Modifier.fillMaxWidth().padding(bottom = 10.dp).semantics { contentDescription = repeatAria },
            keyboard = KeyboardType.Password, onDone = { submit() })
        Text(tr(errKey ?: if (export) "dataTab.passphrase.rule" else "dataTab.passphrase.restoreHint"), Modifier.fillMaxWidth().padding(bottom = 14.dp),
            style = cssLine(DashtanDimens.fsSm), color = if (errKey != null) c.signal else c.textDim)
        PwaButton(tr(if (export) "dataTab.passphrase.exportAction" else "dataTab.encrypted.restoreButton"), null, BtnKind.Plain) { submit() }
        Spacer(Modifier.height(10.dp))
        PwaButton(tr("dataTab.passphrase.cancel"), null, BtnKind.Ghost, onClick = onCancel)
    }
}
