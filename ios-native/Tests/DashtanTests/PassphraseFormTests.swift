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
}
}
