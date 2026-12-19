package com.dashtan.nativeapp.security

import com.dashtan.nativeapp.engine.BreastCheckTwinAndImporters
import com.dashtan.nativeapp.engine.CycleEngine
import com.dashtan.nativeapp.engine.CycleEngine.DayEntry
import com.dashtan.nativeapp.notifications.NotificationsAndWidgets
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/**
 * Kotlin implementation of Dashtan's Coercion Threat Model (`src/App.jsx`, `src/storage.js`, `src/lib.js`).
 *
 * Verified against `src/App.jsx` lines 84–185 and `test/decoy-strip.test.js`:
 * 1. `needsProfileSetup(profile)` is `profile == null`, NEVER `profile?.completedAt == null`.
 *    Every consumer reads `displayProfile`, which under decoy is `DECOY_PROFILE` (`completedAt = null`).
 * 2. `DECOY_STRIPPED_SYMPTOM_IDS` includes `"dyspareunia"` (`src/App.jsx` line 84).
 * 3. `applyDecoyStrip` strips `sex`, `notes`, `drsp`, `pain.note`, and stripped symptom IDs from
 *    `symptoms`, `pmsSymptoms`, `postSymptoms`, and `sympLevels` while keeping structured fields
 *    (`flow`, `bbt`, `lh`, `mucus`, `discharge`, `hormonalContraception`, and structured `pain` fields)
 *    intact so the app never looks suspiciously blank under coercion.
 * 4. `preserveDecoyHiddenNested` merges edits made while in Decoy mode back onto the raw entry
 *    without erasing hidden fields (`sex`, `notes`, `drsp`, `pain.note`, stripped symptoms) on disk,
 *    with the ONE deliberate exception from `src/App.jsx` lines 115–125: when `editedFromDisplay.pain == null`
 *    (explicit clear of pain data), `pain` (and `pain.note`) is cleared rather than invisibly surviving.
 * 5. `wipeAll` resets all user health/cycle state to `fresh` while keeping ONLY display preferences
 *    (`theme`, `calSystem`, `locale`) so the visual appearance never shifts in front of a coercer.
 */
object CoercionSafeStore {

    const val PBKDF2_ITERATIONS = 600_000
    const val KEY_LENGTH_BITS = 256

    val DECOY_STRIPPED_SYMPTOM_IDS = setOf(
        "dyspareunia",
        "libido_high",
        "libido_low",
        "vaginal_burning",
        "vaginal_itching",
        "vaginal_dryness",
        "pelvic_pain"
    )

    data class UserProfile(
        val lifeStage: String = "undisclosed",
        val intents: List<String> = emptyList(),
        val trackingGoal: String = "track",
        val menarcheApprox: String? = null,
        val effort: String = "minimal",
        val version: Int = 1,
        val completedAt: String? = null,
        // The PWA profile's remaining keys (sanitizeProfile). drspPromptSince: null = unlimited
        // prompt window, never "expired" (AGENTS.md).
        val lastReviewedAt: String? = null,
        val drspPromptSince: String? = null,
        val conceiveSince: String? = null
    )

    data class DisplayPreferences(
        val theme: String = "dark",
        val calSystem: String = "jalali",
        val locale: String = "fa"
    )

    sealed class PinVerifyOutcome {
        data object RealUnlock : PinVerifyOutcome()
        data object DecoyUnlock : PinVerifyOutcome()
        data object InvalidPin : PinVerifyOutcome()
        data object NoPinConfigured : PinVerifyOutcome()
    }

    data class VaultState(
        val days: Map<String, DayEntry> = emptyMap(),
        val deleted: Map<String, Long> = emptyMap(),
        val profile: UserProfile? = null,
        val trackingGoal: String = "track",
        val cycleStage: String? = null,
        val perimenopauseFlag: Boolean = false,
        val drspEnabled: Boolean? = null,
        val postpartum: CycleEngine.PostpartumState? = null,
        val pregnantSince: String? = null,
        val contraceptionState: CycleEngine.ContraceptionState? = null,
        val contraceptionEvents: CycleEngine.ContraceptionEvents? = null,
        val pregnancyHistory: List<CycleEngine.PregnancyEpisode> = emptyList(),
        val breastChecks: List<BreastCheckTwinAndImporters.BreastCheckRecord> = emptyList(),
        /** Screening results she chose to save (screeningResults.js): {id, toolId, date, totalScore, band}, never her answers. */
        val screeningResults: List<com.dashtan.nativeapp.engine.ScreeningResults.Record> = emptyList(),
        val noteDismissals: Map<String, String> = emptyMap(),
        val notifRead: Map<String, NotificationsAndWidgets.NotifReadEntry> = emptyMap(),
        val attachments: Map<String, BreastCheckTwinAndImporters.AttachmentMeta> = emptyMap(),
        val displayPrefs: DisplayPreferences = DisplayPreferences(),
        val pinHash: String? = null,
        val pinSalt: String? = null,
        val decoyHash: String? = null,
        val decoySalt: String? = null,
        val widgetDetail: Boolean = false,
        val doctorVisits: List<String> = emptyList(),
        val lastExportMillis: Long? = null,
        val lastOpenedAtMillis: Long? = null,
        /** App.jsx notifSettings. Device-only, like the PWA's: never exported; a wipe resets it to the defaults. */
        val notifSettings: NotificationsAndWidgets.NotificationSettings = NotificationsAndWidgets.NotificationSettings(),
        /** notifications.js's cadence store keys (co-occurrence, backup, habit, breast check). Device-only; reset by a wipe. */
        val notifCadence: NotificationsAndWidgets.NotifCadence = NotificationsAndWidgets.NotifCadence(),
        /** App.jsx `onboarded:false` (Settings «شروع دوباره»): onboarding runs again on the next screen. Device-only. */
        val onboardingPending: Boolean = false,
        /** App.jsx seenTours: which tours have opened by themselves. UI state: device-only, reset by a wipe. */
        val seenTours: Set<String> = emptySet(),
        /** App.jsx enabledSymptoms: the chips the day sheet offers; null = all. Device-only (not in a backup). */
        val enabledSymptoms: Set<String>? = null,
        /** App.jsx defaultDoctorsSeeded: the suggested doctors were added once; a deletion sticks. Device-only. */
        val defaultDoctorsSeeded: Boolean = false,
        /** App.jsx reportInclude: what sensitive parts the doctor report carries (sex, drsp, drspDetail); all off by default. Device-only. */
        val reportInclude: Set<String> = emptySet(),
        /** The Rest tab's scores and choices (engine.js DEFAULT_GAMES shape). Device-only: never exported; reset by a wipe. */
        val gamesJson: String? = null,
        /** «پشتیبان خودکار ماهانه» (AutoBackupConfig). Device-only and sealed; stripped under decoy; reset by a wipe. */
        val autoBackup: AutoBackupConfig = AutoBackupConfig(),
        // PWA backup keys this app has no model for yet (twin, archives, attachments, ...), kept
        // verbatim as a JSON object so PWA -> native -> PWA loses nothing. See PwaBackupCodec.
        val backupPassthroughJson: String? = null
    )

    val DECOY_PROFILE = UserProfile(
        lifeStage = "undisclosed",
        intents = emptyList(),
        trackingGoal = "track",
        menarcheApprox = null,
        effort = "minimal",
        version = 1,
        completedAt = null
    )

    /**
     * Security-critical check (`AGENTS.md`):
     * MUST check `profile == null`, NOT `profile?.completedAt == null`.
     */
    fun needsProfileSetup(profile: UserProfile?): Boolean = profile == null

    /** App.jsx seenTours key set by her first log through the fast log (FastLog.jsx `markUsed`, 2026-11-26). */
    const val FAST_LOG_SETUP_SEEN = "fastLogSetup"

    /**
     * FastLog.jsx `setupNeeded`: the legacy-user setup footer shows to a user with no profile (never the decoy
     * view, whose profile is DECOY_PROFILE) until her first log through the fast log itself.
     */
    fun fastLogSetupFooterShows(profile: UserProfile?, seenTours: Set<String>): Boolean =
        needsProfileSetup(profile) && FAST_LOG_SETUP_SEEN !in seenTours

    fun displayProfile(rawProfile: UserProfile?, isDecoy: Boolean): UserProfile? =
        if (isDecoy) DECOY_PROFILE else rawProfile

    fun displayTrackingGoal(rawTrackingGoal: String, isDecoy: Boolean): String =
        if (isDecoy) "track" else rawTrackingGoal

    fun displayPerimenopauseFlag(rawFlag: Boolean, isDecoy: Boolean): Boolean =
        if (isDecoy) false else rawFlag

    fun displayContraceptionState(
        rawState: CycleEngine.ContraceptionState?,
        isDecoy: Boolean
    ): CycleEngine.ContraceptionState? =
        if (isDecoy) null else rawState

    fun displayContraceptionEvents(
        rawEvents: CycleEngine.ContraceptionEvents?,
        isDecoy: Boolean
    ): CycleEngine.ContraceptionEvents? =
        if (isDecoy) CycleEngine.ContraceptionEvents(emergencyContraception = null, missedDose = null) else rawEvents

    fun displayPregnancyHistory(
        rawHistory: List<CycleEngine.PregnancyEpisode>,
        isDecoy: Boolean
    ): List<CycleEngine.PregnancyEpisode> =
        if (isDecoy) emptyList() else rawHistory

    fun displayBreastChecks(
        rawChecks: List<BreastCheckTwinAndImporters.BreastCheckRecord>,
        isDecoy: Boolean
    ): List<BreastCheckTwinAndImporters.BreastCheckRecord> =
        if (isDecoy) emptyList() else rawChecks

    fun exportableAttachments(
        attachments: Map<String, BreastCheckTwinAndImporters.AttachmentMeta>?,
        isDecoy: Boolean
    ): Map<String, BreastCheckTwinAndImporters.AttachmentMeta> {
        if (isDecoy) return emptyMap()
        return BreastCheckTwinAndImporters.filterExportableAttachments(attachments)
    }

    /**
     * Produces the decoy-masked view of `VaultState` for `CycleEngine.analyze`, UI tabs, and backup exports
     * (`src/App.jsx` lines 1138–1165, 1607–1690 & `src/tabs/DataTab.jsx` lines 305, 698; commits `1aad419`, `0434cfa`).
     */
    fun displayVaultState(
        rawState: VaultState,
        isDecoy: Boolean,
        forExport: Boolean = false
    ): VaultState {
        if (!isDecoy) {
            return if (forExport) {
                rawState.copy(attachments = exportableAttachments(rawState.attachments, isDecoy = false))
            } else {
                rawState
            }
        }
        val maskedPostpartum = if (forExport) {
            null
        } else {
            rawState.postpartum?.let { rawPp ->
                if (rawPp.since != null) {
                    CycleEngine.PostpartumState(
                        since = rawPp.since,
                        breastfeeding = rawPp.breastfeeding,
                        history = emptyList()
                    )
                } else null
            }
        }
        return rawState.copy(
            days = applyDecoyStrip(rawState.days, isDecoy = true),
            profile = DECOY_PROFILE,
            trackingGoal = "track",
            perimenopauseFlag = false,
            postpartum = maskedPostpartum,
            pregnantSince = if (forExport) null else rawState.pregnantSince,
            contraceptionState = null,
            contraceptionEvents = CycleEngine.ContraceptionEvents(emergencyContraception = null, missedDose = null),
            pregnancyHistory = emptyList(),
            breastChecks = emptyList(),
            // Saved screening results are INVISIBLE under decoy (2026-12-16): no card line, no list, no
            // count, [] in an export. The decoy copy (DecoyCopy.projection) is built from this, so it
            // never holds them at all.
            screeningResults = emptyList(),
            attachments = emptyMap(),
            doctorVisits = if (forExport) emptyList() else rawState.doctorVisits,
            // Where her real backups go, and their passphrase: never in the decoy view or the decoy copy.
            autoBackup = AutoBackupConfig(),
        )
    }

    fun applyDecoyStripToDay(entry: DayEntry): DayEntry =
        entry.copy(
            sex = null,
            notes = null,
            drsp = emptyMap(),
            symptoms = entry.symptoms.filterNot { DECOY_STRIPPED_SYMPTOM_IDS.contains(it) },
            pmsSymptoms = entry.pmsSymptoms.filterNot { DECOY_STRIPPED_SYMPTOM_IDS.contains(it) },
            postSymptoms = entry.postSymptoms.filterNot { DECOY_STRIPPED_SYMPTOM_IDS.contains(it) },
            sympLevels = entry.sympLevels.filterKeys { !DECOY_STRIPPED_SYMPTOM_IDS.contains(it) },
            pain = entry.pain?.copy(note = null)
        )

    fun applyDecoyStrip(days: Map<String, DayEntry>, isDecoy: Boolean): Map<String, DayEntry> {
        if (!isDecoy) return days
        return days.mapValues { (_, e) -> applyDecoyStripToDay(e) }
    }

    /**
     * Preserves decoy-hidden fields (`sex`, `notes`, `drsp`, `pain.note`, stripped symptoms) when
     * a user edits a day while in Decoy mode (`src/App.jsx` `preserveDecoyHiddenNested`).
     *
     * Deliberate exception (`src/App.jsx` lines 115–125): when `editedFromDisplay.pain == null`
     * (the user explicitly cleared pain data), `pain` stays `null` so `pain.note` does not
     * invisibly survive a clear.
     */
    fun preserveDecoyHiddenNested(
        rawExisting: DayEntry?,
        editedFromDisplay: DayEntry,
        isDecoy: Boolean
    ): DayEntry {
        if (!isDecoy || rawExisting == null) return editedFromDisplay

        val hiddenSymptoms = rawExisting.symptoms.filter { DECOY_STRIPPED_SYMPTOM_IDS.contains(it) }
        val hiddenPms = rawExisting.pmsSymptoms.filter { DECOY_STRIPPED_SYMPTOM_IDS.contains(it) }
        val hiddenPost = rawExisting.postSymptoms.filter { DECOY_STRIPPED_SYMPTOM_IDS.contains(it) }
        val hiddenLevels = rawExisting.sympLevels.filterKeys { DECOY_STRIPPED_SYMPTOM_IDS.contains(it) }

        val mergedPain = editedFromDisplay.pain?.copy(
            note = rawExisting.pain?.note
        )

        return editedFromDisplay.copy(
            sex = rawExisting.sex,
            notes = rawExisting.notes,
            drsp = rawExisting.drsp,
            symptoms = (editedFromDisplay.symptoms + hiddenSymptoms).distinct(),
            pmsSymptoms = (editedFromDisplay.pmsSymptoms + hiddenPms).distinct(),
            postSymptoms = (editedFromDisplay.postSymptoms + hiddenPost).distinct(),
            sympLevels = editedFromDisplay.sympLevels + hiddenLevels,
            pain = mergedPain
        )
    }

    fun wipeAll(current: VaultState): VaultState =
        VaultState(displayPrefs = current.displayPrefs)

    fun generateSalt(): String {
        val bytes = ByteArray(16)
        SecureRandom().nextBytes(bytes)
        return Base64.getEncoder().encodeToString(bytes)
    }

    fun derivePbkdf2KeyBytes(
        secret: String,
        salt: ByteArray,
        iterations: Int = PBKDF2_ITERATIONS,
        keyLengthBits: Int = KEY_LENGTH_BITS
    ): ByteArray {
        require(secret.isNotEmpty()) { "Secret/passphrase must not be empty" }
        require(salt.isNotEmpty()) { "Salt must not be empty" }
        require(iterations > 0) { "Iterations must be positive" }
        val spec = PBEKeySpec(secret.toCharArray(), salt, iterations, keyLengthBits)
        val skf = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        return skf.generateSecret(spec).encoded
    }

    fun hashPin(pin: String, saltBase64: String, iterations: Int = PBKDF2_ITERATIONS): String {
        val salt = Base64.getDecoder().decode(saltBase64)
        val hash = derivePbkdf2KeyBytes(pin, salt, iterations, KEY_LENGTH_BITS)
        return Base64.getEncoder().encodeToString(hash)
    }

    /**
     * Constant-time dual-PIN verification against `pinHash` (real vault) and `decoyHash` (decoy vault).
     */
    fun verifyPin(
        candidatePin: String,
        state: VaultState,
        iterations: Int = PBKDF2_ITERATIONS
    ): PinVerifyOutcome {
        if (state.pinHash == null || state.pinSalt == null) return PinVerifyOutcome.NoPinConfigured
        if (candidatePin.isBlank()) return PinVerifyOutcome.InvalidPin

        val candidateRealHash = hashPin(candidatePin, state.pinSalt, iterations)
        if (java.security.MessageDigest.isEqual(
                candidateRealHash.toByteArray(Charsets.UTF_8),
                state.pinHash.toByteArray(Charsets.UTF_8)
            )
        ) {
            return PinVerifyOutcome.RealUnlock
        }

        if (state.decoyHash != null && state.decoySalt != null) {
            val candidateDecoyHash = hashPin(candidatePin, state.decoySalt, iterations)
            if (java.security.MessageDigest.isEqual(
                    candidateDecoyHash.toByteArray(Charsets.UTF_8),
                    state.decoyHash.toByteArray(Charsets.UTF_8)
                )
            ) {
                return PinVerifyOutcome.DecoyUnlock
            }
        }
        return PinVerifyOutcome.InvalidPin
    }

    fun withConfiguredPins(
        state: VaultState,
        realPin: String,
        decoyPin: String? = null,
        iterations: Int = PBKDF2_ITERATIONS
    ): VaultState {
        require(realPin.isNotBlank()) { "Primary PIN must not be blank" }
        require(decoyPin == null || decoyPin != realPin) { "Decoy PIN must differ from primary PIN" }
        val realSalt = generateSalt()
        val realHash = hashPin(realPin, realSalt, iterations)
        val dSalt = if (!decoyPin.isNullOrBlank()) generateSalt() else null
        val dHash = if (!decoyPin.isNullOrBlank() && dSalt != null) hashPin(decoyPin, dSalt, iterations) else null
        return state.copy(
            pinHash = realHash,
            pinSalt = realSalt,
            decoyHash = dHash,
            decoySalt = dSalt
        )
    }
}
