import Foundation
#if canImport(CryptoKit)
import CryptoKit
#else
import Crypto
#endif

/// Her vault with the PIN as its key (iOS 2026-11-30; Android's `PinVault.kt`, 2026-11-12): who may read what,
/// and in which order changes reach disk. Plain Swift (no UIKit), so every state and every crash point is
/// tested off a device; the app reaches it through `NativeVaultPersistence`.
///
/// Four states:
///   noPinLayer  no header: the vault is plain JSON under file protection, as before
///   real        the data key is open: the whole vault, sealed under the PIN layer
///   decoy       the decoy copy (DecoyCopy), never the real vault
///   locked      the header's shell only. A save while locked writes the shell and nothing else, so no screen
///               that runs before she unlocks can ever overwrite her data.
///
/// 🔴 Order of every change is chosen so a crash at any point leaves a vault that opens:
///   enable   header (with the wrapped key) FIRST, then the vault under the PIN layer (a plain vault still
///            reads: DataKeyCipher passes it through)
///   disable  the vault WITHOUT the layer first, then the header goes
///   migrate  a PIN set before this port has no header; the first real unlock (the only moment the PIN is at
///            hand) runs enable
public final class PinVault: @unchecked Sendable {
    public typealias VaultState = CoercionSafeStore.VaultState

    public enum Mode: Equatable, Sendable { case noPinLayer, real, decoy, locked }

    public enum Failure: Error, Equatable { case enableNeedsPinHash, disableNeedsRealVault, sealedVaultWithoutHeader }

    private let directory: URL
    private let attachmentsDirectory: URL?
    private let docs: SealedDocs
    private let lock = NSLock()
    private var dataKey: SymmetricKey?
    private var decoyOpen = false

    public init(directory: URL, attachmentsDirectory: URL? = nil) {
        self.directory = directory
        self.attachmentsDirectory = attachmentsDirectory
        self.docs = SealedDocs(directory: directory)
    }

    public func mode() -> Mode { lock.withLock { modeLocked() } }

    private func modeLocked() -> Mode {
        if header() == nil { return .noPinLayer }
        if dataKey != nil { return .real }
        return decoyOpen ? .decoy : .locked
    }

    private func header() -> PinKeyring.Header? { docs.read(SealedDocs.LOCK).flatMap(PinKeyring.decodeHeader) }
    private func plainStore() -> VaultFileStore { VaultFileStore(directory: directory) }
    private func realStore(_ key: SymmetricKey) -> VaultFileStore { VaultFileStore(directory: directory, dataKey: key) }
    private func decoyCopy() -> DecoyCopy.Copy? { docs.read(SealedDocs.DECOY).flatMap(DecoyCopy.decode) }
    private func writeHeader(_ h: PinKeyring.Header) throws { try docs.write(SealedDocs.LOCK, PinKeyring.encodeHeader(h)) }

    /// The attachment files as she may read them now: under the PIN layer while it is open, else plain only.
    public func attachmentFiles() -> DirectoryAttachmentFiles? {
        lock.withLock { attachmentsDirectory.map { DirectoryAttachmentFiles(directory: $0, dataKey: dataKey) } }
    }

    /// What the app sees in each state; nil when there is nothing yet (a first run).
    public func load() throws -> VaultState? {
        try lock.withLock {
            guard let h = header() else { return try plainStore().open() }
            if let key = dataKey { return try realStore(key).open() }
            if decoyOpen { return decoyCopy()?.current ?? DecoyCopy.projection(h.shell) }
            return h.shell
        }
    }

    public func save(_ state: VaultState, revision: Int64) throws {
        try lock.withLock { try saveLocked(state, revision) }
    }

    private func saveLocked(_ state: VaultState, _ revision: Int64) throws {
        guard let h = header() else {
            // A vault still under the PIN layer whose header is gone must not be overwritten by a first run.
            if plainStore().isSealedOnDisk() { throw Failure.sealedVaultWithoutHeader }
            try plainStore().save(state, revision: revision)
            return
        }
        if let key = dataKey {
            try realStore(key).save(state, revision: revision)
            try writeHeader(PinKeyring.Header(keySalt: h.keySalt, wrappedKey: h.wrappedKey, shell: state))
            try docs.write(SealedDocs.DECOY, DecoyCopy.encode(DecoyCopy.fresh(state)))
        } else if decoyOpen {
            var copy = decoyCopy() ?? DecoyCopy.fresh(h.shell)
            copy.current = state
            try docs.write(SealedDocs.DECOY, DecoyCopy.encode(copy))
            // The screen settings follow her in decoy too (the app's look must not jump on the next start); the
            // lock's own fields always come from the header, never from what the decoy view holds.
            try writeHeader(PinKeyring.Header(keySalt: h.keySalt, wrappedKey: h.wrappedKey, shell: shellUpdate(h.shell, state)))
        } else {
            try writeHeader(PinKeyring.Header(keySalt: h.keySalt, wrappedKey: h.wrappedKey, shell: shellUpdate(h.shell, state)))
        }
    }

    /// The shell fields a screen may change while the data is closed; the lock's hashes are not among them.
    private func shellUpdate(_ shell: VaultState, _ from: VaultState) -> VaultState {
        var out = shell
        out.displayPrefs = from.displayPrefs
        out.notifSettings = from.notifSettings
        out.widgetDetail = from.widgetDetail
        let stamp = max(shell.lastOpenedAtMillis ?? 0, from.lastOpenedAtMillis ?? 0)
        out.lastOpenedAtMillis = stamp > 0 ? stamp : nil
        return out
    }

    /// The real PIN was accepted by the lock screen. Opens the data key and returns the whole vault, with anything
    /// edited under decoy merged in. A vault locked before this port gets its PIN layer here. Throws if the PIN
    /// does not open the key (it always should, after the lock screen's own check). Slow (PBKDF2).
    public func openReal(pin: String, nowMillis: Int64, revision: Int64,
                         iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS) throws -> VaultState? {
        UnlockTrace.mark("pinvault.real.lock.wait")
        return try lock.withLock {
            UnlockTrace.mark("pinvault.real.lock.held")
            decoyOpen = false
            guard let h = header() else {
                guard let legacy = try plainStore().open() else { return nil }
                // The first unlock of a vault locked before the PIN layer: header, attachments, vault, in that order.
                UnlockTrace.mark("pinvault.real.migrate WRITE")
                if legacy.pinHash != nil { try enableLocked(pin, legacy, revision, iterations) }
                UnlockTrace.mark("pinvault.real.migrate.done")
                return legacy
            }
            let key = try PinKeyring.unwrap(h.wrappedKey, pin: pin, keySalt: h.keySalt, iterations: iterations)
            UnlockTrace.mark("pinvault.real.key.unwrapped")
            dataKey = key
            let stored = try realStore(key).open() ?? h.shell
            UnlockTrace.mark("pinvault.real.store.read")
            var merged = decoyCopy().map { DecoyCopy.merge(stored, $0, nowMillis: nowMillis) } ?? stored
            // What only the shell knew while locked (her latest open stamp) is kept.
            if let shellStamp = h.shell.lastOpenedAtMillis { merged.lastOpenedAtMillis = max(merged.lastOpenedAtMillis ?? 0, shellStamp) }
            UnlockTrace.mark("pinvault.real.save WRITE")
            try saveLocked(merged, revision)
            UnlockTrace.mark("pinvault.real.save.done")
            return merged
        }
    }

    /// The decoy PIN was accepted: the decoy copy, never the real vault. Without a PIN layer, the old behaviour.
    public func openDecoy() throws -> VaultState? {
        UnlockTrace.mark("pinvault.decoy.lock.wait")
        return try lock.withLock {
            UnlockTrace.mark("pinvault.decoy.lock.held")
            guard let h = header() else { return try plainStore().open() }
            dataKey = nil
            decoyOpen = true
            return decoyCopy()?.current ?? DecoyCopy.projection(h.shell)
        }
    }

    /// Closes the data key. Returns what a locked app may hold (the shell), or nil without a PIN layer.
    @discardableResult
    public func lockNow() -> VaultState? {
        lock.withLock {
            guard let h = header() else { return nil }
            dataKey = nil
            decoyOpen = false
            return h.shell
        }
    }

    /// A PIN was just set (or a pre-existing one met for the first time). `state` already carries its hash.
    /// Header first, then the vault and attachments under the layer. Slow (PBKDF2).
    public func enable(pin: String, state: VaultState, revision: Int64,
                       iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS) throws {
        UnlockTrace.mark("pinvault.enable.lock.wait")
        try lock.withLock {
            UnlockTrace.mark("pinvault.enable WRITE")
            try enableLocked(pin, state, revision, iterations)
            UnlockTrace.mark("pinvault.enable.done")
        }
    }

    private func enableLocked(_ pin: String, _ state: VaultState, _ revision: Int64, _ iterations: Int) throws {
        guard state.pinHash != nil else { throw Failure.enableNeedsPinHash }
        let key = dataKey ?? PinKeyring.newDataKey()
        let salt = CoercionSafeStore.generateSalt()
        try writeHeader(PinKeyring.Header(keySalt: salt, wrappedKey: try PinKeyring.wrap(key, pin: pin, keySalt: salt, iterations: iterations), shell: state))
        dataKey = key
        decoyOpen = false
        try rekeyAttachments(from: nil, to: key)
        try saveLocked(state, revision)
    }

    /// The PIN was turned off, from the unlocked real vault. The vault without the layer first, then the header.
    public func disable(state: VaultState, revision: Int64) throws {
        try lock.withLock {
            guard let key = dataKey else { throw Failure.disableNeedsRealVault }
            try plainStore().save(state, revision: revision)
            try rekeyAttachments(from: key, to: nil)
            SealedDocs.ALL.forEach(docs.delete)
            dataKey = nil
            decoyOpen = false
        }
    }

    /// Re-seals every attachment file: each is read with `from` (which also reads a plain file) and written back
    /// with `to`. A file neither opens is left as it is.
    private func rekeyAttachments(from: SymmetricKey?, to: SymmetricKey?) throws {
        guard let dir = attachmentsDirectory else { return }
        let reader = DirectoryAttachmentFiles(directory: dir, dataKey: from)
        let writer = DirectoryAttachmentFiles(directory: dir, dataKey: to)
        for id in reader.ids() {
            guard let plain = reader.read(id) else { continue }
            try writer.write(id, plain)
        }
    }

    /// The notification plan (NotificationPlan's document), beside the header.
    public func readPlan() -> JSONValue? { lock.withLock { docs.read(SealedDocs.PLAN) } }

    public func writePlan(_ doc: JSONValue) throws { try lock.withLock { try docs.write(SealedDocs.PLAN, doc) } }

    /// Part of the wipe: the files go with VaultFileStore.wipe; the open keys are forgotten here.
    public func forget() { lock.withLock { dataKey = nil; decoyOpen = false } }
}
