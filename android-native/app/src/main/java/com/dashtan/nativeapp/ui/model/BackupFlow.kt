package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters as Importers
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import com.dashtan.nativeapp.security.PwaBackupCodec
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject

/**
 * The Data screen's backup rules, ported from src/tabs/DataTab.jsx, kept free of Android so they
 * are unit-tested. Every user-facing outcome is a message KEY from the PWA bundle.
 */
object BackupFlow {
    /** DataTab.jsx BACKUP_PASSPHRASE_MIN; checked on EXPORT only — old files must still open. */
    const val PASSPHRASE_MIN = 10
    private val ALL_DIGITS = Regex("^[0-9۰-۹٠-٩]+$")

    /** DataTab.jsx `backupPassphraseProblem`: a message key, or null when the passphrase is fine. */
    fun passphraseProblem(passphrase: String): String? = when {
        passphrase.length < PASSPHRASE_MIN -> "dataTab.encrypted.pingShort"
        ALL_DIGITS.matches(passphrase) -> "dataTab.encrypted.pingAllDigits"
        else -> null
    }

    /** What the passphrase form's submit does. */
    sealed interface PassphraseForm {
        /** An empty first field: an unfinished form, not an error. */
        data object Incomplete : PassphraseForm
        data class Invalid(val messageKey: String) : PassphraseForm
        data object Ready : PassphraseForm
    }

    /** DataTab.jsx PassphraseDialog's submit(), in its order: empty does nothing; on export the mismatch, then the strength rule. */
    fun checkPassphraseForm(export: Boolean, first: String, second: String): PassphraseForm = when {
        first.isEmpty() -> PassphraseForm.Incomplete
        !export -> PassphraseForm.Ready
        first != second -> PassphraseForm.Invalid("dataTab.passphrase.errMismatch")
        else -> passphraseProblem(first)?.let { PassphraseForm.Invalid(it) } ?: PassphraseForm.Ready
    }

    sealed class Picked {
        /** A plaintext backup, parsed: offer merge (always) and replace (never under decoy). */
        data class Plain(
            val backup: JsonObject, val fileDays: Int, val haveDays: Int, val newDays: Int, val overlap: Int,
            /** A file from another app: «converted from X» and the importer's report lines. */
            val foreign: Pair<String, List<String>>? = null,
            /** Written by a newer app version: warn before importing (PWA 2026-12-23, E12). */
            val fromNewerVersion: Boolean = false,
        ) : Picked()
        /** The encrypted file: ask for the passphrase, then a confirmed REPLACE (absent under decoy). */
        data class Encrypted(val text: String) : Picked()
        /** Parsed as JSON, but holds no days: «این فایل پشتیبانِ دشتان نیست.» (and a foreign file nothing read). */
        object NotDashtan : Picked()
        /** Neither JSON nor an encrypted backup's base64 text: «فایل خوانده نشد.» (DataTab.jsx importBackup). */
        object Unreadable : Picked()
    }

    private val lenient = Json { ignoreUnknownKeys = true }

    fun classify(text: String, state: VaultState): Picked {
        val trimmed = text.trim()
        if (trimmed.startsWith("{")) {
            // DataTab.jsx: JSON.parse failing is «unreadable»; JSON without days is «not a Dashtan backup».
            val obj = runCatching { lenient.parseToJsonElement(trimmed) as? JsonObject }.getOrNull() ?: return Picked.Unreadable
            val inner = (obj["data"] as? JsonObject) ?: obj
            val days = inner["days"] as? JsonObject ?: return Picked.NotDashtan
            val fileKeys = days.keys
            val have = state.days.keys
            return Picked.Plain(inner, fileKeys.size, have.size, fileKeys.count { it !in have }, fileKeys.count { it in have },
                fromNewerVersion = PwaBackupCodec.isFromNewerVersion(obj))
        }
        // The PWA's base64 test, length included: anything shorter than 41 characters is not an encrypted backup.
        return if (trimmed.length > 40 && trimmed.all { it.isLetterOrDigit() || it in "+/=\n\r " }) Picked.Encrypted(trimmed) else Picked.Unreadable
    }

    /** A file from another app (src/importers.js), offered through the same merge/replace drawer. */
    fun classifyForeign(text: String, label: String, state: VaultState): Picked {
        val r = Importers.parseMyCalendar(text)
        if (r.days.isEmpty()) return Picked.NotDashtan
        return foreignDrawer(ForeignImport(r.days, DataTabModel.foreignReportLines(label, r.report)), state)
    }

    /**
     * DataTab.syncHealthConnect after the read: the SAME drawer a foreign file opens, labelled «Health
     * Connect», with out-of-range readings reported as unmapped. Null when nothing was read (noNewData).
     */
    fun classifyHealthConnect(r: Importers.HealthConnectImportResult, state: VaultState): Picked.Plain? {
        if (r.days.isEmpty()) return null
        val skipped = r.report.skippedOutOfRangeCount
        val unmapped = if (skipped > 0) listOf(Importers.UnmappedToken(I18n.t("dataTab.healthConnect.outOfRangeToken", mapOf("count" to skipped)), skipped)) else emptyList()
        val report = Importers.ImportReport(periodsCount = 0, daysWithSymptoms = 0, weightSkipped = 0, malformedLines = 0, orphanEnds = 0, unmapped = unmapped)
        return foreignDrawer(ForeignImport(r.days, DataTabModel.foreignReportLines(HEALTH_CONNECT_LABEL, report)), state)
    }

    /** DataTab.jsx passes Health Connect's own name as the label, untranslated. */
    const val HEALTH_CONNECT_LABEL = "Health Connect"

    private data class ForeignImport(val days: Map<String, com.dashtan.nativeapp.engine.CycleEngine.DayEntry>, val report: Pair<String, List<String>>)

    private fun foreignDrawer(f: ForeignImport, state: VaultState): Picked.Plain {
        val have = state.days.keys
        val backup = JsonObject(mapOf("days" to PwaBackupCodec.daysToJson(f.days)))
        return Picked.Plain(backup, f.days.size, have.size, f.days.keys.count { it !in have }, f.days.keys.count { it in have }, foreign = f.report)
    }

    sealed class Restore {
        data class Ready(val backup: JsonObject, val fromNewerVersion: Boolean) : Restore()
        data class Failed(val messageKey: String) : Restore()
    }

    /** DataTab.restoreEncrypted up to the confirm: decrypt, check it is Dashtan's. */
    fun openEncrypted(text: String, passphrase: String, iterations: Int = PwaBackupCodec.PBKDF2_ITERATIONS): Restore {
        val plain = try { PwaBackupCodec.decryptBlob(text, passphrase, iterations) } catch (e: PwaBackupCodec.BackupError) {
            return Restore.Failed("dataTab.encrypted.pingWrongPassOrCorrupt")
        }
        val obj = runCatching { lenient.parseToJsonElement(plain) as? JsonObject }.getOrNull()
            ?: return Restore.Failed("dataTab.encrypted.pingNotDashtan")
        if ((obj["app"] as? kotlinx.serialization.json.JsonPrimitive)?.content != "dashtan") return Restore.Failed("dataTab.encrypted.pingNotDashtan")
        val src = (obj["data"] as? JsonObject) ?: obj
        if (src["days"] !is JsonObject) return Restore.Failed("dataTab.encrypted.pingNotDashtan")
        return Restore.Ready(src, PwaBackupCodec.isFromNewerVersion(obj))
    }

    /** DataTab's toast after an import: the clinical hint when a `track` user brings BBT/LH/mucus. */
    fun importDoneKey(imported: VaultState, mode: PwaBackupCodec.ImportMode, trackingGoal: String, encrypted: Boolean): String {
        val clinical = imported.days.values.any { it.bbt != null || it.lh != null || (it.mucus != null && it.mucus != "dry") }
        if (clinical && trackingGoal == "track") return "dataTab.importDrawer.pingClinicalHint"
        if (encrypted) return "dataTab.encrypted.pingRestored"
        return if (mode == PwaBackupCodec.ImportMode.MERGE) "dataTab.importDrawer.pingMerged" else "dataTab.importDrawer.pingReplaced"
    }

    fun exportFileName(todayIso: String) = "dashtan-encrypted-$todayIso.txt"

    /** DataTab.exportBackup's file name for the plain (unencrypted) backup. */
    fun plainExportFileName(todayIso: String) = "dashtan-backup-$todayIso.json"
}
