import Foundation
#if canImport(CryptoKit)
import CryptoKit
#else
import Crypto
#endif

/// The PIN as the key to her data (iOS 2026-11-30; Android's `PinKeyring.kt`, `VaultCipher.kt`'s
/// `DataKeyCipher` and `VaultFileStore.kt`'s `SealedDocs`, 2026-11-12). Before this the PIN only covered the
/// screen: anything running as the app on an unlocked phone could read the vault without it.
///
///   data key   a random AES-256 key that seals the vault and attachments (`DVP1`)
///   PIN key    PBKDF2-SHA256(PIN, keySalt, 600k), used only to wrap the data key (`DVK1`)
///   header     `vault/lock.json`: the wrapped data key, its salt, and the SHELL (see `shellOf`)
///
/// Android has a device-key layer (the Keystore) outside the PIN layer. iOS's device layer is the file
/// protection class every file here is written with (`NSFileProtectionComplete`, or
/// `…UntilFirstUserAuthentication` for the plan the background check must read), so the bytes inside are
/// the PIN layer directly. A body without `DVP1` is plain JSON and still reads, which is what makes every
/// change of protection crash-safe (PinVault).
///
/// The decoy PIN never derives anything: decoy opens a separate, already-stripped copy (DecoyCopy). A
/// forgotten PIN loses the data, as it effectively did before (there is no reset): backups are the way back.
public enum PinKeyring {
    public static let HEADER_VERSION = 1
    static let WRAP_MAGIC = Data("DVK1".utf8)

    public struct Header: Equatable, Sendable {
        public var keySalt: String
        public var wrappedKey: String
        public var shell: CoercionSafeStore.VaultState
        public init(keySalt: String, wrappedKey: String, shell: CoercionSafeStore.VaultState) {
            self.keySalt = keySalt; self.wrappedKey = wrappedKey; self.shell = shell
        }
    }

    public static func newDataKey() -> SymmetricKey { SymmetricKey(size: .bits256) }

    private static func pinKey(_ pin: String, _ keySalt: String, _ iterations: Int) -> SymmetricKey {
        precondition(!pin.isEmpty, "an empty PIN wraps nothing")
        let bytes = CoercionSafeStore.derivePbkdf2KeyBytes(secret: pin, salt: Data(base64Encoded: keySalt) ?? Data(),
                                                          iterations: iterations)
        return SymmetricKey(data: bytes)
    }

    public static func wrap(_ dataKey: SymmetricKey, pin: String, keySalt: String,
                            iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS) throws -> String {
        let raw = dataKey.withUnsafeBytes { Data($0) }
        return try SealedBox.seal(raw, key: pinKey(pin, keySalt, iterations), magic: WRAP_MAGIC).base64EncodedString()
    }

    /// Throws on a wrong PIN (the GCM tag fails).
    public static func unwrap(_ wrappedKey: String, pin: String, keySalt: String,
                              iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS) throws -> SymmetricKey {
        guard let sealed = Data(base64Encoded: wrappedKey) else { throw SealedBox.Failure.notSealed }
        return SymmetricKey(data: try SealedBox.open(sealed, key: pinKey(pin, keySalt, iterations), magic: WRAP_MAGIC))
    }

    /// What the app may know before she unlocks: the screen's settings, the notification hours, the lock's own
    /// hashes (the lock screen checks the PIN against them), the widget choice and when she last opened it.
    /// Nothing about her cycle or health.
    public static func shellOf(_ s: CoercionSafeStore.VaultState) -> CoercionSafeStore.VaultState {
        var shell = CoercionSafeStore.VaultState()
        shell.displayPrefs = s.displayPrefs
        shell.notifSettings = s.notifSettings
        shell.pinHash = s.pinHash; shell.pinSalt = s.pinSalt
        shell.decoyHash = s.decoyHash; shell.decoySalt = s.decoySalt
        shell.widgetDetail = s.widgetDetail
        shell.lastOpenedAtMillis = s.lastOpenedAtMillis
        return shell
    }

    public static func encodeHeader(_ h: Header) -> JSONValue {
        .object([
            "v": .number(Double(HEADER_VERSION)),
            "keySalt": .string(h.keySalt),
            "wrappedKey": .string(h.wrappedKey),
            "shell": .object(PwaBackupCodec.toDocument(shellOf(h.shell), PwaBackupCodec.DocumentOptions(includeNativeSection: true))),
        ])
    }

    /// Nil for anything that is not a version-1 header (the caller then treats the vault as having no PIN layer).
    public static func decodeHeader(_ v: JSONValue) -> Header? {
        guard let o = v.object, o["v"]?.number == Double(HEADER_VERSION),
              let salt = o["keySalt"]?.string, let wrapped = o["wrappedKey"]?.string,
              let shellDoc = o["shell"]?.object else { return nil }
        return Header(keySalt: salt, wrappedKey: wrapped, shell: shellOf(PwaBackupCodec.fromVaultDocument(shellDoc)))
    }
}

/// AES-256-GCM framing shared by the PIN layer and the key wrap: MAGIC (4 bytes) · nonce (12) ·
/// ciphertext · tag (16), with MAGIC as the AAD, so the header cannot be swapped without failing the tag.
/// Byte-for-byte Android's `AesGcmVaultCipher` layout.
public enum SealedBox {
    public enum Failure: Error { case notSealed }

    public static func isSealed(_ bytes: Data, magic: Data) -> Bool {
        bytes.count > magic.count && bytes.prefix(magic.count) == magic
    }

    public static func seal(_ plain: Data, key: SymmetricKey, magic: Data) throws -> Data {
        let box = try AES.GCM.seal(plain, using: key, authenticating: magic)
        guard let combined = box.combined else { throw Failure.notSealed }
        return magic + combined
    }

    public static func open(_ sealed: Data, key: SymmetricKey, magic: Data) throws -> Data {
        guard isSealed(sealed, magic: magic), sealed.count > magic.count + 12 + 16 else { throw Failure.notSealed }
        let box = try AES.GCM.SealedBox(combined: sealed.dropFirst(magic.count))
        return try AES.GCM.open(box, using: key, authenticating: magic)
    }
}

/// The PIN layer itself: a body sealed under the vault's data key (`DVP1`).
public enum DataKeyCipher {
    public static let MAGIC = Data("DVP1".utf8)

    public static func isSealed(_ bytes: Data) -> Bool { SealedBox.isSealed(bytes, magic: MAGIC) }

    /// Seals with the key when there is one; without, the bytes go to disk as they are (no PIN layer).
    public static func seal(_ plain: Data, key: SymmetricKey?) throws -> Data {
        guard let key else { return plain }
        return try SealedBox.seal(plain, key: key, magic: MAGIC)
    }

    /// A plain body passes through, so a vault part-way through a change of protection always reads. A
    /// sealed body without its key throws `VaultLockedError`: the vault is LOCKED, never "unreadable".
    public static func open(_ bytes: Data, key: SymmetricKey?) throws -> Data {
        guard isSealed(bytes) else { return bytes }
        guard let key else { throw VaultLockedError() }
        return try SealedBox.open(bytes, key: key, magic: MAGIC)
    }
}

/// A vault body that needs the PIN layer was read without its key: the vault is LOCKED, not damaged.
public struct VaultLockedError: Error, Equatable {}

/// The PIN layer's small documents beside the vault: the lock header, the decoy copy and the notification
/// plan. They must be readable before she unlocks, so none is under the PIN layer; file protection is their
/// device layer (the plan's is the weaker class, because the background check reads it on a locked phone,
/// and it holds only the wording of the next notifications).
public struct SealedDocs: Sendable {
    public static let LOCK = "lock.json"
    public static let DECOY = "decoy.json"
    public static let PLAN = "plan.json"
    public static let ALL = [LOCK, DECOY, PLAN]

    public let directory: URL
    public init(directory: URL) { self.directory = directory }

    func url(_ name: String) -> URL { directory.appendingPathComponent(name) }

    public func read(_ name: String) -> JSONValue? {
        guard let data = try? Data(contentsOf: url(name)), let text = String(data: data, encoding: .utf8) else { return nil }
        return JSONValue.parse(text)
    }

    public func write(_ name: String, _ doc: JSONValue) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let data = Data(doc.encoded().utf8)
        #if os(iOS)
        try data.write(to: url(name), options: [.atomic, name == Self.PLAN ? .completeFileProtectionUntilFirstUserAuthentication : .completeFileProtection])
        #else
        try data.write(to: url(name), options: [.atomic])
        #endif
        var u = url(name)
        var values = URLResourceValues(); values.isExcludedFromBackup = true
        try? u.setResourceValues(values)
    }

    public func delete(_ name: String) { try? FileManager.default.removeItem(at: url(name)) }

    public func exists(_ name: String) -> Bool { FileManager.default.fileExists(atPath: url(name).path) }
}
