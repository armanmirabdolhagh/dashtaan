import Foundation

#if DEBUG
/// DEBUG-only launch hooks for the UI tests (`UITests/`, target DashtanUITests) and simulator checks. Never in a release build.
///
/// - `-dashtanToday <yyyy-mm-dd>` pins "today" (`DateCore.setToday`), so a seeded vault's dates do not drift with
///   the clock. Built for batch Y; batch Z1 (`scripts/visual-parity.mjs`'s iOS side) uses the same argument.
/// - The `DASHTAN_UITEST_VAULT` environment variable replaces the vault with that document (the `primary.json`
///   shape: `{"_rev": n, "doc": <PWA backup + "native">}`, the iOS parity audit "Seeding"). The vault and
///   attachment folders are removed first, so a PIN layer a previous run set does not survive into this one. An
///   EMPTY value removes them and writes nothing: the app starts as a first install.
/// - `-dashtanExposeDecorations` puts the decorative Narengi drawings, hidden from VoiceOver otherwise, into the
///   accessibility tree with an identifier and her look as the value, so a UI test can see she is drawn (batch A).
/// - `-dashtanRelockAfterMs <n>` replaces the 60 s re-lock limit (`RelockPolicy.hiddenLimitMs`) with n ms, so a
///   UI test that only needs the app re-locked waits seconds, not a minute (2026-12-05). One test keeps the real
///   minute (BatchYTests Y7, Settings half), so the shipped limit stays checked end to end.
/// - `-dashtanSeedDecoyPin <pin>` sets that decoy PIN at the first REAL unlock that finds none, through the code
///   Settings runs (`LockModel.setDecoy`, then `updateVaultState`, whose save under the open data key writes the
///   decoy copy, `PinVault`). It runs before the lock screen goes, so a test's unlock wait covers it. For tests
///   whose subject is not setting the decoy PIN (2026-12-06); Y6 and others still set it in Settings.
/// Every hook is compiled out of Release: `scripts/check-release-hooks.sh` builds Release and fails if any of
/// these argument names is in the binary.
enum UITestLaunchHooks {
    static let vaultEnvKey = "DASHTAN_UITEST_VAULT"
    static var seedDecoyPin: String? {
        let a = ProcessInfo.processInfo.arguments
        guard let k = a.firstIndex(of: "-dashtanSeedDecoyPin"), k + 1 < a.count else { return nil }
        let pin = LockModel.normalizePin(a[k + 1])
        return pin.isEmpty ? nil : pin
    }
    static var relockLimitMs: Int64? {
        let a = ProcessInfo.processInfo.arguments
        guard let k = a.firstIndex(of: "-dashtanRelockAfterMs"), k + 1 < a.count, let ms = Int64(a[k + 1]), ms > 0 else { return nil }
        return ms
    }
    static var exposeDecorations: Bool { ProcessInfo.processInfo.arguments.contains("-dashtanExposeDecorations") }

    static func apply(arguments: [String] = ProcessInfo.processInfo.arguments,
                      environment: [String: String] = ProcessInfo.processInfo.environment) {
        if let k = arguments.firstIndex(of: "-dashtanToday"), k + 1 < arguments.count, DateCore.isValidIsoDate(arguments[k + 1]) {
            DateCore.setToday(arguments[k + 1])
        }
        if let doc = environment[vaultEnvKey] {
            let fm = FileManager.default
            let dir = NativeVaultPersistence.vaultDirectory
            try? fm.removeItem(at: dir)
            try? fm.removeItem(at: NativeVaultPersistence.attachmentsDirectory)
            // Empty: no vault at all, a first run (scripts/visual-parity.mjs's `fresh` states, VisualParityCaptureTests).
            if !doc.isEmpty {
                try? fm.createDirectory(at: dir, withIntermediateDirectories: true)
                try? Data(doc.utf8).write(to: dir.appendingPathComponent(VaultFileStore.PRIMARY))
            }
        }
    }
}
#endif
