package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.security.AutoBackupConfig
import com.dashtan.nativeapp.ui.DateText

/**
 * The monthly backup's rules, free of Android so they are unit-tested. It is not a background job: the vault
 * cannot be read while the app is locked, so the file is written at the first real unlock once [DUE_DAYS]
 * have passed.
 */
object AutoBackup {
    const val DUE_DAYS = 30
    /** After a failed attempt, wait this long before trying again on its own («الان پشتیبان بگیر» does not wait). */
    const val RETRY_AFTER_FAILURE_DAYS = 1
    private const val DAY_MS = 86_400_000L

    /** The maintainers' choice of name (2026-12-18). One file, overwritten each month. */
    const val PLAIN_FILE = "dashtaan-backup-auto.json"
    const val ENCRYPTED_FILE = "dashtaan-backup-auto.txt"

    fun fileName(encrypted: Boolean) = if (encrypted) ENCRYPTED_FILE else PLAIN_FILE
    fun mimeType(encrypted: Boolean) = if (encrypted) "text/plain" else "application/json"

    /** Absent under decoy: the row would tell whoever holds the phone where her real backups go. */
    fun canOffer(isDecoy: Boolean) = !isDecoy

    /** Set up enough to write: a folder, and the passphrase when the file is encrypted. */
    fun isReady(c: AutoBackupConfig) = c.enabled && c.folder != null && (!c.encrypted || !c.passphrase.isNullOrEmpty())

    /**
     * Due: never written, or [DUE_DAYS] since the last success, or the clock now reads before it (moved back:
     * re-anchor rather than wait). Not within a day of a failure newer than the last success.
     */
    fun isDue(c: AutoBackupConfig, nowMillis: Long): Boolean {
        if (!isReady(c)) return false
        val failed = c.lastFailedMillis
        if (failed != null && (c.lastSuccessMillis == null || failed > c.lastSuccessMillis) &&
            nowMillis >= failed && nowMillis - failed < RETRY_AFTER_FAILURE_DAYS * DAY_MS) return false
        val last = c.lastSuccessMillis ?: return true
        return nowMillis < last || nowMillis - last >= DUE_DAYS * DAY_MS
    }

    /** Every gate at once: never under decoy, never locked, never before onboarding is done. */
    fun mayRun(c: AutoBackupConfig, nowMillis: Long, isDecoy: Boolean, isLocked: Boolean, needsOnboarding: Boolean): Boolean =
        !isDecoy && !isLocked && !needsOnboarding && isDue(c, nowMillis)

    fun succeeded(c: AutoBackupConfig, nowMillis: Long) = c.copy(lastSuccessMillis = nowMillis, lastFailedMillis = null)
    fun failed(c: AutoBackupConfig, nowMillis: Long) = c.copy(lastFailedMillis = nowMillis)

    /** «الان پشتیبان بگیر»: due at once, whatever the last attempt was. */
    fun runNow(c: AutoBackupConfig) = c.copy(lastSuccessMillis = null, lastFailedMillis = null)

    /** Settings' second line: off, the last failure, the last success, or the folder before the first write. */
    fun status(c: AutoBackupConfig, calSystem: String): String {
        if (!c.enabled) return I18n.t("settings.autoBackup.statusOff")
        val ok = c.lastSuccessMillis
        val failed = c.lastFailedMillis
        if (failed != null && (ok == null || failed > ok)) return I18n.t("settings.autoBackup.statusFailed")
        if (ok != null) return I18n.t("settings.autoBackup.statusLast", mapOf("date" to DateText.format(isoOfMillis(ok), calSystem)))
        return c.folderName ?: ""
    }

    /** The wipe question gains a sentence while a monthly backup is on: a copy may remain in her folder. */
    fun wipeNoteApplies(c: AutoBackupConfig) = c.enabled

    private fun isoOfMillis(ms: Long): String = java.time.Instant.ofEpochMilli(ms).toString().substring(0, 10)

    /** What the writer needs from a folder; the SAF folder implements it, tests use a fake. */
    interface Folder {
        fun find(name: String): String?
        fun create(name: String, mime: String): String?
        fun write(id: String, text: String)
        fun delete(id: String)
        /** False when the provider cannot rename. */
        fun rename(id: String, name: String): Boolean
    }

    /**
     * Writes [text] as [name] without ever leaving the folder with nothing: the new file is written under a
     * temporary name first, and only a complete write replaces the old one. A provider that cannot rename gets
     * the old file overwritten in place, after the content has been proved writable there.
     */
    fun writeKeepingOld(folder: Folder, name: String, mime: String, text: String) {
        val tmpName = "$name.tmp"
        folder.find(tmpName)?.let { folder.delete(it) }
        val existing = folder.find(name)
        if (existing == null) {
            val id = folder.create(name, mime) ?: error("the folder refused a new file")
            folder.write(id, text)
            return
        }
        // A neutral type for the temporary file: a provider appends the type's extension to a name that lacks it.
        val tmp = folder.create(tmpName, "application/octet-stream") ?: error("the folder refused a new file")
        try {
            folder.write(tmp, text)
        } catch (e: Exception) {
            runCatching { folder.delete(tmp) }
            throw e
        }
        folder.delete(existing)
        if (!folder.rename(tmp, name)) {
            val id = folder.create(name, mime) ?: error("the folder refused a new file")
            folder.write(id, text)
            folder.delete(tmp)
        }
    }
}
