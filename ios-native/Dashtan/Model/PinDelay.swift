import Foundation

/// The growing wait after wrong PINs (2026-12-23, fix list P11). Twin of src/pinDelay.js and `PinDelay.kt`.
/// The first tries are free: she may mistype, and under pressure she must be able to reach the decoy at once.
public enum PinDelay {
    public static let freeTries = 4
    /// After the 5th wrong try, the 6th, the 7th, then every one after.
    public static let waitSeconds = [30, 60, 300, 900]

    public struct Tries: Equatable, Sendable {
        public var count = 0
        public var untilMillis: Int64 = 0
        public init(count: Int = 0, untilMillis: Int64 = 0) { self.count = count; self.untilMillis = untilMillis }
    }

    public static func waitAfter(_ count: Int) -> Int64 {
        count <= freeTries ? 0 : Int64(waitSeconds[min(count - freeTries, waitSeconds.count) - 1]) * 1000
    }

    public static func afterWrongPin(_ tries: Tries, nowMillis: Int64) -> Tries {
        let count = tries.count + 1
        return Tries(count: count, untilMillis: nowMillis + waitAfter(count))
    }

    /// How long the lock screen must still refuse a try. Never longer than that try's own wait, whatever the clock did.
    public static func waitLeft(_ tries: Tries, nowMillis: Int64) -> Int64 {
        min(max(0, tries.untilMillis - nowMillis), waitAfter(tries.count))
    }

    /// «4:05» for the lock screen.
    public static func format(_ waitMillis: Int64) -> String {
        let seconds = (waitMillis + 999) / 1000
        let rest = seconds % 60
        return "\(seconds / 60):\(rest < 10 ? "0" : "")\(rest)"
    }
}

/// Where the wrong-PIN count lives: not in the vault, because it must survive a restart and must not write to her data
/// while it is locked. A count and a time, nothing else. Cleared by a right PIN and by the wipe.
public enum PinTriesStore {
    private static let countKey = "dashtan.pinTries.count"
    private static let untilKey = "dashtan.pinTries.until"

    public static func read(_ defaults: UserDefaults = .standard) -> PinDelay.Tries {
        PinDelay.Tries(count: defaults.integer(forKey: countKey), untilMillis: Int64(defaults.double(forKey: untilKey)))
    }

    public static func recordWrong(nowMillis: Int64, _ defaults: UserDefaults = .standard) {
        let next = PinDelay.afterWrongPin(read(defaults), nowMillis: nowMillis)
        defaults.set(next.count, forKey: countKey)
        defaults.set(Double(next.untilMillis), forKey: untilKey)
    }

    public static func clear(_ defaults: UserDefaults = .standard) {
        defaults.removeObject(forKey: countKey)
        defaults.removeObject(forKey: untilKey)
    }
}
