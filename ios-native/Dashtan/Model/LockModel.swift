import Foundation

/// The app-lock rules of src/LockSettings.jsx, free of SwiftUI so they are unit-tested
/// (LockModelTests). Twin of `LockModel.kt`. Every outcome is a message key from the PWA bundle.
///
/// Until 2026-10-23 neither native app could set a PIN at all, so the lock, the decoy PIN and the
/// re-lock were unreachable. Each call hashes with PBKDF2 at 600k rounds: run them off the main thread.
public enum LockModel {
    public static let pinMin = 4
    public static let pinMax = 12

    public enum Outcome: Equatable, Sendable {
        case done(CoercionSafeStore.VaultState, pingKey: String)
        case refused(pingKey: String)
    }

    /// What a PIN field keeps: Persian and Arabic-Indic digits CONVERTED to Latin (a Persian keyboard
    /// must work, and hashing always sees Latin, as in the PWA), everything else dropped, at most 12.
    public static func normalizePin(_ input: String) -> String {
        String(LocaleDigits.toLatinDigits(input).filter { ("0"..."9").contains($0) }.prefix(pinMax))
    }

    public static func isLockOn(_ s: CoercionSafeStore.VaultState) -> Bool { s.pinHash != nil && s.pinSalt != nil }

    /// The whole lock section is absent under decoy, decoy option included (lockSettings.decoy.desc says so).
    public static func canManage(isDecoy: Bool) -> Bool { !isDecoy }

    public static func enable(_ s: CoercionSafeStore.VaultState, pin: String, repeat again: String,
                              iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS) -> Outcome {
        if pin.count < pinMin { return .refused(pingKey: "lockSettings.ping.pinTooShort") }
        if pin != again { return .refused(pingKey: "lockSettings.ping.pinMismatch") }
        return .done(CoercionSafeStore.withConfiguredPins(state: s, realPin: pin, iterations: iterations), pingKey: "lockSettings.ping.enabled")
    }

    /// Turning the lock off needs the current PIN, and takes the decoy PIN with it (the PWA's `{enabled:false}`).
    public static func disable(_ s: CoercionSafeStore.VaultState, currentPin: String,
                               iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS) -> Outcome {
        guard let hash = s.pinHash, let salt = s.pinSalt, !currentPin.isEmpty,
              CoercionSafeStore.hashPin(pin: currentPin, saltBase64: salt, iterations: iterations) == hash
        else { return .refused(pingKey: "lockSettings.ping.wrongCurrentPin") }
        var next = s
        next.pinHash = nil; next.pinSalt = nil; next.decoyHash = nil; next.decoySalt = nil
        return .done(next, pingKey: "lockSettings.ping.disabled")
    }

    /// A decoy PIN equal to the real one could never open decoy mode — the real hash is checked first,
    /// so it would always unlock the REAL data, the opposite of what she set it up for. Refused.
    public static func setDecoy(_ s: CoercionSafeStore.VaultState, pin: String, repeat again: String,
                                iterations: Int = CoercionSafeStore.PBKDF2_ITERATIONS) -> Outcome {
        guard let hash = s.pinHash, let salt = s.pinSalt else { preconditionFailure("a decoy PIN needs the lock on") }
        if pin.count < pinMin || pin.count > pinMax { return .refused(pingKey: "lockSettings.ping.pinTooShort") }
        if pin != again { return .refused(pingKey: "lockSettings.ping.pinMismatch") }
        if CoercionSafeStore.hashPin(pin: pin, saltBase64: salt, iterations: iterations) == hash {
            return .refused(pingKey: "lockSettings.decoy.pingSameAsMain")
        }
        var next = s
        let decoySalt = CoercionSafeStore.generateSalt()
        next.decoySalt = decoySalt
        next.decoyHash = CoercionSafeStore.hashPin(pin: pin, saltBase64: decoySalt, iterations: iterations)
        return .done(next, pingKey: "lockSettings.decoy.pingSet")
    }

    public static func removeDecoy(_ s: CoercionSafeStore.VaultState) -> (state: CoercionSafeStore.VaultState, pingKey: String) {
        var next = s
        next.decoyHash = nil; next.decoySalt = nil
        return (next, "lockSettings.decoy.pingRemoved")
    }
}
