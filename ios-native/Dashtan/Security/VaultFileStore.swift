import Foundation
#if canImport(CryptoKit)
import CryptoKit
#else
import Crypto
#endif

/// The vault on disk: the COMPLETE state, as the same document the PWA backup uses
/// (`PwaBackupCodec.toDocument` with the `native` section), in two files. Swift twin of
/// `android-native/.../security/VaultFileStore.kt`.
///
/// Until 2026-10-21 this app had no disk persistence at all: `NativeVaultPersistence` wrapped an
/// in-memory `VaultRepository`, so every launch started empty.
///
/// `primary.json` holds everything; `mirror.json` everything except attachments. Each file is
/// `{"_rev": n, "doc": {...}}` and `load()` takes the newest one that parses. On iOS both are
/// written atomically with `.completeFileProtection` and excluded from iCloud/iTunes backup.
///
/// With a `dataKey` (PinVault, 2026-11-30) each file's bytes are sealed under the PIN layer (`DVP1`). A plain
/// file still reads with or without a key; a sealed one without its key throws `VaultLockedError` from
/// `open()`, so a locked vault is never mistaken for a first run.
public struct VaultFileStore: @unchecked Sendable {
    public static let PRIMARY = "primary.json"
    public static let MIRROR = "mirror.json"

    public let directory: URL
    let dataKey: SymmetricKey?

    public init(directory: URL, dataKey: SymmetricKey? = nil) { self.directory = directory; self.dataKey = dataKey }

    var primary: URL { directory.appendingPathComponent(Self.PRIMARY) }
    var mirror: URL { directory.appendingPathComponent(Self.MIRROR) }

    public func save(_ state: CoercionSafeStore.VaultState, revision: Int64) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        var doc = PwaBackupCodec.toDocument(state, PwaBackupCodec.DocumentOptions(includeNativeSection: true))
        try write(.object(["_rev": .number(Double(revision)), "doc": .object(doc)]), to: primary)
        doc["attachments"] = nil
        try write(.object(["_rev": .number(Double(revision)), "doc": .object(doc)]), to: mirror)
        var dir = directory
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? dir.setResourceValues(values)
    }

    /// The newest readable copy, or nil when neither file exists or parses (a first run). A vault under the
    /// PIN layer read without its key is nil here too: use `open()` wherever that difference matters.
    public func load() -> CoercionSafeStore.VaultState? { (try? open()) ?? nil }

    /// As `load()`, but a copy sealed under the PIN layer that this store has no key for throws
    /// `VaultLockedError` instead of reading as absent.
    public func open() throws -> CoercionSafeStore.VaultState? {
        let p = try read(primary), m = try read(mirror)
        let candidates = [p, m].compactMap { $0 }
        guard let best = candidates.max(by: { $0.rev < $1.rev }) else { return nil }
        var doc = best.doc
        // The mirror carries no attachments: when it wins, keep whatever the primary still has.
        if let m, best.rev == m.rev, p == nil || p!.rev < m.rev, let att = p?.doc["attachments"] { doc["attachments"] = att }
        return PwaBackupCodec.fromVaultDocument(doc)
    }

    public func exists() -> Bool {
        FileManager.default.fileExists(atPath: primary.path) || FileManager.default.fileExists(atPath: mirror.path)
    }

    /// True when a copy on disk carries the PIN layer (whatever key this store holds).
    public func isSealedOnDisk() -> Bool {
        [primary, mirror].contains { (try? Data(contentsOf: $0)).map(DataKeyCipher.isSealed) ?? false }
    }

    /// Deletes both copies and the PIN layer's documents. Part of the wipe.
    public func wipe() {
        for url in [primary, mirror] { try? FileManager.default.removeItem(at: url) }
        let docs = SealedDocs(directory: directory)
        SealedDocs.ALL.forEach(docs.delete)
    }

    func read(_ url: URL) throws -> (rev: Int64, doc: [String: JSONValue])? {
        guard let raw = try? Data(contentsOf: url) else { return nil }
        // A sealed copy without its key is LOCKED (thrown); one its key does not open is damaged (absent).
        if DataKeyCipher.isSealed(raw) && dataKey == nil { throw VaultLockedError() }
        guard let data = try? DataKeyCipher.open(raw, key: dataKey), let text = String(data: data, encoding: .utf8),
              let o = JSONValue.parse(text)?.object, let rev = o["_rev"]?.number, let doc = o["doc"]?.object else { return nil }
        return (Int64(rev), doc)
    }

    func write(_ value: JSONValue, to url: URL) throws {
        let data = try DataKeyCipher.seal(Data(value.encoded().utf8), key: dataKey)
        #if os(iOS)
        try data.write(to: url, options: [.atomic, .completeFileProtection])
        #else
        try data.write(to: url, options: [.atomic])
        #endif
        var u = url
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try? u.setResourceValues(values)
    }
}
