import Foundation
import CryptoKit
import CommonCrypto
import Security

/**
 * Swift 6 strict concurrency implementation of Dashtan's Coercion Threat Model (`src/App.jsx`, `src/storage.js`, `src/lib.js`).
 * Exact port of `CoercionSafeStore.kt`.
 *
 * Verified against `src/App.jsx` lines 84–185 and `test/decoy-strip.test.js`:
 * 1. `needsProfileSetup(profile)` is `profile == nil`, NEVER `profile?.completedAt == nil`.
 *    Every consumer reads `displayProfile`, which under decoy is `DECOY_PROFILE` (`completedAt = nil`).
 * 2. `DECOY_STRIPPED_SYMPTOM_IDS` includes `"dyspareunia"`, `"libido_high"`, `"libido_low"`,
 *    `"vaginal_burning"`, `"vaginal_itching"`, `"vaginal_dryness"`, `"pelvic_pain"`.
 * 3. `applyDecoyStrip` strips `sex`, `notes`, `drsp`, `pain.note`, and stripped symptom IDs from
 *    `symptoms`, `pmsSymptoms`, `postSymptoms`, and `sympLevels` while keeping structured fields
 *    (`flow`, `bbt`, `lh`, `mucus`, `discharge`, `hormonalContraception`, and structured `pain` fields)
 *    intact so the app never looks suspiciously blank under coercion.
 * 4. `preserveDecoyHiddenNested` merges edits made while in Decoy mode back onto the raw entry
 *    without erasing hidden fields (`sex`, `notes`, `drsp`, `pain.note`, stripped symptoms) on disk,
 *    with the ONE deliberate exception from `src/App.jsx` lines 115–125: when `editedFromDisplay.pain == nil`
 *    (explicit clear of pain data), `pain` (and `pain.note`) is cleared rather than invisibly surviving.
 * 5. `wipeAll` resets all user health/cycle state to `fresh` while keeping ONLY display preferences
 *    (`theme`, `calSystem`, `locale`) so the visual appearance never shifts in front of a coercer.
 */
public enum CoercionSafeStore: Sendable {

    public static let PBKDF2_ITERATIONS: Int = 600_000
    public static let KEY_LENGTH_BITS: Int = 256

    public static let DECOY_STRIPPED_SYMPTOM_IDS: Set<String> = [
        "dyspareunia",
        "libido_high",
        "libido_low",
        "vaginal_burning",
        "vaginal_itching",
        "vaginal_dryness",
        "pelvic_pain"
    ]

    public struct UserProfile: Codable, Equatable, Sendable {
        public var lifeStage: String
        public var intents: [String]
        public var trackingGoal: String
        public var menarcheApprox: String?
        public var effort: String
        public var version: Int
        public var completedAt: String?
        // The PWA profile's remaining keys (sanitizeProfile). drspPromptSince: nil = unlimited
        // prompt window, never "expired" (AGENTS.md).
        public var lastReviewedAt: String?
        public var drspPromptSince: String?
        public var conceiveSince: String?

        public init(
            lifeStage: String = "undisclosed",
            intents: [String] = [],
            trackingGoal: String = "track",
            menarcheApprox: String? = nil,
            effort: String = "minimal",
            version: Int = 1,
            completedAt: String? = nil,
            lastReviewedAt: String? = nil,
            drspPromptSince: String? = nil,
            conceiveSince: String? = nil
        ) {
            self.lifeStage = lifeStage
            self.intents = intents
            self.trackingGoal = trackingGoal
            self.menarcheApprox = menarcheApprox
            self.effort = effort
            self.version = version
            self.completedAt = completedAt
            self.lastReviewedAt = lastReviewedAt
            self.drspPromptSince = drspPromptSince
            self.conceiveSince = conceiveSince
        }
    }

    public struct DisplayPreferences: Codable, Equatable, Sendable {
        public var theme: String
        public var calSystem: String
        public var locale: String

        public init(
            theme: String = "dark",
            calSystem: String = "jalali",
            locale: String = "fa"
        ) {
            self.theme = theme
            self.calSystem = calSystem
            self.locale = locale
        }
    }

    public enum PinVerifyOutcome: Equatable, Sendable {
        case realUnlock
        case decoyUnlock
        case invalidPin
        case noPinConfigured
    }

    public struct VaultState: Codable, Equatable, Sendable {
        public var days: [String: DayEntry]
        public var deleted: [String: Int64]
        public var profile: UserProfile?
        public var trackingGoal: String
        public var cycleStage: String?
        public var perimenopauseFlag: Bool
        public var drspEnabled: Bool?
        public var postpartum: PostpartumState?
        public var pregnantSince: String?
        public var contraceptionState: ContraceptionState?
        public var contraceptionEvents: ContraceptionEvents?
        public var pregnancyHistory: [PregnancyEpisode]
        public var breastChecks: [BreastCheckTwinAndImporters.BreastCheckRecord]
        /// Screening results she chose to save (screeningResults.js): {id, toolId, date, totalScore, band}, never her answers.
        public var screeningResults: [ScreeningResults.Record] = []
        public var noteDismissals: [String: String]
        public var notifRead: [String: NotificationsAndWidgets.NotifReadEntry]
        public var attachments: [String: BreastCheckTwinAndImporters.AttachmentMeta]
        public var displayPrefs: DisplayPreferences
        public var pinHash: String?
        public var pinSalt: String?
        public var decoyHash: String?
        public var decoySalt: String?
        public var widgetDetail: Bool
        public var doctorVisits: [String]
        public var lastExportMillis: Int64?
        public var lastOpenedAtMillis: Int64?
        /// App.jsx notifSettings. Device-only, like the PWA's: never exported; a wipe resets it to the defaults.
        public var notifSettings = NotificationsAndWidgets.NotificationSettings()
        /// notifications.js's cadence store keys (co-occurrence, backup, habit, breast check). Device-only; reset by a wipe.
        public var notifCadence = NotificationsAndWidgets.NotifCadence()
        /// App.jsx `onboarded:false` (Settings «شروع دوباره»): onboarding runs again on the next screen. Device-only.
        public var onboardingPending = false
        /// App.jsx seenTours: which tours have opened by themselves. UI state: device-only, reset by a wipe.
        public var seenTours: Set<String> = []
        /// App.jsx enabledSymptoms: the chips the day sheet offers; nil = all. Device-only (not in a backup).
        public var enabledSymptoms: Set<String>? = nil
        /// App.jsx defaultDoctorsSeeded: the suggested doctors were added once; a deletion sticks. Device-only.
        public var defaultDoctorsSeeded = false
        /// App.jsx reportInclude: what sensitive parts the doctor report carries (sex, drsp, drspDetail); all off by default. Device-only.
        public var reportInclude: Set<String> = []
        /// The Rest tab's scores and choices (engine.js DEFAULT_GAMES shape). Device-only: never exported; reset by a wipe.
        public var gamesJson: String? = nil
        /// «پشتیبان خودکار ماهانه» (AutoBackupConfig). Device-only and sealed; stripped under decoy; reset by a wipe.
        public var autoBackup = AutoBackupConfig()
        /// PWA backup keys this app has no model for yet (twin, archives, attachments, ...), kept
        /// verbatim as a JSON object so PWA -> native -> PWA loses nothing. See PwaBackupCodec.
        public var backupPassthroughJson: String?

        public init(
            days: [String: DayEntry] = [:],
            deleted: [String: Int64] = [:],
            profile: UserProfile? = nil,
            trackingGoal: String = "track",
            cycleStage: String? = nil,
            perimenopauseFlag: Bool = false,
            drspEnabled: Bool? = nil,
            postpartum: PostpartumState? = nil,
            pregnantSince: String? = nil,
            contraceptionState: ContraceptionState? = nil,
            contraceptionEvents: ContraceptionEvents? = nil,
            pregnancyHistory: [PregnancyEpisode] = [],
            breastChecks: [BreastCheckTwinAndImporters.BreastCheckRecord] = [],
            screeningResults: [ScreeningResults.Record] = [],
            noteDismissals: [String: String] = [:],
            notifRead: [String: NotificationsAndWidgets.NotifReadEntry] = [:],
            attachments: [String: BreastCheckTwinAndImporters.AttachmentMeta] = [:],
            displayPrefs: DisplayPreferences = DisplayPreferences(),
            pinHash: String? = nil,
            pinSalt: String? = nil,
            decoyHash: String? = nil,
            decoySalt: String? = nil,
            widgetDetail: Bool = false,
            doctorVisits: [String] = [],
            lastExportMillis: Int64? = nil,
            lastOpenedAtMillis: Int64? = nil,
            backupPassthroughJson: String? = nil
        ) {
            self.days = days
            self.deleted = deleted
            self.profile = profile
            self.trackingGoal = trackingGoal
            self.cycleStage = cycleStage
            self.perimenopauseFlag = perimenopauseFlag
            self.drspEnabled = drspEnabled
            self.postpartum = postpartum
            self.pregnantSince = pregnantSince
            self.contraceptionState = contraceptionState
            self.contraceptionEvents = contraceptionEvents
            self.pregnancyHistory = pregnancyHistory
            self.breastChecks = breastChecks
            self.screeningResults = screeningResults
            self.noteDismissals = noteDismissals
            self.notifRead = notifRead
            self.attachments = attachments
            self.displayPrefs = displayPrefs
            self.pinHash = pinHash
            self.pinSalt = pinSalt
            self.decoyHash = decoyHash
            self.decoySalt = decoySalt
            self.widgetDetail = widgetDetail
            self.doctorVisits = doctorVisits
            self.lastExportMillis = lastExportMillis
            self.lastOpenedAtMillis = lastOpenedAtMillis
            self.backupPassthroughJson = backupPassthroughJson
        }
    }

    public static let DECOY_PROFILE = UserProfile(
        lifeStage: "undisclosed",
        intents: [],
        trackingGoal: "track",
        menarcheApprox: nil,
        effort: "minimal",
        version: 1,
        completedAt: nil
    )

    /**
     * Security-critical check (`AGENTS.md` §8):
     * MUST check `profile == nil`, NOT `profile?.completedAt == nil`.
     */
    public static func needsProfileSetup(profile: UserProfile?) -> Bool {
        return profile == nil
    }

    /// App.jsx seenTours key set by her first log through the fast log (FastLog.jsx `markUsed`, 2026-11-26).
    public static let FAST_LOG_SETUP_SEEN = "fastLogSetup"

    /// FastLog.jsx `setupNeeded`: the legacy-user setup footer shows to a user with no profile (never the decoy
    /// view, whose profile is DECOY_PROFILE) until her first log through the fast log itself.
    public static func fastLogSetupFooterShows(profile: UserProfile?, seenTours: Set<String>) -> Bool {
        needsProfileSetup(profile: profile) && !seenTours.contains(FAST_LOG_SETUP_SEEN)
    }

    public static func displayProfile(rawProfile: UserProfile?, isDecoy: Bool) -> UserProfile? {
        return isDecoy ? DECOY_PROFILE : rawProfile
    }

    public static func displayTrackingGoal(rawTrackingGoal: String, isDecoy: Bool) -> String {
        return isDecoy ? "track" : rawTrackingGoal
    }

    public static func displayPerimenopauseFlag(rawFlag: Bool, isDecoy: Bool) -> Bool {
        return isDecoy ? false : rawFlag
    }

    public static func displayContraceptionState(rawState: ContraceptionState?, isDecoy: Bool) -> ContraceptionState? {
        return isDecoy ? nil : rawState
    }

    public static func displayContraceptionEvents(rawEvents: ContraceptionEvents?, isDecoy: Bool) -> ContraceptionEvents? {
        return isDecoy ? ContraceptionEvents(emergencyContraception: nil, missedDose: nil) : rawEvents
    }

    public static func displayPregnancyHistory(rawHistory: [PregnancyEpisode], isDecoy: Bool) -> [PregnancyEpisode] {
        return isDecoy ? [] : rawHistory
    }

    public static func displayBreastChecks(
        rawChecks: [BreastCheckTwinAndImporters.BreastCheckRecord],
        isDecoy: Bool
    ) -> [BreastCheckTwinAndImporters.BreastCheckRecord] {
        return isDecoy ? [] : rawChecks
    }

    public static func exportableAttachments(
        attachments: [String: BreastCheckTwinAndImporters.AttachmentMeta]?,
        isDecoy: Bool
    ) -> [String: BreastCheckTwinAndImporters.AttachmentMeta] {
        if isDecoy { return [:] }
        return BreastCheckTwinAndImporters.filterExportableAttachments(attachments)
    }

    /**
     * Produces the decoy-masked view of `VaultState` for `CycleEngine.analyze`, UI tabs, and backup exports
     * (`src/App.jsx` lines 1138–1165, 1607–1690 & `src/tabs/DataTab.jsx` lines 305, 698).
     */
    public static func displayVaultState(rawState: VaultState, isDecoy: Bool, forExport: Bool = false) -> VaultState {
        if !isDecoy {
            var copy = rawState
            if forExport {
                copy.attachments = exportableAttachments(attachments: rawState.attachments, isDecoy: false)
            }
            return copy
        }
        var masked = rawState
        masked.days = applyDecoyStrip(days: rawState.days, isDecoy: true)
        masked.profile = DECOY_PROFILE
        masked.trackingGoal = "track"
        masked.perimenopauseFlag = false
        masked.contraceptionState = nil
        masked.contraceptionEvents = ContraceptionEvents(emergencyContraception: nil, missedDose: nil)
        masked.pregnancyHistory = []
        masked.breastChecks = []
        // Saved screening results are INVISIBLE under decoy (2026-12-16): no card line, no list, no count,
        // [] in an export. The decoy copy (DecoyCopy.projection) is built from this, so it never holds them.
        masked.screeningResults = []
        masked.attachments = [:]
        // Where her real backups go, and their passphrase: never in the decoy view or the decoy copy.
        masked.autoBackup = AutoBackupConfig()
        if forExport {
            masked.postpartum = nil
            masked.pregnantSince = nil
            masked.doctorVisits = []
        } else if let rawPp = rawState.postpartum {
            masked.postpartum = (rawPp.since != nil)
                ? PostpartumState(since: rawPp.since, breastfeeding: rawPp.breastfeeding, history: [])
                : nil
        }
        return masked
    }

    public static func applyDecoyStripToDay(_ entry: DayEntry) -> DayEntry {
        var copy = entry
        copy.sex = nil
        copy.notes = nil
        copy.drsp = [:]
        copy.symptoms = entry.symptoms.filter { !DECOY_STRIPPED_SYMPTOM_IDS.contains($0) }
        copy.pmsSymptoms = entry.pmsSymptoms.filter { !DECOY_STRIPPED_SYMPTOM_IDS.contains($0) }
        copy.postSymptoms = entry.postSymptoms.filter { !DECOY_STRIPPED_SYMPTOM_IDS.contains($0) }
        copy.sympLevels = entry.sympLevels.filter { !DECOY_STRIPPED_SYMPTOM_IDS.contains($0.key) }
        if var pain = entry.pain {
            pain.note = nil
            copy.pain = pain
        } else {
            copy.pain = nil
        }
        return copy
    }

    public static func applyDecoyStrip(days: [String: DayEntry], isDecoy: Bool) -> [String: DayEntry] {
        if !isDecoy { return days }
        return days.mapValues { applyDecoyStripToDay($0) }
    }

    /**
     * Preserves decoy-hidden fields (`sex`, `notes`, `drsp`, `pain.note`, stripped symptoms) when
     * a user edits a day while in Decoy mode (`src/App.jsx` `preserveDecoyHiddenNested`).
     *
     * Deliberate exception (`src/App.jsx` lines 115–125): when `editedFromDisplay.pain == nil`
     * (the user explicitly cleared pain data), `pain` stays `nil` so `pain.note` does not
     * invisibly survive a clear.
     */
    public static func preserveDecoyHiddenNested(
        rawExisting: DayEntry?,
        editedFromDisplay: DayEntry,
        isDecoy: Bool
    ) -> DayEntry {
        guard isDecoy, let raw = rawExisting else {
            return editedFromDisplay
        }

        let hiddenSymptoms = raw.symptoms.filter { DECOY_STRIPPED_SYMPTOM_IDS.contains($0) }
        let hiddenPms = raw.pmsSymptoms.filter { DECOY_STRIPPED_SYMPTOM_IDS.contains($0) }
        let hiddenPost = raw.postSymptoms.filter { DECOY_STRIPPED_SYMPTOM_IDS.contains($0) }
        let hiddenLevels = raw.sympLevels.filter { DECOY_STRIPPED_SYMPTOM_IDS.contains($0.key) }

        let mergedPain: PainEntry?
        if var p = editedFromDisplay.pain {
            p.note = raw.pain?.note
            mergedPain = p
        } else {
            mergedPain = nil
        }

        var copy = editedFromDisplay
        copy.sex = raw.sex
        copy.notes = raw.notes
        copy.drsp = raw.drsp
        copy.symptoms = distinctPreservingOrder(editedFromDisplay.symptoms + hiddenSymptoms)
        copy.pmsSymptoms = distinctPreservingOrder(editedFromDisplay.pmsSymptoms + hiddenPms)
        copy.postSymptoms = distinctPreservingOrder(editedFromDisplay.postSymptoms + hiddenPost)

        var mergedLevels = editedFromDisplay.sympLevels
        for (k, v) in hiddenLevels {
            mergedLevels[k] = v
        }
        copy.sympLevels = mergedLevels
        copy.pain = mergedPain

        return copy
    }

    private static func distinctPreservingOrder(_ elements: [String]) -> [String] {
        var seen = Set<String>()
        var result: [String] = []
        for item in elements {
            if seen.insert(item).inserted {
                result.append(item)
            }
        }
        return result
    }

    public static func wipeAll(current: VaultState) -> VaultState {
        return VaultState(displayPrefs: current.displayPrefs)
    }

    public static func generateSalt() -> String {
        var bytes = [UInt8](repeating: 0, count: 16)
        let status = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        precondition(status == errSecSuccess, "Failed to generate cryptographically secure random bytes")
        return Data(bytes).base64EncodedString()
    }

    public static func derivePbkdf2KeyBytes(
        secret: String,
        salt: Data,
        iterations: Int = PBKDF2_ITERATIONS,
        keyLengthBits: Int = KEY_LENGTH_BITS
    ) -> Data {
        precondition(!secret.isEmpty, "Secret/passphrase must not be empty")
        precondition(!salt.isEmpty, "Salt must not be empty")
        precondition(iterations > 0, "Iterations must be positive")

        var derivedKey = Data(count: keyLengthBits / 8)
        let status = derivedKey.withUnsafeMutableBytes { derivedKeyBytes in
            salt.withUnsafeBytes { saltBytes in
                CCKeyDerivationPBKDF(
                    CCPBKDFAlgorithm(kCCPBKDF2),
                    secret, secret.utf8.count,
                    saltBytes.baseAddress!.assumingMemoryBound(to: UInt8.self), salt.count,
                    CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256),
                    UInt32(iterations),
                    derivedKeyBytes.baseAddress!.assumingMemoryBound(to: UInt8.self),
                    keyLengthBits / 8
                )
            }
        }
        precondition(status == kCCSuccess, "CCKeyDerivationPBKDF failed with status: \(status)")
        return derivedKey
    }

    public static func hashPin(
        pin: String,
        saltBase64: String,
        iterations: Int = PBKDF2_ITERATIONS
    ) -> String {
        guard let salt = Data(base64Encoded: saltBase64) else {
            preconditionFailure("Invalid base64 salt")
        }
        let hash = derivePbkdf2KeyBytes(
            secret: pin,
            salt: salt,
            iterations: iterations,
            keyLengthBits: KEY_LENGTH_BITS
        )
        return hash.base64EncodedString()
    }

    /**
     * Constant-time dual-PIN verification against `pinHash` (real vault) and `decoyHash` (decoy vault).
     */
    public static func verifyPin(
        candidatePin: String,
        state: VaultState,
        iterations: Int = PBKDF2_ITERATIONS
    ) -> PinVerifyOutcome {
        guard let pinHash = state.pinHash, let pinSalt = state.pinSalt else {
            return .noPinConfigured
        }
        if candidatePin.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            return .invalidPin
        }

        let candidateRealHash = hashPin(pin: candidatePin, saltBase64: pinSalt, iterations: iterations)
        if constantTimeEqual(Data(candidateRealHash.utf8), Data(pinHash.utf8)) {
            return .realUnlock
        }

        if let decoyHash = state.decoyHash, let decoySalt = state.decoySalt {
            let candidateDecoyHash = hashPin(pin: candidatePin, saltBase64: decoySalt, iterations: iterations)
            if constantTimeEqual(Data(candidateDecoyHash.utf8), Data(decoyHash.utf8)) {
                return .decoyUnlock
            }
        }

        return .invalidPin
    }

    @inline(__always)
    public static func constantTimeEqual(_ a: Data, _ b: Data) -> Bool {
        guard a.count == b.count else { return false }
        return a.withUnsafeBytes { aBytes in
            b.withUnsafeBytes { bBytes in
                timingsafe_bcmp(aBytes.baseAddress!, bBytes.baseAddress!, a.count) == 0
            }
        }
    }

    public static func withConfiguredPins(
        state: VaultState,
        realPin: String,
        decoyPin: String? = nil,
        iterations: Int = PBKDF2_ITERATIONS
    ) -> VaultState {
        precondition(!realPin.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty, "Primary PIN must not be blank")
        precondition(decoyPin == nil || decoyPin != realPin, "Decoy PIN must differ from primary PIN")

        let realSalt = generateSalt()
        let realHash = hashPin(pin: realPin, saltBase64: realSalt, iterations: iterations)

        let isDecoyValid = decoyPin != nil && !decoyPin!.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        let dSalt = isDecoyValid ? generateSalt() : nil
        let dHash = (isDecoyValid && dSalt != nil) ? hashPin(pin: decoyPin!, saltBase64: dSalt!, iterations: iterations) : nil

        var copy = state
        copy.pinHash = realHash
        copy.pinSalt = realSalt
        copy.decoyHash = dHash
        copy.decoySalt = dSalt
        return copy
    }
}

// Global typealiases for convenient access across the module
public typealias UserProfile = CoercionSafeStore.UserProfile
public typealias DisplayPreferences = CoercionSafeStore.DisplayPreferences
public typealias PinVerifyOutcome = CoercionSafeStore.PinVerifyOutcome
public typealias VaultState = CoercionSafeStore.VaultState

/// «پشتیبان خودکار ماهانه» (2026-12-18): the monthly backup file
/// written to a folder she chose. Device-only: it lives in the vault's native section, sealed with the vault (the
/// PIN-derived key once a PIN is set), never in a PWA export, never in the pre-unlock shell (PinKeyring.shellOf is an
/// allowlist), and stripped from the decoy view and the decoy copy (CoercionSafeStore.displayVaultState). A wipe resets
/// it with the rest of the vault. Twin of android-native's `security/AutoBackupConfig.kt`.
public struct AutoBackupConfig: Codable, Equatable, Sendable {
    public var enabled = false
    /// Her choice at setup: encrypted (recommended) or a plain JSON file, after a warning.
    public var encrypted = true
    /// The folder she picked: a bookmark (base64) to the security-scoped URL the folder picker returned.
    public var folder: String? = nil
    /// The folder's name, shown in Settings.
    public var folderName: String? = nil
    /// The encrypted file's passphrase, asked twice at setup. Only ever inside the sealed vault.
    public var passphrase: String? = nil
    public var lastSuccessMillis: Int64? = nil
    public var lastFailedMillis: Int64? = nil

    public init(enabled: Bool = false, encrypted: Bool = true, folder: String? = nil, folderName: String? = nil, passphrase: String? = nil,
                lastSuccessMillis: Int64? = nil, lastFailedMillis: Int64? = nil) {
        self.enabled = enabled; self.encrypted = encrypted; self.folder = folder; self.folderName = folderName
        self.passphrase = passphrase; self.lastSuccessMillis = lastSuccessMillis; self.lastFailedMillis = lastFailedMillis
    }
}
