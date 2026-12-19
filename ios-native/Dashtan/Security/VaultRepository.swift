import Foundation
import CryptoKit
import CommonCrypto
import Security

/**
 * Swift 6 strict concurrency port of `VaultRepository.kt`, `src/storage.js`, `src/backupProfile.js`,
 * and AES-GCM backup crypto from `src/deferredPanels.jsx`.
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

public protocol KeyValueStore<V>: AnyObject {
    associatedtype V
    subscript(key: String) -> V? { get set }
    func remove(_ key: String)
    func clear()
    var entries: [String: V] { get }
}

public typealias KeyValueStoreProtocol = KeyValueStore

public final class InMemoryKeyValueStore<V>: KeyValueStore, @unchecked Sendable {
    private var backing: [String: V] = [:]
    private let lock = NSLock()

    public init() {}

    public subscript(key: String) -> V? {
        get {
            lock.withLock { backing[key] }
        }
        set {
            lock.withLock {
                if let newValue {
                    backing[key] = newValue
                } else {
                    backing.removeValue(forKey: key)
                }
            }
        }
    }

    public func remove(_ key: String) {
        _ = lock.withLock {
            backing.removeValue(forKey: key)
        }
    }

    public func clear() {
        lock.withLock {
            backing.removeAll()
        }
    }

    public var entries: [String: V] {
        lock.withLock { backing }
    }
}

public final class UserDefaultsKeyValueStore: KeyValueStore, @unchecked Sendable {
    public typealias V = VaultRepository.StoredValue

    private let suiteName: String
    private var backing: [String: V] = [:]
    private let lock = NSLock()

    public init(suiteName: String = "com.dashtan.nativeapp.vault.primary") {
        self.suiteName = suiteName
    }

    public subscript(key: String) -> V? {
        get {
            lock.withLock { backing[key] }
        }
        set {
            lock.withLock {
                if let newValue {
                    backing[key] = newValue
                    if let defaults = UserDefaults(suiteName: suiteName) {
                        defaults.set(newValue.rev, forKey: "rev:\(key)")
                    }
                } else {
                    backing.removeValue(forKey: key)
                    if let defaults = UserDefaults(suiteName: suiteName) {
                        defaults.removeObject(forKey: "rev:\(key)")
                    }
                }
            }
        }
    }

    public func remove(_ key: String) {
        lock.withLock {
            _ = backing.removeValue(forKey: key)
            if let defaults = UserDefaults(suiteName: suiteName) {
                defaults.removeObject(forKey: "rev:\(key)")
            }
        }
    }

    public func clear() {
        lock.withLock {
            backing.removeAll()
            if let defaults = UserDefaults(suiteName: suiteName) {
                defaults.removePersistentDomain(forName: suiteName)
            }
        }
    }

    public var entries: [String: V] {
        lock.withLock { backing }
    }
}

public struct StampedValue<T: Sendable>: Sendable {
    public var value: T
    public var rev: Int64

    public init(value: T, rev: Int64) {
        self.value = value
        self.rev = rev
    }
}

extension StampedValue: Equatable where T: Equatable {}
extension StampedValue: Codable where T: Codable {}

public enum BackupCryptoError: Error, LocalizedError, Equatable, Sendable {
    case invalidBase64(String)
    case invalidCiphertext
    case encryptionFailed(String)
    case decryptionFailed(String)
    case invalidPassphrase

    public var errorDescription: String? {
        switch self {
        case .invalidBase64(let field): return "Invalid base64 in field: \(field)"
        case .invalidCiphertext: return "Ciphertext is too short to contain authentication tag"
        case .encryptionFailed(let msg): return "Encryption failed: \(msg)"
        case .decryptionFailed(let msg): return "Decryption failed: \(msg)"
        case .invalidPassphrase: return "Passphrase must not be empty"
        }
    }
}

public final class VaultRepository: @unchecked Sendable {
    public typealias StoredValue = StampedValue<(any Sendable)?>

    private let primaryStore: any KeyValueStore<StoredValue>
    private let mirrorStore: any KeyValueStore<StoredValue>
    private var seenBreadcrumb: Bool = false

    public private(set) var wasWiped: Bool = false
    public private(set) var recovered: Bool = false
    private let lock = NSLock()

    public static let PBKDF2_ITERATIONS: Int = 600_000
    public static let AES_KEY_BITS: Int = 256
    public static let GCM_IV_BYTES: Int = 12
    public static let GCM_TAG_BITS: Int = 128
    public static let SALT_BYTES: Int = 16
    public static let MIRROR_EXCLUDED_KEYS: Set<String> = ["attachments"]

    public struct EncryptedBackupEnvelope: Codable, Equatable, Sendable {
        public var version: Int
        public var saltBase64: String
        public var ivBase64: String
        public var ciphertextBase64: String
        public var iterations: Int

        public init(
            version: Int = 4, // CycleEngine.SCHEMA_VERSION
            saltBase64: String,
            ivBase64: String,
            ciphertextBase64: String,
            iterations: Int = VaultRepository.PBKDF2_ITERATIONS
        ) {
            self.version = version
            self.saltBase64 = saltBase64
            self.ivBase64 = ivBase64
            self.ciphertextBase64 = ciphertextBase64
            self.iterations = iterations
        }
    }

    public init(
        primaryStore: any KeyValueStore<StoredValue> = InMemoryKeyValueStore<StoredValue>(),
        mirrorStore: any KeyValueStore<StoredValue> = InMemoryKeyValueStore<StoredValue>()
    ) {
        self.primaryStore = primaryStore
        self.mirrorStore = mirrorStore
    }

    public func set(_ key: String, value: (any Sendable)?) {
        lock.withLock {
            let nextRev = max(
                primaryStore[key]?.rev ?? 0,
                mirrorStore[key]?.rev ?? 0
            ) + 1
            let stamped = StampedValue<(any Sendable)?>(value: value, rev: nextRev)
            primaryStore[key] = stamped
            if !Self.MIRROR_EXCLUDED_KEYS.contains(key) {
                mirrorStore[key] = stamped
            }
            seenBreadcrumb = true
        }
    }

    public func get<T>(_ key: String = "profile") -> T? {
        lock.withLock {
            let p = primaryStore[key]
            let m = mirrorStore[key]
            if p == nil && seenBreadcrumb && m != nil {
                wasWiped = true
                recovered = true
                primaryStore[key] = m
                return m?.value as? T
            }
            if let p = p, let m = m {
                // Newer revision stamp wins (`src/storage.js`)
                let chosen = m.rev > p.rev ? m.value : p.value
                return chosen as? T
            }
            let val = p?.value ?? m?.value
            return val as? T
        }
    }

    /// Simulates primary store loss (e.g. SQLite corruption or app cache wipe) to test mirror recovery.
    public func simulatePrimaryStoreLoss() {
        lock.withLock {
            primaryStore.clear()
        }
    }

    /**
     * Persists every top-level field of `VaultState` into both primary and mirror stores with
     * monotonic revision numbers.
     */
    public func saveVaultState(_ state: VaultState) {
        set("days", value: state.days)
        set("deleted", value: state.deleted)
        set("profile", value: state.profile)
        set("trackingGoal", value: state.trackingGoal)
        set("cycleStage", value: state.cycleStage)
        set("perimenopauseFlag", value: state.perimenopauseFlag)
        set("drspEnabled", value: state.drspEnabled)
        set("postpartum", value: state.postpartum)
        set("pregnantSince", value: state.pregnantSince)
        set("contraceptionState", value: state.contraceptionState)
        set("contraceptionEvents", value: state.contraceptionEvents)
        set("pregnancyHistory", value: state.pregnancyHistory)
        set("breastChecks", value: state.breastChecks)
        set("screeningResults", value: state.screeningResults)
        set("noteDismissals", value: state.noteDismissals)
        set("notifRead", value: state.notifRead)
        set("attachments", value: state.attachments)
        set("displayPrefs", value: state.displayPrefs)
        set("pinHash", value: state.pinHash)
        set("pinSalt", value: state.pinSalt)
        set("decoyHash", value: state.decoyHash)
        set("decoySalt", value: state.decoySalt)
        set("widgetDetail", value: state.widgetDetail)
        set("doctorVisits", value: state.doctorVisits)
        set("lastExportMillis", value: state.lastExportMillis)
        set("lastOpenedAtMillis", value: state.lastOpenedAtMillis)
    }

    /**
     * Loads the full `VaultState` from primary/mirror storage, automatically recovering any key
     * from `mirrorStore` if `primaryStore` was wiped or has an older revision stamp.
     */
    public func loadVaultState(default defaultState: VaultState = VaultState()) -> VaultState {
        lock.withLock {
            let hasAnyKey = !primaryStore.entries.isEmpty || !mirrorStore.entries.isEmpty
            if !hasAnyKey { return defaultState }
            return VaultState(
                days: get("days") ?? defaultState.days,
                deleted: get("deleted") ?? defaultState.deleted,
                profile: get("profile") ?? defaultState.profile,
                trackingGoal: get("trackingGoal") ?? defaultState.trackingGoal,
                cycleStage: get("cycleStage"),
                perimenopauseFlag: get("perimenopauseFlag") ?? defaultState.perimenopauseFlag,
                drspEnabled: get("drspEnabled"),
                postpartum: get("postpartum"),
                pregnantSince: get("pregnantSince"),
                contraceptionState: get("contraceptionState"),
                contraceptionEvents: get("contraceptionEvents"),
                pregnancyHistory: get("pregnancyHistory") ?? defaultState.pregnancyHistory,
                breastChecks: get("breastChecks") ?? defaultState.breastChecks,
                screeningResults: get("screeningResults") ?? defaultState.screeningResults,
                noteDismissals: get("noteDismissals") ?? defaultState.noteDismissals,
                notifRead: get("notifRead") ?? defaultState.notifRead,
                attachments: get("attachments") ?? defaultState.attachments,
                displayPrefs: get("displayPrefs") ?? defaultState.displayPrefs,
                pinHash: get("pinHash"),
                pinSalt: get("pinSalt"),
                decoyHash: get("decoyHash"),
                decoySalt: get("decoySalt"),
                widgetDetail: get("widgetDetail") ?? defaultState.widgetDetail,
                doctorVisits: get("doctorVisits") ?? defaultState.doctorVisits,
                lastExportMillis: get("lastExportMillis"),
                lastOpenedAtMillis: get("lastOpenedAtMillis")
            )
        }
    }

    /**
     * Port of `store.clear()` from `src/storage.js`:
     * Must wipe primary store, mirror store, and the `dashtan_seen` breadcrumb so no readable profile
     * remains behind after a wipe.
     */
    public func clear() {
        lock.withLock {
            primaryStore.clear()
            mirrorStore.clear()
            seenBreadcrumb = false
            wasWiped = false
            recovered = false
        }
    }

    public static func encryptBackup(
        plaintextJson: String,
        passphrase: String,
        iterations: Int = PBKDF2_ITERATIONS
    ) throws -> EncryptedBackupEnvelope {
        guard !passphrase.isEmpty else {
            throw BackupCryptoError.invalidPassphrase
        }
        var saltBytes = [UInt8](repeating: 0, count: SALT_BYTES)
        var ivBytes = [UInt8](repeating: 0, count: GCM_IV_BYTES)
        let sStatus = SecRandomCopyBytes(kSecRandomDefault, saltBytes.count, &saltBytes)
        precondition(sStatus == errSecSuccess, "SecRandomCopyBytes failed for salt")
        let iStatus = SecRandomCopyBytes(kSecRandomDefault, ivBytes.count, &ivBytes)
        precondition(iStatus == errSecSuccess, "SecRandomCopyBytes failed for IV")

        let saltData = Data(saltBytes)
        let ivData = Data(ivBytes)

        let keyData = CoercionSafeStore.derivePbkdf2KeyBytes(
            secret: passphrase,
            salt: saltData,
            iterations: iterations,
            keyLengthBits: AES_KEY_BITS
        )
        let symmetricKey = SymmetricKey(data: keyData)
        let nonce = try AES.GCM.Nonce(data: ivData)
        let plaintextData = Data(plaintextJson.utf8)

        let sealedBox = try AES.GCM.seal(plaintextData, using: symmetricKey, nonce: nonce)
        // CryptoKit ciphertext does not include tag; append tag to match WebCrypto and Java AES/GCM/NoPadding
        let ciphertextWithTag = sealedBox.ciphertext + sealedBox.tag

        return EncryptedBackupEnvelope(
            version: 4, // CycleEngine.SCHEMA_VERSION
            saltBase64: saltData.base64EncodedString(),
            ivBase64: ivData.base64EncodedString(),
            ciphertextBase64: ciphertextWithTag.base64EncodedString(),
            iterations: iterations
        )
    }

    public static func decryptBackup(
        envelope: EncryptedBackupEnvelope,
        passphrase: String
    ) throws -> String {
        guard !passphrase.isEmpty else {
            throw BackupCryptoError.invalidPassphrase
        }
        guard let saltData = Data(base64Encoded: envelope.saltBase64) else {
            throw BackupCryptoError.invalidBase64("saltBase64")
        }
        guard let ivData = Data(base64Encoded: envelope.ivBase64) else {
            throw BackupCryptoError.invalidBase64("ivBase64")
        }
        guard let ciphertextWithTag = Data(base64Encoded: envelope.ciphertextBase64) else {
            throw BackupCryptoError.invalidBase64("ciphertextBase64")
        }
        guard ciphertextWithTag.count >= 16 else {
            throw BackupCryptoError.invalidCiphertext
        }

        let keyData = CoercionSafeStore.derivePbkdf2KeyBytes(
            secret: passphrase,
            salt: saltData,
            iterations: envelope.iterations,
            keyLengthBits: AES_KEY_BITS
        )
        let symmetricKey = SymmetricKey(data: keyData)
        let nonce = try AES.GCM.Nonce(data: ivData)

        let tag = ciphertextWithTag.suffix(16)
        let ciphertext = ciphertextWithTag.dropLast(16)
        let sealedBox = try AES.GCM.SealedBox(nonce: nonce, ciphertext: ciphertext, tag: tag)

        let decryptedData = try AES.GCM.open(sealedBox, using: symmetricKey)
        guard let plaintext = String(data: decryptedData, encoding: .utf8) else {
            throw BackupCryptoError.decryptionFailed("Decrypted payload is not valid UTF-8")
        }
        return plaintext
    }

    /**
     * Port of `DataTab.jsx` + `backupProfile.js` import logic (`mode = "replace" | "merge"`).
     * - Sanitizes every imported day via `DrspAndMrsEngine.sanitizeEntry`.
     * - On `"replace"`, replaces `days`, `deleted`, and profile-shaped fields while keeping local displayPrefs.
     * - On `"merge"`, merges `days` and `deleted` via `CycleEngine.mergeDays(..., preferLocalOnConflict = true)`
     *   and leaves all local profile-shaped fields untouched (`AGENTS.md` §9).
     */
    public static func applyBackupImport(
        localState: VaultState,
        importedState: VaultState,
        mode: String // "replace" | "merge"
    ) -> VaultState {
        var cleanImportedDays: [String: DayEntry] = [:]
        for (iso, entry) in importedState.days {
            if let sanitized = DrspAndMrsEngine.sanitizeEntry(entry) {
                cleanImportedDays[iso] = sanitized
            }
        }

        if mode == "replace" {
            var copy = importedState
            copy.days = cleanImportedDays
            copy.displayPrefs = localState.displayPrefs
            return copy
        } else {
            let (mergedDays, mergedDel) = CycleEngine.mergeDays(
                remoteDays: cleanImportedDays,
                localDays: localState.days,
                remoteDel: importedState.deleted,
                localDel: localState.deleted,
                preferLocalOnConflict: true
            )
            // Profile-shaped fields are replace-only; never applied on a merge import.
            var copy = localState
            copy.days = mergedDays
            copy.deleted = mergedDel
            return copy
        }
    }
}
