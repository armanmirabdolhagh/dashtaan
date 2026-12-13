import Foundation

/// App.jsx's re-lock rule: with a PIN set, an app left in the background for more than
/// `hiddenLimitMs` is locked again when she comes back. Under the coercion threat model a phone
/// picked up off the table must not open straight onto her data. Twin of `RelockPolicy.kt`.
public enum RelockPolicy {
    public static let hiddenLimitMs: Int64 = 60_000

    /// hiddenAtMillis is 0 when no hide has been recorded since the last return to the foreground.
    public static func shouldRelock(hasPin: Bool, hiddenAtMillis: Int64, nowMillis: Int64) -> Bool {
        shouldRelock(hasPin: hasPin, hiddenAtMillis: hiddenAtMillis, nowMillis: nowMillis, limitMs: hiddenLimitMs)
    }

    /// The same rule with another limit: only the DEBUG UI-test hook (`-dashtanRelockAfterMs`) passes one.
    public static func shouldRelock(hasPin: Bool, hiddenAtMillis: Int64, nowMillis: Int64, limitMs: Int64) -> Bool {
        hasPin && hiddenAtMillis > 0 && nowMillis - hiddenAtMillis > limitMs
    }

    /// A PIN that has just been set locks the app at once, as the PWA does (App.jsx shows LockScreen whenever
    /// `lock.enabled && !unlocked`): she proves the PIN on the spot rather than finding out later, and the phone
    /// is never left open with a lock she believes is on. a deliberate product decision, 2026-11-08. Twin of `locksOnPinSet`.
    public static func locksOnPinSet(hadPin: Bool, hasPin: Bool) -> Bool { !hadPin && hasPin }
}
