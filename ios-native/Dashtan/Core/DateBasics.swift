import Foundation

/// The date helpers the home-screen widget needs (row E1, 2026-12-04: NarengiClock's variant and its date check),
/// apart from DateCore because DateCore reaches the Hijri tables and the widget extension compiles none of that.
/// DateCore.isValidIsoDate, .computeSeededHash32 and .pad (and JalaliCalendar) use these: one definition each.
public enum DateBasics: Sendable {
    nonisolated(unsafe) public static let isoDateRegex = try! Regex(#"^\d{4}-\d{2}-\d{2}$"#)

    public static func isValidIsoDate(_ value: String?) -> Bool {
        guard let value = value else { return false }
        return (try? isoDateRegex.wholeMatch(in: value)) != nil
    }

    public static func pad(_ n: Int) -> String {
        if n >= 0 && n < 10 {
            return "0\(n)"
        }
        return "\(n)"
    }

    /// JS `(h * 31 + charCode) >>> 0` over UTF-16 units (narengi.js), as an unsigned 32-bit value.
    public static func computeSeededHash32(_ seed: String) -> Int64 {
        var hash: Int64 = 0
        for unit in seed.utf16 {
            hash = (hash &* 31 &+ Int64(unit)) & 0xFFFFFFFF
        }
        return hash
    }
}
