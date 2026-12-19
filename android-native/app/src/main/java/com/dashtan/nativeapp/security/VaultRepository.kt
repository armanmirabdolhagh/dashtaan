package com.dashtan.nativeapp.security

import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.engine.DrspAndMrsEngine
import com.dashtan.nativeapp.security.CoercionSafeStore.VaultState
import java.nio.ByteBuffer
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

/**
 * Step 3: Pure Kotlin port of `src/storage.js`, `src/backupProfile.js`, and AES-GCM backup crypto
 * from `src/deferredPanels.jsx`.
 *
 * Implements:
 * 1. Dual-store Vault + Mirror with revision stamps (`rev`) and `dashtan_seen` breadcrumb so
 *    primary database corruption is detected (`wasWiped`) and recovered from the mirror (`recovered`),
 *    while `clear()` purges primary, mirror, and breadcrumb (`test/storage-mirror.test.js`).
 * 2. AES-256-GCM backup encryption/decryption (`encryptBackup` / `decryptBackup`) using PBKDF2-SHA256
 *    at 600,000 iterations (`PBKDF2_ITERATIONS = 600_000`).
 * 3. Backup Import (`applyBackupImport`):
 *    - Profile-shaped fields are REPLACE-ONLY (never applied on a `merge` import, per `AGENTS.md` §9).
 *    - `merge` imports run `CycleEngine.mergeDays` with `preferLocalOnConflict = true` so an older
 *      backup cannot clobber current local entries or resurrect tombstoned (`deleted`) days.
 */
class VaultRepository(
    private val primaryStore: KeyValueStore<StampedValue<Any?>> = InMemoryKeyValueStore(),
    private val mirrorStore: KeyValueStore<StampedValue<Any?>> = InMemoryKeyValueStore()
) {

    interface KeyValueStore<V> {
        operator fun get(key: String): V?
        operator fun set(key: String, value: V)
        fun remove(key: String)
        fun clear()
        val entries: Set<Map.Entry<String, V>>
    }

    class InMemoryKeyValueStore<V> : KeyValueStore<V> {
        private val backing = mutableMapOf<String, V>()
        override fun get(key: String): V? = backing[key]
        override fun set(key: String, value: V) {
            backing[key] = value
        }
        override fun remove(key: String) {
            backing.remove(key)
        }
        override fun clear() {
            backing.clear()
        }
        override val entries: Set<Map.Entry<String, V>> get() = backing.entries
    }

    data class StampedValue<T>(val value: T, val rev: Long)
    private var seenBreadcrumb: Boolean = false

    var wasWiped: Boolean = false
        private set
    var recovered: Boolean = false
        private set

    companion object {
        const val PBKDF2_ITERATIONS = 600_000
        const val AES_KEY_BITS = 256
        const val GCM_IV_BYTES = 12
        const val GCM_TAG_BITS = 128
        const val SALT_BYTES = 16
        val MIRROR_EXCLUDED_KEYS = setOf("attachments")

        data class EncryptedBackupEnvelope(
            val version: Int = CycleEngine.SCHEMA_VERSION,
            val saltBase64: String,
            val ivBase64: String,
            val ciphertextBase64: String,
            val iterations: Int = PBKDF2_ITERATIONS
        )

        private fun deriveAesKey(passphrase: String, salt: ByteArray, iterations: Int): SecretKeySpec {
            val keyBytes = CoercionSafeStore.derivePbkdf2KeyBytes(passphrase, salt, iterations, AES_KEY_BITS)
            return SecretKeySpec(keyBytes, "AES")
        }

        fun encryptBackup(
            plaintextJson: String,
            passphrase: String,
            iterations: Int = PBKDF2_ITERATIONS
        ): EncryptedBackupEnvelope {
            val rng = SecureRandom()
            val salt = ByteArray(SALT_BYTES).also { rng.nextBytes(it) }
            val iv = ByteArray(GCM_IV_BYTES).also { rng.nextBytes(it) }
            val secretKey = deriveAesKey(passphrase, salt, iterations)

            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_BITS, iv))
            val ciphertext = cipher.doFinal(plaintextJson.toByteArray(Charsets.UTF_8))

            return EncryptedBackupEnvelope(
                version = CycleEngine.SCHEMA_VERSION,
                saltBase64 = Base64.getEncoder().encodeToString(salt),
                ivBase64 = Base64.getEncoder().encodeToString(iv),
                ciphertextBase64 = Base64.getEncoder().encodeToString(ciphertext),
                iterations = iterations
            )
        }

        fun decryptBackup(envelope: EncryptedBackupEnvelope, passphrase: String): String {
            val salt = Base64.getDecoder().decode(envelope.saltBase64)
            val iv = Base64.getDecoder().decode(envelope.ivBase64)
            val ciphertext = Base64.getDecoder().decode(envelope.ciphertextBase64)
            val secretKey = deriveAesKey(passphrase, salt, envelope.iterations)

            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(GCM_TAG_BITS, iv))
            val plainBytes = cipher.doFinal(ciphertext)
            return String(plainBytes, Charsets.UTF_8)
        }

        /**
         * Port of `DataTab.jsx` + `backupProfile.js` import logic (`mode = "replace" | "merge"`).
         * - Sanitizes every imported day via `DrspAndMrsEngine.sanitizeEntry`.
         * - On `"replace"`, replaces `days`, `deleted`, and profile-shaped fields.
         * - On `"merge"`, merges `days` and `deleted` via `CycleEngine.mergeDays(..., preferLocalOnConflict = true)`
         *   and leaves all local profile-shaped fields untouched (`AGENTS.md` §9).
         */
        fun applyBackupImport(
            localState: VaultState,
            importedState: VaultState,
            mode: String // "replace" | "merge"
        ): VaultState {
            val cleanImportedDays = importedState.days
                .mapNotNull { (iso, entry) -> DrspAndMrsEngine.sanitizeEntry(entry)?.let { iso to it } }
                .toMap()

            return if (mode == "replace") {
                importedState.copy(
                    days = cleanImportedDays,
                    displayPrefs = localState.displayPrefs
                )
            } else {
                val (mergedDays, mergedDel) = CycleEngine.mergeDays(
                    remoteDays = cleanImportedDays,
                    localDays = localState.days,
                    remoteDel = importedState.deleted,
                    localDel = localState.deleted,
                    preferLocalOnConflict = true
                )
                // Profile-shaped fields are replace-only; never applied on a merge import.
                localState.copy(
                    days = mergedDays,
                    deleted = mergedDel
                )
            }
        }
    }

    fun set(key: String, value: Any?) {
        val nextRev = maxOf(
            primaryStore[key]?.rev ?: 0L,
            mirrorStore[key]?.rev ?: 0L
        ) + 1L
        val stamped = StampedValue(value, nextRev)
        primaryStore[key] = stamped
        if (!MIRROR_EXCLUDED_KEYS.contains(key)) {
            mirrorStore[key] = stamped
        }
        seenBreadcrumb = true
    }

    @Suppress("UNCHECKED_CAST")
    fun <T> get(key: String = "profile"): T? {
        val p = primaryStore[key]
        val m = mirrorStore[key]
        if (p == null && seenBreadcrumb && m != null) {
            wasWiped = true
            recovered = true
            primaryStore[key] = m
            return m.value as? T
        }
        if (p != null && m != null) {
            // Newer revision stamp wins (`src/storage.js`)
            return (if (m.rev > p.rev) m.value else p.value) as? T
        }
        return (p?.value ?: m?.value) as? T
    }

    /**
     * simulates primary store loss (e.g. Chromium/WebView or SQLite corruption) to test mirror recovery.
     */
    fun simulatePrimaryStoreLoss() {
        primaryStore.clear()
    }

    /**
     * Persists every top-level field of `VaultState` into both primary and mirror stores with
     * monotonic revision numbers.
     */
    fun saveVaultState(state: VaultState) {
        set("days", state.days)
        set("deleted", state.deleted)
        set("profile", state.profile)
        set("trackingGoal", state.trackingGoal)
        set("cycleStage", state.cycleStage)
        set("perimenopauseFlag", state.perimenopauseFlag)
        set("drspEnabled", state.drspEnabled)
        set("postpartum", state.postpartum)
        set("pregnantSince", state.pregnantSince)
        set("contraceptionState", state.contraceptionState)
        set("contraceptionEvents", state.contraceptionEvents)
        set("pregnancyHistory", state.pregnancyHistory)
        set("breastChecks", state.breastChecks)
        set("screeningResults", state.screeningResults)
        set("noteDismissals", state.noteDismissals)
        set("notifRead", state.notifRead)
        set("attachments", state.attachments)
        set("displayPrefs", state.displayPrefs)
        set("pinHash", state.pinHash)
        set("pinSalt", state.pinSalt)
        set("decoyHash", state.decoyHash)
        set("decoySalt", state.decoySalt)
        set("widgetDetail", state.widgetDetail)
        set("doctorVisits", state.doctorVisits)
        set("lastExportMillis", state.lastExportMillis)
        set("lastOpenedAtMillis", state.lastOpenedAtMillis)
    }

    /**
     * Loads the full `VaultState` from primary/mirror storage, automatically recovering any key
     * from `mirrorStore` if `primaryStore` was wiped or has an older revision stamp.
     */
    fun loadVaultState(defaultState: VaultState = VaultState()): VaultState {
        val hasAnyKey = primaryStore.entries.isNotEmpty() || mirrorStore.entries.isNotEmpty()
        if (!hasAnyKey) return defaultState
        return VaultState(
            days = get<Map<String, DayEntry>>("days") ?: defaultState.days,
            deleted = get<Map<String, Long>>("deleted") ?: defaultState.deleted,
            profile = get<CoercionSafeStore.UserProfile?>("profile") ?: defaultState.profile,
            trackingGoal = get<String>("trackingGoal") ?: defaultState.trackingGoal,
            cycleStage = get<String?>("cycleStage"),
            perimenopauseFlag = get<Boolean>("perimenopauseFlag") ?: defaultState.perimenopauseFlag,
            drspEnabled = get<Boolean?>("drspEnabled"),
            postpartum = get<CycleEngine.PostpartumState?>("postpartum"),
            pregnantSince = get<String?>("pregnantSince"),
            contraceptionState = get<CycleEngine.ContraceptionState?>("contraceptionState"),
            contraceptionEvents = get<CycleEngine.ContraceptionEvents?>("contraceptionEvents"),
            pregnancyHistory = get<List<CycleEngine.PregnancyEpisode>>("pregnancyHistory") ?: defaultState.pregnancyHistory,
            breastChecks = get<List<com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.BreastCheckRecord>>("breastChecks") ?: defaultState.breastChecks,
            screeningResults = get<List<com.dashtan.nativeapp.engine.ScreeningResults.Record>>("screeningResults") ?: defaultState.screeningResults,
            noteDismissals = get<Map<String, String>>("noteDismissals") ?: defaultState.noteDismissals,
            notifRead = get<Map<String, com.dashtan.nativeapp.notifications.NotificationsAndWidgets.NotifReadEntry>>("notifRead") ?: defaultState.notifRead,
            attachments = get<Map<String, com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters.AttachmentMeta>>("attachments") ?: defaultState.attachments,
            displayPrefs = get<CoercionSafeStore.DisplayPreferences>("displayPrefs") ?: defaultState.displayPrefs,
            pinHash = get<String?>("pinHash"),
            pinSalt = get<String?>("pinSalt"),
            decoyHash = get<String?>("decoyHash"),
            decoySalt = get<String?>("decoySalt"),
            widgetDetail = get<Boolean>("widgetDetail") ?: defaultState.widgetDetail,
            doctorVisits = get<List<String>>("doctorVisits") ?: defaultState.doctorVisits,
            lastExportMillis = get<Long?>("lastExportMillis"),
            lastOpenedAtMillis = get<Long?>("lastOpenedAtMillis")
        )
    }

    /**
     * Port of `store.clear()` from `src/storage.js`:
     * Must wipe primary store, mirror store, and the `dashtan_seen` breadcrumb so no readable profile
     * remains behind after a wipe.
     */
    fun clear() {
        primaryStore.clear()
        mirrorStore.clear()
        seenBreadcrumb = false
        wasWiped = false
        recovered = false
    }
}
