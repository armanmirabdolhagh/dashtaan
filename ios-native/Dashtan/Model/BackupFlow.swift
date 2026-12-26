import Foundation

/// The Data screen's backup rules (src/tabs/DataTab.jsx), free of SwiftUI so they are unit-tested.
/// Swift twin of `BackupFlow.kt`. Every user-facing outcome is a message KEY from the PWA bundle.
public enum BackupFlow {
    public static let passphraseMin = 10

    /// `backupPassphraseProblem`: checked on EXPORT only — old files must still open.
    public static func passphraseProblem(_ s: String) -> String? {
        if s.count < passphraseMin { return "dataTab.encrypted.pingShort" }
        let allDigits = s.unicodeScalars.allSatisfy { (0x30...0x39).contains($0.value) || (0x06F0...0x06F9).contains($0.value) || (0x0660...0x0669).contains($0.value) }
        return allDigits ? "dataTab.encrypted.pingAllDigits" : nil
    }

    /// What the passphrase drawer's submit does.
    public enum PassphraseForm: Equatable, Sendable {
        /// An empty first field: an unfinished form, not an error.
        case incomplete
        case invalid(String)
        case ready
    }

    /// DataTab.jsx PassphraseDialog's submit(), in its order: an empty field does nothing; on export the
    /// mismatch, then the strength rule (twin of BackupFlow.kt checkPassphraseForm, 9af49f2).
    public static func checkPassphraseForm(export: Bool, first: String, second: String) -> PassphraseForm {
        if first.isEmpty { return .incomplete }
        if !export { return .ready }
        if first != second { return .invalid("dataTab.passphrase.errMismatch") }
        return passphraseProblem(first).map { .invalid($0) } ?? .ready
    }

    public enum Picked: Equatable, Sendable {
        case plain(backup: [String: JSONValue], fileDays: Int, haveDays: Int, newDays: Int, overlap: Int, foreign: DataTabModel.Foreign? = nil)
        case encrypted(String)
        /// Parsed as JSON, but holds no days: «این فایل پشتیبانِ دشتان نیست.»
        case notDashtan
        /// Neither JSON nor an encrypted backup's base64 text: «فایل خوانده نشد.» (DataTab.jsx importBackup).
        case unreadable
    }

    /// The backup inside `file`, keeping the schema version a `data` wrapper holds outside, for `isFromNewerVersion`.
    private static func contents(of file: [String: JSONValue]) -> [String: JSONValue] {
        guard var inner = file["data"]?.object else { return file }
        inner["schemaVersion"] = file["schemaVersion"] ?? inner["schemaVersion"]
        return inner
    }

    /// DataTab.jsx importBackup: JSON with days is a backup; JSON without days is «not a Dashtan backup»;
    /// anything that is not JSON is an encrypted backup only if it passes the PWA's base64 test, length
    /// included (more than 40 characters, ASCII base64 alphabet), else it is «unreadable».
    public static func classify(_ text: String, state: CoercionSafeStore.VaultState) -> Picked {
        let t = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if let parsed = JSONValue.parse(t) {
            guard let obj = parsed.object else { return .notDashtan }
            let inner = contents(of: obj)
            guard let days = inner["days"]?.object else { return .notDashtan }
            let have = Set(state.days.keys)
            return .plain(backup: inner, fileDays: days.count, haveDays: have.count,
                          newDays: days.keys.filter { !have.contains($0) }.count, overlap: days.keys.filter { have.contains($0) }.count)
        }
        return (t.count > 40 && t.unicodeScalars.allSatisfy(base64Text.contains)) ? .encrypted(t) : .unreadable
    }

    /// The PWA's `/^[A-Za-z0-9+/=\s]+$/`: ASCII only (CharacterSet.alphanumerics would admit Persian letters).
    private static let base64Text = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/= \t\n\r")

    /// A file from another app (src/importers.js), offered through the same merge/replace drawer.
    public static func classifyForeign(_ text: String, label: String, state: CoercionSafeStore.VaultState) -> Picked {
        let r = BreastCheckTwinAndImporters.parseMyCalendar(text)
        if r.days.isEmpty { return .notDashtan }
        let have = Set(state.days.keys)
        let backup: [String: JSONValue] = ["days": PwaBackupCodec.daysToJSON(r.days)]
        return .plain(backup: backup, fileDays: r.days.count, haveDays: have.count,
                      newDays: r.days.keys.filter { !have.contains($0) }.count, overlap: r.days.keys.filter { have.contains($0) }.count,
                      foreign: DataTabModel.foreignReport(label: label, r.report))
    }

    public enum Restore: Equatable, Sendable { case ready([String: JSONValue]); case failed(String) }

    public static func openEncrypted(_ text: String, passphrase: String, iterations: Int = PwaBackupCodec.PBKDF2_ITERATIONS) -> Restore {
        guard let plain = try? PwaBackupCodec.decryptBlob(text, passphrase: passphrase, iterations: iterations) else { return .failed("dataTab.encrypted.pingWrongPassOrCorrupt") }
        guard let obj = JSONValue.parse(plain)?.object, obj["app"]?.string == "dashtan" else { return .failed("dataTab.encrypted.pingNotDashtan") }
        let src = contents(of: obj)
        guard src["days"]?.object != nil else { return .failed("dataTab.encrypted.pingNotDashtan") }
        return .ready(src)
    }

    public static func importDoneKey(_ imported: CoercionSafeStore.VaultState, mode: PwaBackupCodec.ImportMode, encrypted: Bool) -> String {
        let clinical = imported.days.values.contains { $0.bbt != nil || $0.lh != nil || ($0.mucus != nil && $0.mucus != "dry") }
        if clinical && imported.trackingGoal == "track" { return "dataTab.importDrawer.pingClinicalHint" }
        if encrypted { return "dataTab.encrypted.pingRestored" }
        return mode == .merge ? "dataTab.importDrawer.pingMerged" : "dataTab.importDrawer.pingReplaced"
    }

    public static func exportFileName(_ todayIso: String) -> String { "dashtan-encrypted-\(todayIso).txt" }

    /// DataTab.exportBackup's file name for the plain (unencrypted) backup.
    public static func plainExportFileName(_ todayIso: String) -> String { "dashtan-backup-\(todayIso).json" }
}

/// The optional-tab choice, kept where the PWA backup keeps it (`enabledTabs` in the passthrough
/// JSON), so it survives a restart and a backup round trip. Swift twin of `EnabledTabs.kt`.
public enum EnabledTabs {
    /// "wiki" left the pool 2026-11-03 (PWA engine.js OPTIONAL_TAB_IDS); a stored "wiki" is dropped by sanitize.
    public static let optional = ["games", "screening"]
    public static let max = 2
    public static let defaultTabs = ["games", "screening"] // Screening on by default since 2026-11-19 (EnabledTabs.kt)

    public static func sanitize(_ ids: [String]) -> [String] {
        var out: [String] = []
        for id in ids where optional.contains(id) && !out.contains(id) { out.append(id) }
        return Array(out.prefix(max))
    }
    public static func read(_ passthroughJson: String?) -> [String] {
        guard let obj = passthroughJson.flatMap({ JSONValue.parse($0)?.object }), let arr = obj["enabledTabs"]?.array else { return defaultTabs }
        return sanitize(arr.compactMap { $0.string })
    }
    public static func write(_ passthroughJson: String?, _ ids: [String]) -> String {
        var obj = passthroughJson.flatMap { JSONValue.parse($0)?.object } ?? [:]
        obj["enabledTabs"] = .array(sanitize(ids).map { .string($0) })
        return JSONValue.object(obj).encoded()
    }
    public static func toggle(_ current: [String], _ id: String) -> [String] {
        current.contains(id) ? current.filter { $0 != id } : sanitize(Array((current + [id]).suffix(max)))
    }
}

/// The monthly backup's rules, free of UIKit so they are unit-tested.
/// Not a background job: the vault cannot be read while the app is locked, so the file is written at the first real
/// unlock once `dueDays` have passed. Twin of android-native's `ui/model/AutoBackup.kt`.
public enum AutoBackup {
    public static let dueDays: Int64 = 30
    /// After a failed attempt, wait this long before trying again on its own («الان پشتیبان بگیر» does not wait).
    public static let retryAfterFailureDays: Int64 = 1
    private static let dayMs: Int64 = 86_400_000

    /// The maintainers' choice of name (2026-12-18). One file, overwritten each month.
    public static let plainFile = "dashtaan-backup-auto.json"
    public static let encryptedFile = "dashtaan-backup-auto.txt"

    public static func fileName(encrypted: Bool) -> String { encrypted ? encryptedFile : plainFile }

    /// Absent under decoy: the row would tell whoever holds the phone where her real backups go.
    public static func canOffer(isDecoy: Bool) -> Bool { !isDecoy }

    /// Set up enough to write: a folder, and the passphrase when the file is encrypted.
    public static func isReady(_ c: AutoBackupConfig) -> Bool {
        c.enabled && c.folder != nil && (!c.encrypted || !(c.passphrase ?? "").isEmpty)
    }

    /// Due: never written, or `dueDays` since the last success, or the clock now reads before it (moved back:
    /// re-anchor rather than wait). Not within a day of a failure newer than the last success.
    public static func isDue(_ c: AutoBackupConfig, nowMillis: Int64) -> Bool {
        guard isReady(c) else { return false }
        if let failed = c.lastFailedMillis, c.lastSuccessMillis.map({ failed > $0 }) ?? true,
           nowMillis >= failed, nowMillis - failed < retryAfterFailureDays * dayMs { return false }
        guard let last = c.lastSuccessMillis else { return true }
        return nowMillis < last || nowMillis - last >= dueDays * dayMs
    }

    /// Every gate at once: never under decoy, never locked, never before onboarding is done.
    public static func mayRun(_ c: AutoBackupConfig, nowMillis: Int64, isDecoy: Bool, isLocked: Bool, needsOnboarding: Bool) -> Bool {
        !isDecoy && !isLocked && !needsOnboarding && isDue(c, nowMillis: nowMillis)
    }

    public static func succeeded(_ c: AutoBackupConfig, nowMillis: Int64) -> AutoBackupConfig {
        var n = c; n.lastSuccessMillis = nowMillis; n.lastFailedMillis = nil; return n
    }
    public static func failed(_ c: AutoBackupConfig, nowMillis: Int64) -> AutoBackupConfig { var n = c; n.lastFailedMillis = nowMillis; return n }

    /// «الان پشتیبان بگیر»: due at once, whatever the last attempt was.
    public static func runNow(_ c: AutoBackupConfig) -> AutoBackupConfig { var n = c; n.lastSuccessMillis = nil; n.lastFailedMillis = nil; return n }

    /// Settings' second line: off, the last failure, the last success, or the folder before the first write.
    public static func status(_ c: AutoBackupConfig, calSystem: String) -> String {
        guard c.enabled else { return I18n.t("settings.autoBackup.statusOff") }
        if let failed = c.lastFailedMillis, c.lastSuccessMillis.map({ failed > $0 }) ?? true { return I18n.t("settings.autoBackup.statusFailed") }
        if let ok = c.lastSuccessMillis {
            let f = ISO8601DateFormatter(); f.formatOptions = [.withFullDate]; f.timeZone = TimeZone(identifier: "UTC")
            return I18n.t("settings.autoBackup.statusLast", ["date": DateText.format(f.string(from: Date(timeIntervalSince1970: Double(ok) / 1000)), calSystem: calSystem)])
        }
        return c.folderName ?? ""
    }

    /// The wipe question gains a sentence while a monthly backup is on: a copy may remain in her folder.
    public static func wipeNoteApplies(_ c: AutoBackupConfig) -> Bool { c.enabled }

    /// What the writer needs from a folder; the app's folder implements it, tests use a fake.
    public protocol Folder {
        func find(_ name: String) -> String?
        func create(_ name: String) throws -> String
        func write(_ id: String, _ text: String) throws
        func delete(_ id: String) throws
        /// False when the folder cannot rename.
        func rename(_ id: String, to name: String) -> Bool
    }

    public struct FolderRefused: Error {}

    /// Writes `text` as `name` without ever leaving the folder with nothing: the new file is written under a temporary
    /// name first, and only a complete write replaces the old one. A folder that cannot rename gets the old file
    /// overwritten in place, after the content has been proved writable there.
    public static func writeKeepingOld(_ folder: Folder, name: String, text: String) throws {
        let tmpName = name + ".tmp"
        if let stale = folder.find(tmpName) { try folder.delete(stale) }
        guard let existing = folder.find(name) else {
            let id = try folder.create(name)
            try folder.write(id, text)
            return
        }
        let tmp = try folder.create(tmpName)
        do { try folder.write(tmp, text) } catch { try? folder.delete(tmp); throw error }
        try folder.delete(existing)
        if !folder.rename(tmp, to: name) {
            let id = try folder.create(name)
            try folder.write(id, text)
            try folder.delete(tmp)
        }
    }
}
