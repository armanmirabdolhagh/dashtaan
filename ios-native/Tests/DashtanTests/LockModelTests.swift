import Testing
import Foundation
@testable import Dashtan

/// src/LockSettings.jsx's rules as LockModel ports them. Swift twin of `LockModelTest.kt`.
extension DashtanTests {
@Suite("Lock model")
struct LockModelTests {
    static let fast = 1_000 // the rules, not the cost: 600k rounds are pinned by the security tests

    static func done(_ o: LockModel.Outcome) -> CoercionSafeStore.VaultState? { if case .done(let s, _) = o { return s }; return nil }
    static func refused(_ o: LockModel.Outcome) -> String? { if case .refused(let k) = o { return k }; return nil }
    static func locked(_ pin: String = "1234") -> CoercionSafeStore.VaultState { done(LockModel.enable(CoercionSafeStore.VaultState(), pin: pin, repeat: pin, iterations: fast))! }
    static func verify(_ pin: String, _ s: CoercionSafeStore.VaultState) -> CoercionSafeStore.PinVerifyOutcome {
        CoercionSafeStore.verifyPin(candidatePin: pin, state: s, iterations: fast)
    }

    @Test("Persian digits are converted, not dropped")
    func digits() {
        #expect(LockModel.normalizePin("۱۲۳۴") == "1234")
        #expect(LockModel.normalizePin("٥٦٧٨") == "5678")
        #expect(LockModel.normalizePin("12a3456789012345") == "123456789012")
    }

    @Test("enabling needs four digits twice, then unlocks with them")
    func enable() {
        #expect(Self.refused(LockModel.enable(.init(), pin: "123", repeat: "123", iterations: Self.fast)) == "lockSettings.ping.pinTooShort")
        #expect(Self.refused(LockModel.enable(.init(), pin: "1234", repeat: "1235", iterations: Self.fast)) == "lockSettings.ping.pinMismatch")
        let s = Self.locked()
        #expect(LockModel.isLockOn(s))
        #expect(Self.verify("1234", s) == .realUnlock)
        #expect(Self.verify("9999", s) == .invalidPin)
    }

    @Test("turning off needs the current PIN and takes the decoy with it")
    func disable() {
        let s = Self.done(LockModel.setDecoy(Self.locked(), pin: "5555", repeat: "5555", iterations: Self.fast))!
        #expect(Self.refused(LockModel.disable(s, currentPin: "0000", iterations: Self.fast)) == "lockSettings.ping.wrongCurrentPin")
        #expect(Self.refused(LockModel.disable(s, currentPin: "", iterations: Self.fast)) == "lockSettings.ping.wrongCurrentPin")
        let off = Self.done(LockModel.disable(s, currentPin: "1234", iterations: Self.fast))!
        #expect(!LockModel.isLockOn(off))
        #expect(off.decoyHash == nil && off.decoySalt == nil)
    }

    @Test("a decoy equal to the real PIN is refused: it would open the real data")
    func decoySameAsReal() {
        #expect(Self.refused(LockModel.setDecoy(Self.locked(), pin: "1234", repeat: "1234", iterations: Self.fast)) == "lockSettings.decoy.pingSameAsMain")
    }

    @Test("the decoy PIN opens decoy; the real one still opens real")
    func decoyOpensDecoy() {
        let s = Self.done(LockModel.setDecoy(Self.locked(), pin: "5555", repeat: "5555", iterations: Self.fast))!
        #expect(Self.verify("5555", s) == .decoyUnlock)
        #expect(Self.verify("1234", s) == .realUnlock)
        let removed = LockModel.removeDecoy(s).state
        #expect(Self.verify("5555", removed) == .invalidPin)
        #expect(Self.verify("1234", removed) == .realUnlock)
    }

    @Test("the lock section is absent under decoy")
    func absentUnderDecoy() {
        #expect(LockModel.canManage(isDecoy: true) == false)
        #expect(LockModel.canManage(isDecoy: false) == true)
    }
}
}
