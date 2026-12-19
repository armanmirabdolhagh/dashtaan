import Testing
@testable import Dashtan

/// DataTab.jsx PassphraseDialog's submit order (twin of Android's DrawerParityTest.passphraseFormChecksInThePwaOrder,
/// 9af49f2): an empty first field does nothing; restore needs nothing more; export checks the mismatch BEFORE
/// the strength rule.
extension DashtanTests {
@Suite("Passphrase form order")
struct PassphraseFormTests {
    @Test("an empty field does nothing, on export and on restore")
    func emptyIsIncomplete() {
        #expect(BackupFlow.checkPassphraseForm(export: true, first: "", second: "x") == .incomplete)
        #expect(BackupFlow.checkPassphraseForm(export: false, first: "", second: "") == .incomplete)
    }

    @Test("restore takes any non-empty passphrase: old files must still open")
    func restoreIsNeverValidated() {
        #expect(BackupFlow.checkPassphraseForm(export: false, first: "123", second: "") == .ready)
    }

    @Test("export checks the mismatch before the strength rule")
    func mismatchBeforeStrength() {
        #expect(BackupFlow.checkPassphraseForm(export: true, first: "123", second: "124") == .invalid("dataTab.passphrase.errMismatch"))
        #expect(BackupFlow.checkPassphraseForm(export: true, first: "123", second: "123") == .invalid("dataTab.encrypted.pingShort"))
        #expect(BackupFlow.checkPassphraseForm(export: true, first: "۱۲۳۴۵۶۷۸۹۰", second: "۱۲۳۴۵۶۷۸۹۰") == .invalid("dataTab.encrypted.pingAllDigits"))
        #expect(BackupFlow.checkPassphraseForm(export: true, first: "long enough pass", second: "long enough pass") == .ready)
    }

    @Test("C1: the plain row always, the encrypted row only with a PIN; the plain file is DataTab.exportBackup's name")
    func backupRows() {
        #expect(DataTabModel.showEncryptedRow(hasPin: true))
        #expect(!DataTabModel.showEncryptedRow(hasPin: false))
        #expect(BackupFlow.plainExportFileName("2026-12-18") == "dashtan-backup-2026-12-18.json")
        #expect(BackupFlow.exportFileName("2026-12-18") == "dashtan-encrypted-2026-12-18.txt")
    }
}
}

/// «پشتیبان خودکار ماهانه» (monthly backup, 2026-12-18): when it is due, every gate,
/// the write that never leaves the folder empty, and where the setting may and may not travel. Twin of Android's
/// AutoBackupTest.
extension DashtanTests {
@Suite("Monthly backup")
struct AutoBackupTests {
    let day: Int64 = 86_400_000
    let t0: Int64 = 1_800_000_000_000
    var on: AutoBackupConfig { AutoBackupConfig(enabled: true, encrypted: true, folder: "Ym9va21hcms=", folderName: "Drive", passphrase: "long enough pass") }

    @Test("due only when set up and the month is up")
    func due() {
        #expect(!AutoBackup.isDue(AutoBackupConfig(), nowMillis: t0))
        var noFolder = on; noFolder.folder = nil
        #expect(!AutoBackup.isDue(noFolder, nowMillis: t0))
        var noPass = on; noPass.passphrase = nil
        #expect(!AutoBackup.isDue(noPass, nowMillis: t0))
        var plain = noPass; plain.encrypted = false
        #expect(AutoBackup.isDue(plain, nowMillis: t0))
        #expect(AutoBackup.isDue(on, nowMillis: t0))
        let written = AutoBackup.succeeded(on, nowMillis: t0)
        #expect(!AutoBackup.isDue(written, nowMillis: t0 + 29 * day))
        #expect(AutoBackup.isDue(written, nowMillis: t0 + 30 * day))
        #expect(AutoBackup.isDue(written, nowMillis: t0 - day))
    }

    @Test("a failure waits a day; «الان پشتیبان بگیر» does not")
    func failure() {
        let failed = AutoBackup.failed(AutoBackup.succeeded(on, nowMillis: t0 - 40 * day), nowMillis: t0)
        #expect(!AutoBackup.isDue(failed, nowMillis: t0 + day - 1))
        #expect(AutoBackup.isDue(failed, nowMillis: t0 + day))
        #expect(AutoBackup.isDue(AutoBackup.runNow(failed), nowMillis: t0 + 1))
        #expect(AutoBackup.succeeded(failed, nowMillis: t0 + day).lastFailedMillis == nil)
    }

    @Test("every gate holds")
    func gates() {
        #expect(AutoBackup.mayRun(on, nowMillis: t0, isDecoy: false, isLocked: false, needsOnboarding: false))
        #expect(!AutoBackup.mayRun(on, nowMillis: t0, isDecoy: true, isLocked: false, needsOnboarding: false))
        #expect(!AutoBackup.mayRun(on, nowMillis: t0, isDecoy: false, isLocked: true, needsOnboarding: false))
        #expect(!AutoBackup.mayRun(on, nowMillis: t0, isDecoy: false, isLocked: false, needsOnboarding: true))
        #expect(!AutoBackup.canOffer(isDecoy: true))
        #expect(AutoBackup.fileName(encrypted: false) == "dashtaan-backup-auto.json")
        #expect(AutoBackup.fileName(encrypted: true) == "dashtaan-backup-auto.txt")
    }

    final class FakeFolder: AutoBackup.Folder {
        var files: [String: (name: String, text: String)] = [:]
        var order: [String] = []
        var failWrites = false
        let canRename: Bool
        private var next = 0
        init(canRename: Bool = true) { self.canRename = canRename }
        func find(_ name: String) -> String? { order.first { files[$0]?.name == name } }
        func create(_ name: String) throws -> String { let id = "id\(next)"; next += 1; files[id] = (name, ""); order.append(id); return id }
        // A failed write truncates first: the file it was writing is left empty.
        func write(_ id: String, _ text: String) throws {
            if failWrites { files[id] = (files[id]!.name, ""); throw AutoBackup.FolderRefused() }
            files[id] = (files[id]!.name, text)
        }
        func delete(_ id: String) throws { files[id] = nil; order.removeAll { $0 == id } }
        func rename(_ id: String, to name: String) -> Bool { guard canRename else { return false }; files[id] = (name, files[id]!.text); return true }
        var content: [String: String] { Dictionary(uniqueKeysWithValues: files.values.map { ($0.name, $0.text) }) }
    }

    @Test("the write never leaves the folder without a backup")
    func writeKeepingOld() throws {
        let f = FakeFolder()
        try AutoBackup.writeKeepingOld(f, name: "b.json", text: "one")
        try AutoBackup.writeKeepingOld(f, name: "b.json", text: "two")
        #expect(f.content == ["b.json": "two"])
        f.failWrites = true
        #expect(throws: (any Error).self) { try AutoBackup.writeKeepingOld(f, name: "b.json", text: "three") }
        #expect(f.content == ["b.json": "two"])
        let noRename = FakeFolder(canRename: false)
        try AutoBackup.writeKeepingOld(noRename, name: "b.json", text: "one")
        try AutoBackup.writeKeepingOld(noRename, name: "b.json", text: "two")
        #expect(noRename.content == ["b.json": "two"])
    }

    @Test("the setting stays in the sealed vault")
    func sealed() {
        var real = VaultState(); real.autoBackup = on; real.pinHash = "h"; real.pinSalt = "s"
        #expect(CoercionSafeStore.displayVaultState(rawState: real, isDecoy: true).autoBackup == AutoBackupConfig())
        #expect(DecoyCopy.projection(real).autoBackup == AutoBackupConfig())
        #expect(PinKeyring.shellOf(real).autoBackup == AutoBackupConfig())
        #expect(CoercionSafeStore.wipeAll(current: real).autoBackup == AutoBackupConfig())
        let stored = PwaBackupCodec.toDocument(real, PwaBackupCodec.DocumentOptions(includeNativeSection: true))
        #expect(PwaBackupCodec.fromVaultDocument(stored).autoBackup == on)
        let export = JSONValue.object(PwaBackupCodec.toDocument(real, PwaBackupCodec.DocumentOptions(exportedIso: "x"))).encoded()
        #expect(!export.contains("Ym9va21hcms="))
        #expect(!export.contains("long enough pass"))
        #expect(!export.contains("autoBackup"))
    }

    @Test("the status line")
    func status() {
        #expect(AutoBackup.status(AutoBackupConfig(), calSystem: "jalali") == I18n.t("settings.autoBackup.statusOff"))
        #expect(AutoBackup.status(on, calSystem: "jalali") == "Drive")
        #expect(AutoBackup.status(AutoBackup.failed(on, nowMillis: t0), calSystem: "jalali") == I18n.t("settings.autoBackup.statusFailed"))
    }
}
}
