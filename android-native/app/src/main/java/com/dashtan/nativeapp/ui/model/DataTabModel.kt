package com.dashtan.nativeapp.ui.model

import com.dashtan.nativeapp.core.DateCore
import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.ImportReport
import com.dashtan.nativeapp.i18n.I18n
import com.dashtan.nativeapp.ui.DateText
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive

/**
 * The Data tab's rules (src/tabs/DataTab.jsx), free of Android so they are unit-tested
 * (DataTabModelTest). Words come from the PWA bundle through t(). Swift twin: Model/DataTabModel.swift.
 *
 * Rows the native apps do not have yet (doctor and lab archives, breast-check page, visit prep and its
 * PDF report, Health Connect) are simply absent: a row that leads nowhere is worse than no row.
 */
object DataTabModel {
    private const val DAY_MS = 86_400_000L
    /** DataTab.jsx: a backup older than this is called stale. */
    const val BACKUP_STALE_DAYS = 14
    private val json = Json { ignoreUnknownKeys = true }

    private fun t(key: String, vararg v: Pair<String, Any?>) = I18n.t(key, v.toMap())

    // ── «اسمت رو وارد کن»: profileName lives in the backup's passthrough keys, as in the PWA ──

    fun profileName(passthroughJson: String?): String =
        com.dashtan.nativeapp.security.PwaBackupCodec.sanitizeProfileName(parse(passthroughJson)["profileName"])

    fun withProfileName(passthroughJson: String?, name: String): String =
        json.encodeToString(JsonObject.serializer(), JsonObject(parse(passthroughJson) + ("profileName" to JsonPrimitive(com.dashtan.nativeapp.security.PwaBackupCodec.sanitizeProfileName(JsonPrimitive(name))))))

    private fun parse(passthroughJson: String?): JsonObject =
        passthroughJson?.let { runCatching { json.parseToJsonElement(it) as? JsonObject }.getOrNull() } ?: JsonObject(emptyMap())

    // ── «یادآور معاینه سالانه» ──

    /** Adds a visit date. Unlike the PWA, a date already listed is not added twice. */
    fun addVisit(visits: List<String>, iso: String): List<String> {
        require(DateCore.isValidIsoDate(iso)) { "not an ISO date: $iso" }
        return (visits + iso).distinct().sorted()
    }

    fun removeVisit(visits: List<String>, iso: String): List<String> = visits.filter { it != iso }

    /** Most recent first, as the row lists them. */
    fun visitsNewestFirst(visits: List<String>): List<String> = visits.sortedDescending()

    fun visitSubtitle(visits: List<String>, calSystem: String): String =
        visits.maxOrNull()?.let { t("dataTab.visitReminder.subtitleLast", "date" to DateText.format(it, calSystem)) }
            ?: t("dataTab.visitReminder.subtitleEmpty")

    // ── Backup ──

    fun backupSubtitle(lastExportMillis: Long?, calSystem: String): String =
        lastExportMillis?.let { t("dataTab.backup.subtitleLast", "date" to DateText.format(isoOfMillis(it), calSystem)) }
            ?: t("dataTab.backup.subtitleNever")

    data class BackupAge(val text: String, val stale: Boolean)

    /**
     * DataTab.jsx's age line under the backup row: today / N days ago, «stale» from 14 days. Null
     * before the first export: the PWA's never-line blames browsers clearing storage, which is not
     * true of a native app, and the row's subtitle already says «هنوز گرفته نشده».
     */
    fun backupAge(lastExportMillis: Long?, nowMillis: Long): BackupAge? {
        if (lastExportMillis == null) return null
        val ageDays = Math.floorDiv(nowMillis - lastExportMillis, DAY_MS).toInt()
        val stale = ageDays >= BACKUP_STALE_DAYS
        val base = if (ageDays == 0) t("dataTab.backup.today") else t("dataTab.backup.daysAgo", "days" to ageDays, "count" to ageDays)
        return BackupAge(if (stale) base + t("dataTab.backup.staleSuffix") else base, stale)
    }

    private fun isoOfMillis(ms: Long): String = java.time.Instant.ofEpochMilli(ms).toString().substring(0, 10)

    /**
     * DataTab.jsx's two backup rows (C1, 2026-12-18): «پشتیبان آفلاین» (the plain file) always, and
     * «پشتیبان رمزنگاری‌شده» only once a PIN is set (`lock?.enabled`). Before, Android had only the encrypted row.
     */
    fun showEncryptedRow(hasPin: Boolean): Boolean = hasPin

    // ── «وارد کردن از اپ دیگه» ──

    /** The importers the PWA lists (src/importers.js IMPORTERS). */
    val IMPORTERS = listOf("mycalendar" to "My Calendar")

    /** The report lines shown above merge/replace for a file from another app. */
    fun foreignReportLines(label: String, r: ImportReport): Pair<String, List<String>> {
        val lines = buildList {
            add(t("dataTab.importDrawer.periodsDetected", "count" to r.periodsCount))
            if (r.weightSkipped > 0) add(t("dataTab.importDrawer.weightSkipped", "count" to r.weightSkipped))
            if (r.malformedLines > 0) add(t("dataTab.importDrawer.malformedLines", "count" to r.malformedLines))
            if (r.unmapped.isNotEmpty()) add(t("dataTab.importDrawer.unmapped",
                "count" to r.unmapped.sumOf { it.count }, "tokens" to r.unmapped.take(4).joinToString(t("dataTab.importDrawer.tokenSeparator")) { it.token }))
        }
        return t("dataTab.importDrawer.fromForeign", "label" to label) to lines
    }

    // ── Delete everything ──

    /**
     * ABSENT under decoy (DataTab.jsx, App.wipeAll): from the decoy view it would destroy everything
     * the decoy hides, and under coercion it is a destroy-everything button for whoever holds the phone.
     */
    fun canWipe(isDecoy: Boolean): Boolean = !isDecoy
}
