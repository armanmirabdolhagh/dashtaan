import Foundation
#if canImport(CryptoKit)
import CryptoKit
#else
import Crypto
#endif

/// Attachments for the doctor and lab archives (src/attachments.js). The metadata lives where the PWA
/// backup keeps it (`attachments` in the passthrough JSON, keyed by id); the BYTES of an attachment added
/// on this device live in a file of their own (`AttachmentFiles`), never as base64 inside the vault
/// document that is rewritten on every tap — the native counterpart of attachments.js's OPFS move. An entry
/// restored from a PWA backup keeps its `dataUrl` (base64-resident, as attachments.js leaves pre-OPFS
/// entries). An export turns every file-backed entry back into `{name, mime, size, dataUrl, addedAt}` and
/// drops one whose file is gone (`forExport`). Twin of `AttachmentModel.kt`.
public enum AttachmentModel {
    private static let key = "attachments"
    /// attachments.js MAX_ATTACHMENT_BYTES.
    public static let maxBytes: Int64 = 8_000_000

    public struct Meta: Equatable, Sendable {
        public let id: String; public let name: String; public let mime: String; public let size: Int64
        public let addedAt: Int64; public let dataUrl: String?; public let fileBacked: Bool
    }

    public struct NewAttachment: Sendable { public let id: String; public let name: String; public let mime: String; public let size: Int64; public let addedAt: Int64 }

    public static func tooLarge(_ size: Int64) -> Bool { size > maxBytes }

    /// Writes a picked file's bytes OFF the main actor and returns its metadata (2026-11-29, as Android's
    /// writeAttachment, 788a48a: until then an 8 MB photo was written inside the tap and froze the form). The
    /// caller records it with `withAdded` against the vault as it is when this returns, not as it was at the
    /// tap, and calls `files.delete(id)` if the record is then refused, so no file is left orphaned.
    public static func writeOffMain(_ data: Data, name: String, mime: String, files: AttachmentFiles, now: Int64) async throws -> NewAttachment {
        let id = MrsArchive.newId(now: now)
        try await Task.detached(priority: .userInitiated) { try files.write(id, data) }.value
        return NewAttachment(id: id, name: name, mime: mime, size: Int64(data.count), addedAt: now)
    }

    private static func all(_ passthroughJson: String?) -> [String: JSONValue] { Passthrough.get(passthroughJson, key)?.object ?? [:] }

    private static func metaOf(_ id: String, _ o: [String: JSONValue]) -> Meta {
        Meta(id: id, name: o["name"]?.string ?? "", mime: o["mime"]?.string ?? "", size: o["size"]?.number.map { Int64($0) } ?? 0,
             addedAt: o["addedAt"]?.number.map { Int64($0) } ?? 0, dataUrl: o["dataUrl"]?.string, fileBacked: o["file"]?.isTrue == true)
    }

    public static func meta(_ passthroughJson: String?, id: String) -> Meta? { all(passthroughJson)[id]?.object.map { metaOf(id, $0) } }

    /// Records the metadata of an attachment whose bytes were just written to `AttachmentFiles`.
    public static func withAdded(_ passthroughJson: String?, _ a: NewAttachment) -> String {
        var m = all(passthroughJson)
        m[a.id] = .object(["name": .string(a.name), "mime": .string(a.mime), "size": .number(Double(a.size)),
                           "addedAt": .number(Double(a.addedAt)), "file": .bool(true)])
        return Passthrough.with(passthroughJson, key, .object(m))
    }

    public static func withRemoved(_ passthroughJson: String?, id: String) -> String {
        var m = all(passthroughJson)
        m[id] = nil
        return Passthrough.with(passthroughJson, key, .object(m))
    }

    /// The ids whose FILES a vault change leaves behind: file-backed before, not file-backed after. A
    /// replace-import swaps the metadata for the backup's; without deleting these, the old bytes stay on
    /// the device, unreachable, until a wipe (backupProfile.js mergeAttachmentsFromImport, 2026-11-14).
    public static func filesOrphanedBy(_ before: String?, _ after: String?) -> Set<String> {
        func fileBacked(_ p: String?) -> Set<String> {
            Set(all(p).compactMap { id, el in el.object.map { metaOf(id, $0).fileBacked } == true ? id : nil })
        }
        return fileBacked(before).subtracting(fileBacked(after))
    }

    /// The attachment's bytes: its file, or its restored base64. Nil when neither is there.
    public static func bytes(_ meta: Meta, _ files: AttachmentFiles) -> Data? {
        if meta.fileBacked { return files.read(meta.id) }
        guard let url = meta.dataUrl, let comma = url.firstIndex(of: ",") else { return nil }
        return Data(base64Encoded: String(url[url.index(after: comma)...]))
    }

    /// loadAttachmentsForExport: every entry in the backup's shape, a file-backed one read back; a vanished one dropped.
    public static func forExport(_ passthroughJson: String?, _ files: AttachmentFiles) -> String {
        var out: [String: JSONValue] = [:]
        for (id, el) in all(passthroughJson) {
            guard let o = el.object else { continue }
            let m = metaOf(id, o)
            if !m.fileBacked { if !(m.dataUrl ?? "").isEmpty { out[id] = el }; continue }
            guard let data = files.read(id) else { continue }
            out[id] = .object(["name": .string(m.name), "mime": .string(m.mime), "size": .number(Double(m.size)),
                               "dataUrl": .string("data:\(m.mime);base64," + data.base64EncodedString()), "addedAt": .number(Double(m.addedAt))])
        }
        return Passthrough.with(passthroughJson, key, .object(out))
    }
}

/// Where an attachment's bytes live. One file per id; wiped with everything else.
public protocol AttachmentFiles: Sendable {
    func write(_ id: String, _ data: Data) throws
    func read(_ id: String) -> Data?
    func delete(_ id: String)
    func wipe()
}

/// An `AttachmentFiles` in one directory: Application Support/attachments in the app (complete file
/// protection, excluded from iCloud/iTunes backups), a temp dir in tests.
///
/// With a `dataKey` (PinVault, 2026-11-30) a file is written under the PIN layer; a sealed file read without
/// its key (locked, decoy) reads as missing, never as its sealed bytes. A plain file from before reads either way.
public struct DirectoryAttachmentFiles: AttachmentFiles, @unchecked Sendable {
    public let directory: URL
    let dataKey: SymmetricKey?
    public init(directory: URL, dataKey: SymmetricKey? = nil) { self.directory = directory; self.dataKey = dataKey }

    private func url(_ id: String) -> URL {
        precondition(!id.isEmpty && id.allSatisfy { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" }, "bad attachment id")
        return directory.appendingPathComponent(id)
    }
    public func write(_ id: String, _ plain: Data) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let data = try DataKeyCipher.seal(plain, key: dataKey)
        #if os(iOS)
        try data.write(to: url(id), options: [.atomic, .completeFileProtection])
        #else
        try data.write(to: url(id), options: [.atomic])
        #endif
        var dir = directory
        var values = URLResourceValues(); values.isExcludedFromBackup = true
        try? dir.setResourceValues(values)
    }
    public func read(_ id: String) -> Data? {
        guard let raw = try? Data(contentsOf: url(id)) else { return nil }
        return try? DataKeyCipher.open(raw, key: dataKey)
    }

    /// Every stored id (PinVault re-seals them all when the PIN layer goes on or comes off).
    public func ids() -> [String] {
        ((try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)) ?? [])
            .map(\.lastPathComponent)
            .filter { !$0.isEmpty && $0.allSatisfy { $0.isLetter || $0.isNumber || $0 == "-" || $0 == "_" } }
    }
    public func delete(_ id: String) { try? FileManager.default.removeItem(at: url(id)) }
    public func wipe() {
        for f in (try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)) ?? [] { try? FileManager.default.removeItem(at: f) }
    }
}
